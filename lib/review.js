/**
 * Two-phase review materials.
 *
 * A review that starts from the model's memory drifts. prepare() turns the
 * spec the user already confirmed into a checklist the reviewer cannot wander
 * away from: one entry per requirement/scenario, each with a stable id, so a
 * later review record can point at exactly what failed.
 *
 * The plugin prepares materials only; it never dispatches a subagent.
 */

import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { pendingDeviations } from './deviations.js';
import { parseTasks } from './openspec-state.js';
import { changeDocuments } from './provenance.js';
import { ensureStateDir } from './state-dir.js';
import { locateTasks } from './tasks.js';

const MARKER = /<!--\s*sdd:section\s+id=([\w.-]+)\s+status=(draft|confirmed)\s*-->/g;

/**
 * The fixed quality rubric. Dimensions stay comparable across batches; the
 * Ponytail view is P4's requirement, and the never-cut four are blockers.
 */
export const RUBRIC = {
  version: 1,
  dimensions: [
    { id: 'readability', name: '可读性' },
    { id: 'errors', name: '错误处理' },
    { id: 'boundaries', name: '边界条件' },
    { id: 'tests', name: '测试质量' },
    { id: 'style', name: '与既有风格一致性' },
  ],
  ponytail: [
    { id: 'deletable', name: '可删项' },
    { id: 'reuse', name: '未复用' },
    { id: 'overengineering', name: '过度工程' },
  ],
  blockers: ['信任边界校验', '防数据丢失的错误处理', '安全', '可访问性'],
  rule: 'blocker 必须修复后才能归档；suggestion 不阻断。',
};

/**
 * Split one document into its section bodies, in marker order.
 * @param {string} text - markdown document.
 * @returns {Array<{ id: string, status: string, body: string }>} sections
 */
function sectionsOf(text) {
  const markers = [];
  const pattern = new RegExp(MARKER.source, 'g');
  let match;
  while ((match = pattern.exec(text)) !== null) {
    markers.push({ id: match[1], status: match[2], start: match.index, end: match.index + match[0].length });
  }
  return markers.map((marker, index) => ({
    id: marker.id,
    status: marker.status,
    body: text.slice(marker.end, index + 1 < markers.length ? markers[index + 1].start : text.length),
  }));
}

/**
 * Build the checklist entries of one confirmed section.
 * @param {{ id: string, body: string }} section - confirmed section.
 * @returns {Array<object>} checklist entries
 */
function entriesOf(section) {
  const entries = [];
  let requirements = 0;
  let scenarios = 0;
  for (const line of section.body.split('\n')) {
    const requirement = /^###\s+Requirement:\s*(.+?)\s*$/.exec(line);
    if (requirement) {
      requirements += 1;
      entries.push({
        id: `S${section.id}-R${requirements}`,
        sectionId: section.id,
        kind: 'requirement',
        title: requirement[1],
        verdict: null,
      });
      continue;
    }
    const scenario = /^####\s+Scenario:\s*(.+?)\s*$/.exec(line);
    if (scenario) {
      scenarios += 1;
      entries.push({
        id: `S${section.id}-S${scenarios}`,
        sectionId: section.id,
        kind: 'scenario',
        title: scenario[1],
        verdict: null,
      });
    }
  }
  return entries;
}

/**
 * Prepare the two-phase review materials for one change.
 *
 * Only confirmed sections produce checklist entries: an unconfirmed section
 * has not been agreed with the user yet, so judging it would be premature.
 * @param {string} root - project root.
 * @param {string} [name] - change name; newest when omitted.
 * @returns {{ ok: boolean, change?: string, checklist?: Array<object>, rubric?: object, error?: string }} materials
 */
