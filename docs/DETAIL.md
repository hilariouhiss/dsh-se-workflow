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

## 已知边界

- 通过 shell 命令间接写文件不会被拦（工具层看不到内容），只能靠技能约束
- 挡位判定是启发式，会误判；所以每次判定都带理由，可随时 `sdd tier` 人工改判
- 依赖项目已运行 `openspec init --tools dsh`（技能落在 `.agents/skills/`）与 `codegraph init`（索引落在 `.codegraph/`）

## 配置

在 profile 的 `cordis.patch.yml` 里改 `se-workflow` 行的 config：

```yaml
- id: se-workflow
  config:
    enforce: strict        # off | warn | strict
    promptSection: true
    tiers: { mediumFiles: 2, largeFiles: 6 }
```
