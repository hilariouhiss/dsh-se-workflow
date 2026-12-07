# Design

## Context

快照是派生缓存，不是真源；change 是否还在由 `openspec/changes/<name>/` 决定。归档可以通过 `sdd archive`（会刷新快照）或外部 CLI（不会）完成，面板必须能识别后者。

## Decisions

### D1 · 客户端校验 change 目录，而不是只依赖快照刷新

`readState` 已经通过 `remote.workspaceFiles` 读快照；再读一个 `openspec/changes/<name>/.openspec.yaml` 就能区分“change 还在”和“已归档/被删”。

被否决：只要求归档后跑一次 `sdd status`（外部工具归档时仍会漏）；改轮询间隔（快照不会自己变）；host 加文件监听（重，且跨进程）。

### D2 · 只有 NOT_FOUND 才降级为空闲态

读取失败可能是权限、宿主暂时不可用；把这些当成“已归档”会让面板在错误时假装空闲。只有明确的 NOT_FOUND 才清空 change 相关字段。

### D3 · 空闲化保留 autonomy/autoOpen 等控制字段

只清 `change`、`sections`、`evidence`、`missing`、`review`，保留 `autonomy`、`autoOpenReview`、`stops`，底部设置仍正确。

## Risks / Trade-offs

- [每次轮询多读一个文件] → 只在快照带 change 时发生，文件很小；change 归档后每次轮询都会再检查一次，直到下一次 `sdd` 动作写新快照。
- [change 名不安全] → 用 `^[A-Za-z0-9][A-Za-z0-9._-]*$` 校验后再拼路径；不合法就不发请求、保持原快照。
