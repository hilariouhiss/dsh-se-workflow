# v2 实施任务清单

> 依据：[PLAN.md](./PLAN.md) v2.0
> 状态：**B1/B2/B3 已交付（0.5.0）**。B3 的 T8–T12 见下方批次记录。
> 本批工作自身的挡位：**L**（改 `sdd` 工具公开参数、新增 7 个模块、跨 3 个里程碑）——所以它自己要按 v2 的完整流程走。

---

## 约定

- 一个 task = 一个可独立验证的 diff + 一次提交，commit message 形如 `feat(sdd): T3 偏差账本`。
- **完成标准必须是可执行命令**；写"功能正常"视为不合格。
- 依赖未满足不得开工。
- 批次末做一次两阶段 review（PLAN §9），blocker 未清零不进下一批。

## 批次划分

| 批次 | 任务 | 交付 |
|---|---|---|
| B1 | T1–T3 | 合规层：规则、任务格式、偏差账本 |
| B2 | T4–T7 | 取证层：出处校验、分段状态 |
| B3 | T8–T12 | 闭环：review、知识、度量、端到端 |

---

## B1 合规层

### T1 · 常驻规则层
- **文件**: `skills/se-rules/SKILL.md`（新增）、`index.js`
- **动作**: 新增 `se-rules` 技能（按挡位给细则，正文 ≤120 行）；把 `index.js` 的 `PROMPT` 改写为 L0 版（只留不可退让的四条 + 指向 `se-rules`）
- **完成标准**: `node test/apply.mjs <scratch>` 通过且断言技能数为 7；脚本断言 `PROMPT.length < 800` 字符（≈200 token）
- **依赖**: 无
- **预期挡位**: S
- **回滚**: 删除 `skills/se-rules/`，还原 `index.js` 的 `PROMPT` 常量

### T2 · 原子任务解析与 lint
- **文件**: `lib/tasks.js`（新增）、`lib/tool.js`、`test/tasks.mjs`（新增）
- **动作**: 解析 `openspec/changes/<id>/tasks.md` 中的 `### T<n> · 标题` 块，抽取 `文件/动作/完成标准/依赖/预期挡位/回滚` 六个字段；新增 `sdd action=tasks` 返回全部任务 + 违规项（缺字段、完成标准非命令、依赖不存在）
- **完成标准**: `node test/tasks.mjs` 通过；样例中缺"完成标准"的任务使 `ok=false` 且错误信息含该 task id
- **依赖**: 无
- **预期挡位**: M
- **回滚**: 删除 `lib/tasks.js` 与工具分支

### T3 · 偏差账本
- **文件**: `lib/deviations.js`（新增）、`lib/tool.js`、`test/deviations.mjs`（新增）
- **动作**: 记录到 `.sdd/deviations.md`（追加式）；`sdd action=deviation` 支持 `add/list/resolve`；`material` 判据写死（触及验收标准/接口/schema 即 material），模型不可改判；`sdd status` 列出未确认偏差
- **完成标准**: `node test/deviations.mjs` 通过；添加一条 material 偏差后 `status.pendingDeviations` 长度 ≥1，添加 trivial 后不增加
- **依赖**: T2（复用 change 解析）
- **预期挡位**: M
- **回滚**: 删除 `lib/deviations.js` 与 `.sdd/` 写入逻辑

---

## B2 取证层

### T4 · 出处解析与校验
- **文件**: `lib/provenance.js`（新增）、`test/provenance.mjs`（新增）
- **动作**: 识别 `path#symbol` 形式引用；校验文件存在；有 codegraph 索引时用 `codegraph node/query` 校验符号可解析，无索引时退化为符号名文本匹配并**标记降级**
- **完成标准**: `node test/provenance.mjs` 通过；含 1 个指向不存在符号的样例返回 `ok=false` 且 `degraded` 字段正确
- **依赖**: 无
- **预期挡位**: M
- **回滚**: 删除 `lib/provenance.js`

### T5 · `sdd lint` 动作
- **文件**: `lib/tool.js`、`test/tool.mjs`
- **动作**: 扫描 change 目录下 `proposal.md`/`design.md`/`specs/**` 的断言，调用 `lib/provenance.js`，汇总失效出处
- **完成标准**: `node test/tool.mjs <scratch>` 通过；`lint` 对失效出处返回 `ok=false` 与条目列表
- **依赖**: T4
- **预期挡位**: S
- **回滚**: 移除 `lint` 分支

### T6 · spec 分段状态
- **文件**: `lib/sections.js`（新增）、`test/sections.mjs`（新增）
- **动作**: 解析 spec 中的 `<!-- sdd:section id=<n> status=draft|confirmed -->` 标记；`sdd action=section` 支持 `next`/`accept`/`list`
- **完成标准**: `node test/sections.mjs` 通过；`list` 能区分 draft/confirmed，`accept` 后状态持久化到文件
- **依赖**: 无
- **预期挡位**: M
- **回滚**: 删除 `lib/sections.js`

