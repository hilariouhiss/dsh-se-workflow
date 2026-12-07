# dsh-se-workflow 实施文档

> 配套：[PLAN.md](./PLAN.md)（设计与计划）
> 状态：历史设计稿；当前实现以 `lib/` 为准，review/knowledge/metrics 已在 B3 落地。
> 目标 DSH：0.2.2-rc.5 · Node 26.14.0 · Windows x64

---

## 1. 包结构

```
dsh-se-workflow/
├── package.json                 # 插件清单 + dsh.bundle.patch 指向
├── cordis.patch.yml             # 插入本插件 Host 行 + mcp-client 行
├── index.js                     # Host 入口：apply(ctx, config)
├── lib/
│   ├── config.js                # Schemastery Config
│   ├── store.js                 # 每 agent 的会话内状态（挡位/阶段/证据/通行证）
│   ├── triage.js                # S0/S1/S2/S3 判定与只升不降合并
│   ├── classify.js              # 需求文本信号词表 + 路径桶 + 一票升级规则
│   ├── sdd-tool.js              # defineTool({ name: 'sdd', ... })
│   ├── gate.js                  # tools/pre-execute + tools/post-execute
│   ├── observe.js               # tools/result 监听：红/绿测试证据
│   ├── doctor.js                # 环境四项检查
│   └── openspec.js              # openspec CLI 子进程封装
├── skills/
│   ├── se-router/SKILL.md
│   ├── se-impact/SKILL.md
│   ├── se-spec/SKILL.md
│   ├── se-tdd/SKILL.md
│   ├── se-debug/SKILL.md
│   └── se-verify/SKILL.md
├── locale/{en,zh-CN,...}.json   # 插件显示名与描述
├── icon.svg
├── docs/
│   ├── DETAIL.md                # 插件详情页（安装后显示）
│   ├── PLAN.md                  # 本目录的计划文档
│   └── IMPLEMENTATION.md        # 本文档
└── README.md
```

技能不打包进 `lib`，用 `ctx.skills.register()` 逐条注册（不走文件系统 provider，避免和用户的 `.agents/skills/` 抢名字）。

## 2. 依赖

```jsonc
{
  "name": "@local/dsh-se-workflow",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "dependencies": {
    "@fission-ai/openspec": "^2.x",
    "@colbymchenry/codegraph": "^1.x"
  },
  "dsh": { "bundle": { "patch": "./cordis.patch.yml" } }
}
```

- `@deepseek-ai/*`（`dsh-tools`、`dsh-skill` 等）**不写进 dependencies**：bundled 包从 dsh 安装目录解析，写进去会导致版本漂移。
- 安装时若插件包带 install script，`install_bundle` 会返回 `pendingBuilds`，**必须先向用户确认脚本名单再放行**（本文档不含任何需要运行的 build script）。
- openspec 要求 Node ≥ 22.20.0；codegraph 自带运行时。

## 3. Config

```js
export const Config = Schema.object({
  enforce: Schema.union(['off', 'warn', 'strict']).default('warn'),

  tiers: Schema.object({
    mediumFiles: Schema.number().default(2),     // 源码文件数达到即 M
    mediumLines: Schema.number().default(30),
    largeFiles:  Schema.number().default(6),     // 达到即 L
    largeLines:  Schema.number().default(300),
  }).default({}),

  escalators: Schema.object({                    // 一票升级开关
    publicApi:    Schema.boolean().default(true),
    schemaChange: Schema.boolean().default(true),
    newDependency:Schema.boolean().default(true),
    crossModule:  Schema.boolean().default(true),
    sensitivePath:Schema.boolean().default(true),
  }).default({}),

  mcp: Schema.object({
    enabled: Schema.boolean().default(true),     // false 时不接线（已跑过 codegraph install 时用）
    command: Schema.string().default('codegraph'),
    args: Schema.array(Schema.string()).default(['serve', '--mcp', '--no-telemetry']),
  }).default({}),

  promptSection: Schema.boolean().default(true),
  skillPack: Schema.boolean().default(true),
  tierFromText: Schema.boolean().default(true), // S0 文本判定总开关
})
```

