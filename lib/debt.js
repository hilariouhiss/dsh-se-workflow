/**
 * Shortcut harvesting.
 *
 * Ponytail marks a deliberate shortcut in code as `shortcut: <limit>, <when to
 * upgrade>`. Those markers are the honest debt list, so they get a single
 * command instead of staying buried in diffs.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';

const SOURCE_EXTENSIONS = new Set([
  '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.vue', '.svelte', '.astro',
  '.py', '.go', '.rs', '.java', '.kt', '.kts', '.cs', '.rb', '.php', '.swift',
  '.m', '.mm', '.c', '.cc', '.cpp', '.h', '.hpp', '.lua', '.sh', '.ps1', '.sql',
]);

const SKIP_DIRECTORIES = new Set([
  'node_modules', '.git', '.sdd', '.codegraph', '.venv', 'venv', 'target',
  'dist', 'build', 'coverage', 'out', '.next', '.nuxt', 'vendor', 'scratch',
]);

const MARKER = /(?:^|[\s/*#])(shortcut|ponytail)\s*:\s*(.+)$/i;

/**
 * Scan a project for shortcut markers.
 * @param {string} root - project root.
 * @param {{ maxFiles?: number }} [options] - scan limits.
 * @returns {{ items: Array<{ file: string, line: number, marker: string, note: string }>, scanned: number, truncated: boolean }} result
 */
export function scanDebt(root, options = {}) {
  const maxFiles = Math.max(1, options.maxFiles ?? 1500);
  const items = [];
  let scanned = 0;
  let truncated = false;

  const stack = [root];
  while (stack.length > 0) {
    if (scanned >= maxFiles) {
      truncated = true;
      break;
    }
    const directory = stack.pop();
    let entries;
    try {
      entries = readdirSync(directory, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const full = join(directory, entry.name);

      if (entry.isDirectory()) {
        if (!SKIP_DIRECTORIES.has(entry.name)) stack.push(full);
        continue;
      }
      if (!SOURCE_EXTENSIONS.has(extname(entry.name).toLowerCase())) continue;

      scanned += 1;
      if (scanned > maxFiles) {
        truncated = true;
        break;
      }

      let text;
      try {
        text = readFileSync(full, 'utf8');
      } catch {
        continue;
      }
      if (!/shortcut\s*:|ponytail\s*:/i.test(text)) continue;

      // CRLF/CR 行尾会让 `.+$` 匹配不到标记，先统一成 LF 再按行扫描。
      const lines = text.replace(/\r\n?/g, '\n').split('\n');
      for (let index = 0; index < lines.length; index += 1) {
        const match = MARKER.exec(lines[index]);
        if (!match) continue;
        items.push({
          file: relative(root, full).replace(/\\/g, '/'),
          line: index + 1,
          marker: match[1].toLowerCase(),
          note: match[2].trim().slice(0, 240),
        });
      }
    }
  }

  items.sort((left, right) => left.file.localeCompare(right.file) || left.line - right.line);
  return { items, scanned, truncated };
}
