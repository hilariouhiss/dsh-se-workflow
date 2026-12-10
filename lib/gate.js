/**
 * The TDD gate.
 *
 * It watches implementation writes, counts the real change surface, and — when
 * the discipline is missing — either appends one warning line (warn) or denies
 * the call with three ways out (strict).
 *
 * It never blocks tests, docs, config, or openspec files: writing those is the
 * cure, not the disease. It also cannot see writes made through a shell
 * command; that limitation is documented rather than papered over.
 */

import { bucketOf, UNGATED_BUCKETS } from './classify.js';
import { dependencyChanged, isComparableManifest } from './dependency.js';
import { pendingDeviations } from './deviations.js';
import { countLines, countSource, gateStatus, noteFile } from './state.js';
import { recordGateEvent } from './metrics.js';

const WRITE_TOOLS = new Set(['write', 'edit', 'apply_patch', 'multi_edit', 'create_file', 'fs_write']);
const TEST_FAIL = /(\bfail(ed|ing|s)?\b|✗|✘)/i;
const TEST_PASS = /(\bpass(ed|ing|es)?\b|\bok\b|✓|✔|green)/i;

/**
 * Pull a file path out of a write call's arguments.
 * @param {unknown} args - parsed arguments.
 * @returns {string} path or empty string
 */
function pathOf(args) {
  if (!args || typeof args !== 'object') return '';
  const record = /** @type {Record<string, unknown>} */ (args);
  for (const key of ['file_path', 'path', 'file', 'target']) {
    const value = record[key];
    if (typeof value === 'string' && value) return value;
  }
  return '';
}

/**
 * All file paths a write call touches.
 *
 * `apply_patch` carries its paths inside the patch text (`*** Add File:`,
 * `*** Update File:`, `*** Delete File:`); DSH 0.2.3 enables that tool by
 * default, so a missing path would otherwise gate every document patch as
 * implementation.
 * @param {unknown} args - parsed arguments.
 * @returns {string[]} paths, or an empty array when none can be read
 */
function pathsOf(args) {
  if (!args || typeof args !== 'object') return [];
  const record = /** @type {Record<string, unknown>} */ (args);
  if (typeof record.input === 'string') {
    const paths = [];
    for (const match of record.input.matchAll(/^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm)) {
      const path = match[1].trim();
      if (path) paths.push(path);
    }
    if (paths.length > 0) return paths;
  }
  const path = pathOf(args);
  return path ? [path] : [];
}

/**
 * Approximate changed lines from a write payload when the tool provides text.
 * @param {unknown} args - parsed arguments.
 * @returns {number} line count
 */
function linesOf(args) {
  if (!args || typeof args !== 'object') return 0;
  const record = /** @type {Record<string, unknown>} */ (args);
  const text = record.content ?? record.new_string ?? record.newText ?? record.text ?? record.input;
  if (typeof text !== 'string') return 0;
  return text.split('\n').length;
}

/**
 * Read the filesystem service without requiring it in `inject`.
 * Cordis throws on an uninjected service property, so use the safe getter first.
 * @param {object | undefined} ctx - plugin context.
 * @returns {object | undefined} fs service
 */
function fsOf(ctx) {
  if (!ctx) return undefined;
  if (typeof ctx.get === 'function') {
    try {
      const service = ctx.get('fs');
      if (service) return service;
    } catch {
      /* fall through */
    }
  }
  try {
    return ctx.fs;
  } catch {
    return undefined;
  }
}

/**
 * Whether one manifest write touches its dependency declarations. The old
 * content is read when the filesystem service is reachable; without it the
 * helper still answers from the changed text and never from the path alone.
 * @param {object | undefined} ctx - plugin context.
 * @param {object} agent - live agent.
 * @param {string} path - observed write path.
 * @param {unknown} args - parsed tool arguments.
 * @param {((agent: object) => Promise<string>) | undefined} rootOf - project root resolver.
 * @returns {Promise<boolean>} whether a dependency declaration changed
 */