用户改动写在 profile 的 `cordis.patch.yml`，插件升级不会覆盖。

## 4. `sdd` 工具

单一工具，`action` 分派。理由：流程状态是一个整体，拆成 8 个工具会让模型每次都要拼上下文。

### 参数

| 参数 | 类型 | 说明 |
|---|---|---|
| `action` | enum：`status` `doctor` `tier` `assess` `evidence` `next` `init` `validate` `archive` | 必填 |
| `tier` | enum：`s` `m` `l` | 仅 `tier` 用；显式设定挡位 |
| `reason` | string | 人工改判的理由，落进 `status` |
| `files` | string[] | 仅 `assess`：模型认为会改到的文件 |
| `symbols` | string[] | 仅 `assess`：涉及的符号/接口 |
| `publicApi` | boolean | 仅 `assess`：是否改公开契约 |
| `migration` | boolean | 仅 `assess`：是否需迁移/schema 变更 |
| `kind` | enum：`test` `manual` | 仅 `evidence` |
| `command` | string | 仅 `evidence`：跑了什么 |
| `ok` | boolean | 仅 `evidence`：结果 |
| `name` | string | 仅 `init`/`validate`/`archive`：change 名 |

### 输出（`output.schema`）

```jsonc
{
  "tier": "s|m|l",
  "tierReason": ["S0 文本命中弱信号", "S2 已写 2 个源码文件 → 升 M"],
  "stage": "assess|spec|red|green|verify|archive",
  "gates": { "needSpec": false, "needRedTest": true, "needValidate": true },
  "evidence": { "red": 1, "green": 2, "manual": 0 },
  "debt": [{ "kind": "quick|hotfix", "reason": "...", "since": "..." }],
  "next": "先写一个会失败的测试（目标文件 X）",
  "env": { "openspecCli": true, "projectInit": false, "codegraphIndex": true, "mcpWired": true }
}
```

`next` 是**一条**可执行动作，不是清单——清单会稀释注意力。

### `doctor` 的四项

| 项 | 检测方式 | 缺失时给什么 |
|---|---|---|
| `openspecCli` | `openspec --version` | `npm i -D @fission-ai/openspec`（已作为插件依赖，通常应存在） |
| `projectInit` | `<root>/openspec/` 存在 | `sdd init openspec` → `openspec init --tools dsh` |
| `codegraphIndex` | `<root>/.codegraph/` 存在 | `sdd init codegraph` → `codegraph init` |
| `mcpWired` | `ctx.tools` 中存在 `mcp__codegraph__*` | 提示重启会话 / 或本插件已接线但启动失败 |

每一项都给**一条可直接复制**的修复命令，不给解释段落。

## 5. 判定规则

### 5.1 S0 文本判定

| 归类 | 信号词（中文 + 英文） |
|---|---|
| S | typo、错别字、文案、注释、格式、改名、renam、颜色、配置值、常量、日志文案 |
| L | 新模块、子系统、架构、重构整体、接口、协议、API、schema、迁移、数据库、并发、性能、权限、多租户、鉴权、计费、端到端、e2e、新依赖 |
| M | 其余默认；"支持/新增/加个/实现/优化/调整" + 具体对象 |

辅助修正：文本出现 ≥2 个 `XxxModule`/目录名/子系统名 → 升 L。文本 < 8 字且含 S 词 → 保持 S。

**这是启发式，不是分类器。** 允许错，靠 S1/S2 兜。判定结果与命中词一并进 `tierReason`，用户能看见它为什么这么判。

### 5.2 S1 影响面判定（模型提报 + 工具校验）

模型在探查后调 `sdd assess`，工具做三件校验：

1. `files` 全部解析到项目内（越界 → 拒绝，防幻觉路径）；
2. 文件数、顶层模块数（按路径第一段去重）由工具重算，**不采信模型给的数**；
3. `publicApi`/`migration` 声明与路径桶交叉核对：命中 `api/`、`routes/`、`schema/`、`migrations/`、`openapi*`、`*.proto` 还声明 `false` → 强制置 `true` 并在理由里写明"路径命中 X，工具按公开契约处理"。

