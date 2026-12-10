/**
 * The `se` tool: one entry point for tier, staged judgments, evidence, and the
 * openspec actions. It reports; it never edits the project itself beyond the
 * explicit `init` action the user asked for.
 */

import { TIER_NAME } from './classify.js';
import { AUTONOMY_LEVELS, autonomyLabel, stopPoints } from './autonomy.js';
import { doctor, invalidateProbes, runCli } from './doctor.js';
import { changeSummary } from './openspec-state.js';
import { isAbsolute, relative, resolve } from 'node:path';
import { inspectTasks } from './tasks.js';
import { addDeviation, pendingDeviations, resolveDeviation } from './deviations.js';
import { scanDebt } from './debt.js';
import { hasIndex, changeDocuments, verifyDocumentAsync } from './provenance.js';
import { acceptSection, listSections } from './sections.js';
import { archiveGate, prepareReview, recordReview, resolveReview, reviewFindings, RUBRIC } from './review.js';
import { addKnowledge, listKnowledge, searchKnowledge } from './knowledge.js';
import { collectMetrics } from './metrics.js';
import { buildSnapshot, readSnapshot, writeSnapshot } from './state-file.js';
import {
  countLines,
  countSource,
  gateStatus,
  grantPass,
  noteAssessment,
  noteEvidence,
  overrideTier,
} from './state.js';

const ACTIONS = [
  'status',
  'doctor',
  'tier',
  'assess',
  'evidence',
  'pass',
  'next',
  'init',
  'validate',
  'archive',
  'tasks',
  'deviation',
  'debt',
  'lint',
  'section',
  'review',
  'knowledge',
  'metrics',
];

/** Actions that benefit from the codegraph index and may build it on first use. */
const INDEX_ACTIONS = new Set(['status', 'doctor', 'assess', 'lint']);

/**
 * Build the tool definition.
 * @param {{ ctx: object, config: object, rootOf: (agent: object) => Promise<string>, getAutonomy?: () => string, getAutoOpenReview?: () => boolean, ensureIndex?: (root: string) => Promise<object> }} deps - wiring.
 * @returns {object} a registry-ready plain ToolDefinition
 */
