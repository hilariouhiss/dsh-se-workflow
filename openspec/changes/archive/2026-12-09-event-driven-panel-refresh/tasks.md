# Tasks

## 1. 事件驱动刷新

### T1 · 先写失败用例
- [x] T1 先写事件驱动刷新的失败用例
- 文件: `test/client.mjs`
- 动作: 新增用例：面板带 `watchState` 挂载时必须订阅变更流且不启动 1s 轮询；收到 change 帧后再读快照；卸载或页面隐藏时释放订阅；`watchState` 缺失或抛错时退回 1s 轮询。在现有实现上运行，确认失败原因是面板没有订阅变更流。
- 完成标准: `node test/client.mjs` 失败，且失败断言指向未调用 watchState（红灯）
- 依赖: 无
- 预期挡位: M
- 回滚: 删除新增用例

### T2 · 实现订阅与轮询退化
- [x] T2 实现变更订阅并保留轮询退化
- 文件: `client.js`
- 动作: `panelDeps` 增加 `watchState`：从 `ctx.remote.$stream` 订阅 `workspaceFiles.changes`，特性检测失败返回 null；`useWorkflowSnapshot` 改为挂载首读一次、收到 change 帧重读，隐藏或卸载时释放订阅，订阅不可用或终止时启动既有 1s 轮询；自动打开去重逻辑不变。
- 完成标准: `node test/client.mjs` 通过（含 T1 用例）
- 依赖: T1
- 预期挡位: M
- 回滚: 恢复 useWorkflowSnapshot 的 setInterval 实现并删除 watchState

## 2. 文档与回归

### T3 · 更新面板说明并全量回归
- [x] T3 更新面板刷新说明并跑全量测试
- 文件: `docs/DETAIL.md`
- 动作: 把面板说明里的“轮询”改成“监听快照文件变更，宿主不支持时退化为轮询”；不改其他文档，然后跑全量测试。
- 完成标准: `node test/run.mjs` 通过
- 依赖: T2
- 预期挡位: S
- 回滚: 还原该段文字
