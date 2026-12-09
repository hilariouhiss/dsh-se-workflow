# Spec Delta

## ADDED Requirements

<!-- sdd:section id=1 status=confirmed -->

### Requirement: 审查中状态

`se action=review sub=prepare` 成功 MUST 把该 change 的审查标记为进行中（pending）并持久化到项目根 `.sdd/reviews.json`；pending 期间 `se status` 的 `missing` MUST 含 `review-record`，工作流面板 MUST 保持“验证”步且不把归档步标为当前。`se action=review sub=record` 成功 MUST 清除 pending；审查无发现时 MUST 允许 `kind=pass` 记录已关闭的通过结论，不计入 blocker/suggestion。`se action=archive` 对被标记的 change MUST 返回 ok=false 且 MUST NOT 调用 openspec CLI。该状态 MUST NOT 依赖子智能体生命周期事件。

#### Scenario: prepare 进入验证中

- **WHEN** `se review prepare` 成功
- **THEN** `.sdd/reviews.json` 记录 pending，`se status` 的 `missing` 含 `review-record`，`se archive` 返回 ok=false 且未调用 openspec CLI

#### Scenario: record 清除 pending

- **WHEN** pending 期间调用 `se review record kind=suggestion`
- **THEN** pending 被清除，`se status` 的 `missing` 不再含 `review-record`

#### Scenario: 无发现也能记录通过

- **WHEN** 审查没有发现时调用 `se review record kind=pass` 并给出说明
- **THEN** 记录一条已关闭的通过结论，blocker/suggestion 计数不变，pending 被清除

#### Scenario: 重启后仍阻止归档

- **WHEN** prepare 之后 Host 重启并重新读取 `.sdd/reviews.json`
- **THEN** pending 仍在，`se archive` 继续返回 ok=false

#### Scenario: 不依赖子智能体

- **WHEN** 没有调用 prepare，也没有 pending
- **THEN** 本变更不因任何子智能体事件增加缺口或拦截归档

## MODIFIED Requirements

<!-- sdd:section id=2 status=confirmed -->

### Requirement: 审查材料生成

`se action=review sub=prepare` MUST 生成规格符合性 checklist 与质量 rubric 两份材料。checklist MUST 包含且仅包含已确认段的 requirement/scenario，每条带 `S<段号>-R<n>` 或 `S<段号>-S<n>` 的稳定 id。质量 rubric MUST 含“可删项 / 未复用 / 过度工程”三项检查，并把信任边界校验、防数据丢失的错误处理、安全、可访问性固定为 blocker。该动作 MUST NOT 派发子代理。prepare 成功后 MUST 把该 change 标记为审查进行中（pending）并持久化，返回 MUST 说明记录审查结论前不能归档。

#### Scenario: 已确认段生成 checklist

- **WHEN** change 有 2 个 confirmed 段、共 5 条 requirement/scenario
- **THEN** prepare 返回 5 条 checklist，每条带稳定 id

#### Scenario: draft 段不进入 checklist

- **WHEN** change 有一个 confirmed 段和一个 draft 段
- **THEN** checklist 只含 confirmed 段的断言

#### Scenario: 没有已确认段

- **WHEN** change 里没有 confirmed 段
- **THEN** prepare 返回 ok=false，并提示先确认 spec 段

#### Scenario: rubric 采用 Ponytail 视角

- **WHEN** prepare 成功
- **THEN** rubric 含可删项、未复用、过度工程三项，且永不砍的四项标记为 blocker

#### Scenario: prepare 标记审查中

- **WHEN** prepare 成功
- **THEN** 返回文本说明审查结论未记录前不能归档，且 `.sdd/reviews.json` 已有 pending

<!-- sdd:section id=3 status=confirmed -->

### Requirement: 审查结论与归档门禁

`se action=review sub=record` MUST 把 blocker、suggestion 或 pass 追加到项目根 `.sdd/reviews.json`，返回稳定 id；blocker/suggestion 保持 open，pass 直接为已关闭的通过结论且不计入 blocker/suggestion。record 成功 MUST 清除该项目的审查 pending。`se action=review sub=resolve` MUST 按 id 关闭 blocker/suggestion。`se status` MUST 显示未解决 blocker、suggestion 数量与 pending 缺口。存在未解决 blocker 或审查仍 pending 时，`se action=archive` MUST 返回 ok=false；pending 时 MUST NOT 调用 openspec archive。

#### Scenario: 记录 blocker

- **WHEN** 调用 review sub=record kind=blocker 并给出说明
- **THEN** reviews.json 新增一条 open 记录，status 文本的未解决 blocker 数加 1

#### Scenario: 未解决 blocker 阻断归档

- **WHEN** 存在未解决 blocker 时调用 archive
- **THEN** 返回 ok=false、列出 blocker id，且 openspec CLI 未被调用

#### Scenario: 全部关闭后放行

- **WHEN** 所有 blocker 都被 resolve，且没有 pending 审查
- **THEN** archive 不再因审查结论被拒绝

#### Scenario: suggestion 不阻断

- **WHEN** 只有未解决 suggestion，且没有 pending 审查
- **THEN** archive 仍可执行，status 单独显示 suggestion 数

#### Scenario: pending 阻断归档

- **WHEN** 审查已 prepare 但尚未 record
- **THEN** archive 返回 ok=false，错误说明先记录审查结论，且 openspec CLI 未被调用
