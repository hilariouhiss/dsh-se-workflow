# 提案：空闲态停在分诊，状态 badge 加标签

## Why

面板右上角只显示裸值 `m`、`verify`、`标准`，用户不知道分别是什么；没有进行中的 change 时仍展示六步流程和上一轮的“验证 / 下一步 archive”，让人误以为任务还没完成。空闲本身不应进入流程，应停在分诊等待新需求。

## What Changes

- 有进行中的 change 或 draft/confirmed spec 段时：显示六步纵向节点；右上角用自解释文案：`改动规模 中等`、`当前阶段 验证`、`放权程度 标准`。
- 无进行中的 change 且无 spec 段时：只显示一个“分诊 / 等待分诊”节点，不展示六步流程，不展示上一轮的 verify/archive 提示。
- 保留待审文档卡片、手动/自动打开。
- 不做：改变 Host 快照字段、改变阶段推导逻辑。

## Impact

- 文件：`client.js`、`test/client.mjs`、`docs/DETAIL.md`。
- 旧快照仍可渲染；空闲判断只看 `change` 与 spec 段。
