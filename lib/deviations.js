/**
 * Deviation ledger.
 *
 * Implementation always discovers facts the spec did not predict. Recording them
 * keeps the spec honest; classifying them keeps the ledger useful instead of a
 * pile of "trivial" notes.
 *
 * The classification is not the caller's choice: a caller reports what the
 * change touches, and anything on the fixed material list makes the record
 * material. That rule is the point — it cannot be argued with.
 */

import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { ensureStateDir } from './state-dir.js';

/** Touching any of these is material, always. */
export const MATERIAL_AFFECTS = ['acceptance', 'interface', 'schema'];
const ALL_AFFECTS = new Set([...MATERIAL_AFFECTS, 'none']);

const HEADER = [
  '# 偏差账本',
  '',
  '> 由 `sdd deviation` 维护。material 偏差必须先在 spec 中修正，再改代码。',
  '',
  '',
].join('\n');

/**
 * Normalize a requested affect list.
 * @param {string[] | undefined} affects - caller report.
 * @returns {string[]} accepted affect ids
 */
function normalizeAffects(affects) {
  const list = Array.isArray(affects) ? affects.map((value) => String(value).toLowerCase()) : [];
  const accepted = list.filter((value) => ALL_AFFECTS.has(value));
  return accepted.length > 0 ? [...new Set(accepted)] : ['none'];
}

/**
 * Classify one deviation from what it touches.
 * @param {string[] | undefined} affects - caller report.
 * @returns {{ affects: string[], material: boolean }} classification
 */
export function classifyDeviation(affects) {
  const normalized = normalizeAffects(affects);
  const material = normalized.some((value) => MATERIAL_AFFECTS.includes(value));
  return { affects: normalized, material };
}

/**
 * Path of the ledger for one project.
 * @param {string} root - project root.
 * @returns {string} ledger path
 */
export function ledgerPath(root) {
  return join(root, '.sdd', 'deviations.md');
}

/**
 * Write one small ledger file atomically so a concurrent reader never sees a
 * truncated record list.
 * @param {string} file - ledger path.
 * @param {string} text - complete content.
 * @returns {void}
 */
function writeAtomic(file, text) {
  const temp = `${file}.${process.pid}.${Date.now().toString(36)}.tmp`;
  try {
    writeFileSync(temp, text, 'utf8');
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
 * Read the ledger, creating nothing.
 * @param {string} root - project root.
 * @returns {Array<object>} records
 */
export function listDeviations(root) {
  const file = ledgerPath(root);
  if (!existsSync(file)) return [];
  const text = readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
  const records = [];
  for (const line of text.split('\n')) {
    const match = /^-\s*\[([ x])\]\s*(D\d+)\s*·\s*task=(\S*)\s*·\s*affects=([^·]*?)\s*·\s*(material|trivial)\s*·\s*(\S+)\s*·\s*(.*)$/.exec(
      line.trim(),
    );
    if (!match) continue;
    records.push({
      id: match[2],
      resolved: match[1] === 'x',
      taskId: match[3],
      affects: match[4].split(',').map((value) => value.trim()).filter(Boolean),
      material: match[5] === 'material',
      at: match[6],
      note: match[7].trim(),
    });
  }
  return records;
}

/**
 * Append one deviation.
 * @param {string} root - project root.
 * @param {{ taskId?: string, affects?: string[], note?: string }} entry - deviation input.
 * @returns {object} the stored record
 */
export function addDeviation(root, entry) {
  const records = listDeviations(root);
  const { affects, material } = classifyDeviation(entry.affects);
  const taskId = String(entry.taskId ?? '-').replace(/[^\w.-]+/g, '-').slice(0, 40) || '-';
  const record = {
    id: `D${records.length + 1}`,
    resolved: false,
    taskId,
    affects,
    material,
    at: new Date().toISOString(),
    note: String(entry.note ?? '未说明').replace(/\s+/g, ' ').slice(0, 300),
  };

  ensureStateDir(root);
  const file = ledgerPath(root);
  const text = existsSync(file) ? readFileSync(file, 'utf8') : HEADER;
  const line = `- [ ] ${record.id} · task=${record.taskId} · affects=${record.affects.join(',')} · ${record.material ? 'material' : 'trivial'} · ${record.at} · ${record.note}`;
  writeAtomic(file, `${text.replace(/\n+$/, '')}\n${line}\n`);
  return record;
}

/**
 * Mark one deviation resolved.
 * @param {string} root - project root.
 * @param {string} id - deviation id.
 * @returns {{ ok: boolean, record?: object, error?: string }} result
 */
export function resolveDeviation(root, id) {
  const file = ledgerPath(root);
  const wanted = String(id ?? '').trim().toUpperCase();
  if (!/^D\d+$/.test(wanted)) return { ok: false, error: '偏差 id 必须是 D<数字>' };
  if (!existsSync(file)) return { ok: false, error: '账本为空' };
  ensureStateDir(root);
  const text = readFileSync(file, 'utf8');
  const pattern = new RegExp(`^- (\\[ \\]) (${wanted} )(.*)$`, 'm');
  if (!pattern.test(text)) return { ok: false, error: `找不到未解决的偏差 ${wanted}` };
  writeAtomic(file, text.replace(pattern, '- [x] $2$3'));
  return { ok: true, record: listDeviations(root).find((record) => record.id === wanted) };
}

/**
 * Unresolved deviations, material first.
 * @param {string} root - project root.
 * @returns {Array<object>} records
 */
export function pendingDeviations(root) {
  return listDeviations(root)
    .filter((record) => !record.resolved)
    .sort((left, right) => Number(right.material) - Number(left.material));
}
