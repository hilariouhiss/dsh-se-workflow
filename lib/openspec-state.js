/**
 * Read-only view of the project's openspec state.
 *
 * The plugin never writes spec content; it only reports what the project already
 * holds, so the model can say "change X is 3/7 done" without re-reading files.
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Count checkbox items in a tasks document.
 * @param {string} text - markdown.
 * @returns {{ done: number, total: number, open: string[] }} progress
 */
export function parseTasks(text) {
  const lines = String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n');
  let done = 0;
  let total = 0;
  const open = [];
  for (const line of lines) {
    const match = /^\s*[-*]\s*\[([ xX])\]\s*(.*?)\s*$/.exec(line);
    if (!match) continue;
    total += 1;
    if (match[1].toLowerCase() === 'x') done += 1;
    else if (match[2].trim()) open.push(match[2].trim().slice(0, 120));
  }
  return { done, total, open };
}

/**
 * Summarize the newest in-flight change.
 * @param {string} root - project root.
 * @returns {{ name: string, done: number, total: number, open: string[] } | null} summary
 */
export function changeSummary(root) {
  const changes = join(root, 'openspec', 'changes');
  if (!existsSync(changes)) return null;

  let entries;
  try {
    entries = readdirSync(changes, { withFileTypes: true }).filter(
      (entry) => entry.isDirectory() && entry.name !== 'archive',
    );
  } catch {
    return null;
  }
  if (entries.length === 0) return null;

  const ranked = entries
    .map((entry) => {
      const directory = join(changes, entry.name);
      let stamp = 0;
      try {
        stamp = statSync(join(directory, 'tasks.md')).mtimeMs;
      } catch {
        try {
          stamp = statSync(directory).mtimeMs;
        } catch {
          stamp = 0;
        }
      }
      return { name: entry.name, directory, stamp };
    })
    .sort((left, right) => right.stamp - left.stamp);

  const newest = ranked[0];
  let progress = { done: 0, total: 0, open: [] };
  try {
    progress = parseTasks(readFileSync(join(newest.directory, 'tasks.md'), 'utf8'));
  } catch {
    /* a change without tasks.md is legal */
  }

  return { name: newest.name, pendingChanges: ranked.length, ...progress };
}

/**
 * Whether the project has an openspec tree at all.
 * @param {string} root - project root.
 * @returns {boolean} initialized
 */
export function isInitialized(root) {
  return existsSync(join(root, 'openspec'));
}
