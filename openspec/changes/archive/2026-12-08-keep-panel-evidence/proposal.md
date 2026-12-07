# 提案：面板证据跨回合保留

## Why

实现阶段结束后（进入验证/归档，或用户发下一条消息），SDD 面板的红/绿数字变成 0。用户看到的是“刚做完的实现证据消失了”，破坏了对当前 change 进度的判断。

## 现状

- `lib/state.js#beginTurn` 在新需求回合重置 evidence；`lib/state-file.js#buildSnapshot` 直接用当前 status 的 evidence/missing 覆盖快照，`previous` 只用于 revision 与待审去重。
- `client.js#stepDetail` 的实现节点读快照 evidence；快照归零后显示 红 0 · 绿 0。

## What Changes

- 快照组装时：同一 change、且本回合 evidence 全为 0、上一份快照有非零 evidence，则沿用上一份的 evidence 与 missing。
- change 变化或归档后不沿用；本回合有新 evidence 时用本回合的值。
- 不做：客户端缓存、跨 change 历史、累计合并。

## Capabilities

### New Capabilities

- 无

### Modified Capabilities

- `workflow-control`: 状态快照在实现阶段结束后保持该 change 的证据与缺口。

## Impact

- 代码：lib/state-file.js、test/state-file.mjs、test/client.mjs。
- 快照格式不变，没有新字段；旧快照仍可读。