### 5.3 S2 实际改动判定

`tools/pre-execute` 观察写入类工具（`write`/`edit`/`apply_patch`）的 `file_path`：

- 路径桶：`test|spec/|__tests__` → 测试；`docs/|*.md` → 文档；`*.json|*.yml|*.toml|*.ini` → 配置；其余 → 源码
- 累计本轮**不同**源码文件数、内容行数
- 命中配置桶里的 `package.json`/`pyproject.toml`/`requirements.txt` → 一票升级「新依赖」

### 5.4 合并

```
effective = max(S0, S1, S2)   // 只升不降
```

降档只认 `sdd tier s --reason "..."`，并在 `tierReason` 里留一行"人工降档：原因"。

## 6. Gate

挂在 `tools/pre-execute`（可返回 `ask`/deny）与 `tools/post-execute`（追加提示行）。

```
if (tool 不是写入类) → next()
if (路径桶 ∈ {测试, 文档, 配置, openspec/**}) → next()   // 永远不拦
if (enforce === 'off') → next()

needs = 本轮无红测证据 && 无 quick/hotfix 通行证 && tier !== 's' 未被越过阈值
if (!needs) → next()

enforce === 'warn'   → next()，post-execute 追加一行告警
enforce === 'strict' → deny，附三条出路：
                       1) 先写一个会失败的测试
                       2) sdd tier s --reason "..."（声明这是小修）
                       3) sdd evidence manual --command "..."（声明人工验证过）
```

**诚实边界**：拦不住通过 `pwsh`/`bash` 间接写文件。这部分靠技能约束，工具层不假装能拦。

## 7. 技能（6 个）

命名一律 `se-` 前缀，避免与 openspec 的 `openspec-*` 撞名（DSH 是 git-root 技能优先，撞名会被覆盖）。

| 技能 | 触发 | 内容要点 |
|---|---|---|
| `se-router` | 用户提出任何改动 | 三挡位定义；先 `sdd status` 再动手；挡位与动作的对应表 |
| `se-impact` | 需要知道改动波及面 | 何时用 `mcp__codegraph__explore` vs `callers` vs `impact`；查完必须 `sdd assess` 回报 |
| `se-spec` | 挡位 ≥ M | **调用 `openspec-propose`**（不自己写）；M 挡位允许短 proposal；列 tasks 前先 `sdd next` |
| `se-tdd` | 进入实现 | 一次只加一个失败测试；红→绿→重构；测试通过后立刻 `sdd evidence test` |
| `se-debug` | 测试意外通过/失败、行为不符 | 复现 → 缩小 → 根因 → 补回归测试；禁止"改到不报错为止" |
| `se-verify` | 声称完成前 | 全绿 + `openspec validate` + 影响面复核 + 欠票检查 |

技能正文中文，名字英文 kebab-case；每个 ≤ 120 行，控制在一次加载内。

## 8. PromptSection 草稿

> 目标是常驻成本 < 150 token，只放不可退让的契约，细节留给技能。

```
提出改动需求时，先判定挡位（sdd status），再动手：
- 中/大：先有 openspec change，再写实现。
- 任何挡位：先有失败的测试，再写实现。
- 改代码前用 codegraph 查影响面（mcp__codegraph__explore / callers），查完 sdd assess 回报。
- 小修可跳过 spec，但必须 sdd evidence 留下验证证据。
```

## 9. codegraph 接线策略

**检测优先，接线兜底**（因为 `codegraph install` 可能已经往 `$DSH_HOME/cordis.patch.yml` 写过一条）。

