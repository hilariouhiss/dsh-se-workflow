# Spec Delta

## ADDED Requirements

<!-- sdd:section id=1 status=confirmed -->
### Requirement: 审查材料生成

`sdd action=review sub=prepare` MUST 生成规格符合性 checklist 与质量 rubric 两份材料。checklist MUST 包含且仅包含已确认段的 requirement/scenario，每条带 `S<段号>-R<n>` 或 `S<段号>-S<n>` 的稳定 id。质量 rubric MUST 含“可删项 / 未复用 / 过度工程”三项检查，并把信任边界校验、防数据丢失的错误处理、安全、可访问性固定为 blocker。该动作 MUST NOT 派发子代理。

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

<!-- sdd:section id=2 status=confirmed -->
### Requirement: 审查结论与归档门禁

`sdd action=review sub=record` MUST 把 blocker 或 suggestion 追加到项目根 .sdd/reviews.json，返回稳定 id 并保持 open 状态；`sdd action=review sub=resolve` MUST 按 id 关闭条目。`sdd status` MUST 显示未解决 blocker 与 suggestion 数量。存在未解决 blocker 时，`sdd action=archive` MUST 返回 ok=false 并列出 blocker id，且 MUST NOT 调用 openspec archive。

#### Scenario: 记录 blocker

- **WHEN** 调用 review sub=record kind=blocker 并给出说明
- **THEN** reviews.json 新增一条 open 记录，status 文本的未解决 blocker 数加 1

#### Scenario: 未解决 blocker 阻断归档

- **WHEN** 存在未解决 blocker 时调用 archive
- **THEN** 返回 ok=false、列出 blocker id，且 openspec CLI 未被调用

#### Scenario: 全部关闭后放行

- **WHEN** 所有 blocker 都被 resolve
- **THEN** archive 不再因审查结论被拒绝

#### Scenario: suggestion 不阻断

- **WHEN** 只有未解决 suggestion
- **THEN** archive 仍可执行，status 单独显示 suggestion 数

<!-- sdd:section id=3 status=confirmed -->
### Requirement: 知识库与检索

`sdd action=knowledge` MUST 支持 search / add / list，读写项目根 .sdd/knowledge/ 下的 markdown 文件。条目 MUST 用 frontmatter 的 triggers 声明路径 glob 或关键词。search MUST 只返回 id、path、triggers 与 summary，MUST NOT 返回正文；无命中 MUST 返回空数组且 ok=true。add MUST 拒绝缺 triggers 或正文的条目，并以原子写落盘。

#### Scenario: 命中只回摘要

- **WHEN** 搜索命中一条知识，正文里有一行唯一正文标记
- **THEN** 结果条目只有 summary 与路径，序列化结果不含该正文标记

#### Scenario: 无命中

- **WHEN** 查询不匹配任何 triggers
- **THEN** search 返回空数组，ok=true

#### Scenario: add 落盘

- **WHEN** add 提供 triggers 与正文
- **THEN** .sdd/knowledge 下出现新文件，list 能读到该条目

#### Scenario: 缺 triggers 拒绝

- **WHEN** add 没有 triggers
- **THEN** 返回 ok=false，且不写文件

<!-- sdd:section id=4 status=confirmed -->
### Requirement: 度量

`sdd action=metrics` MUST 从偏差账本、审查记录与门禁事件计算任务重开率、spec 偏差率、未解决 blocker 数、门禁命中率，并把公式随结果返回。无记录时 MUST 返回零值而不是错误。门禁 MUST 为每次源码写入记录一条判定事件（命中或放行），供命中率使用。

#### Scenario: 空状态返回零值

- **WHEN** 没有偏差、审查记录或门禁事件
- **THEN** metrics 返回四项零值且 ok=true

#### Scenario: 偏差相关指标

- **WHEN** 偏差账本覆盖 T1（material + trivial）、T2（trivial）、T3（trivial）
- **THEN** taskReopenRate = 1/3、specDeviationRate = 1/3，且 formula 字段说明分母

#### Scenario: 未解决 blocker 数

- **WHEN** 审查记录有 2 条 open blocker、1 条 resolved
- **THEN** blockers = 2

#### Scenario: 门禁命中率

- **WHEN** 门禁事件 4 条、其中 1 条命中
- **THEN** gateHitRate = 0.25
