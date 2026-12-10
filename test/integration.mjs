/** Integration test: the gate against a stubbed context, including deviations. */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { appendWarning, attachGate } from '../lib/gate.js';
import { beginTurn, noteEvidence, stateOf } from '../lib/state.js';
import { addDeviation, resolveDeviation } from '../lib/deviations.js';
import { readGateEvents } from '../lib/metrics.js';

/** Minimal Cordis-shaped context capturing listeners by event name. */
function stubContext() {
  const listeners = new Map();
  return {
    listeners,
    on(name, handler) {
      listeners.set(name, handler);
      return () => listeners.delete(name);
    },
    logger: { warn() {}, error() {} },
  };
}

const baseConfig = (enforce) => ({
  enforce,
  tiers: { mediumFiles: 2, mediumLines: 30, largeFiles: 6, largeLines: 300 },
  gate: { testCommands: ['node --test'] },
});

const agent = { id: 'gate-integration' };
const allow = async () => ({ kind: 'allow' });
const accept = async () => ({ kind: 'accept' });
const root = mkdtempSync(join(process.argv[2] ?? process.cwd(), 'se-gate-'));

/** Start a turn that has already chosen the se workflow. */
function startFlow(agent, turn, text) {
  beginTurn(agent, turn, text);
  stateOf(agent).engaged = true;
}

