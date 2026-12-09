# Tasks

## 1. 挡位来源与机械锁

### T1 · 先写失败用例
- [x] T1 先写挡位来源、模型定级与机械锁的失败用例
- 文件: `test/invariants.mjs`、`test/tool.mjs`
- 动作: 新增用例：初判后 `tierSource=heuristic`、`heuristicTier`、`provisional=true`；模型可下调且下调需理由、上调不要求用户指令；`se assess` 或写源码后 `locked=true` 且下调被拒、上调允许；只写 docs/openspec 不锁定。先跑出红灯，确认失败原因是缺少字段与校验。
- 完成标准: `node test/invariants.mjs` 失败（缺 tierSource/locked），`node test/tool.mjs` 失败（status 无来源字段或 se tier 未校验）
- 依赖: 无
- 预期挡位: M
- 回滚: 删除新增用例

### T2 · 状态层实现来源与锁定
- [x] T2 在状态层记录挡位来源并实现机械锁
- 文件: `lib/state.js`
- 动作: 状态增加 `tierSource`、`heuristicTier`、`locked`；`beginTurn` 标为 heuristic；`noteAssessment` 与非 docs/openspec 的 `noteFile` 置 locked 并按来源更新；`overrideTier` 在 locked 时拒绝下调、下调缺理由拒绝，返回结果对象供工具层使用。
- 完成标准: `node test/invariants.mjs` 通过（含 T1 用例）
- 依赖: T1
- 预期挡位: M
- 回滚: 还原 lib/state.js

### T3 · 工具层暴露来源并执行锁
- [x] T3 让 se status 暴露来源、se tier 执行锁定
- 文件: `lib/tool.js`
- 动作: `summary` 增加 `tierSource`、`heuristicTier`、`provisional`、`locked`；`provisional` 为真时 `next` 先提示用 `se tier` 定级；`se tier` 处理 `overrideTier` 的拒绝结果并返回 ok=false 与原因。
- 完成标准: `node test/tool.mjs` 通过
- 依赖: T2
- 预期挡位: M
- 回滚: 还原 lib/tool.js

## 2. 依赖判定与初判

### T4 · 依赖变更判定模块
- [x] T4 新增依赖声明变更判定模块及用例
- 文件: lib/dependency.js、test/dependency.mjs、`test/run.mjs`
- 动作: 新增纯函数：从 write/edit/apply_patch 参数取旧/新文本，比较 `package.json` 等清单的依赖声明；锁文件路径直接判定为依赖变更；补充新旧文本、依赖字段、非依赖字段、无法比较退化的用例，并加入测试清单。
- 完成标准: `node test/dependency.mjs` 通过（先红后绿）
- 依赖: 无
- 预期挡位: M
- 回滚: 删除 lib/dependency.js、test/dependency.mjs 与 run.mjs 注册

### T5 · 门禁接入内容感知依赖升级
- [x] T5 让门禁按内容触发 newDependency
- 文件: `lib/classify.js`、`lib/gate.js`、`test/invariants.mjs`、`test/gate.mjs`
- 动作: `escalatorsOf` 接受依赖变更标记，锁文件仍按路径一票升 L，清单文件只在标记为真时升 L；门禁为每个写入路径计算标记（edit 用参数文本、write 尝试 `ctx.get('fs')` 读旧内容比较、apply_patch 看增删行），读不到时按变更文本关键字判断；更新旧的路径一票断言。
- 完成标准: `node test/invariants.mjs` 通过（含 T1 用例与新依赖断言）
- 依赖: T4
- 预期挡位: M
- 回滚: 还原 classify.js、gate.js 与相关用例

### T6 · 发版初判与规则同步
- [x] T6 加发版弱信号并同步规则、提示与文档
- 文件: `lib/classify.js`、`index.js`、`skills/se-router/SKILL.md`、`skills/se-rules/SKILL.md`、`docs/DETAIL.md`、`test/smoke.mjs`
- 动作: 弱信号表加入发版/发布版本/打 tag/版本号/changelog/publish 等；系统提示与两个技能改为“初判可改、下调需理由、机械证据后只升”；DETAIL 更新三阶段判据说明；补 smoke 用例（发版初判 S、强信号优先）。
- 完成标准: `node test/run.mjs` 通过
- 依赖: T3、T5
- 预期挡位: M
- 回滚: 还原 classify.js 弱信号与提示/文档改动

## Workflow follow-up

- 每批（T1–T3、T4–T6）结束后 `se review prepare` 并按 checklist 判定，结论用 `se review record` 落盘。
- 全部完成后跑 `node test/run.mjs`、`se validate`，再 `se archive model-led-triage`。
- 归档后如需发版，另行请求。
