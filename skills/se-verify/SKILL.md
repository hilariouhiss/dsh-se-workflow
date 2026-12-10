---
name: se-verify
description: 走 se 时的完成前验证清单。任务收尾、要归档 change、或准备说"做完了"时用它。
whenToUse: 走 se 流程、准备回复"已完成/已修复/可以了"，或准备 archive change 时。
---

# 完成前验证

## 逐项过，不许跳

1. **测试真的绿了**：跑完整测试命令，贴出结果。不是"我改的那部分应该没问题"。
2. **红过**：本轮确实出现过失败测试。如果一次都没红过，说明你没验证问题真的存在。
3. **影响面复核**：`se action=assess` 里的文件，与实际 diff 是否一致？多出来的要能解释。
4. **规格对上**：`se action=validate` 通过；change 的 `tasks.md` 全部勾掉。
5. **欠票清零**：`se status` 里若有 quick/hotfix 欠票，要么补 change，要么明确告诉用户这笔债还在。
6. **没有遗留物**：调试用的 console/print/临时文件已删。
7. **确认走弹窗**：需要用户确认/选择的事项用结构化提问弹窗，不埋在正文里。
8. **审查收口**：`se review prepare` 过就进入验证中；`se status` 还有 `review-record` 缺口时，先 `se review record`（无发现用 `kind=pass`）再归档。

## 归档

只有 1–8 全过才 `se action=archive name=<change>`。
归档前把 spec 的变化合并回 `openspec/specs/`——归档不是移文件，是让真相更新。

## 报告怎么写

三句话：
- 改了什么（对应哪条 requirement）
- 怎么验证的（命令 + 结果）
- 还有什么没覆盖（诚实列出）