async function dependencyTouchedFor(ctx, agent, path, args, rootOf) {
  if (!isComparableManifest(path)) return false;
  let before;
  const fs = fsOf(ctx);
  if (
    fs &&
    typeof fs.resolve === 'function' &&
    typeof fs.readText === 'function' &&
    typeof rootOf === 'function'
  ) {
    try {
      const root = await projectRootOf(agent, rootOf);
      if (root) {
        const target = await fs.resolve(path, { cwd: root });
        before = await fs.readText(target);
      }
    } catch {
      before = undefined;
    }
  }
  return dependencyChanged({ path, args, before });
}

/**
 * Append one warning line to a post-execute decision, keeping the projection.
 * An accept decision may carry no content of its own — that means "keep the
 * result", so the base content comes from the result in that case.
 * @param {{ kind: string, content?: unknown[] }} decision - post-execute decision.
 * @param {{ content?: unknown[] } | undefined} result - normalized result.
 * @param {string} note - warning text.
 * @returns {object} adjusted decision, or the original when nothing can be appended
 */
export function appendWarning(decision, result, note) {
  if (!decision || decision.kind !== 'accept') return decision;
  const base = Array.isArray(decision.content)
    ? decision.content
    : Array.isArray(result?.content)
      ? result.content
      : null;
  if (!base) return decision;
  return { kind: 'accept', content: [...base, { type: 'text', text: `\n${note}` }] };
}

/**
 * Attach the gate to the plugin context.
 * @param {object} ctx - plugin context.
 * @param {{ config: object, stateOf: (agent: object) => object, rootOf?: (agent: object) => Promise<string> }} deps - wiring.
 * @returns {void}
 */
export function attachGate(ctx, { config, stateOf, rootOf }) {
  ctx.on('tools/pre-execute', async (exec, next) => {
    if (!exec || !WRITE_TOOLS.has(String(exec.name))) return next();

    let state;
    try {
      state = stateOf(exec.agent);
    } catch {
      return next();
    }

    const paths = pathsOf(exec.arguments);
    const lines = linesOf(exec.arguments);
    const dependencyTouched = new Map();
    for (const path of paths) {
      if (isComparableManifest(path)) {
        dependencyTouched.set(
          path,
          await dependencyTouchedFor(ctx, exec.agent, path, exec.arguments, rootOf),
        );
      }
    }
    for (const path of paths) {
      noteFile(state, path, lines, {
        ...config.tiers,
        escalators: config.escalators,
        dependencyTouched: dependencyTouched.get(path),
      });
    }

    // The flow is opt-in: until the model calls an "se" action this turn, the
    // gate neither warns, denies, nor records an event.
    if (!state.engaged) return next();

    if (paths.length > 0 && paths.every((path) => UNGATED_BUCKETS.has(bucketOf(path)))) return next();
    if (config.enforce === 'off') return next();

    const root = typeof rootOf === 'function' ? await projectRootOf(exec.agent, rootOf) : null;
    const record = (hit) => {
      if (!root) return;
      try {
        recordGateEvent(root, { hit, mode: config.enforce, file: paths[0] ?? '' });
      } catch {
        /* metrics are observation, never gate behavior */
      }
    };

    // A material deviation means the spec no longer matches reality. Fixing the
    // code first would reverse-sync the spec into whatever the code became.
    const material = await materialDeviations(exec.agent, rootOf);
    if (material.length > 0) {
      record(true);
      const message = materialMessage(material);
      if (config.enforce === 'strict') return { kind: 'deny', reason: message };
      state.warnings.set(exec.callId, message);
      return next();
    }

    const status = gateStatus(state);
    if (status.ok) {
      record(false);
      return next();
    }

    record(true);
    const message = missingMessage(status.missing, countSource(state), countLines(state));

    if (config.enforce === 'strict') {
      return { kind: 'deny', reason: message };
    }

    state.warnings.set(exec.callId, message);
    return next();
  });

  ctx.on('tools/post-execute', async (exec, result, next) => {
    const decision = await next();
    try {
      if (!exec || !exec.callId || !decision || decision.kind !== 'accept') return decision;
      const state = stateOf(exec.agent);
      const warning = state.warnings.get(exec.callId);
      if (!warning) return decision;
      state.warnings.delete(exec.callId);
      return appendWarning(decision, result, warning);
    } catch {
      return decision;
    }
  });

  ctx.on('tools/result', (exec, result) => {
    try {
      if (!exec) return;
      const state = stateOf(exec.agent);
      state.warnings.delete(exec.callId);
      // Evidence only means something once the turn chose the workflow.
      if (!state.engaged) return;
      if (!isTestRun(exec.name, exec.arguments, config)) return;
      const text = contentText(result);
      if (result && result.isError) {
        if (hasTestWrite(state)) state.red += 1;
        return;
      }
      if (TEST_FAIL.test(text)) {
        if (hasTestWrite(state)) state.red += 1;
      } else if (TEST_PASS.test(text)) state.green += 1;
    } catch {
      /* observation only */
    }
  });
}

