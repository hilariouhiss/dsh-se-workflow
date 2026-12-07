/**
 * Project knowledge base.
 *
 * The point is retrieval without context bloat: search returns the path and a
 * one-line summary, never the body. The model opens the file only when it needs
 * the full entry (PLAN §10 progressive disclosure).
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { ensureStateDir } from './state-dir.js';

const SUMMARY_LENGTH = 160;

/**
 * Knowledge directory for one project.
 * @param {string} root - project root.
 * @returns {string} directory path
 */
export function knowledgeDir(root) {
  return join(root, '.sdd', 'knowledge');
}

/**
 * Normalize line endings so Windows checkouts parse the same as POSIX ones.
 * @param {string} text - raw document.
 * @returns {string} normalized text
 */
function normalize(text) {
  return String(text ?? '').replace(/\r\n?/g, '\n');
}

/**
 * Pull the frontmatter triggers list out of an entry.
 * @param {string} frontmatter - text between the --- fences.
 * @returns {string[]} triggers
 */
function parseTriggers(frontmatter) {
  const triggers = [];
  let inTriggers = false;
  for (const line of frontmatter.split('\n')) {
    if (/^triggers:\s*$/.test(line)) {
      inTriggers = true;
      continue;
    }
    if (!inTriggers) continue;
    const item = /^\s*-\s*(.+?)\s*$/.exec(line);
    if (item) {
      triggers.push(item[1].trim());
      continue;
    }
    if (line.trim()) inTriggers = false;
  }
  return triggers;
}

/**
 * First non-heading line of the body, which is the summary.
 * @param {string} body - entry body.
 * @returns {string} summary line
 */
function firstLine(body) {
  for (const line of body.split('\n')) {
    const value = line.trim();
    if (value && !value.startsWith('#')) return value;
  }
  return '';
}

/**
 * Read one entry without exposing the body.
 * @param {string} root - project root.
 * @param {string} file - absolute entry path.
 * @returns {{ id: string, path: string, triggers: string[], summary: string }} entry
 */
export function parseEntry(root, file) {
  const text = normalize(readFileSync(file, 'utf8'));
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  const frontmatter = match ? match[1] : '';
  const body = (match ? match[2] : text).trim();
  return {
    id: file.split(/[\\/]/).pop().replace(/\.md$/, ''),
    path: relative(root, file).replace(/\\/g, '/'),
    triggers: parseTriggers(frontmatter),
    summary: firstLine(body).slice(0, SUMMARY_LENGTH),
  };
}

/**
 * List every knowledge entry, summaries only.
 * @param {string} root - project root.
 * @returns {Array<object>} entries
 */
export function listKnowledge(root) {
  const dir = knowledgeDir(root);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith('.md') && !name.startsWith('.'))
    .sort()
    .map((name) => parseEntry(root, join(dir, name)));
}

/**
 * Glob to RegExp, with `**` crossing separators and `*` staying inside one.
 * @param {string} glob - path glob.
 * @returns {RegExp} matcher
 */
function globToRegExp(glob) {
  const escaped = String(glob).replace(/[.+^${}()|[\]\\]/g, '\\$&');
  const pattern = escaped
    .replace(/\*\*/g, '\u0000')
    .replace(/\*/g, '[^/]*')
    .replace(/\u0000/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp(`^${pattern}$`, 'i');
}

/**
 * Find entries whose triggers match the query: keywords by substring, paths
 * by glob against the path-like tokens in the query.
 * @param {string} root - project root.
 * @param {string} query - free-text query.
 * @returns {Array<object>} matching entries (summaries only)
 */
export function searchKnowledge(root, query) {
  const value = String(query ?? '').trim();
  if (!value) return [];
  const tokens = value.split(/\s+/).filter(Boolean);
  return listKnowledge(root).filter((entry) =>
    entry.triggers.some((trigger) => {
      if (trigger.startsWith('path:')) {
        const pattern = globToRegExp(trigger.slice(5).trim());
        return tokens.some((token) => pattern.test(token));
      }
      return value.toLowerCase().includes(trigger.toLowerCase());
    }),
  );
}

/**
 * Write one knowledge entry.
 * @param {string} root - project root.
 * @param {{ title?: string, triggers?: string[], text?: string }} entry - entry input.
 * @returns {{ ok: boolean, id?: string, file?: string, error?: string }} result
 */
export function addKnowledge(root, { title, triggers, text } = {}) {
  const list = Array.isArray(triggers) ? triggers.map((value) => String(value).trim()).filter(Boolean) : [];
  if (list.length === 0) return { ok: false, error: 'knowledge add 需要 triggers（关键词或 path:<glob>）' };
  const unsafe = list.find((trigger) => /[\r\n\u0000-\u001f\u007f]/.test(trigger));
  if (unsafe) {
    return { ok: false, error: `knowledge add 的 triggers 不能包含换行或控制字符：${JSON.stringify(unsafe)}` };
  }
  const body = String(text ?? '').trim();
  if (!body) return { ok: false, error: 'knowledge add 需要正文 text' };

  ensureStateDir(root);
  const dir = knowledgeDir(root);
  mkdirSync(dir, { recursive: true });
  const base =
    String(title ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `k-${listKnowledge(root).length + 1}`;
  let id = base;
  let suffix = 1;
  while (existsSync(join(dir, `${id}.md`))) {
    suffix += 1;
    id = `${base}-${suffix}`;
  }
  const file = join(dir, `${id}.md`);
  const content = ['---', 'triggers:', ...list.map((trigger) => `  - ${trigger}`), '---', '', body, ''].join('\n');
  const temp = `${file}.${process.pid}.${Date.now().toString(36)}.tmp`;
  writeFileSync(temp, content, 'utf8');
  renameSync(temp, file);
  return { ok: true, id, file: relative(root, file).replace(/\\/g, '/') };
}
