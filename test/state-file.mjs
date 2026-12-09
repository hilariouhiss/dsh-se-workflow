/** 状态快照：组装、review 判定、原子写入与 revision 稳定性。 */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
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
  assert.equal(snapshot.autoOpenReview, true, '默认自动打开写入快照');
  assert.equal(snapshot.review.kind, 'spec-section');
  assert.ok(snapshot.review.path.startsWith('openspec/'));

  const written = await writeSnapshot(root, snapshot);
  assert.equal(written.ok, true);
  assert.ok(existsSync(join(root, '.sdd', 'state.json')));
  const read = readSnapshot(root);
  assert.equal(read.revision, 1);
  assert.equal(read.review.section, '1');

  const secondWrite = await writeSnapshot(root, read);
  assert.equal(secondWrite.ok, true, '重复写入可覆盖');
  assert.deepEqual(
    readdirSync(join(root, '.sdd')).filter((name) => name.endsWith('.tmp')),
    [],
    '不残留临时文件',
  );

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

// 4) tasks 只在被写过之后提醒一次；done > 0 不再提醒。
{
  const root = project();
  const spec = join(root, 'openspec', 'changes', 'x', 'specs', 'cap', 'spec.md');
  writeFileSync(spec, '<!-- sdd:section id=1 status=confirmed -->\n## ADDED Requirements\n', 'utf8');
  const tasks = join(root, 'openspec', 'changes', 'x', 'tasks.md');
  writeFileSync(tasks, '### T1 · 任务\n\n- [ ] T1 任务\n- 文件: a.js\n', 'utf8');
  const first = buildSnapshot({ root, status, autonomy: 'standard', now: new Date() });
  assert.equal(first.review.kind, 'tasks', '首次快照提醒 tasks');
  assert.equal((await writeSnapshot(root, first)).ok, true);

  await new Promise((resolve) => setTimeout(resolve, 25));
  const second = buildSnapshot({
    root,
    status,
    autonomy: 'standard',
    now: new Date(Date.now() + 1000),
    previous: readSnapshot(root),
  });
  assert.equal(second.review, null, 'tasks 没再改就不重复提醒');

  await new Promise((resolve) => setTimeout(resolve, 25));
  writeFileSync(tasks, `${readFileSync(tasks, 'utf8')}\n`, 'utf8');
  const third = buildSnapshot({
    root,
    status,
    autonomy: 'standard',
    now: new Date(Date.now() + 2000),
    previous: readSnapshot(root),
  });
  assert.equal(third.review.kind, 'tasks', 'tasks 被改后再次提醒');

  writeFileSync(tasks, '### T1 · 任务\n\n- [x] T1 任务\n- 文件: a.js\n', 'utf8');
  const done = buildSnapshot({
    root,
    status,
    autonomy: 'standard',
    now: new Date(Date.now() + 3000),
    previous: readSnapshot(root),
  });
  assert.equal(done.review, null, 'done > 0 不再提醒 tasks');
  rmSync(root, { recursive: true, force: true });
}

// 4d) updatedAt 早于 tasks mtime 时，同一份 tasks 不重复提醒（Windows 时间戳抖动）。
{
  const root = project();
  const spec = join(root, 'openspec', 'changes', 'x', 'specs', 'cap', 'spec.md');
  writeFileSync(spec, '<!-- sdd:section id=1 status=confirmed -->\n## ADDED Requirements\n', 'utf8');
  const tasks = join(root, 'openspec', 'changes', 'x', 'tasks.md');
  writeFileSync(tasks, '### T1 · 任务\n\n- [ ] T1 任务\n- 文件: a.js\n', 'utf8');
  const mtime = statSync(tasks).mtimeMs;
  const first = buildSnapshot({
    root,
    status,
    autonomy: 'standard',
    now: new Date(mtime - 1000),
  });
  assert.equal(first.review.kind, 'tasks', '首次快照提醒 tasks');
  assert.equal((await writeSnapshot(root, first)).ok, true);
  const second = buildSnapshot({
    root,
    status,
    autonomy: 'standard',
    now: new Date(),
    previous: readSnapshot(root),
  });
  assert.equal(
    second.review,
    null,
    'updatedAt 早于 tasks mtime 时，同一份 tasks 不重复提醒',
  );
  rmSync(root, { recursive: true, force: true });
}

// 4b) 三种来源同时存在时 spec 段优先。
{
  const root = project();
  const tasks = join(root, 'openspec', 'changes', 'x', 'tasks.md');
  writeFileSync(tasks, '### T1 · 任务\n\n- [ ] T1 任务\n- 文件: a.js\n', 'utf8');
  addDeviation(root, { taskId: 'T1', affects: ['interface'], note: '契约变更' });
  assert.equal(deriveReview(root).kind, 'spec-section');
  rmSync(root, { recursive: true, force: true });
}

