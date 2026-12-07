# Spec Delta

## ADDED Requirements

<!-- sdd:section id=1 status=confirmed -->
### Requirement: 面板不显示已归档的 change

面板读取带 `change` 的快照时 MUST 校验 `openspec/changes/<name>/.openspec.yaml` 是否存在。不存在时面板 MUST 按空闲态渲染，MUST NOT 显示六步流程或“待归档”。change 存在时 MUST 保持原快照；读取失败但不是 NOT_FOUND 时 MUST 保持原快照。

#### Scenario: 归档后快照仍是旧的

- **WHEN** 快照的 change 为 simplify-panel-copy，但 openspec/changes/simplify-panel-copy/.openspec.yaml 已不存在
- **THEN** 面板显示空闲态，change 为 null，不显示“待归档”

#### Scenario: change 还在

- **WHEN** 快照的 change 目录存在
- **THEN** 面板继续按快照显示六步

#### Scenario: 读取失败但不是不存在

- **WHEN** 校验 change 目录时返回权限错误而不是 NOT_FOUND
- **THEN** 面板保持原快照，不误显示为空闲
