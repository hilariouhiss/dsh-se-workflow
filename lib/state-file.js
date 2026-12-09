/**
 * 状态快照：把当前 se 状态落到 `.sdd/state.json`，供 Web 面板读取。
 *
 * 快照是派生数据，不是真源；组装失败或写盘失败都不能影响工具结果。
 * `revision` 只在内容变化时递增，避免面板刷新时重复打开同一份待审文档。
 */

import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, normalize, relative } from 'node:path';

import { autonomyLabel, stopPoints } from './autonomy.js';
import { pendingDeviations } from './deviations.js';
import { changeSummary } from './openspec-state.js';
import { listSections } from './sections.js';
import { ensureStateDir } from './state-dir.js';

export const SNAPSHOT_VERSION = 1;

/** 快照文件相对项目根的位置。 */
export const SNAPSHOT_PATH = '.sdd/state.json';

/** 只由当前动作决定、不随证据沿用的缺口。 */
const TRANSIENT_GAPS = new Set(['review-record']);

/**
 * Snapshot path for one session, or the project-wide default.
 * @param {string} root - project root.
 * @param {string | null} [sessionId] - agent/session id.
 * @returns {string} absolute snapshot path
 */
export function snapshotPath(root, sessionId = null) {
  if (!sessionId) return join(root, SNAPSHOT_PATH);
  const safe = String(sessionId).replace(/[^\w.-]+/g, '-').slice(0, 80) || 'anonymous';
  return join(root, '.sdd', 'sessions', `${safe}.json`);
}

/**
 * 把项目内路径规范成根相对路径；绝对路径和越界路径返回 null。
 * @param {string} root - project root.
 * @param {string} path - candidate path.
 * @returns {string | null} safe relative path, or null
 */
function safeRelative(root, path) {
  if (!path || isAbsolute(path)) return null;
  const absolute = normalize(join(root, path));
  const rel = relative(root, absolute);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) return null;
  return rel.replace(/\\/g, '/');
}

/**
 * 推导当前最需要用户看的一条待审项。
 *
 * 优先级：draft spec 段 > 刚写的 tasks > material 偏差。
 * @param {string} root - project root.
 * @param {{ previousTasksMtime?: number | null }} [options] - previous snapshot's tasks.md mtime.
 * @returns {{ kind: string, path: string, section?: string, reason: string } | null} review
 */
export function deriveReview(root, { previousTasksMtime = null } = {}) {
  const change = changeSummary(root);
  const sections = listSections(root, change?.name ?? undefined);
  const deviations = pendingDeviations(root);

  const draft = sections.sections.find((section) => section.status === 'draft');
  if (draft) {
    const path = safeRelative(root, draft.file);
    if (path) {
      return { kind: 'spec-section', path, section: draft.id, reason: `段 ${draft.id} 待确认` };
    }
  }

  if (change && change.total > 0 && change.done === 0) {
    const path = `openspec/changes/${change.name}/tasks.md`;
    if (existsSync(join(root, path))) {
      // 只有 tasks.md 的 mtime 比上一份快照记录的新才提醒；与 updatedAt 比较会
      // 在 Windows 的亚毫秒粒度下抖动。
      const mtime = Math.floor(statSync(join(root, path)).mtimeMs);
      const touched = previousTasksMtime === null || mtime > previousTasksMtime;
      if (touched) return { kind: 'tasks', path, reason: '任务清单待确认' };
    }
  }

  const material = deviations.find((record) => record.material);
  if (material && existsSync(join(root, '.sdd', 'deviations.md'))) {
    return {
      kind: 'deviation',
      path: '.sdd/deviations.md',
      reason: `material 偏差 ${material.id} 未解决`,
    };
  }

  return null;
}

/**
 * 稳定的 JSON 表示，用于判断快照内容是否变化。
 * @param {unknown} value - any JSON value.
 * @returns {string} stable serialization
 */
