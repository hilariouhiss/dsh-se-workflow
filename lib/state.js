/**
 * Per-agent workflow state for the current requirement.
 *
 * This is a derived cache, not a source of truth: it folds the live tool-call
 * stream and the newest requirement message. Nothing here is persisted, and
 * replaying the session log reproduces the same decisions because they depend
 * only on what the model did and what the user asked. A short confirmation
 * carries the previous state; a new requirement resets it.
 *
 * `engaged` records whether the model chose the se workflow this turn. Only the
 * tool sets it (calling any se action is the choice); a new requirement clears
 * it and a short confirmation keeps it.
 */

import { TIER_RANK, bucketOf, classifyRequest, escalatorsOf, maxTier } from './classify.js';

const sessions = new Map();

/** @returns {string} key for one agent */
const keyOf = (agent) => (agent && agent.id ? String(agent.id) : 'anonymous');

/**
 * Fresh state for a new turn.
 * @param {number} turn - durable turn number.
 * @returns {object} state
 */
function freshTurn(turn) {
  return {
    turn,
    engaged: false,
    tier: 'm',
    reasons: [],
    files: new Map(),
    red: 0,
    green: 0,
    manual: 0,
    evidence: [],
    passes: { quick: null, hotfix: null },
    overrides: [],
    assessed: null,
    textTier: 'm',
    tierSource: 'heuristic',
    locked: false,
    warnings: new Map(),
  };
}

/**
 * Read state for one agent, creating it on first use.
 * @param {object} agent - live agent.
 * @returns {object} mutable state
 */
export function stateOf(agent) {
  const key = keyOf(agent);
  let state = sessions.get(key);
  if (!state) {
    state = freshTurn(0);
    sessions.set(key, state);
  }
  return state;
}

/**
 * Start a new requirement, or carry the workflow state through a short
 * confirmation ("继续", "好的", ...). A new requirement classifies the newest
 * message and resets; a continuation keeps tier, evidence, assessment, and
 * passes so a user answer at a stop point does not wipe the turn.
 * @param {object} agent - live agent.
 * @param {number} turn - durable turn number.
 * @param {string} text - newest user message text.
 * @returns {object} the new state
 */
export function beginTurn(agent, turn, text) {
  const key = keyOf(agent);
  const previous = sessions.get(key);
  const state = freshTurn(turn);

  if (previous && previous.turn > 0 && isContinuation(text)) {
    state.tier = previous.tier;
    state.textTier = previous.textTier;
    state.reasons = [...previous.reasons];
    state.files = new Map(previous.files);
    state.red = previous.red;
    state.green = previous.green;
    state.manual = previous.manual;
    state.evidence = [...previous.evidence];
    state.passes = { ...previous.passes };
    state.overrides = [...previous.overrides];
    state.assessed = previous.assessed;
    state.tierSource = previous.tierSource;
    state.locked = previous.locked;
    state.engaged = previous.engaged;
  } else {
    const { tier, reasons } = classifyRequest(text);
    state.textTier = tier;
    state.tier = tier;
    state.tierSource = 'heuristic';
    state.reasons = reasons;
  }

  sessions.set(key, state);
  return state;
}

/**
 * Record one observed or declared file. Recomputes the effective tier by
 * merging, never lowering.
 * @param {object} state - agent state.
 * @param {string} filePath - project-relative path.
 * @param {number} [lines] - changed lines, when known.
 * @param {object} [options] - limits; `dependencyTouched` is the manifest
 *   write decision from the gate (false means declarations stayed unchanged).
 * @returns {string} effective tier after the merge
 */
