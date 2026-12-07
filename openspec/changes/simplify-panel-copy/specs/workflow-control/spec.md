# Spec Delta

## ADDED Requirements

<!-- sdd:section id=1 status=confirmed -->
### Requirement: 面板只显示用户可读的状态

工作流面板 MUST NOT 展示模型内部指令（如 sdd 动作或 next 文本）。空闲态 MUST 只显示一句“没有进行中的 change”，该提示 MUST NOT 包含 sdd 命令，MUST NOT 在其它位置重复。设置页与侧栏入口 MUST 用标题、选项和控件自解释，MUST NOT 用说明段落复述标题。

#### Scenario: 活跃面板不显示模型指令

- **WHEN** 快照的 next 为“跑完整测试 + sdd validate…”且 change 进行中
- **THEN** 面板不出现该文本，也不出现“下一步”标签

#### Scenario: 空闲态只有一句状态

- **WHEN** 没有进行中的 change
- **THEN** 面板显示“没有进行中的 change”，不包含 sdd status，且该提示只出现一次

#### Scenario: 设置页靠标签自解释

- **WHEN** 打开设置页
- **THEN** 不显示 confirmPaceHint/autoOpenHint 说明段；选项描述与开关标签保留

#### Scenario: 侧栏入口只有标题

- **WHEN** 右侧栏渲染 guide 入口
- **THEN** 只显示标题与图标，不显示说明副标题
