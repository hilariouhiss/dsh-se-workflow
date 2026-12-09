/** Functional test of the sdd tool against a scratch project. */
import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createSddTool } from '../lib/tool.js';
import { beginTurn, stateOf } from '../lib/state.js';
import { readSnapshot } from '../lib/state-file.js';
import { makeScratch } from './fixture.mjs';

const externalRoot = process.argv[2];
const ROOT = externalRoot ?? (await makeScratch('se-tool-'));
if (!externalRoot) process.on('exit', () => rmSync(ROOT, { recursive: true, force: true }));

const ctx = { tools: { getAll: () => [{ name: 'mcp__codegraph__explore' }, { name: 'sdd' }] } };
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

const doctor = await tool.execute({ action: 'doctor' }, exec);
assert.equal(doctor.ok, true, 'environment is complete in the scratch project');
assert.equal(doctor.checks.length, 5);

const assessed = await tool.execute({ action: 'assess', files: ['src/a.ts', 'lib/b.ts'] }, exec);
assert.equal(assessed.tier, 'l', 'cross-module assessment escalates');
assert.equal(assessed.assessed.files, 2, 'assessment carries the file count');
assert.equal(assessed.assessed.modules, 2, 'assessment carries the module count');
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

console.log('tool: status/doctor/assess/validate/tasks/section/evidence/pass OK');
