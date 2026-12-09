# 提案：审查中状态与归档门禁

## Why

`se review prepare` 只生成材料，不改状态；面板与 `se status` 只看红绿证据。于是审查材料已就绪、子智能体还在审时，`missing` 仍是空的，UI 显示“验证无缺口”，归档步变成当前步，`se archive` 也不会拦。审查结论没落盘就能归档。

## What Changes

- `se review prepare` 成功后把该 change 标记为“审查进行中”（pending），持久化在 `.sdd/reviews.json`，跨进程重启仍保留。
- pending 期间 `se status` 的 `missing` 含 `review-record`，面板据此保持“验证”步、不把归档步标为当前。
- `se archive` 对 pending 的 change 返回 ok=false，且不调用 openspec CLI。
- `se review record` 成功后清除 pending；审查没有发现时允许 `kind=pass` 记录“通过”结论（已关闭，不计入 blocker/suggestion）。
- 不对子智能体生命周期做检测：状态由 `prepare` 与 `record` 主动推进，不依赖 `subagent/start` / `subagent/end` 事件。
- 不做：不改 checklist/rubric 内容，不新增子代理派发，不改红绿证据规则。

## Capabilities

### New Capabilities

- 无

### Modified Capabilities

- `workflow-control`: 审查开始进入“验证中”，审查结论记录前阻止归档；`.sdd/reviews.json` 增加可选的 pending 字段与 `kind=pass` 结论。

## Impact

- 代码：`lib/review.js`、`lib/tool.js`、`lib/state-file.js`、`skills/se-rules`、`skills/se-verify`、`docs/DETAIL.md`、测试。
- 数据：`.sdd/reviews.json` 增加可选 `pending`；旧文件无需迁移，缺失即无进行中审查。
- 不改公开 API；`se review record` 的 `kind` 增加 `pass` 取值。
