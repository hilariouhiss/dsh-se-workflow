# Proposal

## Why

`se` 的改动挡位（S/M/L）目前只靠词表启发式：没有命中信号就默认 M（“发版 minor”“修个单行漏报”都判 M），而写任何依赖清单都会触发 `newDependency` 一票升 L，只改 `package.json` 的 `version` 也中招。词表无法覆盖“等类型的单点小修改”，文本判断不该拥有最终决定权；机械证据（影响面与写盘）本来就是为了纠偏而存在的。

## What Changes

- 文本启发式降级为“初判”：`se status` 给出挡位来源、初判挡位与是否仍未锁定；模型在分诊时可用 `se tier` 自行定级（允许下调），下调需写理由，不再要求用户先授权。
- 机械证据锁定：`se assess` 或第一次非 docs/openspec 写入之后，`se tier` 只允许上调，下调被工具拒绝。
- `newDependency` 改为按写入内容判定：锁文件仍一票升 L；`package.json`、`pyproject.toml`、`requirements*.txt` 只在依赖声明实际变化时升 L，只改版本号/名称/脚本保持原挡位。
- 发版类单点请求（发版、版本号、tag、changelog、publish）加入初判 S 的弱信号。
- 同步插件系统提示与 `se-router`、`se-rules`：模型可改判初判，机械证据后只升。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `workflow-control`: 新增改动挡位来源与模型定级、机械证据锁定、依赖升级按内容判定、发版类单点初判、分诊规则与提示的要求。

## Impact

- 代码：`lib/classify.js`（`classifyRequest`、`escalatorsOf`）、`lib/state.js`（`overrideTier`、`noteFile`）、`lib/gate.js`、`lib/tool.js`（`se status` / `se tier`）、新增 lib/dependency.js、`index.js` 提示文本、`skills/se-router` 与 `skills/se-rules`。
- 测试：`test/smoke.mjs`、`test/invariants.mjs`、`test/tool.mjs`、新增 test/dependency.mjs。
- 文档：`docs/DETAIL.md`。无新依赖、无数据迁移；状态是每轮派生缓存。