function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stable(value[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

/**
 * 去掉随时间变化的字段，得到可比较的内容。
 * @param {object | null} snapshot - previous snapshot.
 * @returns {object | null} content without revision/updatedAt
 */
function contentOf(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return null;
  const { revision, updatedAt, ...content } = snapshot;
  return content;
}

/**
 * 组装快照；内容没变时复用上一份 quick revision。
 * @param {{ root: string, status: object, autonomy: string, now?: Date, previous?: object | null, sessionId?: string | null }} input - snapshot inputs.
 * @returns {object} snapshot
 */
export function buildSnapshot({
  root,
  status,
  autonomy,
  autoOpenReview = true,
  now = new Date(),
  previous = null,
  sessionId = null,
}) {
  const current = status ?? {};
  const change = changeSummary(root);
  const sections = listSections(root, change?.name ?? undefined);
  const deviations = pendingDeviations(root);
  const tasksPath = change
    ? join(root, 'openspec', 'changes', change.name, 'tasks.md')
    : null;
  const tasksMtime =
    tasksPath && existsSync(tasksPath) ? Math.floor(statSync(tasksPath).mtimeMs) : null;

  // 回合状态会在新需求时清零；面板要回答的是“这个 change 做到哪一步”。
  // 同一 change 且本回合没有新证据时，沿用上一份快照的证据与缺口。
  const currentEvidence = current.evidence ?? { red: 0, green: 0, manual: 0 };
  const previousEvidence = previous?.evidence ?? null;
  const previousChange = previous?.change ?? null;
  const sameChange = Boolean(change && previousChange && previousChange.name === change.name);
  const currentEmpty =
    (currentEvidence.red ?? 0) === 0 &&
    (currentEvidence.green ?? 0) === 0 &&
    (currentEvidence.manual ?? 0) === 0;
  const previousHasEvidence = Boolean(
    previousEvidence &&
      ((previousEvidence.red ?? 0) > 0 ||
        (previousEvidence.green ?? 0) > 0 ||
        (previousEvidence.manual ?? 0) > 0),
  );
  const inherited = sameChange && currentEmpty && previousHasEvidence;
  const evidence = inherited ? { ...previousEvidence } : currentEvidence;
  const baseMissing =
    inherited && Array.isArray(previous.missing) ? previous.missing : (current.missing ?? []);
  const currentGaps = (current.missing ?? []).filter((id) => TRANSIENT_GAPS.has(id));
  const missing = [
    ...new Set([
      ...(Array.isArray(baseMissing) ? baseMissing : []).filter((id) => !TRANSIENT_GAPS.has(id)),
      ...currentGaps,
    ]),
  ];

  const content = {
    version: SNAPSHOT_VERSION,
    root: normalize(root).replace(/\\/g, '/'),
    sessionId: sessionId ?? null,
    autonomy,
    autonomyLabel: autonomyLabel(autonomy),
    stops: stopPoints(autonomy),
    autoOpenReview: autoOpenReview !== false,
    tier: current.tier ?? null,
    stage: current.stage ?? null,
    evidence: current.evidence ?? { red: 0, green: 0, manual: 0 },
    evidence,
    gates: current.gates ?? {},
    missing,
    next: current.next ?? null,
    sourceFiles: current.sourceFiles ?? 0,
    sourceLines: current.sourceLines ?? 0,
    change: change
      ? { name: change.name, done: change.done, total: change.total, open: change.open }
      : null,
    tasksMtime,
    sections: { drafts: sections.drafts, confirmed: sections.confirmed },
    deviations: deviations.map((record) => ({
      id: record.id,
      taskId: record.taskId ?? record.task ?? null,
      material: Boolean(record.material),
      note: record.note ?? '',
    })),
    review: deriveReview(root, { previousTasksMtime: previous?.tasksMtime ?? null }),
  };

  const prior = previous ?? readSnapshot(root);
  const same = prior !== null && stable(contentOf(prior)) === stable(content);
  const revision = same ? Number(prior.revision) || 1 : (Number(prior?.revision) || 0) + 1;

  return { ...content, revision, updatedAt: now.toISOString() };
}

/**
 * 原子写入 `.sdd/state.json`；Windows 上读端可能短暂占用文件，rename 会 EPERM，重试几次。
 * @param {string} root - project root.
 * @param {object} snapshot - snapshot value.
 * @returns {Promise<{ ok: boolean, path?: string, error?: string }>} result
 */
export async function writeSnapshot(root, snapshot, sessionId = null) {
  const target = snapshotPath(root, sessionId);
  const directory = dirname(target);
  let lastError = null;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const temp = join(directory, `state.json.${process.pid}.${Date.now().toString(36)}.${attempt}.tmp`);
    try {
      ensureStateDir(root);
      mkdirSync(directory, { recursive: true });
      writeFileSync(temp, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
      renameSync(temp, target);
      return { ok: true, path: target };
    } catch (error) {
      lastError = error;
      try {
        rmSync(temp, { force: true });
      } catch {
        /* 清理失败不覆盖原始错误 */
      }
      if (attempt < 5) {
        await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
      }
    }
  }
  return { ok: false, error: String(lastError && lastError.message ? lastError.message : lastError) };
}

/**
 * 读取上一次快照；不存在或损坏时返回 null。
 * @param {string} root - project root.
 * @returns {object | null} snapshot
 */
export function readSnapshot(root, sessionId = null) {
  try {
    return JSON.parse(readFileSync(snapshotPath(root, sessionId), 'utf8'));
  } catch {
    return null;
  }
}
