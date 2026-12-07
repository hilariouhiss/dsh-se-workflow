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

import { changeDocuments } from './provenance.js';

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
  suggestions: [],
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
    return { ok: false, error: '没有已确认的 spec 段：先用 sdd section accept 确认，再生成审查材料' };
  }
  if (checklist.length === 0) {
    return { ok: false, error: '已确认的 spec 段里没有 requirement/scenario 断言' };
  }

  return {
    ok: true,
    change,
    checklist,
    rubric: RUBRIC,
  };
}