export function createSddTool({
  ctx,
  config,
  rootOf,
  stateOf,
  getAutonomy,
  getAutoOpenReview,
  runCliFn = runCli,
  ensureIndex,
}) {
  const rowConfig = config ?? {};
  // 直接调用 createSddTool 的测试/宿主可能没走 resolveConfig；这里兜底到默认挡位，
  // 避免 status/assess 结果里出现 autonomy: undefined。
  const autonomy = AUTONOMY_LEVELS.includes(rowConfig.autonomy)
    ? rowConfig.autonomy
    : 'standard';
  const currentAutonomy = () => {
    if (typeof getAutonomy === 'function') {
      const live = getAutonomy();
      if (AUTONOMY_LEVELS.includes(live)) return live;
    }
    return autonomy;
  };
  const currentAutoOpenReview = () => {
    if (typeof getAutoOpenReview === 'function') {
      const live = getAutoOpenReview();
      if (typeof live === 'boolean') return live;
    }
    return rowConfig.autoOpenReview !== false;
  };

  /**
   * 把当前状态落到 .sdd/state.json；失败只附加 snapshotError，不改变工具结果。
   * @param {object} result - action result.
   * @param {string} root - project root.
 * @param {object} state - agent state.
 * @param {object} [agent] - agent owning the session.
 * @returns {object} result
 */
  async function attachSnapshot(result, root, state, agent) {
    try {
      const liveAutonomy = currentAutonomy();
      const status = summary(state, {
        autonomy: liveAutonomy,
        autonomyLabel: autonomyLabel(liveAutonomy),
        stops: stopPoints(liveAutonomy),
        deviations: pendingDeviations(root),
        findings: reviewFindings(root),
        change: changeSummary(root),
      });
      const sessionId = agent && agent.id ? String(agent.id) : null;
      const snapshot = buildSnapshot({
        root,
        status,
        autonomy: liveAutonomy,
        autoOpenReview: currentAutoOpenReview(),
        previous: readSnapshot(root, sessionId),
        sessionId,
      });
      const written = await writeSnapshot(root, snapshot, sessionId);
      return written.ok ? result : { ...result, snapshotError: written.error };
    } catch (error) {
      return { ...result, snapshotError: String(error && error.message ? error.message : error) };
    }
  }

  return {
    name: 'se',
    description:
      'se 流程可选：是否走流程由你按任务判断；决定走后再调用 action=status（调用任一 se 动作即视为本轮选择走流程）。' +
      '它报告本轮挡位、阶段与下一步，并记录影响面评估与验证证据；' +
      '探查完代码后用 action=assess 回报影响面；测试跑完后用 action=evidence 记录结果。init/validate/archive 用于驱动 openspec。',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ACTIONS,
          description: 'status 汇总当前状态；doctor 检查环境；tier 人工设定挡位；assess 回报影响面；evidence 记录证据；pass 申请小修/热修通行证；next 取下一步；init/validate/archive 驱动 openspec；tasks 校验原子任务格式；deviation 维护偏差账本；debt 汇总代码里的 shortcut 标记；lint 校验 spec 出处；section 管理 spec 分段确认。',
        },
        tier: {
          type: 'string',
          enum: ['s', 'm', 'l'],
          description: 'tier 动作使用：s=小修、m=中等、l=重大。仅用户要求或你判断需要调整时使用。',
        },
        reason: {
          type: 'string',
          description: 'tier/pass 动作使用：这么设定的原因，会出现在 status 里。',
        },
        kind: {
          type: 'string',
          enum: ['quick', 'hotfix', 'blocker', 'suggestion', 'pass'],
          description: 'pass 动作使用 quick/hotfix；review record 使用 blocker/suggestion/pass（pass=无发现，记录通过结论）。',
        },
        evidenceKind: {
          type: 'string',
          enum: ['test', 'manual'],
          description: 'evidence 动作使用：test=红/绿测试，manual=人工验证；默认 test。',
        },
        files: {
          type: 'array',
          items: { type: 'string' },
          description: 'assess 动作使用：你判断会改到的项目内相对路径。工具会自行核对，不需要你统计数量。',
        },
        symbols: {
          type: 'array',
          items: { type: 'string' },
          description: 'assess 动作使用：涉及的符号或接口名。',
        },
        publicApi: {
          type: 'boolean',
          description: 'assess 动作使用：是否改动公开契约（导出符号、接口、路由）。',
        },
        migration: {
          type: 'boolean',
          description: 'assess 动作使用：是否需要 schema 变更或数据迁移。',
        },
        command: {
          type: 'string',
          description: 'evidence 动作使用：实际跑了什么命令或怎么人工验证的。',
        },
        ok: {
          type: 'boolean',
          description: 'evidence 动作使用：结果是否通过。省略视为通过。',
        },
        name: {
          type: 'string',
          description: 'validate/archive 动作使用：change 名称。',
        },
        target: {
          type: 'string',
          enum: ['openspec', 'codegraph'],
          description: 'init 动作使用：初始化 openspec（默认）还是建立 codegraph 索引。',
        },
        sub: {
          type: 'string',
          enum: ['add', 'list', 'resolve', 'accept', 'prepare', 'record', 'search'],
          description:
            'deviation：add 记偏差（默认）、list、resolve。section：list 看分段状态（默认）、accept 确认某段（需 id）。review：prepare 出材料、record 记 blocker/suggestion、resolve 关闭。knowledge：search 检索、add 写入、list 列出。',
        },
        taskId: {
          type: 'string',
          description: 'deviation add 使用：这条偏差属于哪个任务（如 T3）。',
        },
        affects: {
          type: 'array',
          items: { type: 'string', enum: ['acceptance', 'interface', 'schema', 'none'] },
          description:
            'deviation add 使用：这条偏差触及了什么。acceptance/interface/schema 任一命中即判定为 material（不可由你改判），必须先在 spec 中修正。',
        },
        note: {
          type: 'string',
          description: 'deviation add 使用：偏差的具体内容；review record 使用：审查结论。',
        },
        id: {
          type: 'string',
          description: 'deviation resolve 使用：要关闭的偏差 id（如 D1）；review resolve 用审查记录 id（如 R1）。',
        },
        assertion: {
          type: 'string',
          description: 'review record 使用：绑定的 spec 断言 id（如 S1-S1）。',
        },
        query: {
          type: 'string',
          description: 'knowledge search 使用：关键词或路径。',
        },
        triggers: {
          type: 'array',
          items: { type: 'string' },
          description: 'knowledge add 使用：命中条件，关键词或 path:<glob>。',
        },
        text: {
          type: 'string',
          description: 'knowledge add 使用：知识正文（search 不返回）。',
        },
        title: {
          type: 'string',
          description: 'knowledge add 使用：条目标题，决定文件名。',
        },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render(args, value) {
        return [{ type: 'text', text: renderReport(args, value) }];
      },
    },
    async execute(args, exec) {
      const agent = exec.agent;
      const state = stateOf(agent);
      // Calling the tool at all is the model choosing the workflow for this
      // turn; the gate keys off this flag.
      state.engaged = true;
      const root = await rootOf(agent);
      let index = null;
      if (typeof ensureIndex === 'function' && INDEX_ACTIONS.has(args.action)) {
        try {
          index = await ensureIndex(root);
        } catch (error) {
          index = {
            ok: false,
            created: true,
            error: String(error && error.message ? error.message : error),
          };
        }
      }
      const result = await (async () => {
        const action = args.action;
        if (typeof args.name === 'string' && args.name && !isSafeChangeName(args.name)) {
          return {
            ok: false,
            error: 'change 名称只能包含字母、数字、点、下划线、连字符，且不能以符号开头',
          };
        }
      const report = (extra = {}) => {
        const liveAutonomy = currentAutonomy();
        return summary(state, {
          autonomy: liveAutonomy,
          autonomyLabel: autonomyLabel(liveAutonomy),
          stops: stopPoints(liveAutonomy),
          deviations: pendingDeviations(root),
          findings: reviewFindings(root),
          ...extra,
        });
      };

      if (action === 'doctor') {
        const report = await doctor({ root, hasCodegraphTool: hasCodegraphTool(ctx, agent) });
        return { ok: report.ok, root, checks: report.checks, text: reportText(report) };
      }

      if (action === 'init') return initAction(args, root);

      if (action === 'validate') {
        const argv = args.name ? ['validate', args.name] : ['validate', '--all'];
        const result = await runCli('openspec', argv, root, 30_000);
        invalidateProbes();
        // "Nothing to validate" is an empty project, not a failure.
        const empty = !result.ok && /nothing to validate/i.test(`${result.stdout}${result.stderr}`);
        return {
          ok: result.ok || empty,
          code: result.code,
          note: empty ? '项目里还没有 change 或 spec，无需校验' : null,
          stdout: result.stdout.slice(-4000),
          stderr: result.stderr.slice(-2000),
        };
      }

      if (action === 'archive') {
        if (!args.name) return { ok: false, error: 'archive 需要 name（change 名称）' };
        const gate = archiveGate(root, args.name);
        if (!gate.ok) return { ...gate, ok: false };
        const checked = await runCliFn('openspec', ['validate', args.name], root, 30_000);
        if (!checked.ok && !/nothing to validate/i.test(`${checked.stdout}${checked.stderr}`)) {
          return {
            ok: false,
            error: 'openspec validate 未通过，先修 spec 再归档',
            code: checked.code,
            stdout: checked.stdout.slice(-4000),
            stderr: checked.stderr.slice(-2000),
          };
        }
        // --yes: the CLI prompts for confirmation, which never resolves in a pipe.
        const result = await runCliFn('openspec', ['archive', args.name, '--yes'], root, 30_000);
        invalidateProbes();
        return { ok: result.ok, code: result.code, stdout: result.stdout.slice(-4000), stderr: result.stderr.slice(-2000) };
      }

      if (action === 'assess') {
        const files = Array.isArray(args.files) ? args.files : [];
        const bad = files.find((file) => !isProjectRelative(root, file));
        if (bad !== undefined) {
          return { ok: false, error: `assess 只接受项目内相对路径：${String(bad)}` };
        }
        const symbols = Array.isArray(args.symbols)
          ? args.symbols
              .filter((symbol) => typeof symbol === 'string' && symbol.trim())
              .map((symbol) => symbol.trim())
          : [];
        const assessment = {
          files,
          symbols,
          publicApi: Boolean(args.publicApi),
          migration: Boolean(args.migration),
        };
        noteAssessment(state, assessment, rowConfig.escalators);
        return report({
          assessed: state.assessed,
          note: `影响面已记录：${state.assessed.files} 个文件 / ${state.assessed.modules} 个模块 / ${state.assessed.symbols} 个符号，挡位 ${TIER_NAME[state.tier]}。`,
        });
      }

      if (action === 'evidence') {
        noteEvidence(state, {
          kind: args.evidenceKind === 'manual' ? 'manual' : 'test',
          command: args.command,
          ok: args.ok,
        });
        return report({ note: '证据已记录。' });
      }

      if (action === 'pass') {
        if (args.kind === 'pass') {
          return { ok: false, error: 'pass 动作只接受 kind=quick|hotfix' };
        }
        const kind = args.kind === 'hotfix' ? 'hotfix' : 'quick';
        grantPass(state, kind, args.reason);
        return report({ note: `${kind} 通行证已记录，本轮可跳过规格要求。` });
      }

      if (action === 'tier') {
        const tier = ['s', 'm', 'l'].includes(args.tier) ? args.tier : null;
      if (!tier) return { ok: false, error: 'tier 动作需要 tier=s|m|l' };
        const result = overrideTier(state, tier, args.reason);
        if (!result.ok) {
          return {
            ok: false,
            error: result.error,
            tier: state.tier,
            tierName: TIER_NAME[state.tier],
          };
        }
        return report({ note: `挡位已设为 ${TIER_NAME[tier]}。` });
      }

      if (action === 'next') return report({ change: changeSummary(root) });

      if (action === 'tasks') {
        const sections = listSections(root, args.name);
        if (sections.drafts.length > 0) {
          return {
            ok: false,
            change: sections.change,
            count: 0,
            tasks: [],
            drafts: sections.drafts,
            violations: sections.drafts.map((id) => ({
              task: '-',
              code: 'draft-section',
              message: `段 ${id} 还是 draft：用户确认后才能进 tasks`,
            })),
            note: `${sections.drafts.length} 段 spec 未确认，不能进入实施`,
          };
        }
        const result = inspectTasks(root, args.name);
        return {
          ok: result.ok,
          change: result.change,
          count: result.tasks.length,
          tasks: result.tasks.map((task) => ({
            id: task.id,
            title: task.title,
            tier: task.fields['预期挡位'] ?? null,
            dependency: task.fields['依赖'] ?? null,
            files: task.fields['文件'] ?? null,
          })),
          violations: result.violations,
          note: result.ok
            ? `${result.tasks.length} 个原子任务格式合格`
            : `${result.violations.length} 处问题，修完再实施`,
        };
      }

      if (action === 'deviation') {
        const sub = String(args.sub ?? 'add').toLowerCase();
        if (sub === 'list') {
          const pending = pendingDeviations(root);
          return { ok: true, deviations: pending, note: `${pending.length} 条未解决偏差` };
        }
        if (sub === 'resolve') {
          const result = resolveDeviation(root, args.id);
          return {
            ok: result.ok,
            error: result.error ?? null,
            deviations: pendingDeviations(root),
            note: result.ok ? `已关闭 ${args.id}` : null,
          };
        }
        if (!args.note) {
          return { ok: false, error: 'deviation add 需要 note 说明偏差内容' };
        }
        const record = addDeviation(root, { taskId: args.taskId, affects: args.affects, note: args.note });
        return {
          ok: true,
          deviation: record,
          deviations: pendingDeviations(root),
          note: record.material
            ? '这是 material 偏差：必须先在 spec 中修正，再改代码。'
            : 'trivial 偏差已记账，批次末统一确认。',
        };
      }

      if (action === 'lint') {
        const { change, documents } = changeDocuments(root, args.name);
        if (!change || documents.length === 0) {
          return { ok: false, error: '找不到 change 文档（先创建 change 并写 spec）' };
        }
        const indexed = hasIndex(root);
        const cache = new Map();
        let checked = 0;
        let degraded = false;
        const failures = [];
        for (const document of documents) {
          const result = await verifyDocumentAsync(root, document.text, { indexed, cache });
          checked += result.checked;
          degraded = degraded || result.degraded;
          for (const failure of result.failures) failures.push({ ...failure, doc: document.file });
        }
        return {
          ok: failures.length === 0,
          change,
          checked,
          failures,
          degraded,
          indexed,
          note:
            failures.length === 0
              ? `${checked} 处出处全部可解析${degraded ? '（无索引，按文件名内符号匹配）' : ''}`
              : `${failures.length} 处出处失效，spec 不能生效`,
        };
      }

      if (action === 'section') {
        const sub = String(args.sub ?? 'list').toLowerCase();
        if (sub === 'accept') {
          const result = acceptSection(root, args.name, args.id);
          const after = listSections(root, args.name);
          return {
            ok: result.ok,
            error: result.error ?? null,
            file: result.file,
            drafts: after.drafts,
            confirmed: after.confirmed,
            note: result.ok ? `段 ${args.id} 已确认` : null,
          };
        }
        const report = listSections(root, args.name);
        return {
          ok: true,
          change: report.change,
          sections: report.sections,
          drafts: report.drafts,
          confirmed: report.confirmed,
          note:
            report.drafts.length > 0
              ? `${report.drafts.length} 段待确认：${report.drafts.join('、')}`
              : '所有段已确认',
        };
      }

      if (action === 'review') {
        const sub = String(args.sub ?? 'prepare').toLowerCase();
        if (sub === 'prepare') {
          const prepared = prepareReview(root, args.name);
          if (!prepared.ok) return prepared;
          const lines = [
            `审查材料（change ${prepared.change}）`,
            `- 规格符合性 checklist ${prepared.checklist.length} 条：`,
            ...prepared.checklist.map(
              (item) => `  - ${item.id} ${item.kind === 'requirement' ? '需求' : '场景'}：${item.title}`,
            ),
            `- 质量 rubric：${RUBRIC.dimensions.map((item) => item.name).join(' / ')}`,
            `- Ponytail：${RUBRIC.ponytail.map((item) => item.name).join(' / ')}`,
            `- 永不砍（blocker）：${RUBRIC.blockers.join(' / ')}`,
            '- 已进入验证中：记录审查结论（无发现用 kind=pass）前不能归档。',
          ];
          return { ...prepared, text: lines.join('\n') };
        }
        if (sub === 'record') {
          const result = recordReview(root, {
            kind: args.kind,
            note: args.note,
            taskId: args.taskId,
            assertion: args.assertion,
          });
          if (!result.ok) return result;
          return {
            ok: true,
            review: result.entry,
            findings: reviewFindings(root),
            note:
              result.entry.kind === 'pass'
                ? `已记录通过结论 ${result.entry.id}，审查完成`
                : `已记录 ${result.entry.id}（${result.entry.kind}）`,
          };
        }
        if (sub === 'resolve') {
          const result = resolveReview(root, args.id);
          return {
            ok: result.ok,
            error: result.error ?? null,
            review: result.entry ?? null,
            findings: reviewFindings(root),
            note: result.ok ? `已关闭 ${args.id}` : null,
          };
        }
        return { ok: false, error: `未知的 review 子动作：${sub}` };
      }

      if (action === 'knowledge') {
        const sub = String(args.sub ?? 'list').toLowerCase();
        if (sub === 'search') {
          const matches = searchKnowledge(root, args.query);
          const lines = [`知识命中 ${matches.length} 条（只回摘要与路径）：`];
          for (const match of matches) lines.push(`- ${match.id}（${match.path}）：${match.summary}`);
          return { ok: true, matches, text: lines.join('\n') };
        }
        if (sub === 'add') {
          const result = addKnowledge(root, { title: args.title, triggers: args.triggers, text: args.text });
          if (!result.ok) return result;
          return {
            ok: true,
            id: result.id,
            file: result.file,
            items: listKnowledge(root),
            text: `已写入 ${result.file}`,
          };
        }
        if (sub === 'list') {
          const items = listKnowledge(root);
          const lines = [`知识 ${items.length} 条：`];
          for (const item of items) lines.push(`- ${item.id}（${item.path}）：${item.summary}`);
          return { ok: true, items, text: lines.join('\n') };
        }
        return { ok: false, error: `未知的 knowledge 子动作：${sub}` };
      }

      if (action === 'metrics') {
        const metrics = collectMetrics(root);
        const lines = [
          `任务重开率：${Math.round(metrics.taskReopenRate * 100)}%（${metrics.tasks} 个 task）`,
          `spec 偏差率：${Math.round(metrics.specDeviationRate * 100)}%（${metrics.deviations} 条偏差）`,
          `未解决 blocker：${metrics.blockers} 条`,
          `门禁命中率：${Math.round(metrics.gateHitRate * 100)}%（${metrics.gateEvents} 次判定）`,
        ];
        return { ok: true, ...metrics, text: lines.join('\n') };
      }

      if (action === 'debt') {
        const result = scanDebt(root);
        return {
          ok: true,
          count: result.items.length,
          items: result.items,
          scanned: result.scanned,
          truncated: result.truncated,
          note:
            result.items.length === 0
              ? '没有找到 shortcut 标记'
              : `${result.items.length} 处已知捷径，按"何时升级"排期`,
        };
      }

      return report({ change: changeSummary(root) });
      })();
      const withIndex = index && index.created ? { ...result, codegraphIndex: index } : result;
      return attachSnapshot(withIndex, root, state, agent);
    },
  };
}