// 4c) 损坏的快照按不存在处理。
{
  const root = project();
  mkdirSync(join(root, '.sdd'), { recursive: true });
  writeFileSync(join(root, '.sdd', 'state.json'), '{not json', 'utf8');
  assert.equal(readSnapshot(root), null);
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

// 7) se 工具每次动作写快照；写盘失败时结果仍成功并带 snapshotError。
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
  assert.equal(result.autonomyLabel, '标准');
  assert.match(result.stops, /spec 全部写完/, 'status 带停点');
  const text = tool.output.render({ action: 'status' }, result)[0].text;
  assert.match(text, /自主挡位：标准/, '文本带挡位');
  assert.match(text, /下一步：/, '文本带下一步');
  const snapshot = readSnapshot(root, 'snapshot-agent');
  assert.ok(snapshot, '工具写入快照');
  assert.equal(snapshot.tier, state.tier);
  assert.equal(snapshot.autoOpenReview, true);
  assert.equal(snapshot.review.kind, 'spec-section');
  const manual = buildSnapshot({
    root,
    status,
    autonomy: 'standard',
    autoOpenReview: false,
    now: new Date(),
  });
  assert.equal(manual.autoOpenReview, false, '关闭自动打开写入快照');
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

{
  const root = mkdtempSync(join(tmpdir(), 'sdd-state-session-'));
  const snapshot = buildSnapshot({ root, status, autonomy: 'standard', now, sessionId: 's1' });
  const written = await writeSnapshot(root, snapshot, 's1');
  assert.equal(written.ok, true);
  assert.ok(existsSync(join(root, '.sdd', 'sessions', 's1.json')), 'session snapshot path');
  const read = readSnapshot(root, 's1');
  assert.equal(read.sessionId, 's1');
  assert.equal(read.revision, 1);
  rmSync(root, { recursive: true, force: true });
}


// 8) 同一 change、本回合无证据时，快照沿用上一份 evidence/missing（面板不闪回 0）。
{
  const root = project();
  const specPath = join(root, 'openspec', 'changes', 'x', 'specs', 'cap', 'spec.md');
  writeFileSync(specPath, '<!-- sdd:section id=1 status=confirmed -->\n## ADDED Requirements\n', 'utf8');
  const first = buildSnapshot({
    root,
    status: { ...status, stage: 'green', evidence: { red: 2, green: 3, manual: 0 }, missing: [] },
    autonomy: 'standard',
    now,
  });
  assert.deepEqual(first.evidence, { red: 2, green: 3, manual: 0 });
  const carried = buildSnapshot({
    root,
    status: { ...status, stage: 'red', evidence: { red: 0, green: 0, manual: 0 }, missing: ['red-test'] },
    autonomy: 'standard',
    now,
    previous: first,
  });
  assert.deepEqual(carried.evidence, { red: 2, green: 3, manual: 0 }, '同一 change 沿用 evidence');
  assert.deepEqual(carried.missing, [], '同一 change 沿用缺口判定');

  const pending = buildSnapshot({
    root,
    status: { ...status, evidence: { red: 0, green: 0, manual: 0 }, missing: ['review-record'] },
    autonomy: 'standard',
    now,
    previous: carried,
  });
  assert.ok(pending.missing.includes('review-record'), '审查中缺口不被证据沿用覆盖');
  const reviewed = buildSnapshot({
    root,
    status: { ...status, evidence: { red: 0, green: 0, manual: 0 }, missing: [] },
    autonomy: 'standard',
    now,
    previous: pending,
  });
  assert.deepEqual(reviewed.missing, [], '审查结束后不沿用旧 review-record');

  const other = join(root, 'openspec', 'changes', 'y');
  mkdirSync(join(other, 'specs', 'cap'), { recursive: true });
  writeFileSync(join(other, 'tasks.md'), '### T1 · y\n', 'utf8');
  const switched = buildSnapshot({
    root,
    status: { ...status, evidence: { red: 0, green: 0, manual: 0 }, missing: ['red-test'] },
    autonomy: 'standard',
    now,
    previous: carried,
  });
  assert.deepEqual(switched.evidence, { red: 0, green: 0, manual: 0 }, '切换 change 不沿用');

  const fresh = buildSnapshot({
    root,
    status: { ...status, evidence: { red: 1, green: 0, manual: 0 }, missing: ['green-test'] },
    autonomy: 'standard',
    now,
    previous: switched,
  });
  assert.deepEqual(fresh.evidence, { red: 1, green: 0, manual: 0 }, '新证据优先');
  rmSync(root, { recursive: true, force: true });
}
console.log('state-file tests passed');
