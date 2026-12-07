/** 状态快照：组装、review 判定、原子写入与 revision 稳定性。 */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import { addDeviation } from '../lib/deviations.js';
import { buildSnapshot, deriveReview, readSnapshot, writeSnapshot } from '../lib/state-file.js';
import { beginTurn } from '../lib/state.js';
import { createSddTool } from '../lib/tool.js';
import { resolveConfig } from '../index.js';

const status = {
  tier: 'm',
  tierName: 'M',
  stage: 'red',
  evidence: { red: 1, green: 0, manual: 0 },
  gates: { needSpec: true, needRedTest: false, needValidate: true },
  missing: ['green-test'],
  next: '写实现',
  sourceFiles: 1,
  sourceLines: 10,
};

function project() {
  const root = mkdtempSync(join(tmpdir(), 'sdd-state-'));
  const spec = join(root, 'openspec', 'changes', 'x', 'specs', 'cap', 'spec.md');
  mkdirSync(join(spec, '..'), { recursive: true });
  writeFileSync(spec, '<!-- sdd:section id=1 status=draft -->\n## ADDED Requirements\n', 'utf8');
  return root;
}

const now = new Date('2026-12-07T10:00:00.000Z');

// 1) draft 段产生 spec review。
{
  const root = project();
  const review = deriveReview(root);
  assert.equal(review.kind, 'spec-section');
  assert.match(review.path, /spec\.md$/);
  assert.equal(review.section, '1');

  const snapshot = buildSnapshot({ root, status, autonomy: 'standard', now });
  assert.equal(snapshot.version, 1);
  assert.equal(snapshot.revision, 1, '首次写入 revision 从 1 开始');
  assert.equal(snapshot.tier, 'm');
  assert.equal(snapshot.autonomy, 'standard');
  assert.equal(snapshot.review.kind, 'spec-section');
  assert.ok(snapshot.review.path.startsWith('openspec/'));

  const written = writeSnapshot(root, snapshot);
  assert.equal(written.ok, true);
  assert.ok(existsSync(join(root, '.sdd', 'state.json')));
  const read = readSnapshot(root);
  assert.equal(read.revision, 1);
  assert.equal(read.review.section, '1');

  // 2) 内容不变时 revision 不变（避免轮询重复打开同一文档）。
  const again = buildSnapshot({
    root,
    status,
    autonomy: 'standard',
    now: new Date('2026-12-07T10:00:05.000Z'),
    previous: read,
  });
  assert.equal(again.revision, 1, '内容未变时 revision 不递增');

  // 3) 内容变化时 revision 递增。
  const changed = buildSnapshot({
    root,
    status: { ...status, evidence: { red: 1, green: 1, manual: 0 }, missing: [] },
    autonomy: 'standard',
    now,
    previous: again,
  });
  assert.equal(changed.revision, 2, '内容变化时 revision 递增');
  rmSync(root, { recursive: true, force: true });
}

// 4) 无 draft 且有 tasks 时 review 指向 tasks.md。
{
  const root = project();
  const spec = join(root, 'openspec', 'changes', 'x', 'specs', 'cap', 'spec.md');
  writeFileSync(spec, '<!-- sdd:section id=1 status=confirmed -->\n## ADDED Requirements\n', 'utf8');
  const tasks = join(root, 'openspec', 'changes', 'x', 'tasks.md');
  writeFileSync(tasks, '### T1 · 任务\n\n- [ ] T1 任务\n- 文件: a.js\n', 'utf8');
  const review = deriveReview(root);
  assert.equal(review.kind, 'tasks');
  assert.equal(review.path, 'openspec/changes/x/tasks.md');
  rmSync(root, { recursive: true, force: true });
}

// 5) material 偏差在无 draft/tasks 时成为 review。
{
  const root = project();
  const spec = join(root, 'openspec', 'changes', 'x', 'specs', 'cap', 'spec.md');
  writeFileSync(spec, '<!-- sdd:section id=1 status=confirmed -->\n## ADDED Requirements\n', 'utf8');
  addDeviation(root, { taskId: 'T1', affects: ['interface'], note: '契约字段变更' });
  const review = deriveReview(root);
  assert.equal(review.kind, 'deviation');
  assert.equal(review.path, '.sdd/deviations.md');
  rmSync(root, { recursive: true, force: true });
}

// 6) 无待审项时 review 为 null。
{
  const root = project();
  const spec = join(root, 'openspec', 'changes', 'x', 'specs', 'cap', 'spec.md');
  writeFileSync(spec, '<!-- sdd:section id=1 status=confirmed -->\n## ADDED Requirements\n', 'utf8');
  assert.equal(deriveReview(root), null);
  rmSync(root, { recursive: true, force: true });
}

// 7) sdd 工具每次动作写快照；写盘失败时结果仍成功并带 snapshotError。
{
  const root = project();
  const agent = { id: 'snapshot-agent' };
  const state = beginTurn(agent, 1, '给列表加筛选');
  const tool = createSddTool({
    ctx: { tools: { definitions: () => [] } },
    config: resolveConfig({}),
    rootOf: async () => root,
    stateOf: () => state,
  });
  const result = await tool.execute({ action: 'status' }, { agent });
  assert.equal(result.ok, true);
  assert.equal(result.autonomy, 'standard', 'status 带挡位');
  const snapshot = readSnapshot(root);
  assert.ok(snapshot, '工具写入快照');
  assert.equal(snapshot.tier, state.tier);
  assert.equal(snapshot.review.kind, 'spec-section');
  rmSync(root, { recursive: true, force: true });
}

{
  const root = mkdtempSync(join(tmpdir(), 'sdd-state-blocked-'));
  writeFileSync(join(root, '.sdd'), 'not a directory', 'utf8');
  const agent = { id: 'snapshot-blocked' };
  const state = beginTurn(agent, 1, '改个 typo');
  const tool = createSddTool({
    ctx: { tools: { definitions: () => [] } },
    config: resolveConfig({}),
    rootOf: async () => root,
    stateOf: () => state,
  });
  const result = await tool.execute({ action: 'status' }, { agent });
  assert.equal(result.ok, true, '写盘失败不影响工具结果');
  assert.ok(result.snapshotError, '结果带 snapshotError');
  rmSync(root, { recursive: true, force: true });
}

console.log('state-file tests passed');
