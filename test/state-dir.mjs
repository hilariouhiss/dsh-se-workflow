/**
 * Plugin-owned state directories must ignore themselves.
 *
 * The point is to require no edit to the project's root .gitignore: the tool
 * creates `.sdd/` and puts a `.gitignore` inside that also ignores that file,
 * so `git status` stays clean even in a fresh repository.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ensureStateDir } from '../lib/state-dir.js';

const root = mkdtempSync(join(tmpdir(), 'se-state-'));
const custom = mkdtempSync(join(tmpdir(), 'se-state-custom-'));

try {
  // 1. Creates the state directory and its self-ignore file.
  const dir = ensureStateDir(root);
  assert.equal(dir, join(root, '.sdd'));
  const ignoreFile = join(root, '.sdd', '.gitignore');
  assert.ok(existsSync(ignoreFile), '.sdd/.gitignore created');

  // 2. The rules ignore everything, including `.gitignore` itself.
  assert.match(
    readFileSync(ignoreFile, 'utf8'),
    /(^|\n)\*\s*(\n|$)/,
    'a bare * rule is required so the ignore file hides itself',
  );

  // 3. A project's custom rules are never clobbered.
  mkdirSync(join(custom, '.sdd'), { recursive: true });
  const customFile = join(custom, '.sdd', '.gitignore');
  writeFileSync(customFile, '# custom\n*\n!.gitignore\n', 'utf8');
  ensureStateDir(custom);
  assert.equal(readFileSync(customFile, 'utf8'), '# custom\n*\n!.gitignore\n', 'custom file preserved');

  // 4. Real git proof: a fresh repo sees nothing, not even `.sdd/.gitignore`.
  execFileSync('git', ['init', '-q'], { cwd: root, stdio: 'ignore' });
  writeFileSync(join(root, '.sdd', 'deviations.md'), '# ledger\n', 'utf8');
  const status = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' });
  assert.equal(status.trim(), '', 'git status stays clean with no root .gitignore entry');

  console.log('state-dir tests passed');
} finally {
  rmSync(root, { recursive: true, force: true });
  rmSync(custom, { recursive: true, force: true });
}
