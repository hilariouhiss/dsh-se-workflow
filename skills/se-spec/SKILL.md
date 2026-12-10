---
name: se-spec
description: 走 se 流程、为中等/重大改动产出 openspec change。写实现代码前用它。
whenToUse: 走 se 且挡位为 M 或 L，还没有对应的 openspec change 时。
---

# 写规格

## 不要自己发明格式

项目里有 openspec 的官方技能（`openspec-propose` 等，位于 `.agents/skills/`）。
**调用它们**，不要凭记忆写 `openspec/changes/<id>/` 的结构。

如果 `openspec-propose` 不可用：先跑 `se action=doctor`，它会告诉你缺什么、补哪条命令。

## 按挡位裁剪

**M 挡位**允许很短：

- `proposal.md`：为什么做、改什么、不改什么（10 行以内）
- `tasks.md`：3–5 条可执行项
- `specs/`：只写变化的那几条 requirement，不抄全文

**L 挡位**要完整：

- `proposal.md` + `design.md`（技术选型与权衡）+ 完整 `tasks.md`（分批，每批可独立验证）
- `specs/` 写清 requirement 与 scenario
- 先跑过 `se-impact`，把影响面写进 proposal

## 停点

分段确认与实施停点按 `se status` 的自主挡位：盯紧（supervised）每段停；标准（standard）全部段写完停；放权（delegated）需求与计划确认后连续做完。不要自行加停点。需要用户确认时用结构化提问弹窗，正文只放摘要。

## 完成判定

1. `se action=validate` 通过
2. `tasks.md` 里每一项都能单独执行、单独验证
3. 用户认可了这个 change

然后进入 `se-tdd`。
