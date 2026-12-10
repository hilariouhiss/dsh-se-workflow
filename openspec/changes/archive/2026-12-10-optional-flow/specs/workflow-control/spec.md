# Spec Delta

<!-- sdd:section id=1 status=confirmed -->
## ADDED Requirements

### Requirement: 流程可选

插件 MUST 让 `se` 流程成为模型可选的工具，而不是每个任务的必经步骤。注入的系统提示、`se` 工具描述与 `se-router`、`se-rules` 技能 MUST 说明：模型先按任务自行判断是否走流程；不走流程时 MUST NOT 调用 `se`，MUST NOT 被要求补 `se` 证据或先做分诊。模型调用 `se` 的任一动作即视为本轮选择走流程，此后的挡位、红-绿、spec、偏差、审查与证据规则照旧适用。用户明确要求走流程时 MUST 遵从用户。

#### Scenario: 小任务直接做

- **WHEN** 用户提出单点小修，模型判断不需要 se 流程
- **THEN** 模型不调用 `se`，系统提示与 `se-router` 允许直接修改并自行验证，不要求 `se evidence`

#### Scenario: 调用即选择

- **WHEN** 模型调用 `se status` 或 `se` 的任一动作
- **THEN** 本轮视为选择走流程，后续实现写入按既有门禁与红-绿规则处理

#### Scenario: 新需求重新判断

- **WHEN** 用户提出新需求（不是“继续/好的”这类确认）
- **THEN** 本轮回到未选择状态，模型可以重新决定是否走流程

#### Scenario: 用户点名走流程

- **WHEN** 用户明确要求走 se 流程
- **THEN** 模型按用户要求调用 `se` 并遵守流程规则

<!-- sdd:section id=2 status=confirmed -->
## MODIFIED Requirements

### Requirement: 分诊规则与提示

插件注入的系统提示与 `se-router`、`se-rules` 技能 MUST 说明：se 流程可选，模型先判断是否走流程，只有调用 `se` 后才进入分诊与挡位规则。启发式初判可由模型用 `se tier` 改判（含下调，下调需理由），机械证据出现后只升不降；MUST NOT 再把下调限定为“用户明确要求”才可执行。`se status` 在 `provisional` 为真时 MUST 给出先定级的下一步提示。

#### Scenario: 提示文本含可选流程

- **WHEN** 插件组装系统提示与技能文本
- **THEN** 文本说明流程可选、由模型判断，且只有调用 `se` 后才适用挡位与门禁规则

#### Scenario: 提示文本含改判与锁定

- **WHEN** 插件组装系统提示与技能文本
- **THEN** 文本包含模型改判初判、下调需理由、机械证据后只升，且不再出现“下调只在用户明确说”的限定

#### Scenario: 初判状态给出定级下一步

- **WHEN** `se status` 的 `provisional` 为真
- **THEN** `next` 提示先用 `se tier` 记录模型对挡位的判断

### Requirement: 度量

`se action=metrics` MUST 从偏差账本、审查记录与门禁事件计算任务重开率、spec 偏差率、未解决 blocker 数、门禁命中率，并把公式随结果返回。无记录时 MUST 返回零值而不是错误。门禁 MUST 在模型选择走流程后，为每次源码写入记录一条判定事件（命中或放行）；未选择流程的源码写入 MUST NOT 被提示或拦截，MUST NOT 新增判定事件。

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

#### Scenario: 未选择流程不记录门禁事件

- **WHEN** 模型没有调用任何 `se` 动作，直接写源码
- **THEN** 门禁不提示、不拦截，门禁事件不新增