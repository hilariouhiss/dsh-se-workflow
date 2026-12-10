/**
 * Host half of the software-engineering workflow bundle.
 *
 * It contributes three things and nothing else:
 *   - the `se` tool: tier, staged judgments, evidence, openspec actions
 *   - a per-turn observer that classifies the newest requirement
 *   - one constant prompt section stating the non-negotiable contract
 *
 * The TDD gate lives in ./lib/gate.js and is attached by the same apply().
 */

import { beginTurn, forget, stateOf } from './lib/state.js';
import { createSddTool } from './lib/tool.js';
import { attachGate } from './lib/gate.js';
import { ensureCodegraphIndex } from './lib/doctor.js';
import { loadSkillPack } from './lib/skills.js';
import { loadPonytailSkill } from './lib/ponytail.js';
import { createRootOf } from './lib/root.js';
import { AUTONOMY_LEVELS, autonomyPrompt } from './lib/autonomy.js';
import z from '@deepseek-ai/schemastery';

export const name = 'se-workflow';
export const inject = ['tools'];

/**
 * Config schema for the plugin row.
 *
 * Besides validating activation, exporting this schema is what gives Plugin
 * Manager a writable configuration form (`configForms` keys on the row id).
 * The custom client page renders the user-facing settings only.
 */
export const Config = z.object({
  enforce: z.union([z.const('off'), z.const('warn'), z.const('strict')]).default('warn'),
  promptSection: z.boolean().default(true),
  skillPack: z.boolean().default(true),
  autonomy: z
    .union([z.const('supervised'), z.const('standard'), z.const('delegated')])
    .default('standard')
    .volatile(),
  autoOpenReview: z.boolean().default(true).volatile(),
  panelPlacement: z
    .union([z.const('sidebar'), z.const('input')])
    .default('input')
    .volatile(),
  projectRoot: z.string(),
  tiers: z
    .object({
      mediumFiles: z.number().default(2),
      mediumLines: z.number().default(30),
      largeFiles: z.number().default(6),
      largeLines: z.number().default(300),
    })
    .default({ mediumFiles: 2, mediumLines: 30, largeFiles: 6, largeLines: 300 }),
  escalators: z
    .object({
      publicApi: z.boolean().default(true),
      schemaChange: z.boolean().default(true),
      newDependency: z.boolean().default(true),
      crossModule: z.boolean().default(true),
    })
    .default({ publicApi: true, schemaChange: true, newDependency: true, crossModule: true }),
  gate: z
    .object({
      testCommands: z
        .array(z.string())
        .default(['vitest', 'jest', 'pytest', 'go test', 'cargo test', 'dotnet test', 'npm test', 'pnpm test', 'node --test']),
    })
    .default({
      testCommands: ['vitest', 'jest', 'pytest', 'go test', 'cargo test', 'dotnet test', 'npm test', 'pnpm test', 'node --test'],
    }),
});

const DEFAULTS = {
  enforce: 'warn',
  promptSection: true,
  skillPack: true,
  autonomy: 'standard',
  autoOpenReview: true,
  panelPlacement: 'input',
  projectRoot: null,
  tiers: { mediumFiles: 2, mediumLines: 30, largeFiles: 6, largeLines: 300 },
  escalators: { publicApi: true, schemaChange: true, newDependency: true, crossModule: true },
  gate: { testCommands: ['vitest', 'jest', 'pytest', 'go test', 'cargo test', 'dotnet test', 'npm test', 'pnpm test', 'node --test'] },
};

const PROMPT = [
  'se 流程可选：先由你判断这次任务值不值得走，再决定。',
  '单点、小修、低风险的改动直接做；涉及多文件、公开契约/schema、需要规格或验证的改动，走 se。用户点名要用时按用户要求。',
  '调用 se 的任一动作，本轮就算选择走流程，之后必须守住：',
  '1. 先看挡位（se status）；挡位是初判时先用 se tier 记录你的判断（下调需理由），机械证据后只升。',
  '2. 小修也要 se evidence 留下验证证据。',
  '3. 中/大：先有已确认的 spec 段，再写实现。',
  '4. 走 se 时：先有会失败的测试，再写实现。',
  '5. 事实与 spec 不符：先记 se deviation，material 的必须先改 spec 再改代码。',
  '6. 动手前先过 Ponytail 阶梯（要不要做）；决定要做就不许省红-绿。',
  '7. 需要用户确认/选择时用结构化提问弹窗，不要把确认埋在正文里。',
  '8. 审查：se review prepare 后必须 se review record（无发现用 kind=pass）才能归档。',
  '细则见 se-rules 技能。',
].join('\n');

function readField(container, key) {
  const value = container && typeof container === 'object' ? container[key] : undefined;
  return value && typeof value === 'object' && typeof value.get === 'function' ? value.get() : value;
}

/**
 * Merge the row config over defaults.
 * @param {object} raw - config from the loader row.
 * @returns {object} resolved config
 */
