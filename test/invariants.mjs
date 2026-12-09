/**
 * Workflow invariants from the review:
 * - the tier only rises; a write must not undo an assessment or a manual override
 * - the current change is chosen consistently (tasks.md mtime, not file size)
 * - assess rejects paths outside the project and records declared symbols
 * - the escalator switches actually switch escalation off
 */

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { changeSummary } from '../lib/openspec-state.js';
import { changeDocuments } from '../lib/provenance.js';
import { beginTurn, noteAssessment, noteEvidence, noteFile, overrideTier, stateOf } from '../lib/state.js';
import { locateTasks } from '../lib/tasks.js';
import { createSddTool } from '../lib/tool.js';
import { resolveConfig } from '../index.js';

const failures = [];

async function test(name, fn) {
  try {
    await fn();
    console.log(`ok ${name}`);
  } catch (error) {
    failures.push({ name, error });
    console.error(`not ok ${name}: ${error.message}`);
  }
}

const tiers = { mediumFiles: 2, mediumLines: 30, largeFiles: 6, largeLines: 300 };

await test('a write does not undo an assessment escalation', () => {
  const state = beginTurn({ id: 'inv-assess' }, 1, '给列表加个筛选');
  noteAssessment(state, { files: ['src/api/x.ts'], publicApi: true }, { crossModule: true });
  assert.equal(state.tier, 'l');
  noteFile(state, 'src/a.js', 3);
  assert.equal(state.tier, 'l', 'assessment escalation survived the write');
});

await test('a write does not undo a manual override', () => {
  const state = beginTurn({ id: 'inv-override' }, 1, '改个 typo');
  overrideTier(state, 'l', '用户要求');
  noteFile(state, 'src/a.js', 3);
  assert.equal(state.tier, 'l', 'manual override survived the write');
});

await test('escalators can be switched off', () => {
  const state = beginTurn({ id: 'inv-escalator' }, 1, '改个 typo');
  noteFile(state, 'package.json', 2, {
    ...tiers,
    escalators: { newDependency: false, schemaChange: true, publicApi: true },
  });
  assert.equal(state.tier, 's', 'a disabled newDependency escalator stays off');
  noteFile(state, 'package.json', 2, {
    ...tiers,
    escalators: { newDependency: true, schemaChange: true, publicApi: true },
  });
  assert.equal(state.tier, 'l', 'the enabled escalator still promotes');
});

await test('only dependency manifests escalate as newDependency', () => {
  const state = beginTurn({ id: 'inv-dep-manifest' }, 1, '改个 typo');
  const options = {
    ...tiers,
    escalators: { publicApi: true, schemaChange: true, newDependency: true, crossModule: true },
  };
  noteFile(state, '.github/workflows/ci.yml', 1, options);
  assert.equal(state.tier, 's', 'CI YAML is not a dependency change');
  noteFile(state, 'tsconfig.json', 1, options);
  assert.equal(state.tier, 's', 'tsconfig is not a dependency change');
  noteFile(state, 'package.json', 1, options);
  assert.equal(state.tier, 'l', 'package.json is a dependency change');

  const lock = beginTurn({ id: 'inv-dep-lock' }, 1, '改个 typo');
  noteFile(lock, 'yarn.lock', 1, options);
  assert.equal(lock.tier, 'l', 'a dependency lock is a dependency change');
});

