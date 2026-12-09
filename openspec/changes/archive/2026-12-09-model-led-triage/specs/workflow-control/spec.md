# Spec Delta

<!-- sdd:section id=1 status=confirmed -->
## ADDED Requirements

### Requirement: 改动挡位来源可见

`se status` MUST 在返回值中给出生效的改动挡位、挡位来源（`tierSource`，取 `heuristic`、`model`、`assessment`、`surface` 之一）、文本启发式的初判挡位（`heuristicTier`）以及是否仍只是未锁定的启发式初判（`provisional`）。`provisional` 为真时 MUST NOT 把该挡位描述为已经确定的判定。

#### Scenario: 初判不冒充定论

- **WHEN** 新一轮需求没有命中任何启发式信号
- **THEN** `se status` 返回挡位 M、`tierSource` 为 `heuristic`、`heuristicTier` 为 M、`provisional` 为 true

#### Scenario: 模型定级后改变来源

- **WHEN** 模型用 `se tier` 把初判 M 改为 S 并给出理由
- **THEN** `tierSource` 变为 `model`、`provisional` 变为 false，初判挡位仍记录为 M

#### Scenario: 机械升级后改变来源

- **WHEN** `se assess` 把挡位升到 L
- **THEN** `tierSource` 变为 `assessment`、`provisional` 为 false

<!-- sdd:section id=2 status=confirmed -->
### Requirement: 模型分诊定级

`provisional` 为真时，模型 MUST 能用 `se tier` 把改动挡位设为 S、M 或 L，包括低于初判。下调 MUST 同时提供理由并记录到 `overrides`；下调缺理由 MUST 返回 ok=false 且不改变挡位。该动作 MUST NOT 要求用户先授权。

#### Scenario: 下调到小修

- **WHEN** 初判为 M，模型调用 `se tier tier=s reason="单点版本号"`
- **THEN** 返回 ok=true，挡位为 S，`tierSource` 为 `model`，`overrides` 记录 M→S 与理由

#### Scenario: 上调不要求用户授权

- **WHEN** 初判为 S，模型调用 `se tier tier=l reason="跨模块"` 且没有用户指令
- **THEN** 返回 ok=true，挡位为 L

#### Scenario: 下调缺理由被拒

- **WHEN** 挡位为 M，模型调用 `se tier tier=s` 且没有 reason
- **THEN** 返回 ok=false，挡位仍为 M

<!-- sdd:section id=3 status=confirmed -->
### Requirement: 机械证据锁定

`se assess` 成功，或第一次非 docs/openspec 路径的写入被观察到后，MUST 进入锁定状态（`locked` 为 true）。锁定后 `se tier` MUST 只允许把挡位上调；下调 MUST 返回 ok=false 并说明机械证据已锁定。只写 docs/openspec 路径 MUST NOT 锁定。

#### Scenario: assess 后下调被拒

- **WHEN** `se assess` 已执行，模型调用 `se tier tier=s` 且挡位为 M
- **THEN** 返回 ok=false，挡位仍为 M

#### Scenario: 写源码后下调被拒

- **WHEN** 本轮已写入一个源码文件，模型调用 `se tier tier=s` 且挡位为 M
- **THEN** 返回 ok=false，挡位仍为 M

#### Scenario: 只写文档不锁定

- **WHEN** 本轮只写了 docs 或 openspec 路径，模型调用 `se tier tier=s` 且挡位为 M
- **THEN** 返回 ok=true，挡位变为 S

#### Scenario: 锁定后上调允许

- **WHEN** 已锁定且挡位为 S，模型调用 `se tier tier=m reason="范围扩大"`
- **THEN** 返回 ok=true，挡位变为 M

<!-- sdd:section id=4 status=confirmed -->
### Requirement: 依赖升级按内容判定

`newDependency` 一票升级 MUST 按写入内容判定。锁文件或解析图文件（`pnpm-lock.yaml`、`package-lock.json`、`yarn.lock`、`go.sum`、`Cargo.lock`、`poetry.lock`、`Pipfile.lock`、`composer.lock`）的写入 MUST 继续一票升 L。`package.json`、`pyproject.toml`、`requirements*.txt` MUST 只在依赖声明实际变化时升 L；只改版本号、名称、脚本等非依赖字段 MUST 保持当前挡位。无法读取或解析旧内容时 MUST 按变更文本是否出现依赖字段判断，MUST NOT 仅凭路径升 L。

#### Scenario: 只改版本号

- **WHEN** 初判为 S，模型编辑 `package.json` 只把 `version` 从 0.7.0 改成 0.8.0
- **THEN** 挡位仍为 S，不触发 `newDependency`

#### Scenario: 新增依赖

- **WHEN** 对 `package.json` 的编辑新增 `devDependencies` 或其中一条依赖
- **THEN** 挡位升到 L，`se status` 列出 `newDependency`

#### Scenario: 锁文件

- **WHEN** 写入 `pnpm-lock.yaml`
- **THEN** 挡位升到 L

#### Scenario: 非依赖字段

- **WHEN** 对 `package.json` 的编辑只改 `scripts` 或 `description`
- **THEN** 挡位保持当前值

#### Scenario: 旧内容读不到

- **WHEN** 写 `package.json` 时无法读取旧内容，且变更文本里没有依赖字段
- **THEN** 挡位保持当前值，不按路径升 L

<!-- sdd:section id=5 status=confirmed -->
### Requirement: 发版类单点初判

需求文本命中发版或版本操作（发版、发布版本、打 tag、版本号、changelog、npm publish 等）且没有命中更强信号时，启发式初判 MUST 为 S。

#### Scenario: 发版请求初判为小修

- **WHEN** 用户消息是“发版 minor”
- **THEN** `heuristicTier` 为 S，`provisional` 为 true

#### Scenario: 强信号优先

- **WHEN** 用户消息同时包含发版词与强信号（如“发版并重构鉴权”）
- **THEN** 初判为 L，发版词不覆盖强信号

<!-- sdd:section id=6 status=confirmed -->
### Requirement: 分诊规则与提示

插件注入的系统提示与 `se-router`、`se-rules` 技能 MUST 说明：启发式初判可由模型用 `se tier` 改判（含下调，下调需理由），机械证据出现后只升不降；MUST NOT 再把下调限定为“用户明确要求”才可执行。`se status` 在 `provisional` 为真时 MUST 给出先定级的下一步提示。

#### Scenario: 提示文本含改判与锁定

- **WHEN** 插件组装系统提示与技能文本
- **THEN** 文本包含模型改判初判、下调需理由、机械证据后只升，且不再出现“下调只在用户明确说”的限定

#### Scenario: 初判状态给出定级下一步

- **WHEN** `se status` 的 `provisional` 为真
- **THEN** `next` 提示先用 `se tier` 记录模型对挡位的判断
