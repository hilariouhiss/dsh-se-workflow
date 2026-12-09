# Tasks · add-input-dock-panel

### T1 · Host 新增 panelPlacement 配置

- [x] T1 Host 新增 panelPlacement 配置
- 文件: index.js, test/config.mjs
- 动作: 在 Config 增加 volatile 的 `panelPlacement`（`sidebar` | `input`，默认 `input`），补 DEFAULTS 与 resolveConfig 校验；先写失败的 schema/默认/非法值测试
- 完成标准: `node test/config.mjs` 通过
- 依赖: 无
- 预期挡位: M
- 回滚: 删除该字段、默认值、校验与相关测试

### T2 · 配置页显示位置选项

- [x] T2 配置页显示位置选项
- 文件: client.js, test/client.mjs
- 动作: 配置页读取并保存 `panelPlacement`，用两张选项卡片呈现“右侧栏 / 输入框上方”，保存 ops 带上该字段；npm 包名与本地 link 别名都能打开配置页；先补失败测试再实现
- 完成标准: `node test/client.mjs` 通过
- 依赖: T1
- 预期挡位: M
- 回滚: 删除选项卡片、文案与保存 ops

### T3 · 位置订阅与互斥注册

- [x] T3 位置订阅与互斥注册
- 文件: client.js, test/client.mjs
- 动作: 通过 `ctx.configForms.get('se-workflow')` 订阅 `panelPlacement`；sidebar 注册（页签类型、guide、快捷键、body、标题）与 input 注册（dock）互斥，切换时注销另一侧；补两种模式与切换测试
- 完成标准: `node test/client.mjs` 通过
- 依赖: T2
- 预期挡位: M
- 回滚: 恢复只注册右侧栏，删除订阅与 dock 注册

### T4 · 输入框折叠面板与文档

- [x] T4 输入框折叠面板与文档
- 文件: client.js, test/client.mjs, docs/DETAIL.md
- 动作: 实现 WorkflowDock：收起一行显示标题、当前步骤与关键细节，展开显示六步节点、待审文档与底部状态；空闲不渲染，读取失败显示一行错误；复用现有轮询和自动打开；同步更新 DETAIL 的设置与面板说明
- 完成标准: `node test/client.mjs` 通过
- 依赖: T3
- 预期挡位: M
- 回滚: 删除 WorkflowDock、dock 样式与 DETAIL 新增段落

### T5 · 全量回归与实机验证

- [x] T5 全量回归与实机验证
- 文件: test/run.mjs
- 动作: 跑全量测试与 `openspec validate`；在运行中的 Web GUI 验证 sidebar/input 切换、折叠展开、空闲隐藏和保存位置
- 完成标准: `node test/run.mjs` 通过
- 依赖: T4
- 预期挡位: M
- 回滚: 无代码回滚；按失败项回退到对应任务修复
