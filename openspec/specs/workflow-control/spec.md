# workflow-control Specification

## Purpose

为 DSH 提供可调自主挡位的软件工程工作流：按 S/M/L 分诊，用 openspec 管规格、codegraph 看影响面，以红-绿和证据门禁推进实现，并通过配置页与右侧栏面板展示流程进度与待审文档。

## Requirements

<!-- sdd:section id=1 status=confirmed -->

### Requirement: 自主挡位配置

插件 MUST 在配置中提供 `autonomy` 字段，取值为 `supervised`（盯紧）、`standard`（标准）、`delegated`（放权），默认 `standard`。旧配置未提供该字段时必须使用默认值；未知取值 MUST 在激活时报告字段错误。

#### Scenario: 默认挡位

- **WHEN** 行配置没有 `autonomy`
- **THEN** 插件按 `standard` 工作，并在 `se status` 中显示该挡位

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

`se status` MUST 在返回值与文本中给出当前 `autonomy`、该挡位的停点摘要和下一步；`tier`、`evidence`、`section` 等动作的文本 MUST 与挡位一致，不得固定写“每段停下确认”。

#### Scenario: 状态带挡位

- **WHEN** 用户运行 `se status`
- **THEN** 输出包含 `autonomy` 与停点摘要，且下一步与挡位一致

### Requirement: 技能按挡位执行

`se-rules`、`se-spec`、`se-tdd` 技能 MUST 以 `se status` 的挡位为准决定停点，不得硬编码某一种停点。

#### Scenario: 换挡位生效

- **WHEN** 用户把挡位从 `standard` 改为 `delegated` 后运行 `se status`
- **THEN** 技能说明与 `status` 的停点都按 `delegated` 执行

<!-- sdd:section id=2 status=confirmed -->

### Requirement: 配置页

插件 MUST 在 Web 端 Plugins 页提供自己的配置页，展示并保存“确认节奏”（对应配置字段 `autonomy`）、`autoOpenReview` 与“显示位置”（对应配置字段 `panelPlacement`，取值 `sidebar` 或 `input`，默认 `input`）。保存 MUST 通过配置编辑器写回行配置；被拒绝时 MUST 显示失败原因并保留草稿。配置页 MUST 使用 DSH 主题与控件风格（选项卡片、开关、主按钮），不得是裸 input 堆叠。

#### Scenario: 保存挡位

- **WHEN** 用户在配置页选择“少打断”并保存
- **THEN** `se status` 的 `autonomy` 变为 `delegated`

#### Scenario: 保存被拒

- **WHEN** 配置编辑器拒绝写入
- **THEN** 配置页保留草稿并显示失败原因

#### Scenario: 保存显示位置

- **WHEN** 用户在配置页把显示位置切到“输入框上方”并保存
- **THEN** 行配置的 `panelPlacement` 变为 `input`，面板立即改在输入框上方显示

<!-- sdd:section id=3 status=confirmed -->

### Requirement: 工作流面板

插件 MUST 在显示位置为 `sidebar` 时于右侧栏提供“软件工程工作流”页签，展示当前步骤（阶段）、改动规模（分诊节点）、证据与缺口（在步骤节点内）、当前 change 的 spec 段与 tasks 进度、未解决偏差，以及待审文档卡片。面板底部 MUST 显示当前确认节奏与自动打开状态。显示位置为 `input` 时，插件 MUST NOT 注册右侧栏页签类型、guide 入口、页签标题与打开快捷键，流程只出现在输入框上方的面板（见“输入框 Todo 位置面板”）。显示位置切回 `sidebar` 时 MUST 恢复右侧栏注册并注销输入框面板。

#### Scenario: 打开面板

- **WHEN** 显示位置为 `sidebar`，用户从右侧栏入口打开“软件工程工作流”
- **THEN** 面板显示当前会话或项目的状态与待审文档

#### Scenario: 底部显示确认节奏

- **WHEN** 面板有快照（活跃或空闲）
- **THEN** 底部显示当前确认节奏（步步确认/关键点确认/少打断）与自动打开状态

#### Scenario: 输入框模式互斥

