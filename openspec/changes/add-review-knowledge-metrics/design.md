# Design

## Context

参见 proposal.md 的“Why”。B1/B2 已交付：偏差账本 `lib/deviations.js#addDeviation`、分段解析 `lib/sections.js#listSections`、任务校验 `lib/tasks.js#inspectTasks`、change 文档读取 `lib/provenance.js#changeDocuments` 都在。本设计只补 review/knowledge/metrics 三个模块和它们与 tool/status/archive/gate 的接线。

约束：

- `lib/tool.js#createSddTool` 是唯一入口，参数对象是 `additionalProperties: false`；新增参数必须同时改 schema，否则 DSH 直接拒绝。
- `lib/state-file.js#buildSnapshot` 里的 `review` 字段已经被“待审文档”占用，审查结论不能复用这个名字，避免面板语义打架。
- `lib/gate.js#attachGate` 是唯一能看到“每次写源码”的地方；指标里的门禁命中率只能从这里留事件。
- `lib/skills.js#loadSkillPack` 扫描 skills/ 目录注册技能，新增 se-knowledge 不需要改注册代码。

## Goals / Non-Goals

**Goals:**

- 审查材料可生成、审查结论可落盘、归档可被未解决 blocker 阻断。
- 知识检索只返回摘要与路径，控制上下文占用。
- 四项指标在无数据时安全返回零值，不因缺文件报错。

**Non-Goals:**

- 不自动调用 subagent；材料生成与结论判定仍由模型或用户完成。
- 不改客户端面板；`sdd status` 文本增加计数即可，面板字段留给后续。
- 不回填历史数据；只统计本改动之后产生的事件。

## Decisions

### D1 · 审查记录用项目根 .sdd/reviews.json

单文件 JSON（`{ version: 1, entries: [...] }`），追加与 resolve 都做原子写。审查条目需要 id、kind、assertion、status 四个结构化字段；偏差账本是面向 diff 的 markdown 行，塞进去会让两种语义互相污染。

被否决的方案：扩展 deviations.md（语义混杂、resolve 解析更难）；JSONL（resolve 仍要重写，且并发读会看到半行）。

### D2 · 断言 id 由段号与标题序号稳定生成

checklist 的每条 = 已确认段里的一个 `### Requirement:` 或 `#### Scenario:`，id 形如 `S2-R1` / `S2-S3`。段号来自已有 `<!-- sdd:section id=N ... -->` 标记，标题序号按段内出现顺序。这样 id 可复现、可追到 spec 原文，不需要额外的 id 注册表。

被否决的方案：让模型自由生成 id（不可复现，checklist 无法机器计数）；直接引用标题文本（同名场景会冲突）。

### D3 · 质量 rubric 固定模板，Ponytail 视角进模板

rubric 固定含可读性、错误处理、边界条件、测试质量、与既有风格一致性五档；P4 要求的三项（可删项 / 未复用 / 过度工程）作为独立小节；Ponytail 的“永不砍”四项（信任边界、防数据丢失、安全、可访问性）标为 blocker，不是 suggestion。固定模板保证不同批次的结论可比。

被否决的方案：每次由模型现写 rubric（口径漂移，无法跨批次汇总 blocker）；不纳入 Ponytail（P4 的验收不成立）。

### D4 · 归档门禁在调用 openspec CLI 之前

`archive` 分支先读 reviews.json，若有 open blocker 直接返回 ok=false 与 id 列表，不 spawn CLI；否则保持现有 CLI 调用。这样归档失败不会留下“CLI 已归档但审查未过”的半状态。

被否决的方案：先归档再检查（不可逆）；由 skill 提醒模型不要归档（不可判定）。

### D5 · 知识库一条一个 markdown，search 只回摘要

目录 .sdd/knowledge/，文件名 `<id>.md`；frontmatter 的 triggers 是字符串数组，`path:<glob>` 按路径匹配、其它按关键词子串匹配。summary 取正文第一条非标题行并截断到 160 字符；search 只返回 id/path/triggers/summary。一条一文件让新增与删除都无冲突，摘要返回避免把整篇正文塞进上下文（PLAN §10 的渐进披露）。

被否决的方案：单文件索引 JSON（并发写冲突、无 diff 可读性）；返回全文（上下文成本不可控）。

### D6 · 指标从三类事件计算，门禁事件由 gate 追加

任务重开率 = 被 ≥2 条事件（偏差或审查）覆盖的 task 数 / 被任一事件覆盖的 task 数；spec 偏差率 = material 偏差条数 / 被偏差覆盖的 task 数；blockers = reviews.json 中 open 的 blocker 数；门禁命中率 = 命中判定数 / 全部判定数。gate.js 在每次源码写入判定后向 .sdd/gate.jsonl 追加 `{ at, hit, mode, file }`。数据缺失时各项为 0。

被否决的方案：从 snapshots 反推历史（快照会被覆盖，没有事件流）；让 metrics 自己读取 gate 日志以外的信号（拿不到写入次数）。

### D7 · 兼容策略

现有 `sdd` 动作与字段保持不变；`status` 只增字段（findings 计数）。旧快照没有新字段时面板忽略。reviews.json / gate.jsonl / knowledge 都在已自忽略的 .sdd/ 下，不污染版本库。

被否决的方案：改快照 schema 版本号（面板要跟着改，收益不足）。

## Risks / Trade-offs

- [门禁事件永远增长] → 只在写源码时追加，单行 JSON；metrics 只读最近记录即可，后续需要时再加轮转。
- [摘要截断丢信息] → search 返回 path，模型可按需读原文，符合渐进披露。
- [rubric 固定导致不适用] → 固定的是检查维度，条目仍由 prepare 按 change 生成；复杂 change 可在 checklist 外追加备注。
- [归档门禁误伤] → 只拦 open blocker，suggestion 不拦；可用 review resolve 立即关闭。

## Migration Plan

无 schema 迁移。回滚：删除 lib/review.js、lib/knowledge.js、lib/metrics.js 与对应 tool 分支，删除 .sdd/reviews.json、.sdd/gate.jsonl、.sdd/knowledge/ 即可恢复原状。

## Open Questions

无（指标公式与断言 id 规则已在本设计定死；若实施中发现 spec 不符，先记偏差再改 spec）。