/**
 * Assemble the canonical status value.
 * @param {object} state - agent state.
 * @param {object} [extra] - extra fields to merge.
 * @returns {object} status value
 */
function summary(state, extra = {}) {
  const gate = gateStatus(state);
  const stage = deriveStage(state);
  const waived = Boolean(state.passes.quick || state.passes.hotfix);
  const pendingReview = Boolean(extra.findings && extra.findings.pending);
  const missing = [...(waived ? [] : gate.missing), ...(pendingReview ? ['review-record'] : [])];
  return {
    ok: true,
    tier: state.tier,
    tierName: TIER_NAME[state.tier],
    tierSource: state.tierSource,
    heuristicTier: state.textTier,
    provisional: !state.locked && state.tierSource === 'heuristic',
    locked: Boolean(state.locked),
    reasons: state.reasons.slice(-8),
    stage,
    gates: {
      needSpec: state.tier !== 's',
      needRedTest: state.red === 0 && !waived,
      needValidate: state.tier !== 's',
    },
    evidence: { red: state.red, green: state.green, manual: state.manual },
    sourceFiles: countSource(state),
    sourceLines: countLines(state),
    passes: state.passes,
    overrides: state.overrides,
    waived,
    missing,
    next: nextFor(state, stage, missing),
    ...extra,
  };
}