### T7 · 未确认段阻断任务
- **文件**: `lib/tool.js`、`lib/tasks.js`、`test/tasks.mjs`
- **动作**: `sdd tasks` 在存在 draft 段时整体拒绝（`ok=false`，指出未确认段 id）
- **完成标准**: `node test/tasks.mjs` 新增用例通过：draft 段存在 → `tasks` 拒绝；全部 confirmed → 通过
- **依赖**: T6、T2
- **预期挡位**: S
- **回滚**: 移除该联动

---

## B3 闭环

### T8 · 两阶段审查材料
- **文件**: `lib/review.js`（新增）、`test/review.mjs`（新增）
- **动作**: `sdd action=review` 的 `prepare` 子动作生成两份材料——规格符合性 checklist（每条绑定一条已确认 spec 断言 id）与质量 rubric 模板；不派发子代理
- **完成标准**: `node test/review.mjs` 通过；生成的 checklist 条数 = 已确认断言数，且每条带 id
- **依赖**: T6
- **预期挡位**: M
- **回滚**: 删除 `lib/review.js`

### T9 · 审查结论与归档联动
- **文件**: `lib/tool.js`、`lib/review.js`、`test/review.mjs`
- **动作**: `review record` 写入 blocker/suggestion；`status` 展示；存在未修复 blocker 时 `archive` 拒绝
- **完成标准**: `node test/review.mjs` 通过；有 blocker 时 `archive` 返回 `ok=false`
- **依赖**: T8
- **预期挡位**: M
- **回滚**: 移除联动分支

### T10 · 知识库与检索
- **文件**: `lib/knowledge.js`（新增）、`skills/se-knowledge/SKILL.md`（新增）、`test/knowledge.mjs`（新增）
- **动作**: 读写 `.sdd/knowledge/*.md`（frontmatter `triggers`）；`sdd action=knowledge` 支持 `search`/`add`/`list`；`search` **只返回摘要+路径**，不返回正文
- **完成标准**: `node test/knowledge.mjs` 通过；命中结果不含正文；无命中返回空数组
- **依赖**: 无
- **预期挡位**: M
- **回滚**: 删除 `lib/knowledge.js` 与技能

### T11 · 度量
- **文件**: `lib/metrics.js`（新增）、`test/metrics.mjs`（新增）
- **动作**: 从偏差账本与 review 记录计算四项指标（任务重开率、spec 偏差率、blocker 数、门禁命中率）
- **完成标准**: `node test/metrics.mjs` 通过；无记录时返回零值而非报错
- **依赖**: T3、T9
- **预期挡位**: S
- **回滚**: 删除 `lib/metrics.js`

### T12 · 端到端演练
- **文件**: `scratch/flow-v2/`（样例工程）、`docs/PLAN.md`（勾选 §16）
- **动作**: 在样例上跑完整一轮：需求 → 分段 spec → tasks → TDD 实施 → 两阶段 review → 归档，全程用 `sdd` 驱动
- **完成标准**: 演练记录写入 `scratch/flow-v2/RUN.md`，其中每一步都有 `sdd status` 的真实输出；PLAN §16 七条逐条勾选
- **依赖**: T7、T9、T10
- **预期挡位**: L
- **回滚**: 删除样例工程

---

### B1.5 Ponytail 集成（已完成，v0.3.0）

| 任务 | 状态 | 完成标准实跑 |
|---|---|---|
| P1 上游技能接入 | ✅ | `test/ponytail.mjs`：从 npm 包读 `skills/ponytail/SKILL.md`，description 是正文而非 `>`，正文含上游原文 |
| P2 `sdd debt` 捷径汇总 | ✅ | `test/ponytail.mjs`：识别 `shortcut:` / `ponytail:`，跳过 `node_modules` 与非源码扩展名 |
| P3 顺序规则 | ✅ | `se-rules` 新增第七节；L0 增第 5 条；`test/apply.mjs` 断言 L0 仍 < 800 字符 |
| P4 review 采纳 Ponytail 视角 | ✅ | `test/review.mjs`：rubric 含可删项/未复用/过度工程；永不砍四项列为 blocker |

**选择说明**：走 npm 依赖 + 原文注册，不走 MCP。理由：`ponytail-mcp` 未发布到 npm（registry 404），仓库内的 MCP 只是同一套规则集的只读服务；而技能是常驻规则，正好落在 DSH 的 skills 机制上。这一步可逆——若上游发布 MCP，再加一行 `dsh-mcp-client` 即可。

### B2 取证层（已完成，v0.4.0）

