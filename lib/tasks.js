/**
 * Atomic task documents.
 *
 * A task is one independently verifiable diff. The parser enforces the shape
 * the plan promises: a stable id, concrete file paths, and a completion
 * criterion that is an executable command rather than an adjective.
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const REQUIRED_FIELDS = ['文件', '动作', '完成标准', '依赖', '预期挡位', '回滚'];
const TIERS = new Set(['s', 'm', 'l']);

/**
 * Normalize line endings so Windows checkouts parse the same as POSIX ones.
 * @param {string} text - raw document.
 * @returns {string} normalized text
 */
function normalize(text) {
  return String(text ?? '').replace(/\r\n?/g, '\n');
}

/**
 * Parse `### T1 · title` blocks into structured tasks.
 * @param {string} text - tasks document.
 * @returns {Array<{ id: string, title: string, fields: Record<string, string> }>} tasks
 */
export function parseTaskDocument(text) {
  const lines = normalize(text).split('\n');
  const tasks = [];
  let current = null;

  for (const line of lines) {
    const heading = /^###\s+(T\d+)\s*[·:：-]\s*(.+?)\s*$/.exec(line);
    if (heading) {
      current = { id: heading[1], title: heading[2], fields: {} };
      tasks.push(current);
      continue;
    }
    if (/^#{1,2}\s/.test(line)) {
      current = null;
      continue;
    }
    if (!current) continue;
    const field = /^\s*-\s*(?:\*\*)?([^:：*]+?)(?:\*\*)?\s*[:：]\s*(.*)$/.exec(line);
    if (field) current.fields[field[1].trim()] = field[2].trim();
  }

  return tasks;
}

/**
 * Lint parsed tasks against the six-field contract.
 * @param {Array<{ id: string, fields: Record<string, string> }>} tasks - parsed tasks.
 * @returns {Array<{ task: string, code: string, message: string }>} violations
 */
export function lintTasks(tasks) {
  const ids = new Set(tasks.map((task) => task.id));
  const violations = [];

  if (tasks.length === 0) {
    violations.push({ task: '-', code: 'no-tasks', message: '没有找到形如 `### T1 · 标题` 的原子任务' });
    return violations;
  }

  for (const task of tasks) {
    for (const key of REQUIRED_FIELDS) {
      if (!task.fields[key]) {
        violations.push({ task: task.id, code: 'missing-field', message: `${task.id} 缺少字段：${key}` });
      }
    }

    const done = task.fields['完成标准'];
    if (done && !/`[^`]+`/.test(done)) {
      violations.push({
        task: task.id,
        code: 'no-command',
        message: `${task.id} 的完成标准里没有可执行命令（用反引号包起来）`,
      });
    }

    const dependency = task.fields['依赖'];
    if (dependency && !/^(无|none|-|—)$/i.test(dependency)) {
      for (const reference of dependency.match(/T\d+/g) ?? []) {
        if (!ids.has(reference)) {
          violations.push({
            task: task.id,
            code: 'unknown-dependency',
            message: `${task.id} 依赖不存在的任务 ${reference}`,
          });
        }
      }
    }

    const tier = task.fields['预期挡位'];
    if (tier && !TIERS.has(tier.trim().toLowerCase())) {
      violations.push({
        task: task.id,
        code: 'bad-tier',
        message: `${task.id} 的预期挡位必须是 S/M/L`,
      });
    }

    const files = task.fields['文件'];
    if (files && files.trim().length < 3) {
      violations.push({ task: task.id, code: 'bad-files', message: `${task.id} 的文件字段太模糊` });
    }
  }

  return violations;
}

/**
 * Locate the tasks document of one change, newest change when unnamed.
 * @param {string} root - project root.
 * @param {string} [name] - change name.
 * @returns {{ change: string | null, path: string | null }} location
 */
export function locateTasks(root, name) {
  const changes = join(root, 'openspec', 'changes');
  if (!existsSync(changes)) return { change: null, path: null };

  if (name) {
    const file = join(changes, name, 'tasks.md');
    return { change: name, path: existsSync(file) ? file : null };
  }

  let entries;
  try {
    entries = readdirSync(changes, { withFileTypes: true }).filter(
      (entry) => entry.isDirectory() && entry.name !== 'archive',
    );
  } catch {
    return { change: null, path: null };
  }

  const withTasks = entries
    .map((entry) => ({ name: entry.name, file: join(changes, entry.name, 'tasks.md') }))
    .filter((entry) => existsSync(entry.file));
  if (withTasks.length === 0) return { change: null, path: null };

  // The newest document wins: it is the change currently being worked on.
  withTasks.sort((left, right) => {
    const a = readFileSync(left.file, 'utf8').length;
    const b = readFileSync(right.file, 'utf8').length;
    return a - b;
  });
  const newest = withTasks[0];
  return { change: newest.name, path: newest.file };
}

/**
 * Parse and lint one change's tasks.
 * @param {string} root - project root.
 * @param {string} [name] - change name.
 * @returns {{ ok: boolean, change: string | null, tasks: Array<object>, violations: Array<object> }} report
 */
export function inspectTasks(root, name) {
  const located = locateTasks(root, name);
  if (!located.path) {
    return {
      ok: false,
      change: located.change,
      tasks: [],
      violations: [{ task: '-', code: 'no-document', message: '找不到 tasks.md（先 openspec init 并创建 change）' }],
    };
  }
  const tasks = parseTaskDocument(readFileSync(located.path, 'utf8'));
  const violations = lintTasks(tasks);
  return { ok: violations.length === 0, change: located.change, tasks, violations, path: located.path };
}
