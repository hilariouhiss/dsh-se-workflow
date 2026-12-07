# Tasks · clarify-idle-panel

> 用户已确认：空闲停在分诊、不进入流程；右上角 badge 带标签。先红后绿。

### T1 · 空闲态与 badge 测试

- [x] T1 空闲态与 badge 测试
- 文件: test/client.mjs
- 动作: 断言空闲只渲染单个“分诊/等待分诊”节点且无六步、无上一轮 next；活跃状态头部包含 `挡位`/`阶段`/`自主` 标签；先红
- 完成标准: `node test/client.mjs` 先失败
- 依赖: 无
- 预期挡位: M
- 回滚: 删除新增断言

### T2 · 空闲渲染与 badge 实现

- [x] T2 空闲渲染与 badge 实现
- 文件: client.js, test/client.mjs, docs/DETAIL.md
- 动作: 空闲只渲染 waiting 分诊节点；活跃渲染六步；badge 改为带标签；更新 DETAIL
- 完成标准: `node test/client.mjs` 与全量 `test/*.mjs` 通过
- 依赖: T1
- 预期挡位: M
- 回滚: 恢复六步空闲渲染与裸 badge