export function noteFile(state, filePath, lines, options = {}) {
  const path = String(filePath ?? '');
  if (!path) return state.tier;
  const bucket = bucketOf(path);
  if (bucket === 'docs' || bucket === 'openspec') return state.tier;

  const previous = state.files.get(path);
  const previousTouched = previous ? previous.dependencyTouched : undefined;
  const touched =
    options.dependencyTouched === true || previousTouched === true
      ? true
      : options.dependencyTouched === false
        ? false
        : undefined;
  state.files.set(path, {
    bucket,
    lines: Math.max(previous ? previous.lines : 0, lines ?? 0),
    dependencyTouched: touched,
  });
  // 写盘就是机械证据：从这一刻起挡位不能再下调。
  state.locked = true;

  const {
    mediumFiles = 2,
    largeFiles = 6,
    mediumLines = 30,
    largeLines = 300,
    escalators,
  } = options;
  const sourceFiles = countSource(state);
  const sourceLines = countLines(state);

  // Start from the effective tier, not the text tier: an assessment or a
  // manual override may already have raised it, and a later write must not
  // lower it back.
  let next = state.tier;
  const beforeTier = state.tier;
  const reasons = [];

  if (sourceFiles >= largeFiles || sourceLines >= largeLines) {
    next = maxTier(next, 'l');
    reasons.push(`实际改动 ${sourceFiles} 个源码文件 / ${sourceLines} 行，按大型改动处理`);
  } else if (sourceFiles >= mediumFiles || sourceLines >= mediumLines) {
    next = maxTier(next, 'm');
    reasons.push(`实际改动 ${sourceFiles} 个源码文件 / ${sourceLines} 行，升为中等`);
  }

  const enabledEscalators = {
    publicApi: true,
    schemaChange: true,
    newDependency: true,
    ...escalators,
  };
  for (const [file, info] of state.files) {
    for (const escalator of escalatorsOf({
      bucket: info.bucket,
      path: file,
      dependencyTouched: info.dependencyTouched,
    })) {
      if (enabledEscalators[escalator] === false) continue;
      next = maxTier(next, 'l');
      reasons.push(`一票升级：${escalator}（${file}）`);
    }
  }

  // The surface line is a live reading, not an event: keep exactly one, updated
  // in place, so `se status` always shows the current count.
  const surface = reasons.find((reason) => reason.startsWith('实际改动'));
  if (surface) {
    const index = state.reasons.findIndex((reason) => reason.startsWith('实际改动'));
    if (index >= 0) state.reasons[index] = surface;
    else state.reasons.push(surface);
  }

  for (const reason of unique(reasons)) {
    if (!reason.startsWith('实际改动') && !state.reasons.includes(reason)) state.reasons.push(reason);
  }

  state.tier = next;
  if (next !== beforeTier) state.tierSource = 'surface';
  return state.tier;
}

/**
 * Record a declared impact assessment and merge its tier.
 * @param {object} state - agent state.
 * @param {{ files?: string[], symbols?: string[], publicApi?: boolean, migration?: boolean }} assessment - model report.
 * @param {object} options - thresholds.
 * @returns {{ tier: string, reasons: string[] }}
 */