export function prepareReview(root, name) {
  const { change, documents } = changeDocuments(root, name);
  if (!change) return { ok: false, error: '找不到 change 文档（先创建 change 并写 spec）' };

  const checklist = [];
  let confirmed = 0;
  const ordered = [...documents].sort((left, right) => left.file.localeCompare(right.file));
  for (const document of ordered) {
    for (const section of sectionsOf(document.text)) {
      if (section.status !== 'confirmed') continue;
      confirmed += 1;
      checklist.push(...entriesOf(section));
    }
  }

  if (confirmed === 0) {
    return { ok: false, error: '没有已确认的 spec 段：先用 se section accept 确认，再生成审查材料' };
  }
  if (checklist.length === 0) {
    return { ok: false, error: '已确认的 spec 段里没有 requirement/scenario 断言' };
  }

  const ledger = readReviews(root);
  if (!ledger.ok) {
    return { ok: false, corrupt: true, error: `${ledger.error}；拒绝覆盖，先修复或删除该文件` };
  }
  const pending = { change, at: new Date().toISOString() };
  try {
    writeReviews(root, ledger.entries, pending);
  } catch (error) {
    return {
      ok: false,
      error: `审查材料已生成但无法写入审查账本：${String(error && error.message ? error.message : error)}`,
    };
  }

  return {
    ok: true,
    change,
    checklist,
    rubric: RUBRIC,
    pending,
  };
}

/**
 * Path of the review record for one project.
 * @param {string} root - project root.
 * @returns {string} reviews.json path
 */
export function reviewsPath(root) {
  return join(root, '.sdd', 'reviews.json');
}

/**
 * Read the ledger and say whether it is usable.
 *
 * A missing file is an empty ledger. A file that cannot be parsed is
 * corruption, not emptiness: the archive gate must not silently pass and a
 * record must not overwrite it (that would drop open blockers).
 * @param {string} root - project root.
 * @returns {{ ok: boolean, entries: Array<object>, corrupt?: boolean, error?: string }} state
 */
export function readReviews(root) {
  const file = reviewsPath(root);
  if (!existsSync(file)) return { ok: true, entries: [] };
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    if (!parsed || !Array.isArray(parsed.entries)) {
      return { ok: false, entries: [], corrupt: true, error: `审查记录格式无效：${file}` };
    }
    if (parsed.pending !== undefined && parsed.pending !== null) {
      const pending = parsed.pending;
      if (
        typeof pending !== 'object' ||
        Array.isArray(pending) ||
        typeof pending.change !== 'string' ||
        !pending.change
      ) {
        return { ok: false, entries: [], corrupt: true, error: `审查记录格式无效：${file}` };
      }
      return {
        ok: true,
        entries: parsed.entries,
        pending: {
          change: pending.change,
          at: typeof pending.at === 'string' ? pending.at : null,
        },
      };
    }
    return { ok: true, entries: parsed.entries };
  } catch {
    return { ok: false, entries: [], corrupt: true, error: `审查记录无法解析：${file}` };
  }
}

/**
 * Read review records; a missing file is empty and a corrupt one degrades to
 * an empty list for read-only callers. Mutating paths use readReviews().
 * @param {string} root - project root.
 * @returns {Array<object>} entries
 */
export function listReviews(root) {
  return readReviews(root).entries;
}

/**
 * Rewrite the record atomically so a reader never sees a half file.
 * @param {string} root - project root.
 * @param {Array<object>} entries - complete record list.
 * @returns {void}
 */