/**
 * Derive the coarse workflow stage from tier and evidence.
 * @param {object} state - agent state.
 * @returns {string} stage name
 */
function deriveStage(state) {
  if (state.tier === 's') return 'quick';
  if (state.tier === 'l' && state.assessed === null) return 'assess';
  if (state.red === 0) return 'red';
  if (state.green === 0) return 'green';
  return 'verify';
}

/**
 * One executable next action for the current stage.
 * @param {object} state - agent state.
 * @param {string} stage - derived stage.
 * @returns {string} next action
 */
function nextFor(state, stage, missing = []) {
  if (missing.includes('review-record')) {
    return '审查进行中：先用 se review record（无发现用 kind=pass）记录结论，再归档。';
  }
  if (state.passes.quick || state.passes.hotfix) return '已领取通行证：完成改动后补 se evidence，并记下这笔账。';
  if (!state.locked && state.tierSource === 'heuristic') {
    return '挡位还是文本初判：先用 se tier 记录你的判断（下调需理由），再继续。';
  }
  switch (stage) {
    case 'quick':
      return '直接修改；改完用 se evidence 记一条验证证据。';
    case 'assess':
      return '先用 codegraph 查影响面，然后 se assess 回报，再出 change。';
    case 'red':
      return '写一个会失败的测试并运行它，然后用 se evidence ok=false 记录红灯。';
    case 'green':
      return '写最小实现让测试通过，再用 se evidence ok=true 记录绿灯。';
    default:
      return '跑完整测试 + se validate，确认影响面与 diff 一致，再 se archive。';
  }
}

