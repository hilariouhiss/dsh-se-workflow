/** Functional test of the se tool against a scratch project. */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createSddTool } from '../lib/tool.js';
import { beginTurn, stateOf } from '../lib/state.js';
import { readSnapshot } from '../lib/state-file.js';
import { makeScratch } from './fixture.mjs';

const externalRoot = process.argv[2];
const ROOT = externalRoot ?? (await makeScratch('se-tool-'));
if (!externalRoot) process.on('exit', () => rmSync(ROOT, { recursive: true, force: true }));

const ctx = { tools: { getAll: () => [{ name: 'mcp__codegraph__explore' }, { name: 'se' }] } };
const config = {
  enforce: 'warn',
  tiers: { mediumFiles: 2, mediumLines: 30, largeFiles: 6, largeLines: 300 },
  escalators: { publicApi: true, schemaChange: true, newDependency: true, crossModule: true },
};
const tool = createSddTool({ ctx, config, rootOf: async () => ROOT, stateOf });

const agent = { id: 'tool-test' };
beginTurn(agent, 1, '给乘法补个边界用例');
const exec = { agent };

/** DSH rejects tool results that contain `undefined`; assert the shape here. */
function assertNoUndefined(value, path = 'result') {
  assert.notEqual(value, undefined, `${path} is undefined`);
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoUndefined(item, `${path}[${index}]`));
  } else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      assert.notEqual(item, undefined, `${path}.${key} is undefined`);
      assertNoUndefined(item, `${path}.${key}`);
    }
  }
}

const status = await tool.execute({ action: 'status' }, exec);
assert.equal(status.tier, 'm', 'medium by default');
assert.ok(
  existsSync(join(ROOT, '.sdd', 'sessions', `${agent.id}.json`)),
  'session snapshot file is written',
);
assert.equal(readSnapshot(ROOT, agent.id).sessionId, agent.id, 'snapshot records the session id');
assert.ok(status.change, 'reads the in-flight change');
assert.equal(status.change.name, 'add-multiply');
assert.equal(status.change.done, 2);
assert.equal(status.change.total, 4);
assert.equal(status.missing.includes('red-test'), true, 'no red test yet');
assert.match(tool.output.render({ action: 'status' }, status)[0].text, /add-multiply/);
assert.equal(status.tierSource, 'heuristic', 'status labels the heuristic tier');
assert.equal(status.heuristicTier, 'm', 'status keeps the heuristic verdict');
assert.equal(status.provisional, true, 'the heuristic tier is provisional');
assert.equal(status.locked, false, 'nothing mechanical yet');
assert.match(
  tool.output.render({ action: 'status' }, status)[0].text,
  /初判/,
  'status text marks the heuristic as provisional',
);
assert.match(status.next, /se tier/, 'the provisional status asks for a tier judgment');
assert.match(tool.description, /可选|自行判断/, 'the tool description presents the choice');
assert.equal(stateOf(agent).engaged, true, 'calling se marks the turn as choosing the flow');

const triageAgent = { id: 'tool-triage' };
beginTurn(triageAgent, 2, '给列表加个筛选');
const triage = await tool.execute({ action: 'status' }, { agent: triageAgent });
assert.equal(triage.provisional, true);
const lowered = await tool.execute(
  { action: 'tier', tier: 's', reason: '单点文案' },
  { agent: triageAgent },
);
assert.equal(lowered.ok, true, 'the model may lower a provisional tier');
assert.equal(lowered.tier, 's');
assert.equal(lowered.tierSource, 'model');
const retriaged = await tool.execute({ action: 'status' }, { agent: triageAgent });
assert.equal(retriaged.heuristicTier, 'm', 'the heuristic verdict stays recorded');
assert.equal(retriaged.provisional, false, 'a model judgment is no longer provisional');

const triageReasonAgent = { id: 'tool-triage-reason' };
beginTurn(triageReasonAgent, 3, '给列表加个筛选');
const missingReason = await tool.execute({ action: 'tier', tier: 's' }, { agent: triageReasonAgent });
assert.equal(missingReason.ok, false, 'lowering without a reason is rejected');
assert.match(String(missingReason.error), /理由/);
const reasonStatus = await tool.execute({ action: 'status' }, { agent: triageReasonAgent });
assert.equal(reasonStatus.tier, 'm', 'a rejected lowering leaves the tier alone');