try {
  let ctx;

  // --- before the model chooses the workflow, the gate stays out of the way ---
  ctx = stubContext();
  attachGate(ctx, { config: baseConfig('warn'), stateOf, rootOf: async () => root });
  beginTurn(agent, 10, '给用户列表加个筛选');
  assert.equal(stateOf(agent).engaged, false, 'a new requirement starts outside the flow');
  const quietPre = await ctx.listeners.get('tools/pre-execute')(
    { name: 'write', arguments: { file_path: 'src/quiet.js', content: 'a\nb\n' }, agent, callId: 'q1' },
    allow,
  );
  assert.deepEqual(quietPre, { kind: 'allow' });
  const quietPost = await ctx.listeners.get('tools/post-execute')(
    { name: 'write', agent, callId: 'q1' },
    { isError: false, content: [{ type: 'text', text: 'Created file' }] },
    accept,
  );
  assert.deepEqual(quietPost, { kind: 'accept' }, 'no warning before the workflow is chosen');
  assert.equal(readGateEvents(root).length, 0, 'no gate events before the workflow is chosen');

  // --- strict mode also stays out until the workflow is chosen ---
  ctx = stubContext();
  attachGate(ctx, { config: baseConfig('strict'), stateOf, rootOf: async () => root });
  beginTurn(agent, 11, '给用户列表加个筛选');
  const quietStrict = await ctx.listeners.get('tools/pre-execute')(
    { name: 'write', arguments: { file_path: 'src/quiet.js', content: 'a\n' }, agent, callId: 'q2' },
    allow,
  );
  assert.deepEqual(quietStrict, { kind: 'allow' }, 'strict mode stays out until the workflow is chosen');

  stateOf(agent).engaged = true;
  const engagedStrict = await ctx.listeners.get('tools/pre-execute')(
    { name: 'write', arguments: { file_path: 'src/quiet.js', content: 'x\n' }, agent, callId: 'q3' },
    allow,
  );
  assert.equal(engagedStrict.kind, 'deny', 'choosing the workflow restores the strict gate');
  assert.match(engagedStrict.reason, /三条出路/);

  // --- test runs count as evidence only after the workflow is chosen ---
  const quietAgent = { id: 'gate-quiet-evidence' };
  ctx = stubContext();
  attachGate(ctx, { config: baseConfig('warn'), stateOf, rootOf: async () => root });
  beginTurn(quietAgent, 1, '给用户列表加个筛选');
  await ctx.listeners.get('tools/pre-execute')(
    { name: 'write', arguments: { file_path: 'src/quiet.test.js', content: 'test\n' }, agent: quietAgent, callId: 't-write' },
    allow,
  );
  ctx.listeners.get('tools/result')(
    { name: 'bash', arguments: { command: 'node --test' }, agent: quietAgent, callId: 't-run' },
    { isError: false, content: [{ type: 'text', text: '1 test failed' }] },
  );
  assert.equal(stateOf(quietAgent).red, 0, 'a failing run is not red before the workflow is chosen');
  stateOf(quietAgent).engaged = true;
  ctx.listeners.get('tools/result')(
    { name: 'bash', arguments: { command: 'node --test' }, agent: quietAgent, callId: 't-run2' },
    { isError: false, content: [{ type: 'text', text: '1 test failed' }] },
  );
  assert.equal(stateOf(quietAgent).red, 1, 'a failing run counts after the workflow is chosen');

  // --- warn mode: implementation without a red test appends one line ---
  ctx = stubContext();
  attachGate(ctx, { config: baseConfig('warn'), stateOf, rootOf: async () => root });
  startFlow(agent, 1, '给用户列表加个筛选');

  const pre = await ctx.listeners.get('tools/pre-execute')(
    { name: 'write', arguments: { file_path: 'src/list.js', content: 'a\nb\n' }, agent, callId: 'c1' },
    allow,
  );
  assert.deepEqual(pre, { kind: 'allow' }, 'warn mode never blocks');
  const post = await ctx.listeners.get('tools/post-execute')(
    { name: 'write', agent, callId: 'c1' },
    { isError: false, content: [{ type: 'text', text: 'Created file' }], value: {} },
    accept,
  );
  assert.equal(post.content.length, 2, 'warning appended');
  assert.match(post.content[1].text, /red-test/);

  // --- a red test satisfies the evidence gate ---
  noteEvidence(stateOf(agent), { kind: 'test', command: 'node --test', ok: false });
  const pre2 = await ctx.listeners.get('tools/pre-execute')(
    { name: 'write', arguments: { file_path: 'src/list.js', content: 'a\n' }, agent, callId: 'c2' },
    allow,
  );
  assert.deepEqual(pre2, { kind: 'allow' });

  // --- strict mode denies until there is a record ---
  ctx = stubContext();
  attachGate(ctx, { config: baseConfig('strict'), stateOf, rootOf: async () => root });
  startFlow(agent, 2, '给用户列表加个筛选');
  const denied = await ctx.listeners.get('tools/pre-execute')(
    { name: 'write', arguments: { file_path: 'src/other.js', content: 'x\n' }, agent, callId: 'c3' },
    allow,
  );
  assert.equal(denied.kind, 'deny', 'strict mode denies');
  assert.match(denied.reason, /三条出路/);

  // --- tests, docs, config and openspec are never gated ---
  for (const filePath of ['src/list.test.js', 'docs/readme.md', 'package.json', 'openspec/changes/x/tasks.md']) {
    const decision = await ctx.listeners.get('tools/pre-execute')(
      { name: 'write', arguments: { file_path: filePath, content: 'y\n' }, agent, callId: `u-${filePath}` },
      allow,
    );
    assert.deepEqual(decision, { kind: 'allow' }, `${filePath} must not be gated`);
  }

  // --- a version-only manifest edit does not cost an L ---
  const manifest = JSON.stringify(
    { name: 'demo', version: '0.7.0', dependencies: { a: '^1' } },
    null,
    2,
  );
  const fsStub = {
    async resolve(path) {
      return path;
    },
    async readText() {
      return manifest;
    },
  };
  const depCtx = stubContext();
  depCtx.get = (name) => (name === 'fs' ? fsStub : undefined);
  attachGate(depCtx, { config: baseConfig('warn'), stateOf, rootOf: async () => root });
  const depAgent = { id: 'gate-dependency' };
  beginTurn(depAgent, 1, '改个 typo');
  await depCtx.listeners.get('tools/pre-execute')(
    {
      name: 'edit',
      arguments: {
        file_path: 'package.json',
        old_string: '"version": "0.7.0"',
        new_string: '"version": "0.8.0"',
      },
      agent: depAgent,
      callId: 'dep-1',
    },
    allow,
  );
  assert.equal(stateOf(depAgent).tier, 's', 'a version-only manifest edit stays S');
  await depCtx.listeners.get('tools/pre-execute')(
    {
      name: 'edit',
      arguments: {
        file_path: 'package.json',
        old_string: '"a": "^1"',
        new_string: '"a": "^1",\n    "b": "^2"',
      },
      agent: depAgent,
      callId: 'dep-2',
    },
    allow,
  );
  assert.equal(stateOf(depAgent).tier, 'l', 'adding a dependency escalates');

  // --- material deviation blocks implementation, even with a red test ---
  const material = addDeviation(root, { taskId: 'T1', affects: ['interface'], note: '签名变了' });
  ctx = stubContext();
  attachGate(ctx, { config: baseConfig('warn'), stateOf, rootOf: async () => root });
  startFlow(agent, 3, '给用户列表加个筛选');
  noteEvidence(stateOf(agent), { kind: 'test', command: 'node --test', ok: false });
  const blockedByDeviation = await ctx.listeners.get('tools/pre-execute')(
    { name: 'write', arguments: { file_path: 'src/list.js', content: 'z\n' }, agent, callId: 'c4' },
    allow,
  );
  assert.deepEqual(blockedByDeviation, { kind: 'allow' }, 'warn mode still allows');
  const postDeviation = await ctx.listeners.get('tools/post-execute')(
    { name: 'write', agent, callId: 'c4' },
    { isError: false, content: [{ type: 'text', text: 'Created file' }] },
    accept,
  );
  assert.match(postDeviation.content[1].text, /material 偏差/, 'warn surfaces the material deviation');

  ctx = stubContext();
  attachGate(ctx, { config: baseConfig('strict'), stateOf, rootOf: async () => root });
  const strictDeviation = await ctx.listeners.get('tools/pre-execute')(
    { name: 'write', arguments: { file_path: 'src/list.js', content: 'z\n' }, agent, callId: 'c5' },
    allow,
  );
  assert.equal(strictDeviation.kind, 'deny', 'strict blocks on a material deviation');
  assert.match(strictDeviation.reason, /反向同步/);

  // --- a trivial deviation is not a blocker ---
  resolveDeviation(root, material.id);
  addDeviation(root, { taskId: 'T2', affects: ['none'], note: '换行' });
  ctx = stubContext();
  attachGate(ctx, { config: baseConfig('strict'), stateOf, rootOf: async () => root });
  startFlow(agent, 4, '给用户列表加个筛选');
  noteEvidence(stateOf(agent), { kind: 'test', command: 'node --test', ok: false });
  const trivialPass = await ctx.listeners.get('tools/pre-execute')(
    { name: 'write', arguments: { file_path: 'src/list.js', content: 'w\n' }, agent, callId: 'c6' },
    allow,
  );
  assert.deepEqual(trivialPass, { kind: 'allow' }, 'trivial deviations do not block');

  // --- orphaned warnings are cleared by tools/result ---
  ctx = stubContext();
  attachGate(ctx, { config: baseConfig('warn'), stateOf, rootOf: async () => root });
  startFlow(agent, 6, '给用户列表加个筛选');
  await ctx.listeners.get('tools/pre-execute')(
    { name: 'write', arguments: { file_path: 'src/list.js', content: 'a\n' }, agent, callId: 'leak' },
    allow,
  );
  assert.ok(stateOf(agent).warnings.size > 0, 'warning stored for post-execute');
  ctx.listeners.get('tools/result')({ name: 'write', agent, callId: 'leak' }, { isError: false, content: [] });
  assert.equal(stateOf(agent).warnings.size, 0, 'tools/result clears an orphaned warning');

  // --- strict fails closed when the deviation ledger cannot be read ---
  ctx = stubContext();
  attachGate(ctx, {
    config: baseConfig('strict'),
    stateOf,
    rootOf: async () => {
      throw new Error('ledger unavailable');
    },
  });
  startFlow(agent, 7, '给用户列表加个筛选');
  noteEvidence(stateOf(agent), { kind: 'test', command: 'node --test', ok: false });
  const failClosed = await ctx.listeners.get('tools/pre-execute')(
    { name: 'write', arguments: { file_path: 'src/list.js', content: 'x\n' }, agent, callId: 'fail-closed' },
    allow,
  );
  assert.equal(failClosed.kind, 'deny', 'strict denies when the deviation ledger cannot be read');

  // --- passing output that mentions errors is not a red test ---
  ctx = stubContext();
  attachGate(ctx, { config: baseConfig('warn'), stateOf, rootOf: async () => root });
  startFlow(agent, 8, '给用户列表加个筛选');
  ctx.listeners.get('tools/result')(
    { name: 'pwsh', arguments: { command: 'node --test' }, agent, callId: 'heuristic' },
    { isError: false, content: [{ type: 'text', text: '3 tests passed, 0 errors' }] },
  );
  assert.equal(stateOf(agent).red, 0, 'a passing output mentioning errors is not red');
  assert.equal(stateOf(agent).green, 1);

  // --- a failing run counts as red only after this turn wrote a test ---
  const evidenceAgent = { id: 'gate-red-evidence' };
  startFlow(evidenceAgent, 1, '给用户列表加个筛选');
  ctx.listeners.get('tools/result')(
    { name: 'bash', arguments: { command: 'node --test' }, agent: evidenceAgent, callId: 'no-test-write' },
    { isError: false, content: [{ type: 'text', text: '1 test failed' }] },
  );
  assert.equal(stateOf(evidenceAgent).red, 0, 'a failing run without a test write is not red');
  await ctx.listeners.get('tools/pre-execute')(
    {
      name: 'write',
      arguments: { file_path: 'src/list.test.js', content: 'test\n' },
      agent: evidenceAgent,
      callId: 'test-write',
    },
    allow,
  );
  ctx.listeners.get('tools/result')(
    { name: 'bash', arguments: { command: 'node --test' }, agent: evidenceAgent, callId: 'with-test-write' },
    { isError: false, content: [{ type: 'text', text: '1 test failed' }] },
  );
  assert.equal(stateOf(evidenceAgent).red, 1, 'a failing run after writing a test is red');

  // --- appendWarning stays honest about shapes it cannot rewrite ---
  assert.equal(appendWarning({ kind: 'block' }, { content: [] }, 'x').kind, 'block');
  const valueOnly = appendWarning({ kind: 'accept', value: { ok: true } }, undefined, 'x');
  assert.equal(valueOnly.kind, 'accept');
  assert.equal(valueOnly.value.ok, true);

  console.log('gate integration: all assertions passed');
} finally {
  rmSync(root, { recursive: true, force: true });
}