1. 插件 patch 始终插入 `dsh-mcp-client` 行（`serverName: codegraph`，`transport: stdio`，`command: codegraph`，`args: ["serve","--mcp","--no-telemetry"]`）；
2. `sdd doctor` 检测 `mcp__codegraph__*` 是否可用、以及是否存在**重复**的同名 server 行；
3. 重复时输出一行修复：把本插件的 mcp 行 `disabled: true`（或 `Config.mcp.enabled=false`）；
4. Windows 若 `command` 解析失败，回退 `command: node` + `args: ["<cli.js 绝对路径>","serve","--mcp"]`（见 T2）。

## 10. 任务分解

| # | 任务 | 产出 | 估时 |
|---|---|---|---|
| T-01 | 包骨架 + 清单 + patch + locale + icon | 可安装空壳 | 0.5d |
| T-02 | `config.js` + `store.js` + `sdd status/doctor` | 能看环境 | 0.5d |
| T-03 | `classify.js` + `triage.js`（S0/S2） | 挡位可判 | 0.75d |
| T-04 | `observe.js`（红/绿证据）+ `evidence` 动作 | 证据可记 | 0.5d |
| T-05 | `gate.js`（warn/strict + 三条出路） | 门禁可用 | 0.5d |
| T-06 | 6 个技能 + PromptSection | 纪律落地 | 1d |
| T-07 | `openspec.js` + `init/validate/archive` | 流程闭环 | 0.5d |
| T-08 | `assess` + S1 图谱影响面 | 主关口 | 0.75d |
| T-09 | 安装 + 新会话验证 V1–V8 | 验收 | 0.5d |

## 11. 验证清单

| # | 验证项 | 通过标准 |
|---|---|---|
| V1 | 技能可见 | 新会话技能目录出现 6 个 `se-*` |
| V2 | `sdd doctor` | 四项结论与实际一致；缺项给一条可复制命令 |
| V3 | codegraph | `mcp__codegraph__explore` 可调用（在已 `codegraph init` 的项目） |
| V4 | 小修不打扰 | 改 1 个源文件 + 1 个测试，全程无告警 |
| V5 | 升档 | 改第 2 个源文件即告警，`tierReason` 写明"已写 2 个源码文件" |
| V6 | 一票升级 | 改 `package.json` 直接 L，理由写明 |
| V7 | 门禁 | 无红测写实现：`warn` 告警不阻塞；`strict` 拒绝且列三条出路 |
| V8 | 卸载干净 | 移除 bundle 后技能/工具/提示段全消失，DSH 行为恢复 |

## 12. 待验证技术项

| # | 未知 | 验证方法 | 失败时的退路 |
|---|---|---|---|
| T1 | 用户消息进入模型前是否有可观测挂载点（决定 S0 全自动 or 半自动） | `cordis_inspect_query` `Event` 查 `agent/pre-step`、`agent/inbox` 签名；实测 listeners 能否读到 messages | 退化为技能强制"每个需求先调 `sdd status`"，不硬编时序 |
| T2 | Windows 下 stdio 启动 codegraph 的正确姿势 | 装完后 `sdd doctor` 实测；必要时改用 `node cli.js serve --mcp` | 用 `node` + 绝对路径 |
| T3 | Loader 行级 `disabled` + 重复 serverName 的真实行为 | 造一份重复 patch 观察启动日志 | 改为默认不插 MCP 行，`sdd doctor` 引导用户自己跑 `codegraph install` |
| T4 | `tools/result` 是否携带 exit code / stdout | 跑一次失败测试观察事件载荷 | 改为解析 `content` 文本判断 |
| T5 | `ctx.skills.register()` 对已存在 agent 是否即时生效 | 安装后不重启会话观察技能目录 | 明确要求"安装后开新会话" |

**T1、T3、T4 在一期开工前必须先落地**，因为它们决定 S0 的形态和默认接线方式。

## 13. 回滚

1. `plugin_manager` `remove_bundle`；
2. 项目内残留（`.agents/skills/openspec-*`、`.codegraph/`、`openspec/`）**不归本插件管**，保留；
3. profile 的 `cordis.patch.yml` 若被手工改过，按安装前的备份恢复。

## 14. 实施记录（2026-12-05，v0.1.3）

### 已经验证为真

