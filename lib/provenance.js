/**
 * Provenance.
 *
 * A spec may only claim what the code actually says. Claims about the current
 * state cite `path#symbol`; this module checks that the file exists and that the
 * symbol is real. With a codegraph index the check asks the graph (exact); without
 * one it falls back to a name match inside the file and marks itself degraded, so
 * a green result never overstates what was verified.
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, normalize, relative } from 'node:path';
import { quoteArgument, resolveCli, runCli } from './doctor.js';
import { changeSummary } from './openspec-state.js';

const require = createRequire(import.meta.url);
const { execFileSync } = require('node:child_process');

const REFERENCE = /`([^`\s)]+?)`/g;
const SYMBOL_TAIL = /^[A-Za-z_$][\w$.:]*$/;
const SOURCE_EXT = /\.(rs|ts|tsx|js|mjs|cjs|vue|svelte|json|toml|ya?ml|md|css|sql|proto|lock)$/i;
const MAX_REFERENCES = 60;
const MAX_JSON = 2 * 1024 * 1024;
const PROJECT_ROOTS = new Set([
  'src', 'lib', 'apps', 'packages', 'crates', 'openspec', 'docs', 'test', 'tests',
  'scripts', 'scratch', '.agents', '.sdd', '.github', 'config', 'server', 'client',
  'web', 'app', 'api',
]);

/**
 * Whether a backticked span names a repository path rather than a symbol.
 *
 * Existence claims ("this file does not exist") have no symbol to cite, so they
 * cite the path itself; an exact filesystem check is still machine-verifiable.
 * @param {string} span - text inside backticks.
 * @returns {boolean} looks like a path
 */
function looksLikePath(span) {
  if (!/^[\w.@/-]+$/.test(span)) return false;
  // A citation is root-relative with at least two segments. A bare `keymap.rs`
  // in prose is a mention, not a citation, and must not fail the lint.
  const segments = span.split('/').filter(Boolean);
  if (segments.length < 2) return false;
  if (span.endsWith('/')) return true;
  if (SOURCE_EXT.test(span)) return true;
  return PROJECT_ROOTS.has(segments[0].toLowerCase());
}

/**
 * Pull citations out of a document.
 * @param {string} text - markdown.
 * @returns {Array<{ kind: 'symbol'|'path', ref: string, file: string, symbol?: string, line: number }>} references
 */
export function extractReferences(text) {
  const body = String(text ?? '');
  const found = [];
  const pattern = new RegExp(REFERENCE.source, 'g');
  let match;
  while ((match = pattern.exec(body)) !== null) {
    const span = match[1];
    const line = body.slice(0, match.index).split('\n').length;
    const hash = span.lastIndexOf('#');
    if (hash > 0 && SYMBOL_TAIL.test(span.slice(hash + 1))) {
      found.push({ kind: 'symbol', ref: span, file: span.slice(0, hash), symbol: span.slice(hash + 1), line });
    } else if (looksLikePath(span)) {
      found.push({ kind: 'path', ref: span, file: span, line });
    } else {
      continue;
    }
    if (found.length >= MAX_REFERENCES) break;
  }
  return found;
}

/**
 * Whether the project has a codegraph index to ask.
 * @param {string} root - project root.
 * @returns {boolean} indexed
 */
export function hasIndex(root) {
  return existsSync(join(root, '.codegraph'));
}

/**
 * Ask codegraph for a symbol declaration in one file.
 * @param {string} root - project root.
 * @param {string} file - project-relative file.
 * @param {string} symbol - symbol name.
 * @returns {'found' | 'missing' | 'unavailable'} verdict
 */
function queryGraph(root, file, symbol) {
  const target = symbol.split(/[.:]/).pop() || symbol;
  const result = runCliSync('codegraph', ['query', target, '--json', '--path', root], root);
  if (!result.ok) return 'unavailable';
  let parsed;
  try {
    parsed = JSON.parse(result.stdout);
  } catch {
    return 'unavailable';
  }
  if (!Array.isArray(parsed)) return 'unavailable';

  const wanted = normalize(file).replace(/\\/g, '/');
  const hit = parsed.some((entry) => {
    const node = entry && entry.node;
    if (!node) return false;
    const sameFile = String(node.filePath ?? '').replace(/\\/g, '/').endsWith(wanted);
    const sameName = node.name === target || node.qualifiedName === symbol || String(node.qualifiedName ?? '').endsWith(`.${target}`);
    return sameFile && sameName;
  });
  return hit ? 'found' : 'missing';
}

