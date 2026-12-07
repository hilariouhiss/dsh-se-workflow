# 软件工程工作流

把「需求 → 规格 → 红绿重构 → 验证 → 归档」变成可判定的流程，而不是提示词里的建议。

## 它做什么

**分挡位**——每个需求先判定 S/M/L：

| 挡位 | 适用 | 强制的产出 |
|---|---|---|
| S 小修 | 文案、配置值、单点修正 | 只需验证证据 |
| M 中等 | 单模块行为变化 | 轻量 change + 红绿重构 |
| L 重大 | 跨模块、接口/数据结构、迁移、并发 | 完整 change + 影响面分析 |

**判据是三个阶段的并集，只升不降**：

1. 需求文本（收到消息时）
2. codegraph 影响面（探查后，`sdd assess`）
3. 实际改动面（每次写文件时累计）

所以"用户说小、其实是大事"会在探查阶段被顶上去，而不是等做完才发现。

## 三个命令

- `sdd status` — 当前挡位、阶段、证据、缺口、下一步
- `sdd doctor` — 环境四项：openspec CLI、项目是否初始化、codegraph 索引、MCP 是否接通；每项缺失给一条可复制命令
- `sdd assess` — 回报影响面，挡位据此复判

## 门禁

默认 `warn`：写实现代码时，若本轮没有失败测试、也没有小修/热修通行证，结果里会多一行提示，**不阻塞**。

`strict` 模式改为拒绝，并给出三条出路：补测试 / `sdd pass kind=quick` / `sdd pass kind=hotfix`。

**永远不拦**测试文件、文档、配置、`openspec/**`——写这些本来就是流程的一部分。

## 自主挡位

用户在 Plugins → 软件工程工作流 → Configure 里选放权程度；默认 `standard`：

| 挡位 | 停点 |
|---|---|
| 盯紧 supervised | 分诊后、每个 spec 段后、tasks 前、每个任务后、归档前 |
| 标准 standard | 分诊后、spec 全部写完、tasks 确认、每批 3–5 个任务后、归档前 |
| 放权 delegated | 需求与计划确认后连续做；只在 material 偏差、阻塞、归档前停 |

## 设置与面板

- **配置页**：Plugins → 软件工程工作流 → Configure，可改挡位与“自动打开待审文档”。
- **工作流面板**：右侧栏 + 的 guide 入口「SDD 工作流」。右上角用自解释文案：`改动规模 中等`、`当前阶段 验证`、`放权程度 标准`；有进行中的 change 或 spec 段时显示六步纵向节点（分诊 → 规格 → 任务 → 实现 → 验证 → 归档），当前步高亮，细节嵌在节点里，S 挡跳过规格与任务；**没有进行中的 change 时只显示一个“分诊/等待分诊”节点，状态为 `当前状态 等待分诊`，不进入六步流程，也不显示上一轮的验证/归档提示**；待审卡片与自动打开保留。
- **状态快照**：`sdd` 每次动作后写 `.sdd/state.json`（自忽略）；面板读它，`revision` 只在内容变化时递增。
- **自动打开**：`autoOpenReview` 为真时，面板检测到新的待审项会用文档预览打开对应 spec/tasks，按 `(path, revision)` 去重。

## 已知边界

- 通过 shell 命令间接写文件不会被拦（工具层看不到内容），只能靠技能约束
- 挡位判定是启发式，会误判；所以每次判定都带理由，可随时 `sdd tier` 人工改判
- 依赖项目已运行 `openspec init --tools dsh`（技能落在 `.agents/skills/`）与 `codegraph init`（索引落在 `.codegraph/`）

## 配置

在 profile 的 `cordis.patch.yml` 里改 `se-workflow` 行的 config：

```yaml
- id: se-workflow
  config:
    enforce: strict          # off | warn | strict
    promptSection: true
    autonomy: standard       # supervised | standard | delegated
    autoOpenReview: true
    tiers: { mediumFiles: 2, largeFiles: 6 }
```