/**
 * Render the status value as compact text for the model.
 * @param {object} args - tool arguments.
 * @param {object} value - canonical value.
 * @returns {string} text
 */
function renderReport(args, value) {
  if (value && typeof value.text === 'string') {
    return value.snapshotError
      ? `${value.text}\n快照写入失败：${value.snapshotError}`
      : value.text;
  }
  const lines = [];
  if (value.tierName) {
    lines.push(`挡位 ${value.tierName}${value.provisional ? '（初判）' : ''} · 阶段 ${value.stage}`);
  }
  if (value.autonomy) {
    lines.push(`自主挡位：${value.autonomyLabel ?? value.autonomy}（${value.stops ?? ''}）`);
  }
  if (typeof value.sourceFiles === 'number') {
    lines.push(`实际改动：${value.sourceFiles} 个源码文件 / ${value.sourceLines ?? 0} 行`);
  }
  for (const reason of value.reasons ?? []) lines.push(`- ${reason}`);
  if (value.note) lines.push(value.note);
  if (value.codegraphIndex) {
    lines.push(
      value.codegraphIndex.ok
        ? 'codegraph 索引已自动建立'
        : `codegraph 索引自动建立失败：${value.codegraphIndex.error ?? '未知错误'}`,
    );
  }
  if (value.change) {
    const change = typeof value.change === 'string' ? { name: value.change } : value.change;
    if (change.name) {
      lines.push(
        `change ${change.name}` +
          (typeof change.done === 'number' ? `：${change.done}/${change.total} 条任务完成` : ''),
      );
    }
    if (change.open?.length) lines.push(`下一个：${change.open[0]}`);
  }
  if (value.deviations?.length) {
    const material = value.deviations.filter((entry) => entry.material).length;
    lines.push(
      `未解决偏差 ${value.deviations.length} 条` +
        (material > 0 ? `，其中 ${material} 条 material（必须先改 spec）` : ''),
    );
  }
  if (value.findings && (value.findings.blockers > 0 || value.findings.suggestions > 0)) {
    lines.push(`审查结论：未解决 blocker ${value.findings.blockers} 条 / suggestion ${value.findings.suggestions} 条`);
  }
  if (value.findings?.pending) {
    lines.push('审查进行中：记录审查结论（无发现用 kind=pass）后才能归档。');
  }
  if (value.findings?.corrupt) {
    lines.push(`审查记录损坏：${value.findings.error}（先修复或删除 .sdd/reviews.json）`);
  }
  if (value.evidence) {
    lines.push(`证据 红${value.evidence.red ?? 0} 绿${value.evidence.green ?? 0} 人工${value.evidence.manual ?? 0}`);
  }
  if (value.missing?.length) lines.push(`缺口：${value.missing.join('、')}`);
  if (typeof value.next === 'string') lines.push(`下一步：${value.next}`);
  if (value.error) lines.push(`错误：${value.error}`);
  if (value.snapshotError) lines.push(`快照写入失败：${value.snapshotError}`);
  if (typeof value.stdout === 'string' && value.stdout.trim()) lines.push(value.stdout.trim().slice(-4000));
  if (typeof value.stderr === 'string' && value.stderr.trim()) lines.push(value.stderr.trim().slice(-2000));
  return lines.join('\n');
}