| 项 | 结果 | 证据 |
|---|---|---|
| V1 技能可见 | ✅ | 会话技能目录出现 6 个 `se-*`；禁用插件后立即消失，启用后恢复 |
| V3 codegraph MCP | ✅ | `mcp__codegraph__codegraph_explore` 已注册并可调用 |
| 工具注册 | ✅ | `sdd` 出现在工具列表，`doctor` 能给出四项结论 |
| prompt section | ✅ | 系统提示出现工作流契约四行 |
| 纯逻辑 | ✅ | `test/smoke.mjs` 26 断言、`test/gate.mjs` 6 断言、`test/tool.mjs` 全过 |
| V6 一票升级 | ✅ | 本轮写 `scratch/gate-test/package.json` 后，`sdd status` 立即变为 L，理由写明 `一票升级：newDependency（…）` |
| openspec 初始化 | ✅ | scratch 项目 `openspec init --tools dsh --scope project` 生成 7 个 `openspec-*` 技能 + `openspec/` |
| codegraph 索引 | ✅ | scratch 项目 `codegraph init` → 3 文件 / 7 节点 / 8 边 |

### 待重启后验证

**本进程内 `sdd` 仍运行旧一代模块。** 替换已安装包只换文件，不换已加载的 JS 模块：`set_plugin` 禁用再启用、以及升级式 `install_bundle` 都不会重新 `import`。已确认：profile 里 `lib/doctor.js` 是 0.1.6，工具 schema 也刷新出新参数 `target`，但 `sdd doctor` 输出仍是 0.1.0 的措辞。

### 第二轮的补充证据（v0.1.6）

| 项 | 结果 | 证据 |
|---|---|---|
| V8 卸载 | ✅ | `remove_bundle` 后 6 个 `se-*` 技能与 codegraph MCP 同时消失，`sdd` 工具不可调用；重新安装后全部恢复 |
| V2 语义 | ✅ | `test/apply.mjs`：在真实 scratch 项目上 doctor 五项全绿（openspec 2.3.0 / codegraph 1.6.7 均从插件自身路径解析） |
| V4/V5 语义 | ✅ | 同上：连续写 2 个源文件后 `sourceFiles=2`、理由出现"实际改动 2 个源码文件"并渲染进文本 |
| openspec 动作 | ✅ | `test/actions.mjs`：`init --tools dsh --scope project` 生成 `openspec/` + `.agents/skills`；空树 `validate` 视为通过；`archive` 未知 change 干净失败；`status` 读到 1/3 任务完成 |

### 第三轮踩到的坑

| # | 结论 |
|---|---|
| T7 | 升级式 `install_bundle` 同样不重载模块——只有新进程会。工具 schema 的刷新不代表 execute 换了代 |
| T8 | `openspec validate` 没有参数时在空项目上退出码非 0（"Nothing to validate"）；`archive` 不加 `--yes` 会在管道里卡住等确认。两者都已在 v0.1.6 处理 |
| T9 | 想用一次性 `dsh headless` 做隔离验证，卡在 `MISSING_CREDENTIAL`：headless profile 没有 web 账号的模型凭据。为验证而建的临时 headless profile 已删除，`profiles/` 恢复为只有 `web` |

### 尚未验证（等重启）

仅剩"新进程加载后"这件事本身：V2/V4/V5 的线上呈现、`strict` 拒绝的实际交互（语义已由集成测试覆盖）、以及 V7 告警在真实工具结果里的位置。

### 第四轮：线上验证完成（v0.1.6，以临时包名）

模块缓存按**解析后的路径**做键，所以换包名即可让 Loader 导入新模块。把包临时改名为 `@local/dsh-se-workflow-live` 安装后，新代码在真实进程里跑通了：

