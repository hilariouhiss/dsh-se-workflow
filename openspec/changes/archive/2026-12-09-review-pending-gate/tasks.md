# Tasks · review-pending-gate

### T1 · review 账本记录 pending 与 pass 结论

- [x] T1 review 账本记录 pending 与 pass 结论
- 文件: lib/review.js, lib/tool.js, test/review.mjs
- 动作: `readReviews`/`writeReviews` 支持可选 `pending`；`prepareReview` 成功后写入 pending，账本损坏时拒绝；`recordReview` 支持 `kind=pass`（已关闭、不计入 blocker/suggestion）并清除 pending；`resolveReview` 保留 pending；`archiveGate` 拦截 pending；工具参数支持 `kind=pass` 且 `pass` 动作拒绝它；先补失败测试
- 完成标准: `node test/review.mjs` 通过
- 依赖: 无
- 预期挡位: M
- 回滚: 删除 pending 字段、pass 分支与相关测试

### T2 · 状态、快照与归档门禁接线

- [x] T2 状态、快照与归档门禁接线
- 文件: lib/tool.js, lib/state-file.js, test/tool.mjs, test/state-file.mjs
- 动作: `summary` 在 pending 时把 `review-record` 计入 missing，`nextFor` 给出 record 指引，`renderReport` 显示审查中；`buildSnapshot` 合并当前瞬时缺口且不继承旧 `review-record`；archive 错误信息覆盖 pending；先补失败测试
- 完成标准: `node test/tool.mjs` 通过
- 依赖: T1
- 预期挡位: M
- 回滚: 还原 summary/快照/归档分支与测试

### T3 · 面板缺口文案与提示词

- [x] T3 面板缺口文案与提示词
- 文件: client.js, index.js, test/client.mjs, test/prompt.mjs
- 动作: 面板把 `review-record` 显示为“审查中·结论未记录”（中英字典）；系统提示词加一条“prepare 后必须 record（无发现用 kind=pass）才能归档”；先补失败测试
- 完成标准: `node test/client.mjs` 通过
- 依赖: T2
- 预期挡位: M
- 回滚: 删除文案映射与提示词条目

### T4 · 技能与用户文档

- [x] T4 技能与用户文档
- 文件: skills/se-rules/SKILL.md, skills/se-verify/SKILL.md, docs/DETAIL.md, test/docs.mjs
- 动作: 更新审查流程说明：prepare 进入验证中、record（或 kind=pass）后才清除、pending 阻断归档；DETAIL 写明账本字段与归档门禁；补文档断言
- 完成标准: `node test/docs.mjs` 通过
- 依赖: T1
- 预期挡位: M
- 回滚: 还原文档与技能文本

### T5 · 全量回归与实机验证

- [x] T5 全量回归与实机验证
- 文件: test/run.mjs
- 动作: 跑全量测试；在运行中的 Web GUI 对本 change 执行 `se review prepare`，确认快照 `missing` 含 `review-record`、面板停在验证步、archive 被拒；再用 `se review record` 清除并确认面板恢复
- 完成标准: `node test/run.mjs` 通过
- 依赖: T2, T3, T4
- 预期挡位: M
- 回滚: 无代码回滚；按失败项回退对应任务
