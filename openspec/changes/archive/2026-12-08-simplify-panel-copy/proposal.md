# 提案：面板只显示用户能看懂的状态

## Why

工作流面板把模型的“下一步”指令直接展示给用户（如“跑完整测试 + sdd validate…”），空闲态还重复一句“有新需求先 sdd status”。设置页与侧栏入口也有复述标题的说明段。用户看到的是内部命令和重复解释，而不是状态本身。

## 现状

- `client.js#renderPanel` 的 nextLine 渲染 `state.next`（模型指令），空闲态把 `idleHint` 显示两次。
- `client.js#dictionaries` 的 idleHint 含 `sdd status`。
- `client.js#ConfigPage` 在“确认节奏”下重复 confirmPaceHint，在开关下重复 autoOpenHint。
- `client.js#GuideCard` 与 tab guide 定义带 guideDescription 副标题。

## What Changes

- 删除面板的“下一步”行；活跃态只留六步节点与待审卡片。
- idleHint 改为“没有进行中的 change”，不再提 sdd status，也不在第二个位置重复。
- 设置页删掉 confirmPaceHint 与 autoOpenHint 说明段；选项描述、开关标签保留。
- 侧栏入口只保留标题与图标。
- 删除对应的文案键与测试断言。
- 不做：不改步骤模型、快照格式、配置字段或布局结构。

## Capabilities

### New Capabilities

- 无

### Modified Capabilities

- `workflow-control`: 面板、设置页与入口只展示用户可读、可自解释的文案。

## Impact

- 代码：client.js、test/client.mjs。
- 无数据、接口或快照变化。
