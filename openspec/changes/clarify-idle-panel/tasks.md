# Tasks · clarify-idle-panel

> 用户已确认：空闲停在分诊、不进入流程；右上角不重复状态；改动规模进分诊；设置改“确认节奏”；配置页必须可写。先红后绿。

### T1 · 空闲态与设置文案测试

- [x] T1 空闲态与设置文案测试
- 文件: test/client.mjs
- 动作: 断言空闲只渲染单个“分诊/等待分诊”节点且无六步；活跃状态头部不再重复状态；分诊节点显示改动规模；设置字典是“确认节奏/步步确认/关键点确认/少打断”；先红
- 完成标准: `node test/client.mjs` 先失败
- 依赖: 无
- 预期挡位: M
- 回滚: 删除新增断言

### T2 · 空闲渲染与确认节奏实现

- [x] T2 空闲渲染与确认节奏实现
- 文件: client.js, test/client.mjs, docs/DETAIL.md
- 动作: 空闲只渲染 waiting 分诊节点；活跃渲染六步且取消右上角状态；分诊细节显示改动规模；设置页改“确认节奏”；更新 DETAIL
- 完成标准: `node test/client.mjs` 与全量 `test/*.mjs` 通过
- 依赖: T1
- 预期挡位: M
- 回滚: 恢复六步空闲渲染与旧设置文案

### T3 · 让配置页拿到可写表单

- [x] T3 让配置页拿到可写表单
- 文件: index.js, package.json, test/config.mjs
- 动作: 导出 Schemastery `Config`（enforce/autonomy/autoOpenReview 等完整字段），把 `autonomy`/`autoOpenReview` 标成 volatile，声明 `@deepseek-ai/schemastery` 依赖；插件管理器才会为 `se-workflow` 行提供可写 `form`；Host 实时读取；补 schema 测试
- 完成标准: `node test/config.mjs`；刷新后 Configure 显示表单而不是只读回退
- 依赖: 无
- 预期挡位: M
- 回滚: 删除 Config 导出与依赖

### T4 · 配置页 DSH 风格

- [x] T4 配置页 DSH 风格
- 文件: client.js, test/client.mjs
- 动作: 确认节奏改成三张选项卡片（名称 + 说明 + 选中态），自动打开改成开关，保存用主按钮；只用 DSH token；补样式/选中态断言
- 完成标准: `node test/client.mjs`
- 依赖: T3
- 预期挡位: M
- 回滚: 恢复裸 radio/checkbox

### T5 · 侧边栏底部显示确认节奏

- [x] T5 侧边栏底部显示确认节奏
- 文件: client.js, test/client.mjs, docs/DETAIL.md
- 动作: 面板 footer 增加“确认节奏”一行，与自动打开并排；确认节奏映射为步步确认/关键点确认/少打断；补活跃/空闲断言
- 完成标准: `node test/client.mjs`
- 依赖: T2
- 预期挡位: S
- 回滚: 移除 footer 的确认节奏行
