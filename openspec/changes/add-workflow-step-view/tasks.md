# Tasks · add-workflow-step-view

> 用户已确认：六步纵向节点；只留节点，细节嵌进节点；保留待审卡片。先写红测试，再实现。

### T1 · 步骤模型

- [x] T1 步骤模型
- 文件: client.js, test/client.mjs
- 动作: 新增 `deriveSteps(state)` 纯函数；按 design D1 推导 current 与 done/current/pending/skipped；导出到 `__test`；补六种快照的断言（先红）
- 完成标准: `node test/client.mjs`
- 依赖: 无
- 预期挡位: M
- 回滚: 删除 `deriveSteps` 与测试

### T2 · 纵向节点渲染与文档

- [x] T2 纵向节点渲染与文档
- 文件: client.js, test/client.mjs, docs/DETAIL.md
- 动作: 用六步节点替换 overview/evidence/change 卡片，细节嵌入；保留待审卡片、手动/自动打开；补 `renderPanel` 节点/当前步/细节断言；更新 DETAIL
- 完成标准: `node test/client.mjs`；刷新后右侧栏面板按纵向节点显示
- 依赖: T1
- 预期挡位: M
- 回滚: 恢复为卡片渲染
