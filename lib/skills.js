/**
 * Bundled skill pack.
 *
 * Skills ship as Markdown inside this package and are registered as runtime
 * skill contributions, so discovery never depends on where the user's project
 * sits and never collides with the openspec skills in `.agents/skills/`.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const SKILLS_ROOT = join(HERE, '..', 'skills');

/**
 * Split YAML frontmatter from a skill body.
 *
 * Handles folded (`>`) and literal (`|`) block scalars: upstream skill files use
 * them for multi-line descriptions, and a naive one-line parser would record `>`
 * as the description.
 * @param {string} raw - file contents.
 * @returns {{ fields: Record<string, string>, body: string }} parts
 */
export function splitFrontmatter(raw) {
  const text = String(raw ?? '').replace(/^\uFEFF/, '');
  if (!text.startsWith('---')) return { fields: {}, body: text.trim() };
  const end = text.indexOf('\n---', 3);
  if (end === -1) return { fields: {}, body: text.trim() };
  const head = text.slice(3, end).trim();
  const body = text.slice(end + 4).trim();

  const fields = {};
  const lines = head.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(lines[index]);
    if (!match) continue;
    const key = match[1];
    const value = match[2].trim();
    if (/^[>|][+-]?$/.test(value)) {
      const collected = [];
      let next = index + 1;
      while (next < lines.length && /^\s+\S/.test(lines[next])) {
        collected.push(lines[next].trim());
        next += 1;
      }
      fields[key] = collected.join(value.startsWith('|') ? '\n' : ' ');
      index = next - 1;
      continue;
    }
    fields[key] = value.replace(/^["']|["']$/g, '');
  }
  return { fields, body };
}

/**
 * Read every `<skills>/<name>/SKILL.md` into a registration input.
 * @returns {Array<{ name: string, description: string, whenToUse?: string, content: string, resourceBase: object }>} skills
 */
export function loadSkillPack() {
  if (!existsSync(SKILLS_ROOT)) return [];
  const skills = [];
  for (const entry of readdirSync(SKILLS_ROOT, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const directory = join(SKILLS_ROOT, entry.name);
    const file = join(directory, 'SKILL.md');
    if (!existsSync(file)) continue;
    const { fields, body } = splitFrontmatter(readFileSync(file, 'utf8'));
    const name = fields.name || entry.name;
    if (!body) continue;
    skills.push({
      name,
      description: fields.description || fields.name || entry.name,
      ...(fields.whenToUse ? { whenToUse: fields.whenToUse } : {}),
      content: body,
      source: 'custom',
      resourceBase: { kind: 'directory', path: directory },
    });
  }
  return skills;
}
