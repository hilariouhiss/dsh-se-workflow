# 提案：在输入框 Todo 位置显示工作流

## Why

当前工作流面板只存在于右侧栏：用户必须先打开页签或按 Ctrl+Alt+S 才能看到流程，写代码时视线要离开输入框。输入框上方的 Todo 位置（`conversation.input.dock`）本就是会话内常驻的进度区，适合放流程。

## What Changes

- 新增 volatile 配置字段 `panelPlacement`（`sidebar` | `input`，默认 `input`），在插件配置页以“显示位置”选项切换。
- `sidebar` 模式保持现状：右侧栏 guide 入口、页签、标题与快捷键。
- `input` 模式在 `conversation.input.dock` 注册可折叠面板：默认收起，一行显示当前步骤与关键细节；展开显示六步节点、待审文档和底部状态；没有进行中的 change 时不显示。
- 两处完全互斥：切换为 `input` 时右侧栏的应用入口、页签体、标题与快捷键一并注销；切回 `sidebar` 时输入框面板注销。
- 不做：不改状态快照格式、不改红绿与门禁逻辑、不新增数据源；复用现有轮询与自动打开逻辑。

## Capabilities

### New Capabilities

- 无

### Modified Capabilities

- `workflow-control`: 面板增加显示位置配置与输入框 Todo 位置的折叠视图；两处互斥。

## Impact

- 代码：`index.js`（Config 与 resolveConfig）、`client.js`（配置页、位置订阅与两种注册）、`docs/DETAIL.md`、`test/config.mjs`、`test/client.mjs`。
- 不改公开 API 或数据结构，无迁移；既有 `autonomy`、`autoOpenReview` 行为不变。
