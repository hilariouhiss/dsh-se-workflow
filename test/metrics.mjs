/** B3/T11: metrics from the deviation ledger, review records, and gate events. */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createSddTool } from '../lib/tool.js';
import { beginTurn, noteEvidence, stateOf } from '../lib/state.js';
import { addDeviation } from '../lib/deviations.js';
import { recordReview, resolveReview } from '../lib/review.js';
import { attachGate } from '../lib/gate.js';

const root = mkdtempSync(join(process.argv[2] ?? process.cwd(), 'se-metrics-'));
const gateRoot = mkdtempSync(join(process.argv[2] ?? process.cwd(), 'se-metrics-gate-'));
try {
  const tool = createSddTool({
    ctx: { tools: { definitions: () => [] } },
    config: { tiers: {}, escalators: {} },
    rootOf: async () => root,
    stateOf,
  });
  const agent = { id: 'metrics-test' };
  beginTurn(agent, 1, '加个度量');

  const empty = await tool.execute({ action: 'metrics' }, { agent });
  assert.equal(empty.ok, true, 'metrics works with no records');
  assert.equal(empty.taskReopenRate, 0);
  assert.equal(empty.specDeviationRate, 0);
  assert.equal(empty.blockers, 0);
  assert.equal(empty.gateHitRate, 0);

  // Deviations cover T1 twice (one material), T2, T3.
  addDeviation(root, { taskId: 'T1', affects: ['acceptance'], note: '验收标准变了' });
  addDeviation(root, { taskId: 'T1', affects: ['none'], note: '改名' });
  addDeviation(root, { taskId: 'T2', affects: ['none'], note: '参数顺序' });
  addDeviation(root, { taskId: 'T3', affects: ['none'], note: '注释' });
  recordReview(root, { kind: 'blocker', note: 'b1' });
  recordReview(root, { kind: 'blocker', note: 'b2' });
  recordReview(root, { kind: 'blocker', note: 'b3' });
  resolveReview(root, 'R1');
  mkdirSync(join(root, '.sdd'), { recursive: true });
  writeFileSync(
    join(root, '.sdd', 'gate.jsonl'),
    [
      JSON.stringify({ at: 't1', hit: false, file: 'src/a.js' }),
      JSON.stringify({ at: 't2', hit: true, file: 'src/b.js' }),
      JSON.stringify({ at: 't3', hit: false, file: 'src/c.js' }),
      JSON.stringify({ at: 't4', hit: false, file: 'src/d.js' }),
    ].join('\n') + '\n',
    'utf8',
  );

  const metrics = await tool.execute({ action: 'metrics' }, { agent });
  assert.equal(metrics.ok, true);
  assert.equal(metrics.tasks, 3, 'three tasks are covered');
  assert.ok(Math.abs(metrics.taskReopenRate - 1 / 3) < 1e-9, 'T1 has two events');
  assert.ok(Math.abs(metrics.specDeviationRate - 1 / 3) < 1e-9, 'one material deviation over three tasks');
  assert.equal(metrics.blockers, 2, 'two blockers stay open');
  assert.ok(Math.abs(metrics.gateHitRate - 0.25) < 1e-9, 'one hit out of four evaluations');
  assert.ok(metrics.formula, 'formulas travel with the numbers');
  assert.match(JSON.stringify(metrics.formula), /task/, 'the formula names the denominator');

  // Several material deviations on one task must not push the rate above 100%.
  addDeviation(root, { taskId: 'T1', affects: ['schema'], note: 'material again' });
  addDeviation(root, { taskId: 'T1', affects: ['acceptance'], note: 'material once more' });
  const capped = await tool.execute({ action: 'metrics' }, { agent });
  assert.ok(capped.specDeviationRate <= 1, 'a rate cannot exceed 100%');
  assert.ok(Math.abs(capped.specDeviationRate - 1 / 3) < 1e-9, 'distinct tasks with material deviations');

  // Review records with a taskId affect the reopen rate, not the deviation rate denominator.
  recordReview(root, { kind: 'suggestion', taskId: 'T9', note: '审查 1' });
  recordReview(root, { kind: 'suggestion', taskId: 'T9', note: '审查 2' });
  const mixed = await tool.execute({ action: 'metrics' }, { agent });
  assert.equal(mixed.tasks, 4, 'the reopen denominator includes review tasks');
  assert.ok(Math.abs(mixed.taskReopenRate - 2 / 4) < 1e-9, 'T1 and T9 have two events each');
  assert.ok(Math.abs(mixed.specDeviationRate - 1 / 3) < 1e-9, 'the deviation denominator is deviation tasks only');

  // The gate records one event per source-write evaluation.
  const listeners = new Map();
  const ctx = { on(name, handler) { listeners.set(name, handler); } };
  attachGate(ctx, {
    config: { enforce: 'warn', tiers: {}, escalators: {}, gate: { testCommands: [] } },
    stateOf,
    rootOf: async () => gateRoot,
  });
  const gateAgent = { id: 'metrics-gate' };
  beginTurn(gateAgent, 1, '写个源文件');
  stateOf(gateAgent).engaged = true;
  await listeners.get('tools/pre-execute')(
    { name: 'write', arguments: { file_path: 'src/a.js', content: 'x\n' }, agent: gateAgent, callId: 'g1' },
    async () => ({ kind: 'allow' }),
  );
  const events = readFileSync(join(gateRoot, '.sdd', 'gate.jsonl'), 'utf8').trim().split('\n');
  assert.equal(events.length, 1, 'one event per evaluated write');
  assert.equal(JSON.parse(events[0]).hit, true, 'missing red-test is a hit');

  noteEvidence(stateOf(gateAgent), { kind: 'test', command: 'node test', ok: false });
  await listeners.get('tools/pre-execute')(
    { name: 'write', arguments: { file_path: 'src/b.js', content: 'y\n' }, agent: gateAgent, callId: 'g2' },
    async () => ({ kind: 'allow' }),
  );
  const eventsAfterPass = readFileSync(join(gateRoot, '.sdd', 'gate.jsonl'), 'utf8').trim().split('\n');
  assert.equal(eventsAfterPass.length, 2, 'each evaluation appends one event');
  assert.equal(JSON.parse(eventsAfterPass[1]).hit, false, 'red evidence turns the gate into a pass');

  console.log('metrics: assertions passed');
} finally {
  rmSync(root, { recursive: true, force: true });
  rmSync(gateRoot, { recursive: true, force: true });
}