- **WHEN** 用户把显示位置切到 `input`
- **THEN** 右侧栏的 guide 入口、页签与快捷键消失，流程只显示在输入框上方

#### Scenario: 切回侧栏恢复

- **WHEN** 用户把显示位置切回 `sidebar`
- **THEN** 右侧栏入口与页签恢复，输入框上方的面板消失

### Requirement: 状态快照

Host MUST 在每次 `se` 动作后把状态原子写入项目根 `.sdd/sessions/<session>.json`（没有会话 id 时写 `.sdd/state.json`），包含版本、递增 `revision`、挡位、阶段、证据、缺口、change/任务/偏差摘要与 `review` 请求。写入失败 MUST NOT 影响工具结果。

#### Scenario: 状态落盘

- **WHEN** 用户运行 `se status` 且快照内容发生变化
- **THEN** `.sdd/sessions/<session>.json` 被更新，`revision` 递增，内容与工具结果一致

#### Scenario: 相同内容不递增

- **WHEN** 连续运行 `se status` 且快照内容没有变化
- **THEN** `revision` 保持不变，避免面板轮询时重复打开同一份待审文档

#### Scenario: 写盘失败

- **WHEN** .sdd/state.json 无法写入
- **THEN** `se status` 仍正常返回，并在结果中提示快照写入失败

### Requirement: 自动打开待审文档

`autoOpenReview` 为真时，面板检测到新的 `review` 请求 MUST 用现有文档预览打开对应文档，并按 `(path, section 或 reason)` 去重；不得重复打开同一请求，不得打开项目根之外的路径。

#### Scenario: 新 spec 待审

- **WHEN** 新快照带有未打开过的 `review` 请求
- **THEN** 文档预览打开对应 spec 文档一次

#### Scenario: 同一请求不重复

- **WHEN** 面板再次读到相同 `(path, section 或 reason)`
- **THEN** 不再打开新标签

#### Scenario: 关闭自动打开

- **WHEN** `autoOpenReview` 为假
- **THEN** 面板只显示待审列表，不自动打开文档

<!-- sdd:section id=3 status=confirmed -->

### Requirement: 工作流步骤视图

面板 MUST 在存在进行中的 change 或 draft/confirmed spec 段时，用纵向节点展示“分诊、规格、任务、实现、验证、归档”六个步骤。每个节点 MUST 处于 `done`、`current`、`pending`、`skipped` 之一；当前节点 MUST 高亮；每个节点 MUST 显示一行关键细节。S 挡 MUST 跳过“规格”和“任务”节点。

右上角 MUST NOT 重复展示改动规模、当前阶段或放权程度，只保留标题。当前阶段 MUST 由步骤节点的 current 状态表达；改动规模 MUST 显示在“分诊”节点的细节里；放权程度 MUST 只在设置页展示，并以“确认节奏”命名（步步确认/关键点确认/少打断）。

无进行中的 change 且无 spec 段时（任何挡位，包括 S），面板 MUST 显示“分诊/等待分诊”的空闲态，MUST NOT 展示六步流程或上一轮的验证/归档提示。待审文档卡片和手动/自动打开 MUST 保留。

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

- **WHEN** 快照挡位为 S 且存在进行中的 change 或 spec 段
- **THEN** “规格”“任务”为 skipped，“实现”为 current

#### Scenario: 待审卡片保留

- **WHEN** 快照有 `review`
- **THEN** 节点下方仍显示待审文档和“打开”按钮

<!-- sdd:section id=3 status=confirmed -->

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

### Requirement: 知识库与检索

`se action=knowledge` MUST 支持 search / add / list，读写项目根 .sdd/knowledge/ 下的 markdown 文件。条目 MUST 用 frontmatter 的 triggers 声明路径 glob 或关键词。search MUST 只返回 id、path、triggers 与 summary，MUST NOT 返回正文；无命中 MUST 返回空数组且 ok=true。add MUST 拒绝缺 triggers 或正文的条目，并以原子写落盘。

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

<!-- sdd:section id=6 status=confirmed -->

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

### Requirement: 面板证据跨回合保留

