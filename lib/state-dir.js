/**
 * Plugin-owned local state directory.
 *
 * `.sdd/` holds per-session ledgers and knowledge; it is tool state, not
 * source. The plugin creates a `.gitignore` inside it so every project gets
 * the same result without editing its root `.gitignore`:
 *
 *   *
 *
 * The bare rule also ignores `.gitignore` itself — Git still reads an ignored
 * ignore file, so `git status` reports nothing for the directory. An existing
 * `.gitignore` is never overwritten (a project may have custom rules).
 */

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SELF_IGNORE = [
  '# se-workflow 本地状态（偏差账本 / 知识库），不进入版本库。',
  '*',
  '',
].join('\n');

/**
 * Create `<root>/.sdd` and make it ignore itself.
 *
 * @param {string} root - project root.
 * @returns {string} the state directory path
 */
export function ensureStateDir(root) {
  const directory = join(root, '.sdd');
  if (!existsSync(directory)) mkdirSync(directory, { recursive: true });
  const ignoreFile = join(directory, '.gitignore');
  if (!existsSync(ignoreFile)) writeFileSync(ignoreFile, SELF_IGNORE, 'utf8');
  return directory;
}
