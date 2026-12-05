/** Atomic task parsing and lint. */
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseTaskDocument, lintTasks, inspectTasks } from '../lib/tasks.js';

const sample = `# tasks

### T1 · 新增解析器
- 文件: lib/a.js
- 动作: 解析文档
- 完成标准: \`node test/a.mjs\` 通过
- 依赖: 无
- 预期挡位: M
- 回滚: 删掉 lib/a.js

### T2 · 缺完成标准
- 文件: lib/b.js
- 动作: 做点事
- 依赖: T1
- 预期挡位: S
- 回滚: 无

### T3 · 完成标准不是命令
- 文件: lib/c.js
- 动作: 做点事
- 完成标准: 功能正常
- 依赖: 无
- 预期挡位: M
- 回滚: 删掉

### T4 · 依赖不存在
- 文件: lib/d.js
- 动作: 做点事
- 完成标准: \`node test/d.mjs\` 通过
- 依赖: T9
- 预期挡位: L
- 回滚: 删掉
`;

const tasks = parseTaskDocument(sample);
assert.equal(tasks.length, 4, 'four task blocks');
assert.equal(tasks[0].id, 'T1');
assert.equal(tasks[0].fields['完成标准'], '`node test/a.mjs` 通过');

const violations = lintTasks(tasks);
const codes = violations.map((entry) => entry.code);
assert.ok(codes.includes('missing-field'), 'T2 missing criterion detected');
assert.ok(codes.includes('no-command'), 'T3 non-command criterion detected');
assert.ok(codes.includes('unknown-dependency'), 'T4 dangling dependency detected');
assert.ok(
  violations.some((entry) => entry.task === 'T2' && entry.message.includes('T2')),
  'violation names the task id',
);
assert.equal(violations.filter((entry) => entry.task === 'T1').length, 0, 'T1 is clean');

// A document with no atomic blocks is a violation, not silence.
assert.equal(lintTasks(parseTaskDocument('- [ ] 1.1 普通清单')).length, 1);

// End-to-end against a real change directory.
const root = mkdtempSync(join(process.argv[2] ?? process.cwd(), 'se-tasks-'));
try {
  mkdirSync(join(root, 'openspec', 'changes', 'demo'), { recursive: true });
  writeFileSync(join(root, 'openspec', 'changes', 'demo', 'tasks.md'), sample, 'utf8');

  const report = inspectTasks(root, 'demo');
  assert.equal(report.change, 'demo');
  assert.equal(report.ok, false, 'violations make the report fail');
  assert.equal(report.tasks.length, 4);

  writeFileSync(
    join(root, 'openspec', 'changes', 'demo', 'tasks.md'),
    sample.split('### T2')[0],
    'utf8',
  );
  const clean = inspectTasks(root, 'demo');
  assert.equal(clean.ok, true, 'only-T1 document is clean');

  assert.equal(inspectTasks(root, 'missing').ok, false, 'unknown change fails cleanly');
  console.log('tasks: 12 assertions passed');
} finally {
  rmSync(root, { recursive: true, force: true });
}
