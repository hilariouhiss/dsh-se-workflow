/** Ponytail integration: upstream skill loading and shortcut harvesting. */
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { splitFrontmatter } from '../lib/skills.js';
import { loadPonytailSkill, PONYTAIL_PACKAGE, ponytailRoot } from '../lib/ponytail.js';
import { scanDebt } from '../lib/debt.js';

// Folded block scalars are how upstream describes the skill; `>` must not become the value.
const folded = splitFrontmatter(
  ['---', 'name: demo', 'description: >', '  first line', '  second line', '---', 'body'].join('\n'),
);
assert.equal(folded.fields.description, 'first line second line');
assert.equal(folded.body, 'body');

const literal = splitFrontmatter(['---', 'note: |', '  a', '  b', '---', 'x'].join('\n'));
assert.equal(literal.fields.note, 'a\nb');

// The upstream package must be present for the skill to register.
const root = ponytailRoot();
let loaded = null;
if (root === null) {
  console.log(`ponytail: ${PONYTAIL_PACKAGE} not installed — skill loading skipped`);
} else {
  loaded = loadPonytailSkill();
  assert.ok(loaded, 'ponytail skill loads from the installed package');
  assert.equal(loaded.skill.name, 'ponytail');
  assert.ok(!/^[>|]$/.test(loaded.skill.description), 'description is not a block marker');
  assert.ok(loaded.skill.description.length > 20, 'description is meaningful');
  assert.ok(loaded.skill.content.includes('lazy senior developer'), 'body is the upstream prompt');
  assert.match(loaded.version, /^\d+\.\d+\.\d+/, 'version reported');
}

// Shortcut markers are harvested, skip-listed directories are not.
const tree = mkdtempSync(join(process.argv[2] ?? process.cwd(), 'se-debt-'));
try {
  mkdirSync(join(tree, 'src'), { recursive: true });
  mkdirSync(join(tree, 'node_modules', 'dep'), { recursive: true });
  writeFileSync(
    join(tree, 'src', 'a.js'),
    ['// shortcut: 单线程轮询, 并发超过 10 时换成队列', 'export const a = 1;', '// ponytail: 没有分页, 数据超过 1k 再加'].join('\n'),
    'utf8',
  );
  writeFileSync(
    join(tree, 'src', 'b.js'),
    ['// SHORTCUT: 大写标记, 以后再升级', '// PONYTAIL: 大写标记', 'export const b = 1;'].join('\n'),
    'utf8',
  );
  writeFileSync(join(tree, 'node_modules', 'dep', 'index.js'), '// shortcut: 不该被扫到\n', 'utf8');
  writeFileSync(join(tree, 'readme.md'), '// shortcut: 文档不算\n', 'utf8');
  writeFileSync(
    join(tree, 'src', 'c.js'),
    ['// shortcut: CRLF 文件也要扫到', 'export const c = 1;', ''].join('\r\n'),
    'utf8',
  );

  const result = scanDebt(tree);
  assert.equal(result.items.length, 5, 'upper and lower case markers found');
  assert.ok(
    result.items.some((item) => item.file === 'src/c.js' && item.line === 1),
    'CRLF 文件中的标记也能扫到',
  );
  assert.equal(result.items[0].file, 'src/a.js');
  assert.equal(result.items[0].line, 1);
  assert.match(result.items[0].note, /队列/);
  assert.equal(result.truncated, false);
  assert.ok(result.scanned >= 1);
  assert.ok(
    result.items.every((item) => !item.file.includes('node_modules')),
    'dependency directories are skipped',
  );
  console.log(`ponytail: 13 assertions passed (package ${loaded ? 'installed' : 'missing'})`);
} finally {
  rmSync(tree, { recursive: true, force: true });
}
