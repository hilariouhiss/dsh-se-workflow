---
name: se-rules
description: 走 se 流程时的规则细则。每个 se 改动开始前读一次，按挡位套用。
whenToUse: 决定走 se 流程后；或不确定当前该走哪条流程时。
---

# 规则细则

这些细则只在**你选择走 se 流程后**适用；不走流程的任务按普通工程判断处理，不要调用 se。

L0 只有四条底线，这里是它们的分挡位展开。

## 一、四条底线（走 se 时，S/M/L 都适用）

1. **先判挡位**：`se status`，看 `tier`、`tierSource` 与 `stage`。挡位是初判（`provisional`）时，按请求与原代码自行定级并用 `se tier` 记下理由；`locked` 之后只升不降。
2. **先红后绿**：任何实现代码之前，先有一个会失败的测试，并且真的跑过它。
3. **不猜**：不确定的事停下来问。提问必须给推荐，并说明为什么推荐它、为什么不推荐其余方案——不是并列选项各贴一句优劣。需要用户确认或选择时，用结构化提问弹窗（宿主提供时），不要把确认埋在正文里。
4. **不反向同步**：发现代码与 spec 不一致，先记 `se deviation`；material 的必须先改 spec 再改代码。

## 二、按挡位

### S 小修

- 不写 spec，不进 tasks
- 改完 `se evidence evidenceKind=test|manual` 留证
- 出现以下任一情况立即升档：动了公开契约、动了 schema、动了依赖、改了 ≥2 个源码文件

### M 中等

- 先有 change（`openspec-propose`），再写 spec
- spec 分段：每段 ≤5 条断言；写完后是否停下按 `se status` 的自主挡位（见「二·五」），不自行加停点
- 全部段 confirmed 后才有 tasks（`se tasks`）
- 红 → 绿 → 提交，一个 task 一个 diff

### L 重大

- M 的全部，外加：
- 写 spec 前先用 codegraph 查影响面，`se assess` 回报
- 每批（3–5 个 task）末做两阶段 review：`se review prepare` 出 checklist 与 rubric，并把 change 标为审查中（pending）；再用 `subagent` 或手工判定，结论用 `se review record` 落盘。没有发现时用 `se review record kind=pass` 记录通过结论
- pending 或未清零 blocker 都不许归档；`se review prepare` 之后必须先 `se review record` 才能清掉 `review-record` 缺口

## 二·五、自主挡位（放权程度）

`S/M/L` 是复杂度挡位；`autonomy` 是用户选择的放权程度，决定**什么时候停**。以 `se status` 输出的挡位与停点为准：

| 挡位 | 停点 |
|---|---|
| 盯紧 supervised | 需求分诊后、每个 spec 段后、tasks 前、每个任务后、归档前 |
| 标准 standard（默认） | 需求分诊后、spec 全部写完、tasks 确认、每批 3–5 个任务后、归档前 |
| 放权 delegated | 需求与计划确认后连续做；只在 material 偏差、阻塞或归档前停 |

不要按旧习惯自行加停点；用户改挡位后，下一次 `se status` 会显示新停点。

## 三、spec 写法

三条硬规矩：

1. **现状断言**必须有出处：`文件#符号`。写不出符号说明你还没读代码，回去读。
2. **目标需求**必须有验收标准：一条能跑的命令或断言。写"功能正常"等于没写。
3. **设计决策**必须给理由和被否决的替代方案。

分段标记：

```markdown
<!-- sdd:section id=1 status=draft -->
## 一、现状
...
```

用户确认后才改成 `status=confirmed`。

## 四、tasks 写法

每个任务六个字段，缺一不可：

```markdown
### T1 · 标题
- 文件: lib/a.js
- 动作: 做什么
- 完成标准: `node test/a.mjs` 通过
- 依赖: 无
- 预期挡位: M
- 回滚: 删掉什么
```

完成标准里必须有反引号包起来的命令，否则 `se tasks` 会拒。

## 五、实施中

- 一次只做一个 task，做完立刻跑它的完成标准
- 默认连续做 3–5 个停一次（盯紧挡每个任务停、放权挡可连续做完一批），但不确定时必须马上停
- 偏差：trivial 记账，material 停
- commit message 带 task id

## 六、收尾

- 两阶段 review：先对照 spec 查多/漏/错，再查质量
- 有 blocker 或 `review-record` 缺口不归档
- 踩到的坑写进 `.sdd/knowledge/`，下次先用 `se knowledge search` 检索，命中只读摘要+路径

## 七、与 Ponytail 的关系（重要）

`ponytail` 技能是上游原文，管"**写多少**"；本插件管"**怎么走流程**"。两者有重叠区，顺序不能乱：

```
阶梯判断（要不要做）  →  spec（做什么）  →  TDD（怎么保证做对）  →  review
```

三条硬规则：

1. **阶梯在 spec 之前**：方案阶段先问"这东西需要存在吗"，能砍就砍，砍掉的写进 spec 的"不做"。
2. **TDD 在决定做之后**：一旦 spec 说了要做，红-绿不可省。**不许拿 YAGNI 当跳过测试的借口**——ponytail 自己也写了"lazy code without its check is unfinished"。
3. **捷径要留痕**：代码里写 `// shortcut: <限制>, <何时升级>`，提交前用 `se debt` 汇总。这些是已知债务，不是隐藏债务。

还有一条边界：ponytail 明确"永不砍"的四项——信任边界校验、防数据丢失的错误处理、安全、可访问性——在 review 阶段属于 blocker，不属于 suggestion。
