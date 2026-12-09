/**
 * Signal tables and pure classification for the three-tier model.
 *
 * Three inputs feed the effective tier. The text heuristic is only a hint:
 * the model may re-judge it in the same turn, while the mechanical inputs
 * only ever rise and then lock the tier:
 *   S0 requirement text (this module, provisional)
 *   S1 codegraph impact assessment (tool.js `assess`)
 *   S2 actual write surface (state.js + gate.js)
 */

import { isComparableManifest } from './dependency.js';

const SMALL_WORDS = [
  'typo', '拼写', '错别字', '文案', '注释', '格式', '缩进', '改名', '重命名', 'renam',
  '颜色', '配置值', '常量', '日志文案', 'readme', '排版', '空格', '标点',
  // 发版/版本操作是单点修改：它们只影响初判，机械证据仍可升级。
  '发版', '发布版本', '打 tag', '打tag', '版本号', 'changelog', 'npm publish', 'release',
];

const LARGE_WORDS = [
  '新模块', '新子系统', '子系统', '架构', '重构', '接口', '协议', 'api 设计', 'schema',
  '迁移', '数据库', '并发', '性能', '权限', '鉴权', '认证', '多租户', '计费', '端到端',
  'e2e', '新依赖', '插件系统', '状态机', '分布式', '索引', '兼容性', '破坏性',
];

const MEDIUM_WORDS = [
  '支持', '新增', '加个', '加一个', '实现', '优化', '调整', '改造', '补充', '升级',
  '重构一下', '接入', '对接', '扩展', '封装',
];

/** Rank used by every merge: higher wins, nothing lowers it. */
export const TIER_RANK = { s: 0, m: 1, l: 2 };
export const TIER_NAME = { s: 'S', m: 'M', l: 'L' };

/**
 * Merge tiers, keeping the strongest.
 * @param {...string} tiers - candidate tiers.
 * @returns {string} the effective tier.
 */
export function maxTier(...tiers) {
  let best = 's';
  for (const tier of tiers) {
    if (tier && TIER_RANK[tier] > TIER_RANK[best]) best = tier;
  }
  return best;
}

/**
 * Turn one requirement message into a tier plus the reasons that produced it.
 * Heuristic on purpose: S1 and S2 exist to correct it, and every decision is
 * reported back with the words that fired.
 * @param {string} text - the newest user message of the turn.
 * @returns {{ tier: string, reasons: string[] }}
 */
export function classifyRequest(text) {
  const value = String(text ?? '').toLowerCase();
  const reasons = [];

  const large = LARGE_WORDS.filter((word) => value.includes(word));
  const medium = MEDIUM_WORDS.filter((word) => value.includes(word));
  const small = SMALL_WORDS.filter((word) => value.includes(word));

  if (large.length > 0) {
    reasons.push(`需求命中强信号：${large.slice(0, 3).join('、')}`);
    return { tier: 'l', reasons };
  }

  if (small.length > 0 && medium.length === 0) {
    reasons.push(`需求命中弱信号：${small.slice(0, 3).join('、')}`);
    return { tier: 's', reasons };
  }

  if (medium.length > 0) {
    reasons.push(`需求命中变更信号：${medium.slice(0, 3).join('、')}`);
    return { tier: 'm', reasons };
  }

  if (value.length > 160) {
    reasons.push('需求描述较长，按中等改动处理');
    return { tier: 'm', reasons };
  }

  reasons.push('无明确信号，按中等改动处理');
  return { tier: 'm', reasons };
}

const TEST_RE = /(^|[\\/])(tests?|__tests__|spec)\1|[._-](test|spec)\.[^\\/]+$/i;
const DOCS_RE = /(^|[\\/])docs?[\\/]|\.mdx?$/i;
const OPENSPEC_RE = /(^|[\\/])openspec[\\/]/i;
const CONFIG_RE = /(^|[\\/])(package\.json|pyproject\.toml|requirements\.txt|go\.mod|cargo\.toml|tsconfig[^\\/]*\.json|\.npmrc|pnpm-lock\.yaml|package-lock\.json)$/i;
const CONFIG_EXT_RE = /\.(json|ya?ml|toml|ini|env|properties)$/i;
/** Dependency manifests and locks: the only config files a new package can hide in. */
const DEPENDENCY_RE = /(^|[\\/])(package\.json|package-lock\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|yarn\.lock|pyproject\.toml|requirements[\w.-]*\.txt|poetry\.lock|Pipfile|Pipfile\.lock|go\.mod|go\.sum|Cargo\.toml|Cargo\.lock|Gemfile|Gemfile\.lock|composer\.(?:json|lock)|pom\.xml)$/i;
const MIGRATION_RE = /(^|[\\/])(migrations?|schema|proto)[\\/]|openapi|\.proto$/i;
const API_RE = /(^|[\\/])(api|routes?|controllers?|handlers?|endpoints?)[\\/]/i;

/**
 * Bucket one project-relative path. Buckets decide both escalation and whether
 * the TDD gate may block a write at all.
 * @param {string} filePath - project-relative or absolute path.
 * @returns {'test'|'docs'|'openspec'|'config'|'migration'|'api'|'source'}
 */
export function bucketOf(filePath) {
  const path = String(filePath ?? '').replace(/\\/g, '/');
  if (OPENSPEC_RE.test(path)) return 'openspec';
  if (TEST_RE.test(path)) return 'test';
  if (DOCS_RE.test(path)) return 'docs';
  if (MIGRATION_RE.test(path)) return 'migration';
  if (DEPENDENCY_RE.test(path)) return 'config';
  if (CONFIG_RE.test(path)) return 'config';
  if (API_RE.test(path)) return 'api';
  if (CONFIG_EXT_RE.test(path)) return 'config';
  return 'source';
}

/** Buckets the TDD gate must never block: writing these is the cure, not the disease. */
export const UNGATED_BUCKETS = new Set(['test', 'docs', 'openspec', 'config']);

/**
 * One-vote escalators. A hit outranks every counted signal because these cost
 * more to get wrong than they cost to write.
 * @param {{ bucket: string, path: string, dependencyTouched?: boolean }} file - one observed write.
 * @returns {string[]} escalator ids that fired.
 */
export function escalatorsOf(file) {
  const fired = [];
  const path = String(file.path ?? '');
  if (file.bucket === 'config' && DEPENDENCY_RE.test(path)) {
    // 清单按内容判断；锁文件、解析图与其余清单没有可比对的内容，仍按路径一票升级。
    if (!isComparableManifest(path) || file.dependencyTouched !== false) fired.push('newDependency');
  }
  if (file.bucket === 'migration') fired.push('schemaChange');
  if (file.bucket === 'api') fired.push('publicApi');
  return fired;
}
