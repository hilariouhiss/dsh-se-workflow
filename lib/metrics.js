/**
 * Workflow metrics.
 *
 * Numbers are derived from the files the workflow already writes (the deviation
 * ledger, the review record, the gate event log); there is no separate store.
 */

import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { listDeviations } from './deviations.js';
import { listReviews } from './review.js';
import { ensureStateDir } from './state-dir.js';

/**
 * Gate event log for one project.
 * @param {string} root - project root.
 * @returns {string} log path
 */
export function gateEventsPath(root) {
  return join(root, '.sdd', 'gate.jsonl');
}

/**
 * Read gate events; a missing or torn file is an empty log.
 * @param {string} root - project root.
 * @returns {Array<object>} events
 */
export function readGateEvents(root) {
  const file = gateEventsPath(root);
  if (!existsSync(file)) return [];
  const events = [];
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const value = line.trim();
    if (!value) continue;
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object') events.push(parsed);
    } catch {
      /* a torn line is not an event */
    }
  }
  return events;
}

/**
 * Append one gate decision; never throws into the gate.
 * @param {string} root - project root.
 * @param {{ hit?: boolean, mode?: string, file?: string }} event - decision.
 * @returns {void}
 */
export function recordGateEvent(root, { hit, mode, file } = {}) {
  ensureStateDir(root);
  const line = `${JSON.stringify({
    at: new Date().toISOString(),
    hit: Boolean(hit),
    mode: String(mode ?? ''),
    file: String(file ?? ''),
  })}\n`;
  appendFileSync(gateEventsPath(root), line, 'utf8');
}

/**
 * Compute the four workflow metrics and the formulas behind them.
 * @param {string} root - project root.
 * @returns {object} metrics
 */
export function collectMetrics(root) {
  const deviations = listDeviations(root);
  const reviews = listReviews(root);
  const events = readGateEvents(root);

  const counts = new Map();
  const deviationTasks = new Set();
  const countTask = (taskId) => {
    if (!taskId || taskId === '-') return;
    counts.set(taskId, (counts.get(taskId) ?? 0) + 1);
  };
  for (const entry of deviations) {
    if (entry.taskId && entry.taskId !== '-') deviationTasks.add(entry.taskId);
    countTask(entry.taskId);
  }
  for (const entry of reviews) countTask(entry.taskId);

  const tasks = counts.size;
  const reopened = [...counts.values()].filter((count) => count >= 2).length;
  const materialTasks = new Set(
    deviations
      .filter((entry) => entry.material && entry.taskId && entry.taskId !== '-')
      .map((entry) => entry.taskId),
  );
  const blockers = reviews.filter((entry) => entry.kind === 'blocker' && entry.status !== 'resolved').length;
  const hits = events.filter((event) => event.hit).length;

  return {
    taskReopenRate: tasks ? reopened / tasks : 0,
    specDeviationRate: deviationTasks.size ? materialTasks.size / deviationTasks.size : 0,
    blockers,
    gateHitRate: events.length ? hits / events.length : 0,
    tasks,
    deviations: deviations.length,
    reviews: reviews.length,
    gateEvents: events.length,
    formula: {
      taskReopenRate: '被 ≥2 条偏差/审查记录覆盖的 task 数 / 被任一记录覆盖的 task 数',
      specDeviationRate: '有 material 偏差的 task 数 / 被偏差覆盖的 task 数',
      blockers: 'reviews.json 中 open 状态的 blocker 条数',
      gateHitRate: '命中判定次数 / 门禁事件总数',
    },
  };
}
