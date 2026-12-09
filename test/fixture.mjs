/** Scratch project for the end-to-end apply/tool tests. */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { runCli } from '../lib/doctor.js';

/**
 * Create an initialized project with one in-flight change.
 * @param {string} [prefix] - temp directory prefix.
 * @returns {Promise<string>} project root
 */
export async function makeScratch(prefix = 'se-fixture-') {
  const root = mkdtempSync(join(tmpdir(), prefix));
  const init = await runCli(
    'openspec',
    ['init', '--tools', 'dsh', '--scope', 'project', '--no-animation'],
    root,
    120_000,
  );
  if (!init.ok) throw new Error(`openspec init failed: ${init.stderr}`);
  mkdirSync(join(root, '.codegraph'), { recursive: true });
  const change = join(root, 'openspec', 'changes', 'add-multiply');
  mkdirSync(change, { recursive: true });
  writeFileSync(
    join(change, 'tasks.md'),
    '- [x] 1.1 写测试\n- [x] 1.2 实现\n- [ ] 1.3 验证\n- [ ] 1.4 归档\n',
    'utf8',
  );
  return root;
}
