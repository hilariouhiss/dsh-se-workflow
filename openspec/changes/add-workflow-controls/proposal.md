# Proposal

## Why

`dsh-se-workflow` 目前只有 Host 侧的启发式挡位与固定停点：用户想更放心地放权，或想每一步都盯紧，都只能改 YAML 或靠提示词约束。工作流状态只出现在聊天文本里，待审的 spec/文档要用户自己去翻。流程越长，用户越难看见全貌，也越难判断现在该审什么。

## What Changes

- 新增插件配置字段：`autonomy`（`supervised` 盯紧 / `standard` 标准 / `delegated` 放权，默认 `standard`）与 `autoOpenReview`（默认 `true`），旧配置继续有效。
- `sdd status` 返回自主挡位、具体停点与下一步；prompt 段落和 `se-rules` / `se-spec` / `se-tdd` 技能改为按挡位决定停点（不再固定每段都停）。
- 新增 Client 半（同一 bundle）：Plugins 行的配置页（挡位、自动打开；`enforce`/`tiers` 仍走 YAML）；右侧栏「SDD 工作流」页签展示挡位/阶段/证据/缺口/下一步、change 的 spec 段与 tasks 进度、偏差、待审文档列表；Host 每次 `sdd` 调用把快照原子写入 .sdd/state.json。
- 自动打开待审文档：快照带 `review` 请求（spec 段 / tasks / material 偏差），Client 在 revision 变化时用 `ctx.sidebarRight.openResource` 在现有文档预览中打开；按 `(path, revision)` 去重，可关闭。
- 本 change 不接入 Agent Teams；后续单独 change。

## Capabilities

### New Capabilities

- `workflow-control`: 自主挡位的配置与行为，以及展示流程与待审文档的 Web UI。

### Modified Capabilities

（无——本插件此前没有 openspec 能力规格。）

## Impact

- Host：`index.js`（配置默认值与校验、prompt、状态写入）、`lib/tool.js`（status 字段）、新增 lib/autonomy.js、新增 lib/state-file.js。
- Client：新增 client.js，`package.json` 增加 dsh.client 与 client 导出。
- 技能：`skills/se-rules/SKILL.md`、`skills/se-spec/SKILL.md`、`skills/se-tdd/SKILL.md` 的停点措辞改为挡位驱动。
- 桌面/配置：locale 目录 的插件标题描述、`docs/DETAIL.md` 补充新设置与 UI。
- 测试：新增 test/autonomy.mjs、test/state-file.mjs 及现有套件。
- 依赖：不新增 npm 依赖；不修改 profile 的 cordis.patch.yml 中 `se-workflow` 行以外的行。
- 兼容：旧 `enforce` / `tiers` / `gate` 配置继续生效；新字段有默认值。