| 项 | 线上证据 |
|---|---|
| V2 doctor | `✓ openspecCli：2.3.0 (…\\.bin\\openspec.cmd)`、`✓ codegraphCli：1.6.7 (…)`——按插件自身路径解析成功 |
| V7 门禁 | 写 `scratch/gate-live/src/one.js` 后，工具结果尾部出现：`[se-workflow] 正在写实现，但本轮缺少：red-test（已动 1 个源码文件 / 2 行）。三条出路：…` |
| V5 升档 | 写第 2 个源文件后提示变为 `已动 2 个源码文件 / 4 行`，`sdd status` 显示 `实际改动：2 个源码文件 / 4 行` + 理由行 |
| 红测解锁 | `sdd evidence ok=false` 记录红灯后，再写第 3 个源文件**不再告警**——红-绿-重构的闸门真的按证据开 |
| V4 小修 | `sdd tier tier=s` 后写第 4 个源文件**无告警**，stage 变为 `quick` |

验证完即把包名改回 `@local/dsh-se-workflow`，打包 0.1.7 并安装。**0.1.7 相对被线上验证的 0.1.6 只差 `deriveStage`/`nextFor` 的重构**（纯函数，`test/tool.mjs` 覆盖），其余字节相同。

### 最终状态

- 已安装：`@local/dsh-se-workflow@0.1.7`
- 当前进程内该包名仍解析到 0.1.0 那一代模块（缓存），**重启后即为 0.1.7**
- 唯一的临时痕迹：无（`-live` 包已卸载，headless profile 已删除）

### 技术验证项结论

| # | 结论 |
|---|---|
| T1 | `agent/pre-step` 是 waterfall，载荷含 `messages/turn/step`，可观察不可改——S0 采用"记录 + 由 `sdd status` 呈现"，不篡改消息 |
| T2 | Windows 下 MCP stdio 必须写 `command: node` + `npm-shim.js` 绝对路径；裸 `codegraph` 依赖 PATH，而 Host 进程 PATH 不含 profile 的 `.bin` |
| T3 | `set_plugin` 只重放配置，不重载模块；换插件 JS 必须重启进程 |
| T4 | `tools/result` 提供 `isError` + `content`，测试红/绿靠内容正则判定，不依赖 exit code 字段 |
| T5 | `tools/post-execute` 的 `accept` 决定**通常不带 `content`**（含义是"保持原结果"）。要追加一行提示必须取 `result.content` 作底——v0.1.4 修复，`test/gate.mjs` 覆盖 |
| T6 | 触发 HMR 也救不了模块缓存：直接改 profile 里已安装的插件文件，运行中的 `sdd` 行为不变 |

### 尚未验证（等重启）

V2 完整 doctor（CLI 探测）、V4 小修不打扰、V5 第二个源文件升档、V7 `warn` 告警与 `strict` 拒绝的实际呈现、V8 卸载干净度。

### 第五轮：sdd 根目录跟随工作目录（v0.4.3）

**现象**：在 `E:\ordo` 里调用 `sdd doctor`，项目根仍报 `default-workspace`（未 init、无图谱）；`sdd deviation` 也把账本写到会话初始目录。

**根因**：`rootOf` 先读 `agent.session.header.cwd`。那是 Session 的**创建目录**；`working_directory` 工具改的是 Session projection（`workingDirectory.get(session)`），两者不是同一个值。

**修复**（`lib/root.js`）：`createRootOf` 的优先级改为
`projectRoot` → `workingDirectory.get(session)` → `ensure(agent)` → `header.cwd` → `defaultDirectory` → `process.cwd()`。

**验证**：

| 项 | 结果 |
|---|---|
| `test/root.mjs`（新增，9 组） | 活目录优先、后续 `cd` 可被观测、projectRoot 优先、无服务时回退 header/ensure/default/process、get 抛错与非法返回值不崩 |
| `test/apply.mjs`（改造） | `session.header.cwd` 故意设为 `C:\stale-workspace`，`workingDirectory.get` 返回 scratch 项目；`doctor.root === ROOT`，22 断言通过 |
| 全量 | smoke 26 / gate 6 / integration 20 / tasks 12 / deviations 18 / ponytail 12 / actions 12 / tool 全绿 |

**生效方式**：本轮 `install_bundle` 直接让新模块在后续工具调用生效（见第六轮的修正），无需重启。

### 第六轮：状态目录自忽略（v0.4.4）