export function noteAssessment(state, assessment, options = {}) {
  const reasons = [];
  let tier = state.tier;
  const files = Array.isArray(assessment.files) ? assessment.files : [];
  const symbols = Array.isArray(assessment.symbols)
    ? assessment.symbols
        .filter((symbol) => typeof symbol === 'string' && symbol.trim())
        .map((symbol) => symbol.trim())
    : [];
  let publicApi = Boolean(assessment.publicApi);
  let migration = Boolean(assessment.migration);
  const enabled = (escalator) => options[escalator] !== false;

  for (const file of files) {
    const bucket = bucketOf(file);
    if (bucket === 'api') {
      publicApi = true;
      if (enabled('publicApi')) {
        tier = maxTier(tier, 'l');
        reasons.push(`影响面触及接口面：${file}`);
      }
    }
    if (bucket === 'migration') {
      migration = true;
      if (enabled('schemaChange')) {
        tier = maxTier(tier, 'l');
        reasons.push(`影响面触及迁移/schema：${file}`);
      }
    }
  }

  if (assessment.publicApi && enabled('publicApi')) {
    tier = maxTier(tier, 'l');
    reasons.push('模型声明改动公开契约');
  }
  if (assessment.migration && enabled('schemaChange')) {
    tier = maxTier(tier, 'l');
    reasons.push('模型声明需要迁移');
  }
  if (symbols.length > 0) reasons.push(`模型声明涉及符号：${symbols.slice(0, 4).join('、')}`);

  const modules = new Set(
    files.map((file) => {
      const path = String(file).replace(/\\/g, '/').replace(/^\.\//, '');
      const slash = path.indexOf('/');
      return slash === -1 ? '（根目录）' : path.slice(0, slash);
    }),
  );
  const crossModule = options.crossModule ?? true;
  if (crossModule && modules.size >= 2) {
    tier = maxTier(tier, 'l');
    reasons.push(`影响面跨 ${modules.size} 个顶层模块：${[...modules].slice(0, 4).join('、')}`);
  }

  state.assessed = {
    files: files.length,
    modules: modules.size,
    symbols: symbols.length,
    publicApi,
    migration,
  };
  // 影响面是机械证据：锁定后只能上调。
  state.locked = true;
  state.tierSource = 'assessment';

  if (tier !== state.tier) {
    state.tier = tier;
    state.reasons.push(...unique(reasons));
  }
  return { tier: state.tier, reasons: unique(reasons) };
}

/**
 * Record verification evidence.
 * @param {object} state - agent state.
 * @param {{ kind: 'test'|'manual', command?: string, ok?: boolean }} entry - evidence.
 * @returns {void}
 */
export function noteEvidence(state, entry) {
  const ok = entry.ok !== false;
  if (entry.kind === 'manual') {
    state.manual += 1;
    state.evidence.push({ kind: 'manual', command: entry.command ?? '', ok });
    return;
  }
  if (ok) {
    state.green += 1;
    state.evidence.push({ kind: 'test', command: entry.command ?? '', ok: true });
  } else {
    state.red += 1;
    state.evidence.push({ kind: 'test', command: entry.command ?? '', ok: false });
  }
}

/**
 * Grant an explicit pass for this turn.
 * @param {object} state - agent state.
 * @param {'quick'|'hotfix'} kind - pass kind.
 * @param {string} reason - why.
 * @returns {void}
 */
export function grantPass(state, kind, reason) {
  state.passes[kind] = { reason: reason || '未说明理由', at: new Date().toISOString() };
}

/**
 * Explicitly set the tier; lowering is only ever user-driven and is recorded.
 * @param {object} state - agent state.
 * @param {'s'|'m'|'l'} tier - requested tier.
 * @param {string} reason - why.
 * @returns {void}
 */
export function overrideTier(state, tier, reason) {
  const note = String(reason ?? '').trim();
  const lowering = TIER_RANK[tier] < TIER_RANK[state.tier];
  if (lowering && state.locked) {
    return { ok: false, error: '机械证据已锁定挡位，只能上调；需要重开需求才能重新判级' };
  }
  if (lowering && !note) {
    return { ok: false, error: '下调挡位需要 reason 说明理由' };
  }
  state.overrides.push({ from: state.tier, to: tier, reason: note || '未说明理由' });
  state.reasons.push(`人工设定挡位 ${tier}：${note || '未说明理由'}`);
  state.tier = tier;
  state.tierSource = 'model';
  return { ok: true };
}

/**
 * Count distinct source files observed this turn.
 * @param {object} state - agent state.
 * @returns {number} count
 */
export function countSource(state) {
  let total = 0;
  for (const info of state.files.values()) if (info.bucket === 'source') total += 1;
  return total;
}

/**
 * Count changed source lines observed this turn.
 * @param {object} state - agent state.
 * @returns {number} lines
 */
export function countLines(state) {
  let total = 0;
  for (const info of state.files.values()) if (info.bucket === 'source') total += info.lines;
  return total;
}

/**
 * Whether writing implementation code right now satisfies the discipline.
 * @param {object} state - agent state.
 * @returns {{ ok: boolean, missing: string[] }}
 */
export function gateStatus(state) {
  const missing = [];
  if (state.tier !== 's' && state.red === 0) missing.push('red-test');
  if (state.tier === 'l' && state.assessed === null) missing.push('impact-assessment');
  return { ok: missing.length === 0 || Boolean(state.passes.quick || state.passes.hotfix), missing };
}

/**
 * Drop one agent's state.
 * @param {object} agent - live agent.
 * @returns {void}
 */
export function forget(agent) {
  sessions.delete(keyOf(agent));
}

/**
 * @param {string[]} values - candidates.
 * @returns {string[]} deduplicated values
 */
function unique(values) {
  return [...new Set(values)];
}

/**
 * Whether a short user message continues the current workflow rather than
 * starting a new requirement.
 * @param {string} text - newest user message.
 * @returns {boolean} continuation
 */
function isContinuation(text) {
  const value = String(text ?? '').trim();
  if (!value || value.length > 12) return false;
  return /^(?:(?:继续|继续做|继续吧|好的|好|可以|确认|同意|是的|对|行|ok|okay|yes|next|go on|continue|proceed)[\s，,。.!！?？]*)+$/i.test(
    value,
  );
}
