# Spec Delta

## ADDED Requirements

<!-- sdd:section id=1 status=confirmed -->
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
