# Proposal

## Why

`se` 目前把每个改动都当成必须走流程：系统提示要求“先 se status”，`se-rules` 写“任何改动开始前”，TDD 门禁对每次源码写入都提示缺红灯。单点、低风险的小修被迫付出分诊、规格与证据的仪式，流程本身变成噪音，也挤占了真正需要规格与红-绿的改动的注意力。

## What Changes

- 系统提示与 `se-router` 改为先判断再决定：小而直接的改动直接做；多文件、公开契约/schema、需要规格或验证的改动走 `se`；用户点名时遵从用户。
- 调用 `se` 的任一动作记为“本轮选择走流程”；新需求重置，`继续/好的` 这类确认沿用。
- TDD 门禁只在选择流程后生效：未选择时源码写入不提示、不拦截、不记门禁事件；选择后规则不变。
- 同步 `se-rules`、工具描述与 `se-tdd` / `se-spec` / `se-verify` 的适用说明。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `workflow-control`：新增“流程可选”要求；修改“分诊规则与提示”与“度量”中的门禁事件口径。

## Impact

- 代码：`index.js`、`lib/state.js`、`lib/gate.js`、`lib/tool.js`、`lib/autonomy.js`、`skills/se-router`、`skills/se-rules`、`skills/se-tdd`、`skills/se-spec`、`skills/se-verify`。
- 测试：`test/integration.mjs`、`test/invariants.mjs`、`test/prompt.mjs`、`test/tool.mjs`、`test/apply.mjs`。
- 无新依赖、无数据迁移；状态仍是每轮派生缓存，面板空闲态不变。