| 任务 | 状态 | 完成标准实跑 |
|---|---|---|
| T4 出处解析与校验 | ✅ | `test/spec.mjs`：`path#symbol` 抽取（含点号符号）、文件缺失/符号缺失分类、无索引时显式 `degraded` |
| T5 `sdd lint` | ✅ | 同上：可解析的引用通过且报告 `degraded`；失效引用返回 `ok=false` 与条目 |
| T6 spec 分段状态 | ✅ | 同上：draft/confirmed 解析、`accept` 落盘改写、未知段号干净失败 |
| T7 未确认段阻断 tasks | ✅ | 同上：draft 段存在时 `sdd tasks` 拒绝并列出段号；确认后放行 |

**图校验是真的**：在 `scratch/se-demo`（有 `.codegraph/` 索引）上 `math.js#mul` 返回 `ok / degraded=false`，`zzzNope` 返回 `symbol-missing`；无索引时退化为文件内符号匹配并标记降级。

**B2 自评**：一个提交（T4–T7），原因同 B1——`lib/tool.js` 同时承载 T5 与 T7，拆开会得到测试必然失败的中间态。

### B3 闭环（已完成，v0.5.0）

| 任务 | 状态 | 完成标准实跑 |
|---|---|---|
| T8 两阶段审查材料 | ✅ | `node test/review.mjs`：checklist 4 条带 id、draft 段不计入、rubric 含 Ponytail 三项 |
| T9 审查结论与归档联动 | ✅ | 同上：record/resolve 落盘、status 计数、blocker 拦 archive 且不 spawn CLI、suggestion 不拦 |
| T10 知识库与检索 | ✅ | `node test/knowledge.mjs`：add/list/search、正文不外泄、缺 triggers 拒绝；`node test/docs.mjs` 同步 |
| T11 度量 | ✅ | `node test/metrics.mjs`：空值零、重开率 1/3、偏差率 1/3、blocker 2、门禁命中率 0.25 |
| T12 端到端演练 | ✅ | `scratch/flow-b3/RUN.md`：review → 偏差 → metrics → 拦归档 → resolve → knowledge，全部是 sdd 真实输出 |

**B3 自评**：T8–T11 每个任务一个提交，T12 只改文档与样例。公开契约变化集中在 `sdd` 参数与三个新 action；旧动作/字段不变。全量 `node test/run.mjs` 在本沙箱下仍有 3 个文件因 `spawn EPERM` 失败（security/state-dir/actions），属环境限制，其余测试全绿。

---

## 需要你确认的四个点

1. **任务粒度**是否合适？T1/T5/T7 都是小改，可以合并；也可以拆得更细。
2. **B1 先做**是否认可？（先把合规层做实，再做取证）
3. **T12 的样例工程**放在 `scratch/flow-v2/` 是否可以？还是你想用某个真实仓库。
4. **实施节奏**：按 PLAN §8.1，默认批次末停（B1 → 停 → B2 → 停 → B3），中途遇到不确定立即停。确认这个节奏即可开工。

---

## 批次记录

### B1（已完成，v0.2.1）

| 任务 | 状态 | 完成标准实跑 |
|---|---|---|
| T1 常驻规则层 | ✅ | `test/apply.mjs` 通过，技能数 7，L0 段落 < 800 字符 |
| T2 原子任务解析与 lint | ✅ | `test/tasks.mjs` 12 断言：缺字段/无命令/悬空依赖/命名任务 id 都能识别 |
| T3 偏差账本 | ✅ | `test/deviations.mjs` 18 断言：material 由 affects 决定、注入 status、可关闭 |
| T3b material 偏差阻断 | ✅ | `test/integration.mjs` 20 断言：warn 追加提示、strict 拒绝（提示"反向同步"）、trivial 不拦、红测也解不开 material |

**B1 自评**：验收标准四条全部达成；`git` 仓库已建，B1 一次提交（T1–T3b 合并，因为 `index.js` 同时承载 T1 的 L0 与 T3b 的 rootOf 注入，拆开会得到不可构建的中间态）。从 T4 起按任务逐个提交。

**B1 遗留**：模块缓存导致 0.2.1 需重启才在宿主进程生效；测试均为绕宿主直跑模块。

### T3b（已完成，v0.2.1）· material 偏差阻断

- **文件**: `lib/gate.js`、`lib/deviations.js`、`test/gate.mjs`
- **动作**: 存在未解决的 material 偏差时，写实现文件按 `enforce` 级别处理（warn 追加提示 / strict 拒绝），提示语指向 `sdd deviation list` 与"先改 spec"
- **完成标准**: `node test/gate.mjs` 新增用例通过：有 material 偏差时 warn 追加、strict 拒绝；trivial 偏差不触发
- **依赖**: T3
- **预期挡位**: S
- **回滚**: 移除 gate 中的偏差检查

**两个选项**：
- 补进 B1 再做 B2（优：M4 验收真正达成；劣：B2 顺延约半小时）
- 挪到 B2 一起做（优：不打断节奏；劣：B1 的验收标准暂时不成立）
