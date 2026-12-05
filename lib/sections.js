/**
 * Spec sections.
 *
 * A specification written in one shot tends to drift: by the time the user reads
 * the end, its assumptions changed. Sections make the draft reviewable in pieces,
 * and only confirmed sections may produce tasks.
 */

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { changeDocuments } from './provenance.js';

const MARKER = /<!--\s*sdd:section\s+id=([\w.-]+)\s+status=(draft|confirmed)\s*-->/g;

/**
 * List every section marker in one change.
 * @param {string} root - project root.
 * @param {string} [name] - change name.
 * @returns {{ change: string | null, sections: Array<{ file: string, id: string, status: string }>, drafts: string[], confirmed: string[] }} report
 */
export function listSections(root, name) {
  const { change, documents } = changeDocuments(root, name);
  const sections = [];

  for (const document of documents) {
    const pattern = new RegExp(MARKER.source, 'g');
    let match;
    while ((match = pattern.exec(document.text)) !== null) {
      sections.push({ file: document.file, id: match[1], status: match[2] });
    }
  }

  return {
    change,
    sections,
    drafts: sections.filter((section) => section.status === 'draft').map((section) => section.id),
    confirmed: sections.filter((section) => section.status === 'confirmed').map((section) => section.id),
  };
}

/**
 * Confirm one drafted section in place.
 * @param {string} root - project root.
 * @param {string | undefined} name - change name.
 * @param {string} id - section id.
 * @returns {{ ok: boolean, file?: string, error?: string }} result
 */
export function acceptSection(root, name, id) {
  const wanted = String(id ?? '').trim();
  if (!wanted) return { ok: false, error: 'accept 需要 id（段编号）' };

  const { documents } = changeDocuments(root, name);
  for (const document of documents) {
    const pattern = new RegExp(
      `(<!--\\s*sdd:section\\s+id=${wanted.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+status=)draft(\\s*-->)`,
    );
    if (!pattern.test(document.text)) continue;
    writeFileSync(join(root, document.file), document.text.replace(pattern, '$1confirmed$2'), 'utf8');
    return { ok: true, file: document.file };
  }
  return { ok: false, error: `找不到 draft 状态的段 ${wanted}` };
}
