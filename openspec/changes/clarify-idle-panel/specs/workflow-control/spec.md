# Spec Delta

## Purpose

让空闲态明确停在分诊，并让右上角状态 badge 自解释。

## MODIFIED Requirements

### Requirement: 工作流步骤视图

面板 MUST 在存在进行中的 change 或 draft/confirmed spec 段时，用纵向节点展示“分诊、规格、任务、实现、验证、归档”六个步骤。每个节点 MUST 处于 `done`、`current`、`pending`、`skipped` 之一；当前节点 MUST 高亮；每个节点 MUST 显示一行关键细节。S 挡 MUST 跳过“规格”和“任务”节点。右上角状态 MUST 用自解释的文案：`改动规模 <小修/中等/重大>`、`当前阶段 <本地化阶段>`、`放权程度 <盯紧/标准/放权>`；无进行中的 change 时显示 `当前状态 等待分诊`。MUST NOT 只显示裸值（如 `m`、`verify`、`标准`）。无进行中的 change 且无 spec 段时，面板 MUST 显示“分诊/等待分诊”的空闲态，MUST NOT 展示六步流程或上一轮的验证/归档提示。待审文档卡片和手动/自动打开 MUST 保留。

#### Scenario: 无进行中的 change

- **WHEN** 快照没有 change，也没有 draft/confirmed spec 段
- **THEN** 面板显示空闲态，停在“分诊/等待分诊”，不展示六步流程或上一轮的验证/归档提示

#### Scenario: 空闲停在分诊

- **WHEN** 快照没有 change，也没有 draft/confirmed spec 段
- **THEN** 面板只显示一个标为“分诊/等待分诊”的节点，不显示六步流程，也不显示上一轮的 archive 提示

#### Scenario: 活跃流程的步骤

- **WHEN** 快照有 change 或 spec 段
- **THEN** 面板显示六个节点，当前节点高亮并带一行细节

#### Scenario: 状态说明自解释

- **WHEN** 面板显示右上角状态
- **THEN** 显示“改动规模 中等”“当前阶段 验证”“放权程度 标准”这类带标签的文案，而不是 `m`、`verify`、`标准` 裸值；空闲时显示“当前状态 等待分诊”

#### Scenario: 规格草稿

- **WHEN** 快照有 draft spec 段
- **THEN** “分诊”为 done，“规格”为 current，显示已确认/草稿数量

#### Scenario: 任务未完成

- **WHEN** 快照有 change 且 `done < total`
- **THEN** “分诊”“规格”为 done，“任务”为 current，显示 `done/total`

#### Scenario: 验证待归档

- **WHEN** change 已完成、绿证据大于 0 且缺口为空
- **THEN** 前五步为 done，“归档”为 current

#### Scenario: 验证有缺口

- **WHEN** change 已完成但 `missing` 非空
- **THEN** “实现”为 done，“验证”为 current，归档为 pending

#### Scenario: S 挡跳过规格与任务

- **WHEN** 快照挡位为 S
- **THEN** “规格”“任务”为 skipped，“实现”为 current

#### Scenario: 待审卡片保留

- **WHEN** 快照有 `review`
- **THEN** 节点下方仍显示待审文档和“打开”按钮
