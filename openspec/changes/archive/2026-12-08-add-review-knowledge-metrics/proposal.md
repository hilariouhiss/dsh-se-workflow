# 提案：补齐 B3 闭环（review / knowledge / metrics）

## Why

B1/B2 把合规层与取证层做进 `sdd` 后，流程仍缺收口：审查靠模型自觉，审查结论没有落盘；踩过的坑没有检索入口；流程质量也没有数据。B3 把 PLAN §9–§11 变成 `sdd` 的可调用动作，让一批任务做完后能判定“能不能归档”。

## 现状

- `lib/tool.js#ACTIONS` 只有 status/doctor/tier/assess/evidence/pass/next/init/validate/archive/tasks/deviation/debt/lint/section，没有 review/knowledge/metrics。
- `lib/tool.js#createSddTool` 的 archive 分支直接调用 openspec CLI，不检查审查结论；`sdd status` 也没有 blocker 计数。
- `lib/state-file.js#deriveReview` 只在“draft 段 / 新 tasks / material 偏差”里挑一条待审项，不含审查结果。
- `lib/deviations.js#addDeviation` 已示范“追加式账本 + 原子写”，审查记录与知识条目可以复用同一模式。
- `lib/gate.js#attachGate` 在写源码时判定红测缺口，但判定结果没有留下可统计的历史。
- `lib/skills.js#loadSkillPack` 从 skills/ 注册技能；目前没有 se-knowledge。
- `skills/se-rules/SKILL.md` 写着 `sdd` 暂无 review/knowledge 动作，B3 后这条要删。

## What Changes

- 新增 `sdd action=review`：`sub=prepare` 生成规格符合性 checklist（每条绑定一个已确认 spec 断言 id）与质量 rubric；`sub=record` / `sub=resolve` 维护 blocker/suggestion；不派发子代理。
- 新增 `sdd action=knowledge`：`search` / `add` / `list` 读写知识库；`search` 只返回摘要与路径，不返回正文。
- 新增 `sdd action=metrics`：从偏差账本、审查记录与门禁事件计算四项指标，无记录时返回零值。
- `sdd status` 显示未解决 blocker/suggestion；`archive` 在存在未解决 blocker 时拒绝并列出 id。
- 门禁每次对源码写入的判定追加到事件日志，供指标使用。
- 新增 se-knowledge 技能；同步 `skills/se-rules/SKILL.md` 里“暂无”的措辞。
- 新增测试 review、knowledge、metrics 三个文件；在样例工程上跑 B3 端到端演练，并更新 `docs/PLAN.md`、`docs/TASKS.md`。
- 不做：自动派发审查子代理、面板新增 review/metrics 卡片、历史事件回填。

## Capabilities

### New Capabilities

- 无

### Modified Capabilities

- `workflow-control`: 新增审查材料生成、审查结论与归档门禁、知识库与检索、度量四项 requirement。

## Impact

- 公开契约：`sdd` 工具新增 3 个 action 和若干参数（sub/query/triggers/text/kind 等），现有 action 与字段保持不变。
- 代码：lib/tool.js、lib/gate.js，新增 lib/review.js、lib/knowledge.js、lib/metrics.js；skills/se-knowledge/；三个测试文件。
- 数据：新增 .sdd/reviews.json、.sdd/gate.jsonl、.sdd/knowledge/；都在已自忽略的 .sdd/ 下。
- 兼容：旧配置、旧快照、旧 change 不受影响；无迁移。