面板读取的状态快照 MUST 在当前 change 的实现阶段结束后继续显示该 change 最近一次记录的红/绿/人工证据与缺口。本回合没有新证据且 change 未变时，快照 MUST 沿用上一份快照的 evidence 与 missing，MUST NOT 归零。change 切换或归档后 MUST 不再沿用；本回合记录了新证据时 MUST 使用本回合的值。

#### Scenario: 实现阶段结束后证据仍在

- **WHEN** 上一份快照属于 change X、evidence 为红 2/绿 3、missing 为空；新回合属于同一 change、evidence 全为 0、missing 为 red-test
- **THEN** 新快照的 evidence 仍为红 2/绿 3、missing 为空，面板实现节点显示 红 2 · 绿 3

#### Scenario: 切换 change 不沿用

- **WHEN** 上一份快照属于 change X，当前 change 变为 Y 且 evidence 全为 0
- **THEN** 新快照 evidence 为 0，不沿用 X 的值

#### Scenario: 新证据优先

- **WHEN** 同一 change 的当前回合记录 evidence 为红 1/绿 0
- **THEN** 快照使用红 1/绿 0，不沿用上一份的旧值

<!-- sdd:section id=8 status=confirmed -->

### Requirement: 面板只显示用户可读的状态

工作流面板 MUST NOT 展示模型内部指令（如 se 动作或 next 文本）。空闲态 MUST 只显示一句“没有进行中的 change”，该提示 MUST NOT 包含 se 命令，MUST NOT 在其它位置重复。设置页与侧栏入口 MUST 用标题、选项和控件自解释，MUST NOT 用说明段落复述标题。侧栏入口 MUST 提供一行说明它打开什么，并显示已注册的快捷键；图标 MUST 使用主题 token，随明暗主题变化。

#### Scenario: 活跃面板不显示模型指令

- **WHEN** 快照的 next 为“跑完整测试 + se validate…”且 change 进行中
- **THEN** 面板不出现该文本，也不出现“下一步”标签

#### Scenario: 空闲态只有一句状态

- **WHEN** 没有进行中的 change
- **THEN** 面板显示“没有进行中的 change”，不包含 se status，且该提示只出现一次

#### Scenario: 设置页靠标签自解释

- **WHEN** 打开设置页
- **THEN** 不显示 confirmPaceHint/autoOpenHint 说明段；选项描述与开关标签保留

#### Scenario: 侧栏入口带一行说明和快捷键

- **WHEN** 右侧栏渲染 guide 入口
- **THEN** 显示标题、一行说明、主题图标和 Ctrl+Alt+S 快捷键，不显示说明段落

<!-- sdd:section id=9 status=confirmed -->

### Requirement: 面板不显示已归档的 change

面板读取带 `change` 的快照时 MUST 校验 `openspec/changes/<name>/.openspec.yaml` 是否存在。不存在时面板 MUST 按空闲态渲染，MUST NOT 显示六步流程或“待归档”。change 存在时 MUST 保持原快照；读取失败但不是 NOT_FOUND 时 MUST 保持原快照。

#### Scenario: 归档后快照仍是旧的

- **WHEN** 快照的 change 为 simplify-panel-copy，但 openspec/changes/simplify-panel-copy/.openspec.yaml 已不存在
- **THEN** 面板显示空闲态，change 为 null，不显示“待归档”

#### Scenario: change 还在

- **WHEN** 快照的 change 目录存在
- **THEN** 面板继续按快照显示六步

#### Scenario: 读取失败但不是不存在

- **WHEN** 校验 change 目录时返回权限错误而不是 NOT_FOUND
- **THEN** 面板保持原快照，不误显示为空闲

### Requirement: 输入框 Todo 位置面板

当 `panelPlacement` 为 `input` 时，插件 MUST 在输入框上方的 `conversation.input.dock` 注册工作流面板。面板默认收起为一行，显示标题、当前步骤与关键细节；展开 MUST 显示六步节点（S 挡跳过规格与任务）、待审文档卡片与底部状态。没有进行中的 change 时 MUST NOT 渲染；读取失败时 MUST 显示一行错误。刷新与自动打开待审文档 MUST 复用侧栏面板的既有逻辑。

