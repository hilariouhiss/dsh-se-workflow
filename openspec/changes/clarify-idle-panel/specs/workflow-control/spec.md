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

### Requirement: 配置页

插件 MUST 在 Web 端 Plugins 页提供自己的配置页，展示并保存“确认节奏”（对应配置字段 `autonomy`）与 `autoOpenReview`。保存 MUST 通过配置编辑器写回行配置；被拒绝时 MUST 显示失败原因并保留草稿。配置页 MUST 使用 DSH 主题与控件风格（选项卡片、开关、主按钮），不得是裸 input 堆叠。

#### Scenario: 保存挡位

- **WHEN** 用户在配置页选择“少打断”并保存
- **THEN** `sdd status` 的 `autonomy` 变为 `delegated`

#### Scenario: 保存被拒

- **WHEN** 配置编辑器拒绝写入
- **THEN** 配置页保留草稿并显示失败原因

### Requirement: 工作流面板

插件 MUST 在右侧栏提供“SDD 工作流”页签，展示当前步骤（阶段）、改动规模（分诊节点）、证据、缺口、下一步、当前 change 的 spec 段与 tasks 进度、未解决偏差，以及待审文档列表。面板底部 MUST 显示当前确认节奏与自动打开状态。

#### Scenario: 打开面板

- **WHEN** 用户从右侧栏入口打开“SDD 工作流”
- **THEN** 面板显示当前会话或项目的状态与待审文档

#### Scenario: 底部显示确认节奏

- **WHEN** 面板有快照（活跃或空闲）
- **THEN** 底部显示当前确认节奏（步步确认/关键点确认/少打断）与自动打开状态