const doctor = await tool.execute({ action: 'doctor' }, exec);
assert.equal(doctor.ok, true, 'environment is complete in the scratch project');
assert.equal(doctor.checks.length, 5);

const assessed = await tool.execute({ action: 'assess', files: ['src/a.ts', 'lib/b.ts'] }, exec);
assert.equal(assessed.tier, 'l', 'cross-module assessment escalates');
assert.equal(assessed.assessed.files, 2, 'assessment carries the file count');
assert.equal(assessed.assessed.modules, 2, 'assessment carries the module count');
assert.equal(assessed.tierSource, 'assessment', 'assess records the tier source');
assert.equal(assessed.locked, true, 'assess locks the tier');
const lockedLower = await tool.execute({ action: 'tier', tier: 's', reason: '想降' }, exec);
assert.equal(lockedLower.ok, false, 'mechanical evidence blocks lowering');
const afterLocked = await tool.execute({ action: 'status' }, exec);
assert.equal(afterLocked.tier, 'l', 'the locked tier is unchanged');
assertNoUndefined(assessed);
assert.doesNotMatch(
  tool.output.render({ action: 'assess' }, assessed)[0].text,
  /undefined/,
  'assess text must not leak undefined',
);

const validated = await tool.execute({ action: 'validate', name: 'add-multiply' }, exec);
assertNoUndefined(validated);
assert.doesNotMatch(
  tool.output.render({ action: 'validate' }, validated)[0].text,
  /undefined/,
  'validate text must not leak undefined',
);

const tasksResult = await tool.execute({ action: 'tasks' }, exec);
assertNoUndefined(tasksResult);
assert.match(tool.output.render({ action: 'tasks' }, tasksResult)[0].text, /change add-multiply/);
assert.doesNotMatch(
  tool.output.render({ action: 'tasks' }, tasksResult)[0].text,
  /undefined/,
  'tasks text must not print undefined change fields',
);

const sectionList = await tool.execute({ action: 'section', sub: 'list' }, exec);
assertNoUndefined(sectionList);
assert.doesNotMatch(
  tool.output.render({ action: 'section', sub: 'list' }, sectionList)[0].text,
  /undefined/,
  'section text must not print undefined change fields',
);

const evidence = await tool.execute(
  { action: 'evidence', evidenceKind: 'test', command: 'node --test', ok: false },
  exec,
);
assert.equal(evidence.evidence.red, 1, 'red evidence recorded');

const manual = await tool.execute(
  { action: 'evidence', evidenceKind: 'manual', command: 'checked by eye', ok: true },
  exec,
);
assert.equal(manual.evidence.manual, 1, 'manual evidence recorded');

const pass = await tool.execute({ action: 'pass', kind: 'quick', reason: '只是补用例' }, exec);
assert.ok(pass.passes.quick, 'pass recorded');

// pending 审查：status 显示缺口、快照保留、archive 被拒；record 后清除。
const reviewsFile = join(ROOT, '.sdd', 'reviews.json');
mkdirSync(join(ROOT, '.sdd'), { recursive: true });
writeFileSync(
  reviewsFile,
  JSON.stringify({
    version: 1,
    entries: [],
    pending: { change: 'add-multiply', at: new Date().toISOString() },
  }),
  'utf8',
);
const pendingStatus = await tool.execute({ action: 'status' }, exec);
assert.ok(pendingStatus.missing.includes('review-record'), 'pending review appears as a gap');
assert.match(
  tool.output.render({ action: 'status' }, pendingStatus)[0].text,
  /审查/,
  'status text says the review is pending',
);
const pendingSnapshot = readSnapshot(ROOT, agent.id);
assert.ok(
  pendingSnapshot.missing.includes('review-record'),
  'snapshot keeps the pending review gap',
);
const pendingArchive = await tool.execute({ action: 'archive', name: 'add-multiply' }, exec);
assert.equal(pendingArchive.ok, false, 'pending review blocks archive');
assert.match(String(pendingArchive.error), /审查|结论/, 'archive error names the pending review');
writeFileSync(reviewsFile, JSON.stringify({ version: 1, entries: [] }), 'utf8');
const clearedStatus = await tool.execute({ action: 'status' }, exec);
assert.ok(
  !clearedStatus.missing.includes('review-record'),
  'recorded review clears the pending gap',
);

console.log('tool: status/doctor/assess/validate/tasks/section/evidence/pass OK');
