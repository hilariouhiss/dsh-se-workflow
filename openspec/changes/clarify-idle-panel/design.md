# 设计：空闲态与状态 badge

## D1 · 空闲态不进入流程

空闲条件：`change === null` 且 `sections.drafts.length === 0` 且 `sections.confirmed.length === 0`（S 挡的新一轮不按空闲，直接进入实现）。

空闲渲染：
- 只显示一个“分诊”节点，状态为 `waiting`，细节为“没有进行中的 change；有新需求先 sdd status 分诊。”
- 不渲染六步列表，不显示上一轮的 `next`（避免“再 sdd archive”残留）。
- 右上角显示 `挡位 M`、`等待分诊`、`自主 标准`；不显示 `阶段 verify`。

## D2 · 状态 badge 带标签

- 挡位：`挡位 ${tierName}`。
- 阶段：`阶段 ${stageLabel}`，`stageLabel` 把 `assess/red/green/verify/quick` 映射为本地化文案；未知阶段原样。
- 自主：`自主 ${autonomyLabel}`。
- 只用现有 `panelBadge` 与 DSH token，不新增 host 依赖。

## D3 · 测试

- `deriveSteps` 的 idle 模型保持；新增 render 断言：空闲只有 `data-idle` 的单个分诊节点，无六步，无上一轮 next。
- 活跃状态断言六个节点、头部包含 `挡位`/`阶段`/`自主` 标签。
- 现有待审/自动打开/样式测试保持。
