/** B3/T8: review prepare builds a checklist from confirmed sections only. */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { addDeviation, resolveDeviation } from '../lib/deviations.js';
import { archiveGate } from '../lib/review.js';
import { createSddTool } from '../lib/tool.js';
import { beginTurn, stateOf } from '../lib/state.js';

const root = mkdtempSync(join(process.argv[2] ?? process.cwd(), 'se-review-'));
try {
  const change = join(root, 'openspec', 'changes', 'demo');
  mkdirSync(join(change, 'specs', 'demo'), { recursive: true });
  const spec = join(change, 'specs', 'demo', 'spec.md');
  writeFileSync(
    spec,
    [
      '# Spec Delta',
      '<!-- sdd:section id=1 status=confirmed -->',
      '### Requirement: 甲',
      '要求甲。',
      '#### Scenario: 甲一',
      '- **WHEN** x',
      '- **THEN** y',
      '#### Scenario: 甲二',
      '- **WHEN** x',
      '- **THEN** y',
      '<!-- sdd:section id=2 status=confirmed -->',
      '### Requirement: 乙',
      '要求乙。',
      '<!-- sdd:section id=3 status=draft -->',
      '### Requirement: 丙',
      '要求丙。',
      '#### Scenario: 丙一',
      '- **WHEN** x',
      '- **THEN** y',
    ].join('\n'),
    'utf8',
  );

  const tool = createSddTool({
    ctx: { tools: { definitions: () => [] } },
    config: { tiers: {}, escalators: {} },
    rootOf: async () => root,
    stateOf,
  });
  const agent = { id: 'review-test', session: { header: { cwd: root } } };
  beginTurn(agent, 1, '加个审查材料');

  // 公开工具契约必须覆盖 T8/T9/T10 的主路径，而不只是 execute 分支。
  for (const action of ['review', 'knowledge', 'metrics']) {
    assert.ok(tool.parameters.properties.action.enum.includes(action), `action enum includes ${action}`);
  }
  for (const sub of ['prepare', 'record', 'resolve', 'search']) {
    assert.ok(tool.parameters.properties.sub.enum.includes(sub), `sub enum includes ${sub}`);
  }
  assert.ok(tool.parameters.properties.kind.enum.includes('pass'), 'kind enum includes pass');

  const prepared = await tool.execute({ action: 'review', sub: 'prepare', name: 'demo' }, { agent });
  assert.equal(prepared.ok, true, 'prepare succeeds');
  assert.ok(Array.isArray(prepared.checklist), 'prepare returns a checklist');
  assert.equal(prepared.checklist.length, 4, 'requirements + scenarios from confirmed sections');
  assert.deepEqual(
    prepared.checklist.map((item) => item.id),
    ['S1-R1', 'S1-S1', 'S1-S2', 'S2-R1'],
    'ids are stable, section-relative and skip the draft section',
  );
  assert.equal(new Set(prepared.checklist.map((item) => item.id)).size, 4, 'ids are unique');
  for (const item of prepared.checklist) {
    assert.equal(item.sectionId, item.id.slice(1, 2), 'each item names its section');
    assert.equal(item.verdict, null, 'a fresh checklist is unjudged');
  }

  const rubricText = JSON.stringify(prepared.rubric);
  for (const term of ['可删项', '未复用', '过度工程']) {
    assert.ok(rubricText.includes(term), `rubric carries the Ponytail check: ${term}`);
  }
  for (const blocker of ['信任边界', '安全', '可访问性']) {
    assert.ok(rubricText.includes(blocker), `rubric keeps ${blocker} as a blocker`);
  }
  assert.equal(prepared.subagent, undefined, 'prepare never dispatches a subagent');
  const ledgerAfterPrepare = JSON.parse(readFileSync(join(root, '.sdd', 'reviews.json'), 'utf8'));
  assert.equal(ledgerAfterPrepare.pending?.change, 'demo', 'prepare marks review pending');
  assert.equal(prepared.pending?.change, 'demo', 'prepare returns the pending marker');
  const pendingGate = archiveGate(root, 'demo');
  assert.equal(pendingGate.ok, false, 'pending review blocks archive');
  assert.match(String(pendingGate.error), /审查|结论/, 'the pending error names the unrecorded conclusion');

  // --- T9: records, status findings, and the archive gate --------------------
  const recorded = await tool.execute(
    { action: 'review', sub: 'record', kind: 'blocker', note: '缺少边界用例', assertion: 'S1-S1', name: 'demo' },
    { agent },
  );
  assert.equal(recorded.ok, true, 'review record succeeds');
  assert.match(recorded.review.id, /^R\d+$/, 'record gets a stable id');
  assert.equal(recorded.review.kind, 'blocker');
  assert.equal(recorded.review.status, 'open');
  assert.match(readFileSync(join(root, '.sdd', 'reviews.json'), 'utf8'), /缺少边界用例/);
  assert.ok(
    !JSON.parse(readFileSync(join(root, '.sdd', 'reviews.json'), 'utf8')).pending,
    'record clears pending',
  );

  const status = await tool.execute({ action: 'status' }, { agent });
  assert.equal(status.findings.blockers, 1, 'status counts open blockers');
  assert.match(tool.output.render({ action: 'status' }, status)[0].text, /blocker/, 'status text mentions the blocker');

  const blocked = await tool.execute({ action: 'archive', name: 'demo' }, { agent });
  assert.equal(blocked.ok, false, 'an open blocker blocks archive');
  assert.deepEqual(blocked.blockers, [recorded.review.id], 'the blocker id is returned');
  assert.equal(blocked.code, undefined, 'archive never reaches the CLI');

  const resolved = await tool.execute(
    { action: 'review', sub: 'resolve', id: recorded.review.id, name: 'demo' },
    { agent },
  );
  assert.equal(resolved.ok, true, 'resolve succeeds');
  assert.equal(resolved.findings.blockers, 0, 'resolve clears the blocker');

  // A suggestion must not block archive; inject a fake CLI so no process spawns.
  const suggestion = await tool.execute(
    { action: 'review', sub: 'record', kind: 'suggestion', note: '可以补个注释', name: 'demo' },
    { agent },
  );
  assert.equal(suggestion.review.kind, 'suggestion');
  const calls = [];
  const toolWithCli = createSddTool({
    ctx: { tools: { definitions: () => [] } },
    config: { tiers: {}, escalators: {} },
    rootOf: async () => root,
    stateOf,
    runCliFn: async (name, args) => {
      calls.push([name, [...args]]);
      return { ok: true, code: 0, stdout: '', stderr: '' };
    },
  });

  // 未完成的任务清单不能归档。
  const taskChange = join(root, 'openspec', 'changes', 'demo-tasks');
  mkdirSync(taskChange, { recursive: true });
  writeFileSync(join(taskChange, 'tasks.md'), '- [ ] 1.1 写测试\n- [ ] 1.2 实现\n', 'utf8');
  const callsBeforeTasks = calls.length;
  const blockedTasks = await toolWithCli.execute({ action: 'archive', name: 'demo-tasks' }, { agent });
  assert.equal(blockedTasks.ok, false, 'unfinished tasks block archive');
  assert.match(String(blockedTasks.error), /任务/, 'the error names the unfinished tasks');
  assert.equal(calls.length, callsBeforeTasks, 'unfinished tasks never reach the CLI');

  // 未解决的 material 偏差不能归档。
  const material = addDeviation(root, { taskId: 'T1', affects: ['interface'], note: '签名变了' });
  const callsBeforeDeviation = calls.length;
  const blockedDeviation = await toolWithCli.execute({ action: 'archive', name: 'demo' }, { agent });
  assert.equal(blockedDeviation.ok, false, 'a material deviation blocks archive');
  assert.match(String(blockedDeviation.error), /material/, 'the error names the material deviation');
  assert.equal(calls.length, callsBeforeDeviation, 'a material deviation never reaches the CLI');
  resolveDeviation(root, material.id);

  const allowed = await toolWithCli.execute({ action: 'archive', name: 'demo' }, { agent });
  assert.equal(allowed.ok, true, 'suggestions do not block archive');
  assert.deepEqual(
    calls,
    [
      ['openspec', ['validate', 'demo']],
      ['openspec', ['archive', 'demo', '--yes']],
    ],
    'archive validates, then runs the CLI only after the gate',
  );

  // pending 跨实例保留；只有 record（含 pass）才清除。
  await tool.execute({ action: 'review', sub: 'prepare', name: 'demo' }, { agent });
  const resolvedWhilePending = await tool.execute(
    { action: 'review', sub: 'resolve', id: suggestion.review.id, name: 'demo' },
    { agent },
  );
  assert.equal(resolvedWhilePending.ok, true, 'resolve while pending succeeds');
  assert.ok(
    JSON.parse(readFileSync(join(root, '.sdd', 'reviews.json'), 'utf8')).pending,
    'resolve preserves pending',
  );
  const pass = await toolWithCli.execute(
    { action: 'review', sub: 'record', kind: 'pass', note: '无 blocker，按 rubric 通过', name: 'demo' },
    { agent },
  );
  assert.equal(pass.ok, true, 'pass records a review conclusion');
  assert.equal(pass.review.kind, 'pass');
  assert.equal(pass.review.status, 'resolved', 'pass is recorded as resolved');
  assert.equal(pass.findings.blockers, 0, 'pass adds no blocker');
  assert.equal(pass.findings.suggestions, 0, 'pass adds no suggestion');
  assert.ok(
    !JSON.parse(readFileSync(join(root, '.sdd', 'reviews.json'), 'utf8')).pending,
    'pass clears pending',
  );
  const passArchive = await toolWithCli.execute({ action: 'archive', name: 'demo' }, { agent });
  assert.equal(passArchive.ok, true, 'recorded pass allows archive');

  // 损坏的 reviews.json 不能被当作空账本：拒绝写入、拒绝归档、status 报错。
  const reviewsFile = join(root, '.sdd', 'reviews.json');
  writeFileSync(reviewsFile, '{broken', 'utf8');
  const corruptRecord = await tool.execute(
    { action: 'review', sub: 'record', kind: 'blocker', note: '不应覆盖', name: 'demo' },
    { agent },
  );
  assert.equal(corruptRecord.ok, false, 'a corrupt ledger refuses new records');
  assert.match(String(corruptRecord.error), /损坏|解析|修复|格式/, 'the error says the ledger is broken');
  assert.equal(readFileSync(reviewsFile, 'utf8'), '{broken', 'a corrupt ledger is not overwritten');
  const corruptPrepare = await tool.execute({ action: 'review', sub: 'prepare', name: 'demo' }, { agent });
  assert.equal(corruptPrepare.ok, false, 'a corrupt ledger refuses prepare');
  assert.match(String(corruptPrepare.error), /损坏|解析|修复|格式/, 'prepare says the ledger is broken');
  assert.equal(readFileSync(reviewsFile, 'utf8'), '{broken', 'a corrupt ledger stays untouched on prepare');
  const corruptArchive = await tool.execute({ action: 'archive', name: 'demo' }, { agent });
  assert.equal(corruptArchive.ok, false, 'a corrupt ledger blocks archive');
  assert.match(String(corruptArchive.error), /损坏|解析|修复|格式/, 'archive says why it refused');
  const corruptStatus = await tool.execute({ action: 'status' }, { agent });
  assert.equal(corruptStatus.findings.corrupt, true, 'status flags the corrupt ledger');
  assert.match(tool.output.render({ action: 'status' }, corruptStatus)[0].text, /损坏/, 'status text warns about it');

  writeFileSync(spec, '<!-- sdd:section id=3 status=draft -->\n### Requirement: 丙\n要求丙。\n', 'utf8');
  const none = await tool.execute({ action: 'review', sub: 'prepare', name: 'demo' }, { agent });
  assert.equal(none.ok, false, 'no confirmed section means no material');
  assert.match(String(none.error), /确认/, 'the error says to confirm sections first');

  console.log('review: assertions passed');
} finally {
  rmSync(root, { recursive: true, force: true });
}