/**
 * Whether this turn has written a test file, which is what makes a failing run
 * evidence for the current change rather than a pre-existing failure.
 * @param {object} state - agent state.
 * @returns {boolean} wrote a test this turn
 */
function hasTestWrite(state) {
  for (const info of state.files.values()) if (info.bucket === 'test') return true;
  return false;
}

/**
 * Whether one call looks like a test run.
 * @param {string} toolName - tool name.
 * @param {unknown} args - parsed arguments.
 * @param {object} config - resolved config.
 * @returns {boolean} looks like a test run
 */
function isTestRun(toolName, args, config) {
  if (!['bash', 'pwsh', 'shell', 'terminal'].includes(String(toolName))) return false;
  const command = args && typeof args === 'object' ? String(/** @type {any} */ (args).command ?? '') : '';
  if (!command) return false;
  return (config.gate?.testCommands ?? []).some((probe) => command.includes(probe));
}

/**
 * Flatten tool result content to text.
 * @param {object} result - tool result.
 * @returns {string} text
 */
function contentText(result) {
  if (!result) return '';
  if (typeof result.text === 'string') return result.text;
  if (!Array.isArray(result.content)) return '';
  return result.content
    .filter((block) => block && block.type === 'text')
    .map((block) => String(block.text ?? ''))
    .join('\n');
}

/**
 * The one-paragraph explanation attached to a warn-level gate hit.
 * @param {string[]} missing - missing evidence ids.
 * @param {number} files - observed source files.
 * @param {number} lines - observed source lines.
 * @returns {string} message
 */
function missingMessage(missing, files, lines) {
  return (
    `[se-workflow] 正在写实现，但本轮缺少：${missing.join('、')}（已动 ${files} 个源码文件 / ${lines} 行）。` +
    '三条出路：先写一个会失败的测试并跑它；或用 se pass kind=quick 声明这是小修；或用 se pass kind=hotfix 声明先修后补票。'
  );
}

/**
 * Resolve the project root without letting a broken resolver break the gate.
 * @param {object} agent - live agent.
 * @param {(agent: object) => Promise<string>} rootOf - project root resolver.
 * @returns {Promise<string | null>} root
 */
async function projectRootOf(agent, rootOf) {
  try {
    return await rootOf(agent);
  } catch {
    return null;
  }
}

/**
 * Unresolved material deviations for the working project.
 * @param {object} agent - live agent.
 * @param {((agent: object) => Promise<string>) | undefined} rootOf - project root resolver.
 * @returns {Promise<Array<object>>} material deviations
 */
async function materialDeviations(agent, rootOf) {
  if (typeof rootOf !== 'function') return [];
  try {
    const root = await rootOf(agent);
    if (!root) return [];
    return pendingDeviations(root).filter((entry) => entry.material);
  } catch {
    return [{ id: '?', material: true, note: '偏差账本不可读' }];
  }
}

/**
 * Why a material deviation blocks implementation writes.
 * @param {Array<object>} deviations - pending material deviations.
 * @returns {string} message
 */
function materialMessage(deviations) {
  const ids = deviations.map((entry) => entry.id).join('、');
  return (
    `[se-workflow] 有 ${deviations.length} 条未解决的 material 偏差（${ids}）：` +
    '必须先在 spec 中修正，再 se deviation resolve 关闭，然后才改实现。' +
    '先改代码会让 spec 反向同步成"代码现在这样"。'
  );
}