#### Scenario: 默认收起显示当前步骤

- **WHEN** 显示位置为 `input` 且快照有进行中的 change
- **THEN** 输入框上方显示一行“软件工程工作流 · 当前步骤”，不默认展开六步

#### Scenario: 展开显示六步

- **WHEN** 用户在输入框上方点击收起行
- **THEN** 展开显示六步节点、待审文档卡片与底部确认节奏

#### Scenario: 空闲不占位

- **WHEN** 显示位置为 `input` 且快照没有进行中的 change 或 spec 段
- **THEN** 输入框上方不渲染工作流面板

#### Scenario: 读取失败一行错误

- **WHEN** 读取状态快照失败且显示位置为 `input`
- **THEN** 输入框上方显示一行错误说明，不渲染步骤

#### Scenario: 自动打开待审文档

- **WHEN** 显示位置为 `input`、`autoOpenReview` 为真且出现新的待审项
- **THEN** 与侧栏面板一样只打开一次对应文档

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

### Requirement: 面板事件驱动刷新

工作流面板 MUST 以宿主提供的文件变更通知作为刷新主路径：挂载时读取一次状态快照，之后每次收到该文件的变更通知才重新读取，MUST NOT 以固定周期轮询作为主路径。页面隐藏或面板卸载时 MUST 关闭订阅；页面重新可见时 MUST 立即重新读取并恢复订阅。宿主无法提供变更通知时（客户端不能创建变更流、宿主拒绝 watch）面板 MUST 退化为有界间隔轮询，页面隐藏时 MUST 暂停；退化 MUST NOT 改变面板展示内容与自动打开去重规则。

#### Scenario: 快照变化即时刷新

- **WHEN** 面板已打开且 `se` 动作改写了当前会话的状态快照
- **THEN** 面板收到该文件的变更通知后重新读取并显示新状态，不等待固定轮询周期

#### Scenario: 页面隐藏暂停

- **WHEN** 页面切到后台
- **THEN** 面板关闭变更订阅并停止读取快照

#### Scenario: 不支持变更流时退化

- **WHEN** 宿主拒绝变更订阅或客户端无法创建变更流
- **THEN** 面板按有界间隔继续轮询快照，并在页面隐藏时暂停

<!-- sdd:section id=2 status=confirmed -->

### Requirement: 改动挡位来源可见

`se status` MUST 在返回值中给出生效的改动挡位、挡位来源（`tierSource`，取 `heuristic`、`model`、`assessment`、`surface` 之一）、文本启发式的初判挡位（`heuristicTier`）以及是否仍只是未锁定的启发式初判（`provisional`）。`provisional` 为真时 MUST NOT 把该挡位描述为已经确定的判定。

#### Scenario: 初判不冒充定论

- **WHEN** 新一轮需求没有命中任何启发式信号
- **THEN** `se status` 返回挡位 M、`tierSource` 为 `heuristic`、`heuristicTier` 为 M、`provisional` 为 true

#### Scenario: 模型定级后改变来源

- **WHEN** 模型用 `se tier` 把初判 M 改为 S 并给出理由
- **THEN** `tierSource` 变为 `model`、`provisional` 变为 false，初判挡位仍记录为 M

#### Scenario: 机械升级后改变来源

- **WHEN** `se assess` 把挡位升到 L
- **THEN** `tierSource` 变为 `assessment`、`provisional` 为 false

<!-- sdd:section id=2 status=confirmed -->

### Requirement: 模型分诊定级

`provisional` 为真时，模型 MUST 能用 `se tier` 把改动挡位设为 S、M 或 L，包括低于初判。下调 MUST 同时提供理由并记录到 `overrides`；下调缺理由 MUST 返回 ok=false 且不改变挡位。该动作 MUST NOT 要求用户先授权。

#### Scenario: 下调到小修

- **WHEN** 初判为 M，模型调用 `se tier tier=s reason="单点版本号"`
- **THEN** 返回 ok=true，挡位为 S，`tierSource` 为 `model`，`overrides` 记录 M→S 与理由

