# 软件工程工作流

把「需求 → 规格 → 红绿重构 → 验证 → 归档」变成可判定的流程，而不是提示词里的建议。流程是可选的：模型按任务判断要不要走；调用 `se` 的任一动作才算选择走流程。

## 它做什么

**分挡位**——决定走 se 后，先判定 S/M/L：

| 挡位 | 适用 | 走 se 时的产出 |
|---|---|---|
| S 小修 | 文案、配置值、单点修正 | 只需验证证据 |
| M 中等 | 单模块行为变化 | 轻量 change + 红绿重构 |
| L 重大 | 跨模块、接口/数据结构、迁移、并发 | 完整 change + 影响面分析 |

**判据是启发式初判 + 机械证据的并集，机械证据只升不降**：

1. 需求文本给出初判（标为“初判”，模型可用 `se tier` 改判；下调需理由）
2. codegraph 影响面（探查后，`se assess`）
3. 实际改动面（每次写文件时累计）

`se assess` 或第一次实现类写盘后挡位锁定，只能上调。所以"用户说小、其实是大事"会在探查或写盘阶段被顶上去，而不是等做完才发现；“发版/单点修复”这类文本也不再被默认判成 M。

## 常用命令

- `se status` — 当前挡位（含来源与是否初判）、阶段、证据、缺口、下一步
- `se tier` — 分诊定级/改挡位；下调需理由，机械证据后只能上调
- `se doctor` — 环境五项：openspec CLI、项目是否初始化、codegraph 索引、MCP 是否接通、codegraph CLI；每项缺失给一条可复制命令
- `se assess` — 回报影响面，挡位据此复判

## 门禁

默认 `warn`：选择走 se 后，写实现代码时，若本轮没有失败测试、也没有小修/热修通行证，结果里会多一行提示，**不阻塞**。

未调用过 `se` 的回合不算选择流程：门禁不提示、不拦截，也不记门禁事件。

`strict` 模式改为拒绝，并给出三条出路：补测试 / `se pass kind=quick` / `se pass kind=hotfix`。

**永远不拦**测试文件、文档、配置、`openspec/**`——写这些本来就是流程的一部分。

归档前 `se archive` 会先跑 `openspec validate`，并拒绝未解决 blocker、未记录结论的审查、material 偏差、未勾完的 tasks。

## 审查与归档

L 挡每批任务后先 `se review prepare`：它生成 checklist 与 rubric，并把 change 标为审查中（`pending` 写入 `.sdd/reviews.json`）。此时 `se status` 的 `missing` 含 `review-record`，面板停在“验证”步，`se archive` 返回 ok=false 且不调用 openspec。审查结束用 `se review record` 落盘 blocker 或 suggestion；没有发现时用 `se review record kind=pass` 记录通过结论；record 成功才清除 pending。pending 与未解决的 material 偏差、未勾完 tasks 一样阻断归档。

## 确认节奏（内部 autonomy 挡位）

用户在 Plugins → 软件工程工作流 → Configure 里选“确认节奏”；默认 `standard`：

| 确认节奏 | 内部值 | 停点 |
|---|---|---|
| 步步确认 | supervised | 分诊后、每个 spec 段后、tasks 前、每个任务后、归档前 |
| 关键点确认 | standard | 分诊后、spec 全部写完、tasks 确认、每批 3–5 个任务后、归档前 |
| 少打断 | delegated | 需求与计划确认后连续做；只在 material 偏差、阻塞、归档前停 |

## 设置与面板

- **配置页**：Plugins → 已安装 → 软件工程工作流 → `se-workflow` 行 → Configure，可改“确认节奏”“自动打开待审文档”和“显示位置”；配置字段是 `autonomy`、`autoOpenReview`、`panelPlacement`。确认节奏用三张选项卡片（步步确认/关键点确认/少打断，带停点说明），自动打开用开关，显示位置用两张卡片（右侧栏 / 输入框上方，默认输入框上方），保存是主按钮；都是 DSH token 风格。
- **显示位置**：`sidebar` 或 `input`，两处完全互斥；切换后另一处的入口与面板立即注销，切回即恢复。
- **右侧栏面板**：显示位置为 `sidebar` 时，右侧栏 + 的 guide 入口「软件工程工作流」显示一行说明和 Ctrl+Alt+S 快捷键，图标使用 DSH 主题 token、随明暗主题变化；标签页标题复用同一图标（16px，原生标签尺寸）。右上角只保留标题，不重复显示状态；有进行中的 change 或 spec 段时显示六步纵向节点（分诊 → 规格 → 任务 → 实现 → 验证 → 归档），当前步高亮，改动规模显示在“分诊”节点，细节嵌在节点里，S 挡跳过规格与任务；**没有进行中的 change 时只显示一个“分诊/等待分诊”节点，不进入六步流程，也不显示上一轮的验证/归档提示**；底部固定显示“确认节奏”和“自动打开待审文档”两项状态；待审卡片与自动打开保留。
- **输入框面板**：显示位置为 `input` 时，流程显示在输入框上方的 Todo 位置。默认收起为一行（标题、当前步骤和关键细节），点击展开六步节点、待审文档卡片与底部状态；没有进行中的 change 时不占位，读取失败时只显示一行错误；刷新与自动打开待审文档与右侧栏面板相同。
- **状态快照**：`se` 每次动作后写 `.sdd/sessions/<session>.json`（自忽略）；面板读当前会话的快照，`revision` 只在内容变化时递增。面板监听该文件的变更流，收到变更才重读，宿主不支持文件监听时退化为每秒轮询；页面隐藏时暂停订阅与读取。
- **自动打开**：`autoOpenReview` 为真且软件工程工作流面板已打开时，检测到新的待审项会用文档预览打开对应 spec/tasks，按 review 身份（path + section/reason）去重。

## 已知边界

- 通过 shell 命令间接写文件不会被拦（工具层看不到内容），只能靠技能约束
- 挡位判定是启发式，会误判；所以每次判定都带理由，可随时 `se tier` 人工改判
- 插件自带 codegraph 依赖并自动接好 MCP（`bin/codegraph-mcp.js`）；首次 `se status`/`doctor`/`assess`/`lint` 会自动运行 `codegraph init` 建索引，无需手动。项目仍须运行 `openspec init --tools dsh`（技能落在 `.agents/skills/`，也可用 `se init target=openspec`）

## 配置

在 profile 的 `cordis.patch.yml` 里改 `se-workflow` 行的 config：

```yaml
- id: se-workflow
  config:
    enforce: strict          # off | warn | strict
    promptSection: true
    autonomy: standard       # supervised | standard | delegated
    autoOpenReview: true
    panelPlacement: input    # input | sidebar
    tiers: { mediumFiles: 2, largeFiles: 6 }
```
