# 提案：面板不显示已归档的 change

## Why

面板只读 `.sdd` 快照。change 通过 CLI 归档后，没有新的 `sdd` 动作写快照，面板仍按旧快照显示六步与“归档 / 待归档”，用户看到的是已经不存在的 change。

## 现状

- `client.js#readState` 只读取会话快照，不校验快照里的 change 是否还在磁盘上。
- `client.js#deriveSteps` 依据快照的 `change`、`sections`、`evidence` 推导当前步；快照不刷新就一直停在归档步。
- `sdd` 的 archive 动作会写新快照，但外部 CLI 归档不会。

## What Changes

- 面板读到带 `change` 的快照后，检查 `openspec/changes/<name>/.openspec.yaml` 是否存在。
- 不存在（NOT_FOUND）→ 按空闲态渲染：清空 `change`、`sections`、`evidence`、`missing`、`review`。
- 存在 → 保持原快照；读取失败但不是 NOT_FOUND（权限等）→ 也保持原快照，不误判为已归档。
- 不做：不改 host 快照格式、轮询间隔或归档流程。

## Capabilities

### New Capabilities

- 无

### Modified Capabilities

- `workflow-control`: 面板按磁盘上的 change 目录校验快照，已归档的 change 不再显示待归档。

## Impact

- 代码：client.js、test/client.mjs。
- 每次轮询多一次小文件读取；只在快照带 change 时发生。
