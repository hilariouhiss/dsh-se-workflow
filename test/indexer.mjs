/** Automatic codegraph index: one build per project, wired through the tool. */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ensureCodegraphIndex } from '../lib/doctor.js';
import { beginTurn, stateOf } from '../lib/state.js';
import { createSddTool } from '../lib/tool.js';
import { resolveConfig } from '../index.js';

const roots = [];
const scratch = (prefix) => {
  const root = mkdtempSync(join(tmpdir(), prefix));
  roots.push(root);
  return root;
};

try {
  // The first call builds; the second sees .codegraph and skips the CLI.
  const root = scratch('se-index-');
  const calls = [];
  const build = async (name, args, cwd, timeout) => {
    calls.push({ name, args, cwd, timeout });
    mkdirSync(join(cwd, '.codegraph'), { recursive: true });
    return { ok: true, code: 0, stdout: '', stderr: '' };
  };
  const first = await ensureCodegraphIndex(root, { run: build });
  assert.equal(first.ok, true);
  assert.equal(first.created, true, 'a missing index is built');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'codegraph');
  assert.deepEqual(calls[0].args, ['init']);
  const second = await ensureCodegraphIndex(root, { run: build });
  assert.equal(second.created, false, 'an existing index is reused');
  assert.equal(calls.length, 1, 'the CLI runs once');

  // Two callers in flight share one build.
  const shared = scratch('se-index-shared-');
  let builds = 0;
  const slow = async (name, args, cwd) => {
    builds += 1;
    await new Promise((resolve) => setTimeout(resolve, 20));
    mkdirSync(join(cwd, '.codegraph'), { recursive: true });
    return { ok: true, code: 0, stdout: '', stderr: '' };
  };
  const [left, right] = await Promise.all([
    ensureCodegraphIndex(shared, { run: slow }),
    ensureCodegraphIndex(shared, { run: slow }),
  ]);
  assert.equal(builds, 1, 'concurrent callers share the build');
  assert.equal(left.created, true);
  assert.equal(right.created, true);

  // A failed build is reported, not thrown.
  const failed = await ensureCodegraphIndex(scratch('se-index-fail-'), {
    run: async () => ({ ok: false, code: 1, stdout: '', stderr: 'boom' }),
  });
  assert.equal(failed.ok, false);
  assert.equal(failed.created, true);
  assert.match(failed.error, /boom/);

  // The tool calls the injected builder only for graph-dependent actions.
  const project = scratch('se-index-tool-');
  const seen = [];
  const tool = createSddTool({
    ctx: { tools: { getAll: () => [] } },
    config: resolveConfig({}),
    rootOf: async () => project,
    stateOf,
    ensureIndex: async (where) => {
      seen.push(where);
      return { ok: true, created: true };
    },
  });
  const agent = { id: 'indexer-tool' };
  beginTurn(agent, 1, '给列表加筛选');
  const status = await tool.execute({ action: 'status' }, { agent });
  assert.deepEqual(seen, [project], 'status builds the index');
  assert.equal(status.codegraphIndex.created, true);
  assert.match(tool.output.render({ action: 'status' }, status)[0].text, /自动建立/);

  const assessed = await tool.execute({ action: 'assess', files: ['src/a.ts'] }, { agent });
  assert.equal(seen.length, 2, 'assess also builds the index');
  assert.equal(assessed.codegraphIndex.created, true);

  const knowledge = await tool.execute({ action: 'knowledge', sub: 'list' }, { agent });
  assert.equal(seen.length, 2, 'knowledge does not build the index');
  assert.equal(knowledge.codegraphIndex, undefined);

  const failingTool = createSddTool({
    ctx: { tools: { getAll: () => [] } },
    config: resolveConfig({}),
    rootOf: async () => project,
    stateOf,
    ensureIndex: async () => ({ ok: false, created: true, error: 'boom' }),
  });
  const failAgent = { id: 'indexer-fail' };
  beginTurn(failAgent, 1, '给列表加筛选');
  const failedStatus = await failingTool.execute({ action: 'status' }, { agent: failAgent });
  assert.equal(failedStatus.codegraphIndex.ok, false);
  assert.match(failingTool.output.render({ action: 'status' }, failedStatus)[0].text, /失败/);
} finally {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
}

console.log('indexer: assertions passed');
