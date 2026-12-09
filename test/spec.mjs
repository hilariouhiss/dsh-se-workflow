/** B2: provenance, lint, sections, and draft-gated tasks. */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  changeDocuments,
  extractReferences,
  hasIndex,
  verifyDocumentAsync,
  verifyReferenceAsync,
} from '../lib/provenance.js';
import { acceptSection, listSections } from '../lib/sections.js';
import { createSddTool } from '../lib/tool.js';
import { beginTurn, stateOf } from '../lib/state.js';

// --- extraction --------------------------------------------------------------
const doc = [
  '# spec',
  '现状：`src/a.js#foo` 不校验。',
  '另一处 `src/b.js#Bar.baz`。',
].join('\n');
const refs = extractReferences(doc);
assert.equal(refs.length, 2);
assert.equal(refs[0].file, 'src/a.js');
assert.equal(refs[0].symbol, 'foo');
assert.equal(refs[0].line, 2);
assert.equal(refs[1].symbol, 'Bar.baz', 'dotted symbols are kept whole');

// Paths without a symbol are legal citations: existence claims have no symbol.
const mixed = extractReferences('见 `apps/ordo-desktop` 与 `crates/x/src/lib.rs` 与 `src/a.js#foo` 与 `OrdoPalette`');
assert.equal(mixed.length, 3, 'two paths plus one symbol, prose spans ignored');
assert.equal(mixed[0].kind, 'path');
assert.equal(mixed[0].file, 'apps/ordo-desktop');
assert.equal(mixed[1].kind, 'path');
assert.equal(mixed[2].kind, 'symbol');