/**
 * Async graph query for the lint path; keeps the Host event loop free.
 * @param {string} root - project root.
 * @param {string} file - project-relative file.
 * @param {string} symbol - symbol name.
 * @returns {Promise<'found' | 'missing' | 'unavailable'>} verdict
 */
async function queryGraphAsync(root, file, symbol) {
  const target = symbol.split(/[.:]/).pop() || symbol;
  const result = await runCli('codegraph', ['query', target, '--json', '--path', root], root, 20_000);
  if (!result.ok) return 'unavailable';
  let parsed;
  try {
    parsed = JSON.parse(result.stdout);
  } catch {
    return 'unavailable';
  }
  if (!Array.isArray(parsed)) return 'unavailable';

  const wanted = normalize(file).replace(/\\/g, '/');
  const hit = parsed.some((entry) => {
    const node = entry && entry.node;
    if (!node) return false;
    const sameFile = String(node.filePath ?? '').replace(/\\/g, '/').endsWith(wanted);
    const sameName =
      node.name === target ||
      node.qualifiedName === symbol ||
      String(node.qualifiedName ?? '').endsWith(`.${target}`);
    return sameFile && sameName;
  });
  return hit ? 'found' : 'missing';
}

/**
 * Synchronous CLI call with a short budget; never throws.
 * @param {string} name - executable.
 * @param {string[]} args - arguments.
 * @param {string} cwd - working directory.
 * @returns {{ ok: boolean, stdout: string }} result
 */
function runCliSync(name, args, cwd) {
  // One spawn per citation is already the expensive part; a blocking call keeps
  // `sdd lint` simple and still bounded by the timeout below.
  const isWindows = process.platform === 'win32';
  const executable = resolveCli(name);
  try {
    const stdout = execFileSync(
      isWindows ? process.env.ComSpec || 'cmd.exe' : executable,
      isWindows
        ? ['/d', '/s', '/c', `"${[executable, ...args].map(quoteArgument).join(' ')}"`]
        : args,
      {
        cwd,
        timeout: 20_000,
        windowsHide: true,
        windowsVerbatimArguments: isWindows,
        maxBuffer: MAX_JSON,
        encoding: 'utf8',
      },
    );
    return { ok: true, stdout };
  } catch (error) {
    return { ok: false, stdout: String(error && error.stdout ? error.stdout : '') };
  }
}

/**
 * Verify one citation.
 * @param {string} root - project root.
 * @param {string} file - project-relative file.
 * @param {string} symbol - symbol name.
 * @param {{ indexed: boolean }} options - capability flags.
 * @returns {{ status: 'ok' | 'file-missing' | 'symbol-missing' | 'degraded-ok' | 'degraded-missing', degraded: boolean }} verdict
 */
export function verifyReference(root, file, symbol, options) {
  const absolute = join(root, file);
  if (!existsSync(absolute)) {
    return { status: 'file-missing', degraded: false };
  }

  if (options.indexed) {
    const verdict = queryGraph(root, file, symbol);
    if (verdict === 'found') return { status: 'ok', degraded: false };
    if (verdict === 'missing') return { status: 'symbol-missing', degraded: false };
    // fall through: the graph answered but could not be used
  }

  let text;
  try {
    text = readFileSync(absolute, 'utf8');
  } catch {
    return { status: 'file-missing', degraded: false };
  }
  const leaf = symbol.split(/[.:]/).pop() || symbol;
  const escaped = leaf.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hit = new RegExp(`(^|[^\\w$])${escaped}([^\\w$]|$)`).test(text);
  return { status: hit ? 'degraded-ok' : 'degraded-missing', degraded: true };
}

/**
 * Async twin of `verifyReference` for the lint path.
 * @param {string} root - project root.
 * @param {string} file - project-relative file.
 * @param {string} symbol - symbol name.
 * @param {{ indexed: boolean }} options - capability flags.
 * @returns {Promise<{ status: string, degraded: boolean }>} verdict
 */
export async function verifyReferenceAsync(root, file, symbol, options) {
  const absolute = join(root, file);
  if (!existsSync(absolute)) {
    return { status: 'file-missing', degraded: false };
  }

  if (options.indexed) {
    const verdict = await queryGraphAsync(root, file, symbol);
    if (verdict === 'found') return { status: 'ok', degraded: false };
    if (verdict === 'missing') return { status: 'symbol-missing', degraded: false };
    // fall through: the graph answered but could not be used
  }

  let text;
  try {
    text = readFileSync(absolute, 'utf8');
  } catch {
    return { status: 'file-missing', degraded: false };
  }
  const leaf = symbol.split(/[.:]/).pop() || symbol;
  const escaped = leaf.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hit = new RegExp(`(^|[^\\w$])${escaped}([^\\w$]|$)`).test(text);
  return { status: hit ? 'degraded-ok' : 'degraded-missing', degraded: true };
}

