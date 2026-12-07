# Tasks · add-review-knowledge-metrics

> 依据 docs/TASKS.md 的 B3（T8–T12）。先写红测试，再实现；每完成一个任务勾选对应复选框。

### T8 · 两阶段审查材料

- [ ] T8 两阶段审查材料
- 文件: lib/review.js, lib/tool.js, test/review.mjs
- 动作: 新增 review prepare：只解析已确认段的 requirement/scenario，生成带 `S<段号>-R<n>` / `S<段号>-S<n>` id 的 checklist 与含 Ponytail 视角的质量 rubric；扩展 sdd action=review；不派发子代理
- 完成标准: `node test/review.mjs` 通过：checklist 条数 = 已确认断言数且每条带 id、draft 段不计入、rubric 含可删项/未复用/过度工程
- 依赖: 无
- 预期挡位: M
- 回滚: 删除 lib/review.js，回滚 tool.js 的 review 分支与测试文件

### T9 · 审查结论与归档联动

- [ ] T9 审查结论与归档联动
- 文件: lib/review.js, lib/tool.js, test/review.mjs
- 动作: review record/resolve 原子写 .sdd/reviews.json；status 显示未解决 blocker/suggestion 数；archive 在存在未解决 blocker 时返回 ok=false 且不调用 openspec CLI
- 完成标准: `node test/review.mjs` 通过：有 blocker 时 archive 拒绝并列出 id，resolve 后放行，suggestion 不阻断
- 依赖: T8
- 预期挡位: M
- 回滚: 移除 record/resolve 分支与 archive 检查

### T10 · 知识库与检索

- [ ] T10 知识库与检索
- 文件: lib/knowledge.js, lib/tool.js, skills/se-knowledge/SKILL.md, skills/se-rules/SKILL.md, test/knowledge.mjs, test/docs.mjs
- 动作: knowledge search/add/list 读写 .sdd/knowledge/*.md，frontmatter triggers，search 只回摘要；新增 se-knowledge 技能；删除 se-rules 里“sdd 暂无 review/knowledge”的措辞并同步 docs 测试
- 完成标准: `node test/knowledge.mjs` 通过且 `node test/docs.mjs` 通过
- 依赖: 无
- 预期挡位: M
- 回滚: 删除 lib/knowledge.js 与技能目录，回滚 docs 测试

### T11 · 度量

- [ ] T11 度量
- 文件: lib/metrics.js, lib/gate.js, lib/tool.js, test/metrics.mjs
- 动作: gate 把每次源码写入判定追加到 .sdd/gate.jsonl；metrics 从偏差账本、reviews.json、gate.jsonl 计算四项指标并返回公式；无记录返回零值
- 完成标准: `node test/metrics.mjs` 通过：空状态零值、reopen/spec 偏差/blocker/门禁命中率按 design D6 公式
- 依赖: T9
- 预期挡位: M
- 回滚: 删除 lib/metrics.js 与 gate 事件追加

### T12 · 端到端演练与文档收口

- [ ] T12 端到端演练与文档收口
- 文件: scratch/flow-b3/, docs/PLAN.md, docs/TASKS.md, test/docs.mjs
- 动作: 在样例工程跑一轮 review → knowledge → metrics 并记录 sdd status 真实输出；勾选 PLAN §16 对应项；更新 TASKS 的 B3 状态；docs 测试改为断言新状态
- 完成标准: `node test/docs.mjs` 通过；`scratch/flow-b3/RUN.md` 含每一步的 sdd status 输出
- 依赖: T9, T10
- 预期挡位: L
- 回滚: 删除样例工程与文档改动
