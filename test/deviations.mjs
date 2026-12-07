/** Deviation ledger: classification, persistence, resolution. */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  addDeviation,
  classifyDeviation,
  ledgerPath,
  listDeviations,
  pendingDeviations,
  resolveDeviation,
} from '../lib/deviations.js';
import { createSddTool } from '../lib/tool.js';
import { beginTurn, stateOf } from '../lib/state.js';

// Classification is fixed by what the change touches, not by the caller's label.
assert.equal(classifyDeviation(['none']).material, false);
assert.equal(classifyDeviation(['interface']).material, true);
assert.equal(classifyDeviation(['schema']).material, true);
assert.equal(classifyDeviation(['acceptance']).material, true);
assert.equal(classifyDeviation(undefined).material, false, 'unreported affects is trivial');
assert.deepEqual(classifyDeviation(['bogus', 'interface']).affects, ['interface'], 'unknown affects dropped');

const root = mkdtempSync(join(process.argv[2] ?? process.cwd(), 'se-dev-'));
try {
  const trivial = addDeviation(root, { taskId: 'T1', affects: ['none'], note: '参数顺序不同' });
  assert.equal(trivial.material, false);
  assert.equal(trivial.id, 'D1');
  assert.ok(existsSync(ledgerPath(root)), 'ledger created');
  const ignoreFile = join(root, '.sdd', '.gitignore');
  assert.ok(existsSync(ignoreFile), 'state dir self-ignore created with the ledger');
  assert.match(readFileSync(ignoreFile, 'utf8'), /(^|\n)\*\s*(\n|$)/, 'state dir ignores itself');

  const material = addDeviation(root, { taskId: 'T2', affects: ['interface'], note: '签名需要多一个参数' });
  assert.equal(material.material, true);
  assert.equal(material.id, 'D2');

  assert.equal(listDeviations(root).length, 2);
  const pending = pendingDeviations(root);
  assert.equal(pending.length, 2);
  assert.equal(pending[0].id, 'D2', 'material sorts first');

  const resolved = resolveDeviation(root, 'D1');
  assert.equal(resolved.ok, true);
  assert.equal(pendingDeviations(root).length, 1);
  assert.equal(pendingDeviations(root)[0].id, 'D2');

  assert.equal(resolveDeviation(root, 'D9').ok, false, 'unknown id fails cleanly');
  assert.equal(resolveDeviation(root, 'D.').ok, false, 'regex metacharacters are not ids');

  // Notes stay single-line so the ledger stays parseable.
  const noisy = addDeviation(root, { taskId: 'T3', affects: ['none'], note: '第一行\n第二行' });
  assert.ok(!noisy.note.includes('\n'));
  assert.equal(pendingDeviations(root).length, 2);

  // Task ids are sanitized so the ledger regex can still parse the line.
  const weird = addDeviation(root, { taskId: 'T1 · x', affects: ['none'], note: 'task id' });
  assert.equal(weird.taskId, 'T1-x');
  assert.ok(
    listDeviations(root).some((record) => record.id === weird.id),
    'sanitized task id remains parseable',
  );

  // The ledger reaches the model through `sdd status`, not only through files.
  const tool = createSddTool({
    ctx: { tools: { definitions: () => [] } },
    config: {
      tiers: { mediumFiles: 2, mediumLines: 30, largeFiles: 6, largeLines: 300 },
      escalators: { crossModule: true },
    },
    rootOf: async () => root,
    stateOf,
  });
  const agent = { id: 'dev-test', session: { header: { cwd: root } } };
  beginTurn(agent, 1, '调整一下');
  const status = await tool.execute({ action: 'status' }, { agent });
  assert.equal(status.deviations.length, 3, 'status carries pending deviations');
  assert.match(tool.output.render({ action: 'status' }, status)[0].text, /未解决偏差 3 条/);

  // Resolving through the tool must not leak `undefined` fields: DSH rejects them.
  const resolvedViaTool = await tool.execute({ action: 'deviation', sub: 'resolve', id: 'D2' }, { agent });
  assert.equal(resolvedViaTool.ok, true, 'resolve through the tool');
  for (const [key, value] of Object.entries(resolvedViaTool)) {
    assert.notEqual(value, undefined, `resolve output.${key} is undefined`);
  }

  console.log('deviations: 25 assertions passed');
} finally {
  rmSync(root, { recursive: true, force: true });
}
