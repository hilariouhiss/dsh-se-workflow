# Tasks · simplify-panel-copy

### T1 · 面板去模型指令与重复提示

- [ ] T1 面板去模型指令与重复提示
- 文件: client.js, test/client.mjs
- 动作: 删除 renderPanel 的 nextLine；idleHint 改为“没有进行中的 change”并去掉 sdd status；补“活跃面板不含 next、空闲提示只出现一次”的失败测试
- 完成标准: `node test/client.mjs` 通过
- 依赖: 无
- 预期挡位: S
- 回滚: 还原 nextLine 与 idleHint 文案

### T2 · 设置页与入口去说明段

- [ ] T2 设置页与入口去说明段
- 文件: client.js, test/client.mjs
- 动作: 删除 ConfigPage 的 confirmPaceHint/autoOpenHint 说明段、guide 入口的 description；删除对应文案键并更新断言
- 完成标准: `node test/client.mjs` 通过
- 依赖: T1
- 预期挡位: S
- 回滚: 还原说明段与 guide description
