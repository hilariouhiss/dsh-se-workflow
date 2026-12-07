# Spec Delta

## Purpose

让空闲态明确停在分诊，并让右上角状态 badge 自解释。

## MODIFIED Requirements

### Requirement: 工作流步骤视图

面板 MUST 在存在进行中的 change 或 draft/confirmed spec 段时，用纵向节点展示“分诊、规格、任务、实现、验证、归档”六个步骤。每个节点 MUST 处于 `done`、`current`、`pending`、`skipped` 之一；当前节点 MUST 高亮；每个节点 MUST 显示一行关键细节。S 挡 MUST 跳过“规格”和“任务”节点。

右上角 MUST NOT 重复展示改动规模、当前阶段或放权程度，只保留标题。当前阶段 MUST 由步骤节点的 current 状态表达；改动规模 MUST 显示在“分诊”节点的细节里；放权程度 MUST 只在设置页展示，并以“确认节奏”命名（步步确认/关键点确认/少打断）。

无进行中的 change 且无 spec 段时，面板 MUST 显示“分诊/等待分诊”的空闲态，MUST NOT 展示六步流程或上一轮的验证/归档提示。待审文档卡片和手动/自动打开 MUST 保留。

#### Scenario: 无进行中的 change

- **WHEN** 快照没有 change，也没有 draft/confirmed spec 段
- **THEN** 面板显示空闲态，停在“分诊/等待分诊”，不展示六步流程或上一轮的验证/归档提示

#### Scenario: 空闲停在分诊

- **WHEN** 快照没有 change，也没有 draft/confirmed spec 段
- **THEN** 面板只显示一个标为“分诊/等待分诊”的节点，不显示六步流程，也不显示上一轮的 archive 提示

#### Scenario: 活跃流程的步骤

- **WHEN** 快照有 change 或 spec 段
- **THEN** 面板显示六个节点，当前节点高亮并带一行细节

#### Scenario: 右上角不重复状态

- **WHEN** 面板处于活跃流程或空闲态
- **THEN** 右上角只显示标题，不显示改动规模、当前阶段或放权程度；改动规模在“分诊”节点，当前阶段由节点高亮表达

#### Scenario: 设置里的确认节奏

- **WHEN** 用户打开 Plugins → 软件工程工作流 → Configure
- **THEN** 看到“确认节奏”设置，选项为“步步确认 / 关键点确认 / 少打断”，而不是“自主挡位 / 盯紧 / 标准 / 放权”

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
