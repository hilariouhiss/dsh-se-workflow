# Spec Delta

## Purpose

把工作流面板从并列卡片改成纵向步骤，让用户从上到下看到当前进度和下一步。

<!-- sdd:section id=1 status=confirmed -->

## ADDED Requirements

### Requirement: 工作流步骤视图

面板 MUST 用纵向步骤节点展示工作流，至少包含“分诊、规格、任务、实现、验证、归档”六个节点。每个节点 MUST 处于 `done`、`current`、`pending`、`skipped` 之一；当前节点 MUST 高亮。每个节点 MUST 显示一行关键细节。S 挡 MUST 跳过“规格”和“任务”节点。待审文档卡片和手动/自动打开 MUST 保留。

#### Scenario: 无进行中的 change

- **WHEN** 快照没有 change，也没有 draft/confirmed spec 段
- **THEN** “分诊”是当前节点，其余节点为 pending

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