await test('the current change is the newest by tasks.md mtime', () => {
  const root = mkdtempSync(join(tmpdir(), 'inv-change-'));
  try {
    const oldSmall = join(root, 'openspec', 'changes', 'old-small');
    const newBig = join(root, 'openspec', 'changes', 'new-big');
    mkdirSync(oldSmall, { recursive: true });
    mkdirSync(newBig, { recursive: true });
    const now = Date.now();
    const task = (id) =>
      `### ${id} · x\n- 文件: a.js\n- 动作: do\n- 完成标准: \`node t.mjs\`\n- 依赖: 无\n- 预期挡位: M\n- 回滚: 无\n`;
    writeFileSync(join(oldSmall, 'tasks.md'), task('T1'), 'utf8');
    writeFileSync(join(oldSmall, 'proposal.md'), '# old\n', 'utf8');
    writeFileSync(join(newBig, 'tasks.md'), task('T1') + task('T2') + task('T3') + task('T4'), 'utf8');
    writeFileSync(join(newBig, 'proposal.md'), '# new\n', 'utf8');
    utimesSync(join(oldSmall, 'tasks.md'), new Date(now - 120_000), new Date(now - 120_000));
    utimesSync(join(newBig, 'tasks.md'), new Date(now), new Date(now));
    // Directory mtimes point the other way so the old dir-mtime resolver is caught.
    utimesSync(oldSmall, new Date(now), new Date(now));
    utimesSync(newBig, new Date(now - 120_000), new Date(now - 120_000));

    assert.equal(changeSummary(root)?.name, 'new-big');
    assert.equal(locateTasks(root, undefined).change, 'new-big');
    assert.equal(changeDocuments(root, undefined).change, 'new-big');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

await test('assess validates paths and records symbols and bucket flags', async () => {
  const root = mkdtempSync(join(tmpdir(), 'inv-assess-tool-'));
  try {
    const tool = createSddTool({
      ctx: { tools: { getAll: () => [] } },
      config: resolveConfig({}),
      rootOf: async () => root,
      stateOf,
    });
    const agent = { id: 'inv-assess-tool' };
    beginTurn(agent, 1, '给列表加个筛选');

    const outside = await tool.execute({ action: 'assess', files: ['../outside/a.ts'] }, { agent });
    assert.equal(outside.ok, false, 'a path outside the project is rejected');

    const good = await tool.execute(
      { action: 'assess', files: ['src/api/x.ts'], symbols: ['startServer'] },
      { agent },
    );
    assert.equal(good.ok, true);
    assert.equal(good.assessed.symbols, 1, 'declared symbols are recorded');
    assert.equal(good.assessed.publicApi, true, 'an api/ path is public contract');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

await test('assess honors disabled escalator switches', () => {
  const state = beginTurn({ id: 'inv-assess-switch' }, 1, '改个 typo');
  noteAssessment(
    state,
    { files: ['src/api/x.ts'], publicApi: true },
    { crossModule: true, publicApi: false, schemaChange: false },
  );
  assert.equal(state.tier, 's', 'disabled publicApi does not promote');
  assert.equal(state.assessed.publicApi, true, 'the fact is still recorded');
  noteAssessment(
    state,
    { files: ['db/migrations/001.sql'] },
    { crossModule: true, publicApi: false, schemaChange: false },
  );
  assert.equal(state.tier, 's', 'disabled schemaChange does not promote');
  noteAssessment(
    state,
    { files: ['src/api/x.ts'] },
    { crossModule: true, publicApi: true, schemaChange: true },
  );
  assert.equal(state.tier, 'l', 'the enabled escalator still promotes');
});

await test('root-level files are one module, not a cross-module change', () => {
  const state = beginTurn({ id: 'inv-root-module' }, 1, '改个 typo');
  noteAssessment(
    state,
    { files: ['index.js', 'client.js'] },
    { crossModule: true, publicApi: true, schemaChange: true },
  );
  assert.equal(state.tier, 's', 'two root files are one module');

  const cross = beginTurn({ id: 'inv-cross-module' }, 1, '改个 typo');
  noteAssessment(
    cross,
    { files: ['src/a.ts', 'lib/b.ts'] },
    { crossModule: true, publicApi: true, schemaChange: true },
  );
  assert.equal(cross.tier, 'l', 'different top-level directories still promote');
});

await test('a continuation keeps evidence while a new requirement resets it', () => {
  const agent = { id: 'inv-turn' };
  const first = beginTurn(agent, 1, '给列表加个筛选');
  noteAssessment(first, { files: ['src/api/x.ts'], publicApi: true }, { crossModule: true });
  noteEvidence(first, { kind: 'test', command: 'node --test', ok: false });

  const continued = beginTurn(agent, 2, '继续');
  assert.equal(continued.red, 1, 'continuation keeps red evidence');
  assert.equal(continued.tier, 'l', 'continuation keeps the tier');
  assert.ok(continued.assessed, 'continuation keeps the assessment');

  const fresh = beginTurn(agent, 3, '给列表加个筛选');
  assert.equal(fresh.red, 0, 'a new requirement resets evidence');
  assert.equal(fresh.assessed, null);
  assert.equal(fresh.tier, 'm');
});

await test('a new requirement starting with an acknowledgement resets evidence', () => {
  const agent = { id: 'inv-cont-new' };
  const first = beginTurn(agent, 1, '给列表加个筛选');
  noteEvidence(first, { kind: 'test', command: 'node --test', ok: false });
  const next = beginTurn(agent, 2, '好的，顺便把登录也加上');
  assert.equal(next.red, 0, 'a new requirement does not inherit the old red test');
  assert.equal(next.assessed, null);
});

await test('a quick pass clears the reported gaps', async () => {
  const root = mkdtempSync(join(tmpdir(), 'inv-pass-'));
  try {
    const tool = createSddTool({
      ctx: { tools: { getAll: () => [] } },
      config: resolveConfig({}),
      rootOf: async () => root,
      stateOf,
    });
    const agent = { id: 'inv-pass' };
    beginTurn(agent, 1, '给列表加个筛选');
    const passed = await tool.execute({ action: 'pass', kind: 'quick', reason: 'small' }, { agent });
    assert.ok(passed.passes.quick);
    const status = await tool.execute({ action: 'status' }, { agent });
    assert.deepEqual(status.missing, [], 'a pass clears the reported gaps');
    assert.equal(status.gates.needRedTest, false);
    assert.equal(status.waived, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

if (failures.length > 0) {
  console.error(`invariants: ${failures.length} failing`);
  process.exitCode = 1;
} else {
  console.log('invariants: all assertions passed');
}
