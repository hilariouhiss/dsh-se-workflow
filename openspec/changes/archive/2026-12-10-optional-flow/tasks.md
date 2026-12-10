# Tasks

## 1. 可选流程

### T1 · 先写失败用例
- [x] T1 先写“未选择流程不提示、选择后照旧”的失败用例
- 文件: `test/integration.mjs`、`test/invariants.mjs`、`test/prompt.mjs`
- 动作: 新增用例：未调用 se 时 warn 不追加提示、strict 不拦截、测试失败不累计红；调用 se（engage）后仍按原规则；新需求重置选择、确认类消息沿用；系统提示出现“可选/由你判断”且不把 se status 写成每个任务的第一步。先跑红，确认失败原因是缺少选择开关与提示文本。
- 完成标准: `node test/integration.mjs` 失败，`node test/prompt.mjs` 失败
- 依赖: 无
- 预期挡位: M
- 回滚: 删除新增用例

### T2 · 状态层记录是否选择流程
- [x] T2 在状态层记录本轮是否选择走流程
- 文件: lib/state.js
- 动作: 状态增加 `engaged`（默认 false）；`beginTurn` 只在确认类消息时沿用，新需求重置；导出 `engage(state)` 供工具层标记。不改变既有挡位/证据语义。
- 完成标准: `node test/invariants.mjs` 通过（含 T1 的沿用/重置断言）
- 依赖: T1
- 预期挡位: M
- 回滚: 还原 lib/state.js

### T3 · 工具调用即选择
- [x] T3 让 se 任一动作标记本轮选择流程，并改工具描述与提示
- 文件: lib/tool.js、index.js、lib/autonomy.js
- 动作: `execute` 开始时 `engage(state)`；工具描述改成“先判断是否走流程，决定走后再 status”；系统提示改成可选流程与判断标准；挡位说明加“走流程时”前缀。提示保持 800 字符以内。
- 完成标准: `node test/prompt.mjs` 通过，`node test/apply.mjs` 通过
- 依赖: T2
- 预期挡位: M
- 回滚: 还原 lib/tool.js、index.js、lib/autonomy.js

### T4 · 门禁只在选择后生效
- [x] T4 未选择流程时放行且不记录门禁事件
- 文件: lib/gate.js
- 动作: `tools/pre-execute` 在记录写入面后，若 `!state.engaged` 直接放行（不记事件、不追加提示、不拦截）；`tools/result` 的测试观察只在选择后累计红/绿；选择后行为不变。
- 完成标准: `node test/integration.mjs` 通过
- 依赖: T2
- 预期挡位: M
- 回滚: 还原 lib/gate.js

### T5 · 技能与文档同步
- [x] T5 同步 se-router / se-rules / 相关技能说明
- 文件: `skills/se-router/SKILL.md`、`skills/se-rules/SKILL.md`、`skills/se-tdd/SKILL.md`、`skills/se-spec/SKILL.md`、`skills/se-verify/SKILL.md`
- 动作: se-router 改为“要不要走流程”的判断入口（判断标准、调用即选择、新需求重判）；se-rules 注明仅在走流程时适用；其余技能 whenToUse 加“走 se 流程时”。保留 se status、盯紧、弹窗等既有引用。
- 完成标准: `node test/autonomy.mjs` 通过，`node test/run.mjs` 全绿
- 依赖: T3、T4
- 预期挡位: M
- 回滚: 还原技能文件

## Workflow follow-up

- 完成后跑 `node test/run.mjs`、`se evidence`、`se review prepare` 并记录审查结论。
- 归档与本地打包安装另行确认。