# Proposal

## Why

工作流面板现在每秒读一次状态快照 `client.js#useWorkflowSnapshot`：挂载期间持续产生 `workspaceFiles.read` RPC 与磁盘读取，内容没变也一样。DSH 的 `workspaceFiles` 已提供 Host 文件变更流（`changes`，Host 端 Chokidar 文件 watch），面板可以只在快照变化时读取。

## What Changes

- 面板刷新的主路径改为订阅 `workspaceFiles.changes`：挂载时读取一次快照，之后收到该文件的 `change` 帧才重新读取；不再以 1 秒轮询为主路径。
- 页面隐藏时关闭订阅，重新可见时立即重读并恢复订阅。
- 宿主无法提供变更流时（客户端不能创建流、`watch-unsupported`）退化为有界间隔轮询；页面隐藏时同样暂停，行为与现在一致。
- 不修改快照格式、配置字段、面板视觉与自动打开去重规则。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `workflow-control`: 新增“面板事件驱动刷新”要求；“自动打开待审文档”和“输入框 Todo 位置面板”里“轮询”的表述改为“刷新”，行为不变。

## Impact

- 代码：`client.js`（`useWorkflowSnapshot` 与 `panelDeps`）、`test/client.mjs`、`docs/DETAIL.md`。
- 无宿主侧改动、无新依赖、无数据迁移；旧宿主与 SSH 宿主走轮询退化路径。
