# Spec Delta

## ADDED Requirements

<!-- sdd:section id=1 status=confirmed -->

### Requirement: 输入框 Todo 位置面板

当 `panelPlacement` 为 `input` 时，插件 MUST 在输入框上方的 `conversation.input.dock` 注册工作流面板。面板默认收起为一行，显示标题、当前步骤与关键细节；展开 MUST 显示六步节点（S 挡跳过规格与任务）、待审文档卡片与底部状态。没有进行中的 change 时 MUST NOT 渲染；读取失败时 MUST 显示一行错误。轮询与自动打开待审文档 MUST 复用侧栏面板的既有逻辑。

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

## MODIFIED Requirements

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
