---
name: se-router
description: 需求分诊入口。用户提出任何改动需求时先读它，判定挡位（S/M/L）并决定走多重的流程。
whenToUse: 用户说"加个/改一下/修一下/实现/重构/支持 X"等任何改动请求时。
---

# 需求分诊

## 第一步永远是 `se status`

它给出初判挡位，并标明这个挡位是怎么来的：

- `provisional: true`（文本里的“初判”）——只是文本启发式，不是定论。
- `tierSource` 为 `model` / `assessment` / `surface`，或 `locked: true`——机械证据已经介入。

## 初判可以改，机械证据后只升

- `provisional` 为真时，按请求本身和读到的代码自行定级：`se tier tier=s|m|l reason="..."`。下调必须写理由，**不需要用户先同意**。
- `locked` 为真（已经 `se assess` 或写过实现类文件）后，只能上调；下调会被工具拒绝。
- 上调随时可以，不要求 `provisional`。

## 挡位对应动作

| 挡位 | 你要做的 | 不要做的 |
|---|---|---|
| S | 直接改 → `se evidence` 记一条验证 | 不要写 proposal |
| M | `se-spec` 出轻量 change → `se-tdd` | 不要直接开写 |
| L | `se-spec` 完整 change → `se-impact` → 分批 `se-tdd` | 不要一次改多个模块 |

## 一个常见误判

用户说“小改”，但探查发现波及多个模块——**以实际影响面为准**。用 `se-impact` 查完再 `se assess` 回报，挡位会自动升上去。这时候要明确告诉用户：“你要的小改实际影响 X 个模块，建议按 M/L 走。”