export function resolveConfig(raw) {
  const value = raw && typeof raw === 'object' ? raw : {};
  const rawAutonomy = readField(value, 'autonomy');
  const autonomy = rawAutonomy === undefined ? DEFAULTS.autonomy : rawAutonomy;
  if (!AUTONOMY_LEVELS.includes(autonomy)) {
    throw new Error(`autonomy 必须是 supervised / standard / delegated，收到：${String(autonomy)}`);
  }
  const rawAutoOpenReview = readField(value, 'autoOpenReview');
  const autoOpenReview =
    rawAutoOpenReview === undefined ? DEFAULTS.autoOpenReview : rawAutoOpenReview;
  if (typeof autoOpenReview !== 'boolean') {
    throw new Error(`autoOpenReview 必须是布尔值，收到：${String(autoOpenReview)}`);
  }
  const rawPanelPlacement = readField(value, 'panelPlacement');
  const panelPlacement = rawPanelPlacement === undefined ? DEFAULTS.panelPlacement : rawPanelPlacement;
  if (panelPlacement !== 'sidebar' && panelPlacement !== 'input') {
    throw new Error(`panelPlacement 必须是 sidebar / input，收到：${String(panelPlacement)}`);
  }
  return {
    ...DEFAULTS,
    ...value,
    autonomy,
    autoOpenReview,
    panelPlacement,
    tiers: { ...DEFAULTS.tiers, ...(value.tiers ?? {}) },
    escalators: { ...DEFAULTS.escalators, ...(value.escalators ?? {}) },
    gate: { ...DEFAULTS.gate, ...(value.gate ?? {}) },
  };
}

/**
 * Read the text of the newest user message.
 * @param {Array<object>} messages - messages entering the step.
 * @returns {string} concatenated text, or an empty string
 */
function newestUserText(messages) {
  if (!Array.isArray(messages)) return '';
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (!message || message.role !== 'user') continue;
    const content = message.content;
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) {
      const text = content
        .filter((block) => block && block.type === 'text' && typeof block.text === 'string')
        .map((block) => block.text)
        .join('\n');
      if (text) return text;
    }
  }
  return '';
}

/**
 * Host plugin entry.
 * @param {object} ctx - plugin context.
 * @param {object} rawConfig - row config.
 * @returns {void}
 */
export function apply(ctx, rawConfig) {
  const config = resolveConfig(rawConfig);
  const readLive = (key, fallback) => {
    const value = readField(rawConfig, key);
    return value ?? fallback;
  };
  const getAutonomy = () => {
    const live = readLive('autonomy', config.autonomy);
    return AUTONOMY_LEVELS.includes(live) ? live : config.autonomy;
  };
  const getAutoOpenReview = () => {
    const live = readLive('autoOpenReview', config.autoOpenReview);
    return typeof live === 'boolean' ? live : config.autoOpenReview;
  };

  // The live working directory (Session projection) beats header.cwd: a
  // Session can be created in one workspace and `cd` into another.
  const rootOf = createRootOf({ ctx, config });

  ctx.on('agent/pre-step', (payload, next) => {
    try {
      if (payload && payload.step === 1) {
        const text = newestUserText(payload.messages);
        if (text) beginTurn(payload.agent, payload.turn, text);
      }
    } catch (error) {
      ctx.logger?.warn?.('se-workflow: triage failed', error);
    }
    return next();
  });

  ctx.on('agent/disposed', (payload) => {
    if (payload && payload.agent) forget(payload.agent);
  });

  try {
    ctx.tools.register(
      createSddTool({
        ctx,
        config,
        rootOf,
        stateOf,
        getAutonomy,
        getAutoOpenReview,
        ensureIndex: (root) => ensureCodegraphIndex(root),
      }),
    );
  } catch (error) {
    ctx.logger?.error?.('se-workflow: se tool registration failed', error);
  }

  try {
    attachGate(ctx, { config, stateOf, rootOf });
  } catch (error) {
    ctx.logger?.error?.('se-workflow: gate attach failed', error);
  }

  if (config.promptSection) {
    ctx.inject(['systemPrompt'], (scoped) => {
      scoped.systemPrompt.section({
        name: 'se-workflow',
        order: 260,
        text: () => `${PROMPT}\n\n${autonomyPrompt(getAutonomy())}`,
      });
    });
  }

  if (config.skillPack) {
    ctx.inject(['skills'], (scoped) => {
      for (const skill of loadSkillPack()) {
        try {
          scoped.skills.register(skill);
        } catch (error) {
          ctx.logger?.warn?.(`se-workflow: skill ${skill.name} not registered`, error);
        }
      }

      // Ponytail ships its own prompt; register the upstream text verbatim so the
      // ruleset tracks the published package instead of a local fork.
      const ponytail = loadPonytailSkill();
      if (ponytail) {
        try {
          scoped.skills.register(ponytail.skill);
        } catch (error) {
          ctx.logger?.warn?.('se-workflow: ponytail skill not registered', error);
        }
      } else {
        ctx.logger?.warn?.('se-workflow: @dietrichgebert/ponytail not installed; ponytail skill skipped');
      }
    });
  }
}