**需求**：插件不打算跟踪的目录，创建时自己带 `.gitignore`，项目根不用再加规则。

**实现**：新增 `lib/state-dir.js#ensureStateDir`。`addDeviation` / `resolveDeviation` 写账本前调用；`.sdd/.gitignore` 内容为 `*`（连自己一起忽略，Git 仍会读取被忽略的 ignore 文件），已存在则不覆盖。范围只限插件自己的 `.sdd/`：`.codegraph/` 由 codegraph CLI 自带 `.gitignore`（`*` + `!.gitignore`），`.agents/` 是 openspec init 的产物，不在本插件职责内。

**验证**：

| 项 | 结果 |
|---|---|
| `test/state-dir.mjs`（新增） | 新建 `.sdd` + ignore 文件；真实 `git init` 后 `git status --porcelain` 为空（`.gitignore` 自身也看不到）；自定义规则不被覆盖 |
| `test/deviations.mjs` | 写账本时自动生成该文件（20 断言） |
| `E:\ordo` 实测 | `git status` 从 `?? .sdd/` 变为干净；`git check-ignore -v` 命中 `.sdd/.gitignore:2:*` |

**Cordis 坑（T10）**：没在 `inject` 声明就访问 `ctx.workingDirectory` 会抛 `cannot get property "workingDirectory" without inject`。旧 `rootOf` 把这个异常包在 try/catch 里，所以 `ensure` 兜底在真实宿主里**从未生效**。v0.4.3 修正时改用 `ctx.get('workingDirectory')`（`lib/root.js#workingDirectoryOf`），测试覆盖了“属性访问抛错、get 可用”的宿主形态。

**修正 T7（模块缓存）**：0.4.2→0.4.3→0.4.4 两次 tarball 安装后，下一次 `sdd` 调用跑的就是新代码：0.4.3 的 `rootOf` 当场抛出 inject 错误，0.4.4 的 `sdd doctor` 立刻显示 `项目根：E:\ordo`。所以升级式 `install_bundle` **会**重载 bundle；T7 的“升级式安装也不重载模块”只适用于同路径/同版本重放。`set_plugin` 的 T3 结论不变。

### 第七轮：工具结果必须是 lossless JSON（v0.4.5）

**现象**：`sdd validate` / `sdd deviation resolve` 返回 `tool returned invalid output: value is not lossless JSON`；`sdd assess` 文本出现 `影响面：undefined 文件 / undefined 模块`；`sdd tasks` / `lint` / `section` 文本出现 `change undefined：undefined/undefined` 与 `下一步：undefined`。

**根因**：

- `validate` 在非空项目返回 `note: undefined`；`deviation resolve` 成功时返回 `error: undefined`；`section accept` 同类字段。DSH 的工具结果按 lossless JSON 校验，`undefined` 会让整次调用失败——即使副作用已经发生。
- `assess` 把 `noteAssessment` 的 `{tier,reasons}` 当成影响面对象渲染；实际计数在 `state.assessed`。
- `tasks` / `lint` / `section` 的 `change` 是字符串，渲染器按对象读 `name/done/total`；原始 CLI 结果没有 `evidence/next`，渲染器仍输出 `证据… / 下一步：undefined`。

**修复**：

- 可空返回字段一律 `null`，不出现 `undefined`；
- `assess` 返回 `state.assessed`，note 带文件/模块数；
- 渲染器兼容 `change` 为字符串；`evidence/next` 只在存在时输出；原始 CLI 结果追加 stdout/stderr。

**验证**：`test/tool.mjs` 增加递归 `assertNoUndefined` 覆盖 assess/validate/tasks/section；`test/deviations.mjs` 覆盖工具 resolve；全量 12 个测试文件通过。

**踩坑（T11）**：新增 `sdd` 动作时，返回对象里不要留 `undefined`——用 `null` 或省略字段；副作用成功但输出非法时，DSH 会报错，模型看到的是失败。`test/tool.mjs` 的 `assertNoUndefined` 是这条约束的回归测试。

