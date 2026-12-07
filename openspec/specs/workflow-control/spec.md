# workflow-control Specification

## Purpose

为 DSH 提供可调自主挡位的软件工程工作流：按 S/M/L 分诊，用 openspec 管规格、codegraph 看影响面，以红-绿和证据门禁推进实现，并通过配置页与右侧栏面板展示流程进度与待审文档。

## Requirements

### Requirement: 自主挡位配置

插件 MUST 在配置中提供 `autonomy` 字段，取值为 `supervised`（盯紧）、`standard`（标准）、`delegated`（放权），默认 `standard`。旧配置未提供该字段时必须使用默认值；未知取值 MUST 在激活时报告字段错误。

#### Scenario: 默认挡位

- **WHEN** 行配置没有 `autonomy`
- **THEN** 插件按 `standard` 工作，并在 `sdd status` 中显示该挡位

#### Scenario: 非法挡位

- **WHEN** 行配置写 `autonomy: yolo`
- **THEN** 插件拒绝激活，并指出 `autonomy` 的合法取值

### Requirement: 挡位决定停点

插件 MUST 按当前挡位决定等待用户确认的节点：`supervised` 在需求分诊后、每个 spec 段后、tasks 前、每个任务后、归档前停；`standard` 在需求分诊后、spec 全部写完、tasks 确认、每批 3–5 个任务后、归档前停；`delegated` 在需求与计划确认后不再逐段或逐任务确认，只在 material 偏差、阻塞或归档前停。

#### Scenario: 标准档不逐段停

- **WHEN** 当前挡位为 `standard`，一个 spec 段写完但后续还有段
- **THEN** 流程继续写下一段，不要求用户逐段确认

#### Scenario: 放权档只在异常停

- **WHEN** 当前挡位为 `delegated`，实施过程中没有 material 偏差或阻塞
- **THEN** 流程连续完成该批任务，直到归档前才要求确认

#### Scenario: 盯紧档逐任务停

- **WHEN** 当前挡位为 `supervised`，一个任务完成
- **THEN** 流程停下汇报并等待用户确认后再开始下一个任务

### Requirement: 状态报告挡位与下一步

`sdd status` MUST 在返回值与文本中给出当前 `autonomy`、该挡位的停点摘要和下一步；`tier`、`evidence`、`section` 等动作的文本 MUST 与挡位一致，不得固定写“每段停下确认”。

#### Scenario: 状态带挡位

- **WHEN** 用户运行 `sdd status`
- **THEN** 输出包含 `autonomy` 与停点摘要，且下一步与挡位一致

### Requirement: 技能按挡位执行

`se-rules`、`se-spec`、`se-tdd` 技能 MUST 以 `sdd status` 的挡位为准决定停点，不得硬编码某一种停点。

#### Scenario: 换挡位生效

- **WHEN** 用户把挡位从 `standard` 改为 `delegated` 后运行 `sdd status`
- **THEN** 技能说明与 `status` 的停点都按 `delegated` 执行

<!-- sdd:section id=2 status=confirmed -->

### Requirement: 配置页

插件 MUST 在 Web 端 Plugins 页提供自己的配置页，展示并保存 `autonomy` 与 `autoOpenReview`。保存 MUST 通过配置编辑器写回行配置；被拒绝时 MUST 显示失败原因并保留草稿。

#### Scenario: 保存挡位

- **WHEN** 用户在配置页选择“放权”并保存
- **THEN** `sdd status` 的 `autonomy` 变为 `delegated`

#### Scenario: 保存被拒

- **WHEN** 配置编辑器拒绝写入
- **THEN** 配置页保留草稿并显示失败原因

### Requirement: 工作流面板

插件 MUST 在右侧栏提供“SDD 工作流”页签，展示挡位、阶段、证据、缺口、下一步、当前 change 的 spec 段与 tasks 进度、未解决偏差，以及待审文档列表。

#### Scenario: 打开面板

- **WHEN** 用户从右侧栏入口打开“SDD 工作流”
- **THEN** 面板显示当前会话或项目的状态与待审文档

### Requirement: 状态快照

Host MUST 在每次 `sdd` 动作后把状态原子写入项目根 .sdd/state.json，包含版本、递增 `revision`、挡位、阶段、证据、缺口、change/任务/偏差摘要与 `review` 请求。写入失败 MUST NOT 影响工具结果。

#### Scenario: 状态落盘

- **WHEN** 用户运行 `sdd status` 且快照内容发生变化
- **THEN** .sdd/state.json 被更新，`revision` 递增，内容与工具结果一致

#### Scenario: 相同内容不递增

- **WHEN** 连续运行 `sdd status` 且快照内容没有变化
- **THEN** `revision` 保持不变，避免面板轮询时重复打开同一份待审文档

#### Scenario: 写盘失败

- **WHEN** .sdd/state.json 无法写入
- **THEN** `sdd status` 仍正常返回，并在结果中提示快照写入失败

### Requirement: 自动打开待审文档

`autoOpenReview` 为真时，面板检测到新的 `review` 请求 MUST 用现有文档预览打开对应文档，并按 `(path, revision)` 去重；不得重复打开同一请求，不得打开项目根之外的路径。

#### Scenario: 新 spec 待审

- **WHEN** 新快照带有未打开过的 `review` 请求
- **THEN** 文档预览打开对应 spec 文档一次

#### Scenario: 同一请求不重复

- **WHEN** 面板轮询到相同 `(path, revision)`
- **THEN** 不再打开新标签

#### Scenario: 关闭自动打开

- **WHEN** `autoOpenReview` 为假
- **THEN** 面板只显示待审列表，不自动打开文档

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