function writeReviews(root, entries, pending = null) {
  ensureStateDir(root);
  const file = reviewsPath(root);
  mkdirSync(dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now().toString(36)}.tmp`;
  try {
    const document = pending ? { version: 1, entries, pending } : { version: 1, entries };
    writeFileSync(temp, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
    renameSync(temp, file);
  } finally {
    try {
      rmSync(temp, { force: true });
    } catch {
      /* the rename already consumed it */
    }
  }
}

/**
 * Append one blocker or suggestion.
 * @param {string} root - project root.
 * @param {{ kind?: string, note?: string, taskId?: string, assertion?: string }} entry - finding input.
 * @returns {{ ok: boolean, entry?: object, error?: string }} result
 */
export function recordReview(root, { kind, note, taskId, assertion } = {}) {
  const wanted = String(kind ?? '').toLowerCase();
  if (wanted !== 'blocker' && wanted !== 'suggestion' && wanted !== 'pass') {
    return { ok: false, error: 'review record 需要 kind=blocker|suggestion|pass' };
  }
  const text = String(note ?? '').trim();
  if (!text) return { ok: false, error: 'review record 需要 note 说明结论' };
  const state = readReviews(root);
  if (!state.ok) {
    return { ok: false, corrupt: true, error: `${state.error}；拒绝覆盖，先修复或删除该文件` };
  }
  const entries = state.entries;
  const entry = {
    id: `R${entries.length + 1}`,
    kind: wanted,
    status: wanted === 'pass' ? 'resolved' : 'open',
    taskId: taskId ? String(taskId) : null,
    assertion: assertion ? String(assertion) : null,
    note: text.replace(/\s+/g, ' ').slice(0, 300),
    at: new Date().toISOString(),
  };
  writeReviews(root, [...entries, entry], null);
  return { ok: true, entry };
}

/**
 * Close one review record by id.
 * @param {string} root - project root.
 * @param {string} id - record id, e.g. R1.
 * @returns {{ ok: boolean, entry?: object, error?: string }} result
 */
export function resolveReview(root, id) {
  const wanted = String(id ?? '').trim().toUpperCase();
  if (!/^R\d+$/.test(wanted)) return { ok: false, error: '审查记录 id 必须是 R<数字>' };
  const state = readReviews(root);
  if (!state.ok) return { ok: false, corrupt: true, error: `${state.error}；先修复或删除该文件` };
  const entries = state.entries;
  const entry = entries.find((item) => item.id === wanted);
  if (!entry) return { ok: false, error: `找不到审查记录 ${wanted}` };
  if (entry.status === 'resolved') return { ok: true, entry };
  entry.status = 'resolved';
  writeReviews(root, entries, state.pending ?? null);
  return { ok: true, entry };
}

/**
 * Open findings, split by severity.
 * @param {string} root - project root.
 * @returns {{ blockers: number, suggestions: number, blockerIds: string[], suggestionIds: string[] }} findings
 */
export function reviewFindings(root) {
  const state = readReviews(root);
  const open = state.entries.filter((entry) => entry.status !== 'resolved');
  const blockers = open.filter((entry) => entry.kind === 'blocker');
  const suggestions = open.filter((entry) => entry.kind === 'suggestion');
  return {
    blockers: blockers.length,
    suggestions: suggestions.length,
    blockerIds: blockers.map((entry) => entry.id),
    suggestionIds: suggestions.map((entry) => entry.id),
    corrupt: !state.ok,
    error: state.ok ? null : state.error,
    pending: state.ok ? state.pending ?? null : null,
  };
}

/**
 * Whether archive may run: an unrecorded review conclusion, unresolved
 * blockers, unrecorded material deviations, and unfinished atomic tasks all
 * stop it.
 * @param {string} root - project root.
 * @param {string} [name] - change name; newest when omitted.
 * @returns {{ ok: boolean, blockers?: string[], deviations?: string[], tasks?: { done: number, total: number }, error?: string }} gate
 */
export function archiveGate(root, name) {
  const findings = reviewFindings(root);
  if (findings.corrupt) {
    return { ok: false, corrupt: true, error: `${findings.error}；先修复或删除 reviews.json 再归档` };
  }
  if (findings.blockers > 0) {
    return {
      ok: false,
      blockers: findings.blockerIds,
      error: `存在 ${findings.blockers} 条未解决 blocker（${findings.blockerIds.join('、')}）：先 se review resolve 关闭再归档`,
    };
  }
  if (findings.pending && (!findings.pending.change || findings.pending.change === name)) {
    return {
      ok: false,
      pending: findings.pending,
      error: `change ${findings.pending.change || name} 的审查结论未记录：先 se review record（无发现用 kind=pass）再归档`,
    };
  }
  const pending = pendingDeviations(root).filter((entry) => entry.material);
  if (pending.length > 0) {
    const ids = pending.map((entry) => entry.id).join('、');
    return {
      ok: false,
      deviations: pending.map((entry) => entry.id),
      error: `存在 ${pending.length} 条未解决的 material 偏差（${ids}）：先在 spec 中修正并 resolve 再归档`,
    };
  }
  const located = locateTasks(root, name);
  if (located.path) {
    const progress = parseTasks(readFileSync(located.path, 'utf8'));
    if (progress.total > 0 && progress.done < progress.total) {
      return {
        ok: false,
        tasks: { done: progress.done, total: progress.total },
        error: `任务清单 ${progress.done}/${progress.total} 未完成：先勾完再归档`,
      };
    }
  }
  return { ok: true };
}