/**
 * Render the doctor report as text.
 * @param {object} report - doctor report.
 * @returns {string} text
 */
function reportText(report) {
  const lines = [`项目根：${report.root}`];
  for (const check of report.checks) {
    lines.push(`${check.ok ? '✓' : '✗'} ${check.id}：${check.detail}`);
    if (check.fix) lines.push(`   修复：${check.fix}`);
  }
  return lines.join('\n');
}

/**
 * Initialize openspec or codegraph for the project.
 * @param {object} args - tool arguments.
 * @param {string} root - project root.
 * @returns {Promise<object>} result
 */
async function initAction(args, root) {
  const which = args.target === 'codegraph' ? 'codegraph' : 'openspec';
  const result =
    which === 'codegraph'
      ? await runCli('codegraph', ['init'], root, 300_000)
      : // project scope keeps the generated skills inside the repository.
        await runCli('openspec', ['init', '--tools', 'dsh', '--scope', 'project', '--no-animation'], root, 120_000);
  invalidateProbes();
  return {
    ok: result.ok,
    which,
    code: result.code,
    stdout: result.stdout.slice(-4000),
    stderr: result.stderr.slice(-2000),
  };
}

/**
 * Whether any codegraph MCP tool is registered for one agent.
 *
 * DSH 0.2.3 replaced `ctx.tools.definitions()` with `getAll(scope)`; keep the
 * old accessor as a fallback for 0.2.2.
 * @param {object} ctx - plugin context.
 * @param {object} [agent] - agent scope; omitted reads the unscoped root.
 * @returns {boolean} wired
 */
export function hasCodegraphTool(ctx, agent) {
  try {
    const tools =
      typeof ctx.tools.getAll === 'function'
        ? ctx.tools.getAll(agent)
        : typeof ctx.tools.definitions === 'function'
          ? ctx.tools.definitions()
          : [];
    return tools.some((definition) => String(definition.name).startsWith('mcp__codegraph__'));
  } catch {
    return false;
  }
}

/**
 * Whether a model-provided change name is safe to pass to a CLI or a path.
 * @param {unknown} name - candidate change name.
 * @returns {boolean} safe
 */
export function isSafeChangeName(name) {
  return typeof name === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name);
}

/**
 * Whether an assessed path is project-relative and stays inside the root.
 * @param {string} root - project root.
 * @param {unknown} file - candidate path.
 * @returns {boolean} safe
 */
function isProjectRelative(root, file) {
  if (typeof file !== 'string' || !file) return false;
  if (isAbsolute(file)) return false;
  const rel = relative(root, resolve(root, file));
  return Boolean(rel) && !rel.startsWith('..') && !isAbsolute(rel);
}
