/**
 * Ponytail integration.
 *
 * We do not re-implement the ruleset: the upstream npm package ships its own
 * `skills/ponytail/SKILL.md`, and this module registers that text verbatim as a
 * skill. Following the published package keeps the rules current without a fork.
 *
 * The package's `exports` map does not expose `package.json`, so the root is
 * derived from the resolved main entry instead.
 */

import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { splitFrontmatter } from './skills.js';

export const PONYTAIL_PACKAGE = '@dietrichgebert/ponytail';

const require = createRequire(import.meta.url);

/**
 * Locate the installed upstream package root.
 * @returns {string | null} absolute package directory
 */
export function ponytailRoot() {
  try {
    const entry = require.resolve(PONYTAIL_PACKAGE);
    // <pkg>/.opencode/plugins/ponytail.mjs → <pkg>
    return resolve(dirname(entry), '..', '..');
  } catch {
    return null;
  }
}

/**
 * Read the installed version without resolving `package.json` through exports.
 * @param {string} root - package directory.
 * @returns {string | null} version
 */
export function ponytailVersion(root) {
  try {
    return JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version ?? null;
  } catch {
    return null;
  }
}

/**
 * Load the upstream skill as a runtime skill registration.
 * @returns {{ skill: object, version: string | null } | null} registration, or null when absent
 */
export function loadPonytailSkill() {
  const root = ponytailRoot();
  if (!root) return null;

  const file = join(root, 'skills', 'ponytail', 'SKILL.md');
  if (!existsSync(file)) return null;

  const { fields, body } = splitFrontmatter(readFileSync(file, 'utf8'));
  if (!body) return null;

  return {
    skill: {
      name: 'ponytail',
      description:
        fields.description ||
        '懒资深开发者模式：用最少的新代码完整解决问题，并在结尾说明跳过了什么、有什么风险。',
      ...(fields['argument-hint'] ? { whenToUse: `档位切换：${fields['argument-hint']}` } : {}),
      content: body,
      source: 'custom',
      resourceBase: { kind: 'directory', path: dirname(file) },
    },
    version: ponytailVersion(root),
  };
}