// --- no index: text match, explicitly degraded -------------------------------
const root = mkdtempSync(join(process.argv[2] ?? process.cwd(), 'se-spec-'));
try {
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'src', 'a.js'), 'export function foo() {}\nexport const bar = 1;\n', 'utf8');

  assert.equal((await verifyReferenceAsync(root, 'src/a.js', 'foo', { indexed: false })).status, 'degraded-ok');
  assert.equal((await verifyReferenceAsync(root, 'src/a.js', 'nope', { indexed: false })).status, 'degraded-missing');
  assert.equal((await verifyReferenceAsync(root, 'src/missing.js', 'foo', { indexed: false })).status, 'file-missing');

  const degraded = await verifyDocumentAsync(root, '见 `src/a.js#foo`。', { indexed: false });
  assert.equal(degraded.checked, 1);
  assert.equal(degraded.failures.length, 0);
  assert.equal(degraded.degraded, true, 'no index means the verdict is degraded');

  const failing = await verifyDocumentAsync(root, '见 `src/a.js#nope`。', { indexed: false });
  assert.equal(failing.failures.length, 1);
  assert.match(failing.failures[0].reason, /符号/);

  // A directory citation is exact, not degraded: it is a plain existence check.
  const pathOk = await verifyDocumentAsync(root, '见 `src/`。', { indexed: false });
  assert.equal(pathOk.failures.length, 0);
  assert.equal(pathOk.degraded, false, 'path citations are exact even without an index');
  const pathMissing = await verifyDocumentAsync(root, '见 `nope/missing/`。', { indexed: false });
  assert.equal(pathMissing.failures.length, 1);
  assert.match(pathMissing.failures[0].reason, /路径/);

  // Prose slashes are not path citations.
  const proseText = '用 `read/write` 或 `TCP/IP` 方式访问。';
  assert.equal(extractReferences(proseText).length, 0, 'prose slashes are ignored');
  assert.equal((await verifyDocumentAsync(root, proseText, { indexed: false })).failures.length, 0);

  const asyncDoc = await verifyDocumentAsync(root, '见 `src/a.js#foo`。', { indexed: false });
  assert.equal(asyncDoc.checked, 1);
  assert.equal(asyncDoc.failures.length, 0);
  const asyncRef = await verifyReferenceAsync(root, 'src/a.js', 'foo', { indexed: false });
  assert.equal(asyncRef.status, 'degraded-ok');

  // --- change documents -------------------------------------------------------
  const change = join(root, 'openspec', 'changes', 'demo');
  mkdirSync(join(change, 'specs', 'feature'), { recursive: true });
  writeFileSync(join(change, 'proposal.md'), '## 现状\n见 `src/a.js#foo`。\n<!-- sdd:section id=1 status=draft -->\n', 'utf8');
  writeFileSync(join(change, 'specs', 'feature', 'spec.md'), '<!-- sdd:section id=2 status=confirmed -->\n', 'utf8');
  writeFileSync(join(change, 'tasks.md'), '### T1 · x\n', 'utf8');

  const documents = changeDocuments(root, 'demo');
  assert.equal(documents.change, 'demo');
  assert.equal(documents.documents.length, 2, 'tasks.md excluded from spec documents');

  const sections = listSections(root, 'demo');
  assert.deepEqual(sections.drafts, ['1']);
  assert.deepEqual(sections.confirmed, ['2']);

  assert.equal(acceptSection(root, 'demo', '9').ok, false, 'unknown section fails');
  assert.equal(acceptSection(root, 'demo', '1').ok, true);
  assert.match(readFileSync(join(change, 'proposal.md'), 'utf8'), /status=confirmed/);
  assert.equal(listSections(root, 'demo').drafts.length, 0);

  // --- through the tool -------------------------------------------------------
  const tool = createSddTool({
    ctx: { tools: { definitions: () => [] } },
    config: { tiers: {}, escalators: {} },
    rootOf: async () => root,
    stateOf,
  });
  const agent = { id: 'spec-test', session: { header: { cwd: root } } };
  beginTurn(agent, 1, '加个功能');

  const lint = await tool.execute({ action: 'lint', name: 'demo' }, { agent });
  assert.equal(lint.ok, true, 'a resolvable citation passes lint');
  assert.equal(lint.degraded, true, 'lint reports the degraded mode');

  const sectionList = await tool.execute({ action: 'section', name: 'demo', sub: 'list' }, { agent });
  assert.equal(sectionList.ok, true);
  assert.deepEqual(sectionList.drafts, []);

  // A draft section blocks tasks even when the task block is well formed.
  writeFileSync(join(change, 'proposal.md'), '<!-- sdd:section id=3 status=draft -->\n', 'utf8');
  writeFileSync(
    join(change, 'tasks.md'),
    '### T1 · ok\n- 文件: src/a.js\n- 动作: 改\n- 完成标准: `node test/a.mjs`\n- 依赖: 无\n- 预期挡位: M\n- 回滚: 删\n',
    'utf8',
  );
  const blocked = await tool.execute({ action: 'tasks', name: 'demo' }, { agent });
  assert.equal(blocked.ok, false, 'draft section blocks tasks');
  assert.deepEqual(blocked.drafts, ['3']);

  acceptSection(root, 'demo', '3');
  const allowed = await tool.execute({ action: 'tasks', name: 'demo' }, { agent });
  assert.equal(allowed.ok, true, 'confirmed sections unblock tasks');

  // --- graph-backed check when an index exists ---------------------------------
  const indexed = process.argv[3];
  if (indexed && hasIndex(indexed)) {
    const verdict = await verifyReferenceAsync(indexed, 'math.js', 'mul', { indexed: true });
    assert.equal(verdict.status, 'ok');
    assert.equal(verdict.degraded, false, 'index answers exactly');
    assert.equal(
      (await verifyReferenceAsync(indexed, 'math.js', 'zzzNope', { indexed: true })).status,
      'symbol-missing',
    );
    const asyncVerdict = await verifyReferenceAsync(indexed, 'math.js', 'mul', { indexed: true });
    assert.equal(asyncVerdict.status, 'ok', 'the async graph query answers too');
  }

  console.log('spec: assertions passed');
} finally {
  rmSync(root, { recursive: true, force: true });
}
