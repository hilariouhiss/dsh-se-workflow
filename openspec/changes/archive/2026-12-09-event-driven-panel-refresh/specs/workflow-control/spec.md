# Spec Delta

<!-- sdd:section id=1 status=confirmed -->
## ADDED Requirements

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
## MODIFIED Requirements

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
