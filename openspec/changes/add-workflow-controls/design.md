# Design

## Context

当前插件是纯 Host 插件：`index.js#apply` 注册 `sdd` 工具、TDD 门禁、固定 prompt 段落与技能包；配置只有 `enforce` / `promptSection` / `skillPack` / `tiers` / `escalators` / `gate`（见 `index.js#DEFAULTS`）。状态在 `lib/state.js` 的内存里按 agent 维护，`sdd status` 的文本由 `lib/tool.js#renderReport` 拼装；技能是静态 Markdown。

运行环境具备两项现成能力：

- Web 端的 Plugins 页声明了 `plugins.row.config`（key 为 `<包名>#<行 id>`），表单收到 `ConfigPageForm` 的 `state` 与 `mutate`，写回走配置编辑器。
- 右侧栏提供页签注册（`ctx.sidebarRightTabs.register` + `sidebar.right.pane.tab` 槽位）与文档打开（`ctx.sidebarRight.openResource`）；现有的文档预览能渲染 Markdown。

## Goals / Non-Goals

**Goals:**

- 用一份 `Config` 同时服务 YAML、Plugins 配置页与 `sdd status`，挡位/自动打开有单一真源。
- Host 行为（停点、门禁）可被自动测试；不依赖真实模型。
- 面板数据来自一个稳定的落盘快照，Client 不需要理解 Host 内存结构。
- 不新增运行时依赖，不修改 profile 的 patch 行。

**Non-Goals:**

- 本 change 不接入 Agent Teams（后续单独 change）。
- 不做 session projection / 实时事件推送；先轮询，后续再替换。
- 不在面板里编辑文档、不复制其他 UI 组件。
- 不改变既有 `enforce` / `tiers` 语义。

## Decisions

### D1. 在 `resolveConfig` 里加默认值与校验，不引入 schema 依赖

新增配置字段：`autonomy`（默认 `standard`）、`autoOpenReview`（默认 `true`）；保留现有字段。`index.js#resolveConfig` 负责合并默认值并校验：`autonomy` 只接受 `supervised` / `standard` / `delegated`，非法值在激活时抛错并指出合法取值；`autoOpenReview` 强制布尔。Plugins 配置页使用页面提供的 `ConfigPageForm`（`form.state` / `form.mutate`）读写行配置；取不到 `form` 时退化为只读展示并提示改 YAML，不静默失败。

替代方案：引入 @deepseek-ai/schemastery 并 `export const Config`。被否：本机 registry 不可达，安装会失败；手写校验足够覆盖两个字段，且与现有 `resolveConfig` 的合并逻辑同址。

### D2. 挡位由配置派生，停点集中在一处

新增 `lib/autonomy.js` 提供挡位枚举、中文标签、停点摘要与 prompt 文本；`lib/tool.js` 的 `report` 输出 `autonomy`、`autonomyLabel`、`stops`，`renderReport` 渲染挡位与停点；`index.js#apply` 在 prompt 段落追加挡位文本（配置在激活时固定）。技能里把“固定每段停”改为“按 `sdd status` 的挡位停”，并给出三档矩阵。

替代方案：把挡位存进 agent 状态、每个动作各自计算。被否：挡位来自行配置、在激活时固定，重复存一份只会制造两处真源。

### D3. 状态快照写 .sdd/state.json

Host 每次 `sdd` 动作后组装 `{ version, revision, updatedAt, root, sessionId?, autonomy, autonomyLabel, stops, autoOpenReview, tier, stage, evidence, gates, missing, next, change, sections, deviations, review }`，先写临时文件再 rename；失败时在工具结果加 `snapshotError`，不影响其余结果。`revision` 只在快照内容变化时 +1（`updatedAt` 不参与比较），这样面板轮询不会把同一份待审文档反复打开。`review` 只保留当前最需要用户看的一条（spec 段 > tasks > material 偏差）。`autoOpenReview` 直接写入快照，面板不需要回读行配置。