/**
 * Verify every citation in one document.
 * @param {string} root - project root.
 * @param {string} text - document body.
 * @param {{ indexed?: boolean, cache?: Map<string, object> }} [options] - flags and a shared cache.
 * @returns {{ checked: number, failures: Array<object>, degraded: boolean }} result
 */
export function verifyDocument(root, text, options = {}) {
  const indexed = options.indexed ?? hasIndex(root);
  const cache = options.cache ?? new Map();
  const failures = [];
  let degraded = false;
  const references = extractReferences(text);

  for (const reference of references) {
    const key = reference.ref;
    let verdict = cache.get(key);
    if (!verdict) {
      verdict =
        reference.kind === 'path'
          ? existsSync(join(root, reference.file))
            ? { status: 'ok', degraded: false }
            : { status: 'file-missing', degraded: false }
          : verifyReference(root, reference.file, reference.symbol, { indexed });
      cache.set(key, verdict);
    }
    if (verdict.degraded) degraded = true;
    if (verdict.status === 'file-missing') {
      failures.push({ ...reference, reason: '路径不存在', degraded: verdict.degraded });
    } else if (verdict.status === 'symbol-missing' || verdict.status === 'degraded-missing') {
      failures.push({ ...reference, reason: '符号在该文件中找不到', degraded: verdict.degraded });
    }
  }

  return { checked: references.length, failures, degraded };
}

/**
 * Async twin of `verifyDocument`: graph queries run with a small concurrency
 * limit instead of blocking the Host for every citation.
 * @param {string} root - project root.
 * @param {string} text - document body.
 * @param {{ indexed?: boolean, cache?: Map<string, object> }} [options] - flags and a shared cache.
 * @returns {Promise<{ checked: number, failures: Array<object>, degraded: boolean }>} result
 */
export async function verifyDocumentAsync(root, text, options = {}) {
  const indexed = options.indexed ?? hasIndex(root);
  const cache = options.cache ?? new Map();
  const references = extractReferences(text);
  const failures = [];
  let degraded = false;
  const verdicts = [];

  for (let index = 0; index < references.length; index += 4) {
    const chunk = references.slice(index, index + 4);
    verdicts.push(
      ...(await Promise.all(
        chunk.map(async (reference) => {
          const key = reference.ref;
          let verdict = cache.get(key);
          if (!verdict) {
            verdict =
              reference.kind === 'path'
                ? existsSync(join(root, reference.file))
                  ? { status: 'ok', degraded: false }
                  : { status: 'file-missing', degraded: false }
                : await verifyReferenceAsync(root, reference.file, reference.symbol, { indexed });
            cache.set(key, verdict);
          }
          return { reference, verdict };
        }),
      )),
    );
  }

  for (const { reference, verdict } of verdicts) {
    if (verdict.degraded) degraded = true;
    if (verdict.status === 'file-missing') {
      failures.push({ ...reference, reason: '路径不存在', degraded: verdict.degraded });
    } else if (verdict.status === 'symbol-missing' || verdict.status === 'degraded-missing') {
      failures.push({ ...reference, reason: '符号在该文件中找不到', degraded: verdict.degraded });
    }
  }

  return { checked: references.length, failures, degraded };
}
/**
 * List the markdown documents of one change, excluding the task list.
 * @param {string} root - project root.
 * @param {string} [name] - change name; newest when omitted.
 * @returns {{ change: string | null, documents: Array<{ file: string, text: string }> }} documents
 */
export function changeDocuments(root, name) {
  const changes = join(root, 'openspec', 'changes');
  if (!existsSync(changes)) return { change: null, documents: [] };

  const change = name ?? changeSummary(root)?.name ?? null;
  if (!change) return { change: null, documents: [] };

  const base = join(changes, change);
  const documents = [];
  const walk = (directory, depth) => {
    if (depth > 4) return;
    let entries;
    try {
      entries = readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(full, depth + 1);
        continue;
      }
      if (!entry.name.endsWith('.md')) continue;
      if (entry.name === 'tasks.md') continue;
      documents.push({ file: relative(root, full).replace(/\\/g, '/'), text: readFileSync(full, 'utf8') });
    }
  };
  walk(base, 0);
  return { change, documents };
}