#### Scenario: 上调不要求用户授权

- **WHEN** 初判为 S，模型调用 `se tier tier=l reason="跨模块"` 且没有用户指令
- **THEN** 返回 ok=true，挡位为 L

#### Scenario: 下调缺理由被拒

- **WHEN** 挡位为 M，模型调用 `se tier tier=s` 且没有 reason
- **THEN** 返回 ok=false，挡位仍为 M

<!-- sdd:section id=3 status=confirmed -->

### Requirement: 机械证据锁定

`se assess` 成功，或第一次非 docs/openspec 路径的写入被观察到后，MUST 进入锁定状态（`locked` 为 true）。锁定后 `se tier` MUST 只允许把挡位上调；下调 MUST 返回 ok=false 并说明机械证据已锁定。只写 docs/openspec 路径 MUST NOT 锁定。

#### Scenario: assess 后下调被拒

- **WHEN** `se assess` 已执行，模型调用 `se tier tier=s` 且挡位为 M
- **THEN** 返回 ok=false，挡位仍为 M

#### Scenario: 写源码后下调被拒

- **WHEN** 本轮已写入一个源码文件，模型调用 `se tier tier=s` 且挡位为 M
- **THEN** 返回 ok=false，挡位仍为 M

#### Scenario: 只写文档不锁定

- **WHEN** 本轮只写了 docs 或 openspec 路径，模型调用 `se tier tier=s` 且挡位为 M
- **THEN** 返回 ok=true，挡位变为 S

#### Scenario: 锁定后上调允许

- **WHEN** 已锁定且挡位为 S，模型调用 `se tier tier=m reason="范围扩大"`
- **THEN** 返回 ok=true，挡位变为 M

<!-- sdd:section id=4 status=confirmed -->

### Requirement: 依赖升级按内容判定

`newDependency` 一票升级 MUST 按写入内容判定。锁文件或解析图文件（`pnpm-lock.yaml`、`package-lock.json`、`yarn.lock`、`go.sum`、`Cargo.lock`、`poetry.lock`、`Pipfile.lock`、`composer.lock`）的写入 MUST 继续一票升 L。`package.json`、`pyproject.toml`、`requirements*.txt` MUST 只在依赖声明实际变化时升 L；只改版本号、名称、脚本等非依赖字段 MUST 保持当前挡位。无法读取或解析旧内容时 MUST 按变更文本是否出现依赖字段判断，MUST NOT 仅凭路径升 L。

#### Scenario: 只改版本号

- **WHEN** 初判为 S，模型编辑 `package.json` 只把 `version` 从 0.7.0 改成 0.8.0
- **THEN** 挡位仍为 S，不触发 `newDependency`

#### Scenario: 新增依赖

- **WHEN** 对 `package.json` 的编辑新增 `devDependencies` 或其中一条依赖
- **THEN** 挡位升到 L，`se status` 列出 `newDependency`

#### Scenario: 锁文件

- **WHEN** 写入 `pnpm-lock.yaml`
- **THEN** 挡位升到 L

#### Scenario: 非依赖字段

- **WHEN** 对 `package.json` 的编辑只改 `scripts` 或 `description`
- **THEN** 挡位保持当前值

#### Scenario: 旧内容读不到

- **WHEN** 写 `package.json` 时无法读取旧内容，且变更文本里没有依赖字段
- **THEN** 挡位保持当前值，不按路径升 L

<!-- sdd:section id=5 status=confirmed -->

### Requirement: 发版类单点初判

需求文本命中发版或版本操作（发版、发布版本、打 tag、版本号、changelog、npm publish 等）且没有命中更强信号时，启发式初判 MUST 为 S。

#### Scenario: 发版请求初判为小修

- **WHEN** 用户消息是“发版 minor”
- **THEN** `heuristicTier` 为 S，`provisional` 为 true

#### Scenario: 强信号优先

- **WHEN** 用户消息同时包含发版词与强信号（如“发版并重构鉴权”）
- **THEN** 初判为 L，发版词不覆盖强信号

<!-- sdd:section id=6 status=confirmed -->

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
