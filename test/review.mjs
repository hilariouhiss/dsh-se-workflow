/** B3/T8: review prepare builds a checklist from confirmed sections only. */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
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

  writeFileSync(spec, '<!-- sdd:section id=3 status=draft -->\n### Requirement: 丙\n要求丙。\n', 'utf8');
  const none = await tool.execute({ action: 'review', sub: 'prepare', name: 'demo' }, { agent });
  assert.equal(none.ok, false, 'no confirmed section means no material');
  assert.match(String(none.error), /确认/, 'the error says to confirm sections first');

  console.log('review: assertions passed');
} finally {
  rmSync(root, { recursive: true, force: true });
}
