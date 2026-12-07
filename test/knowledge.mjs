/** B3/T10: knowledge add/list/search only exposes summaries and paths. */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createSddTool } from '../lib/tool.js';
import { beginTurn, stateOf } from '../lib/state.js';

const root = mkdtempSync(join(process.argv[2] ?? process.cwd(), 'se-knowledge-'));
try {
  const tool = createSddTool({
    ctx: { tools: { definitions: () => [] } },
    config: { tiers: {}, escalators: {} },
    rootOf: async () => root,
    stateOf,
  });
  const agent = { id: 'knowledge-test', session: { header: { cwd: root } } };
  beginTurn(agent, 1, '加个知识库');

  const empty = await tool.execute({ action: 'knowledge', sub: 'search', query: '门禁' }, { agent });
  assert.equal(empty.ok, true, 'search without entries is not an error');
  assert.deepEqual(empty.matches, [], 'no match returns an empty array');

  const added = await tool.execute(
    {
      action: 'knowledge',
      sub: 'add',
      title: '门禁告警',
      triggers: ['门禁', 'path:lib/gate.js'],
      text: '症状：写实现没有红测。\n根因：先写实现后补测试。\n唯一正文标记：别把这段塞进检索结果。',
    },
    { agent },
  );
  assert.equal(added.ok, true, 'add succeeds');
  assert.match(added.file, /\.sdd\/knowledge\/.*\.md$/, 'add writes one markdown file');

  const listed = await tool.execute({ action: 'knowledge', sub: 'list' }, { agent });
  assert.equal(listed.ok, true);
  assert.equal(listed.items.length, 1, 'list sees the new entry');
  assert.deepEqual(listed.items[0].triggers, ['门禁', 'path:lib/gate.js']);
  assert.equal(listed.items[0].body, undefined, 'list never returns the body');

  const hit = await tool.execute({ action: 'knowledge', sub: 'search', query: '门禁' }, { agent });
  assert.equal(hit.matches.length, 1, 'keyword trigger matches');
  assert.equal(hit.matches[0].id, listed.items[0].id);
  assert.match(hit.matches[0].summary, /症状/, 'the summary is the first body line');
  assert.doesNotMatch(JSON.stringify(hit), /唯一正文标记/, 'search never returns the body');

  const byPath = await tool.execute({ action: 'knowledge', sub: 'search', query: '改 lib/gate.js' }, { agent });
  assert.equal(byPath.matches.length, 1, 'path trigger matches a path token in the query');

  const miss = await tool.execute({ action: 'knowledge', sub: 'search', query: 'zzz' }, { agent });
  assert.deepEqual(miss.matches, [], 'an unrelated query returns an empty array');

  const rejected = await tool.execute({ action: 'knowledge', sub: 'add', title: '无触发器', text: '正文' }, { agent });
  assert.equal(rejected.ok, false, 'add without triggers is rejected');
  assert.match(String(rejected.error), /triggers/, 'the error names the missing field');
  const after = await tool.execute({ action: 'knowledge', sub: 'list' }, { agent });
  assert.equal(after.items.length, 1, 'a rejected add writes nothing');

  const unsafe = await tool.execute(
    { action: 'knowledge', sub: 'add', title: '坏 trigger', triggers: ['门禁\n  - 伪造'], text: '正文' },
    { agent },
  );
  assert.equal(unsafe.ok, false, 'a trigger with a newline is rejected');
  assert.match(String(unsafe.error), /triggers|换行|控制/, 'the error says why');
  const afterUnsafe = await tool.execute({ action: 'knowledge', sub: 'list' }, { agent });
  assert.equal(afterUnsafe.items.length, 1, 'a rejected trigger add writes nothing');

  const unknown = await tool.execute({ action: 'knowledge', sub: 'serach' }, { agent });
  assert.equal(unknown.ok, false, 'an unknown sub-action is an error, not list');

  console.log('knowledge: assertions passed');
} finally {
  rmSync(root, { recursive: true, force: true });
}