替代方案：session projection + `wire.view`。被否（本批）：需要把文件派生状态折进事件 fold，改动面大于收益；轮询 1 秒在面板可见时才发生，成本可控。

### D4. 待审请求的判定

- 有 draft spec 段：`{ kind: 'spec-section', path: <spec 文件>, section: <id>, reason: '段 N 待确认' }`
- tasks 文件存在、`done` 为 0，且 mtime 晚于上一份快照的 `updatedAt`（刚被写/改）：`{ kind: 'tasks', path: <tasks 文件>, reason: '任务清单待确认' }`
- 有 material 偏差未解决：`{ kind: 'deviation', path: <spec 或偏差说明>, reason }`，面板同时列偏差原文。

路径一律相对项目根；`..` 或绝对路径不进入 `review`。

### D5. Client 半与两个 UI 入口

同一 bundle 增加 `client.js` 与 `dsh.client` 清单（`platform: web`、`immediately: true`）。Client 注册：

- `plugins.row.config`，key 为 `@local/dsh-se-workflow#se-workflow`：挡位单选、自动打开开关，保存用 `form.mutate`；`enforce` / `tiers` 仍走 YAML（不在配置页暴露）。
- 右侧栏页签类型 `se-workflow` + `sidebar.right.pane.tab` 主体：卡片（挡位/阶段/证据/缺口/下一步）、change/段/任务、偏差、待审列表；面板挂载时每 1 秒读一次 .sdd/state.json，卸载即停。
- 右侧栏“+”的 guide 入口打开面板；配置页不再放“打开工作流面板”按钮（全局 Plugins 页面没有 on-screen session，`openTab` 会抛错）。

探针结论（T5 开始前，读安装源码）：client 插件可注入 `remote` / `remote.workspaceFiles`，用 `ctx.remote.workspaceFiles.read(sessionId, path, { offset }, signal)` 读取；页签 body 的 `ctx.slots.register(..., inject: (sessionId, actions) => ...)` 直接拿到 sessionId。`fileAddressFor` 来自 @deepseek-ai/dsh-util-workspace-path；第三方 client 能否导入尚未验证，T7 若不可导入就按 dsh-resource://file/session/<sessionId>/<absolute path> 构造并手验。

### D6. 自动打开去重与开关

Client 记住已打开的 `(path, revision)` 集合；仅当 `autoOpenReview` 为真、面板已挂载、出现新的 review 且路径在项目根内才打开。刷新/重开面板不重放；同一 revision 不重复打开。关闭开关只停止自动行为，不影响手动“打开”按钮。

## Risks / Trade-offs

- [Client API 名称/地址构造与文档有差异] → 第一批末做只读探针；不可用时降级为手动打开，规格的“自动打开”以 `openResource` 可用为前提，需在任务完成标准里验证。
- [自动打开抢焦点] → 去重、开关、只对新 revision 打开，避免每次轮询都开。
- [轮询开销] → 只读一个小 JSON，面板可见时才跑；后续可用 projection 替换。
- [.sdd/state.json 跨会话] → 快照带 `root` 与可选 `sessionId`，面板只展示根匹配的快照；文件由既有 .sdd/.gitignore 自动忽略。
- [技能文案改动导致行为漂移] → 三档矩阵只写一处，`sdd status` 输出停点作为运行时兜底；测试断言文本包含挡位。
- [配置兼容] → 新字段全部有默认值；旧行配置在测试里覆盖。

## Migration Plan

1. 发布新版本（0.5.0），配置增量、默认值保持旧行为（`standard` + `autoOpenReview: true`）。
2. 安装后旧会话无需迁移。
3. 回滚：移除 client 导出与新增 Host 逻辑即可；.sdd/state.json 是新增文件，不影响引擎。

## Open Questions

- 地址 helper 能否从第三方 client 导入：T7 用实现验证；不影响任务拆分。
