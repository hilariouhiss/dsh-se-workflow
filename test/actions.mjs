/** Real openspec actions: init → validate → archive failure path. */
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createSddTool } from '../lib/tool.js';
import { beginTurn, stateOf } from '../lib/state.js';

const root = mkdtempSync(join(process.argv[2] ?? tmpdir(), 'se-actions-'));
const ctx = { tools: { definitions: () => [{ name: 'mcp__codegraph__explore' }] } };
const config = {
  enforce: 'warn',
  tiers: { mediumFiles: 2, mediumLines: 30, largeFiles: 6, largeLines: 300 },
  escalators: { publicApi: true, schemaChange: true, newDependency: true, crossModule: true },
};
const tool = createSddTool({ ctx, config, rootOf: async () => root, stateOf });
const agent = { id: 'actions-test', session: { header: { cwd: root } } };
beginTurn(agent, 1, '加个乘法函数');

try {
  // init: project-scoped skills land inside the project
  const init = await tool.execute({ action: 'init', target: 'openspec' }, { agent });
  assert.equal(init.ok, true, `openspec init failed: ${init.stderr ?? ''}`);
  assert.ok(existsSync(join(root, 'openspec')), 'openspec/ created');
  assert.ok(existsSync(join(root, '.agents', 'skills')), '.agents/skills created');

  // validate on a clean tree
  const validate = await tool.execute({ action: 'validate' }, { agent });
  assert.equal(validate.ok, true, `validate failed: ${validate.stderr ?? ''}`);

  // archive an unknown change reports a clean failure instead of throwing
  const archived = await tool.execute({ action: 'archive', name: 'no-such-change' }, { agent });
  assert.equal(archived.ok, false, 'archiving an unknown change fails cleanly');

  // doctor now sees the initialized project
  const doctor = await tool.execute({ action: 'doctor' }, { agent });
  const projectInit = doctor.checks.find((check) => check.id === 'projectInit');
  assert.equal(projectInit.ok, true);

  // status reads a change written by hand
  mkdirSync(join(root, 'openspec', 'changes', 'add-mul'), { recursive: true });
  writeFileSync(
    join(root, 'openspec', 'changes', 'add-mul', 'tasks.md'),
    '- [x] 1.1 写失败测试\n- [ ] 1.2 实现\n- [ ] 1.3 验证\n',
    'utf8',
  );
  const status = await tool.execute({ action: 'status' }, { agent });
  assert.equal(status.change.name, 'add-mul');
  assert.equal(status.change.done, 1);
  assert.equal(status.change.total, 3);

  console.log('actions: 12 assertions passed');
} finally {
  rmSync(root, { recursive: true, force: true });
}
