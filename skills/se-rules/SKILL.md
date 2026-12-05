---
name: se-rules
description: 常驻规则细则。每个改动开始前读一次，按挡位套用，不按挡位也至少有四条底线。
whenToUse: 任何改动开始前；或不确定当前该走哪条流程时。
---

# 规则细则

L0 只有四条底线，这里是它们的分挡位展开。

## 一、四条底线（S/M/L 都适用）

1. **先判挡位**：`sdd status`，看 `tier` 与 `stage`，别自己猜。
2. **先红后绿**：任何实现代码之前，先有一个会失败的测试，并且真的跑过它。
3. **不猜**：不确定的事停下来问，问题必须带选项与优劣。
4. **不反向同步**：发现代码与 spec 不一致，先记 `sdd deviation`；material 的必须先改 spec 再改代码。

## 二、按挡位

### S 小修

- 不写 spec，不进 tasks
- 改完 `sdd evidence kind=test|manual` 留证
- 出现以下任一情况立即升档：动了公开契约、动了 schema、动了依赖、改了 ≥2 个源码文件

### M 中等

- 先有 change（`openspec-propose`），再写 spec
- spec 分段：每段 ≤5 条断言，写完停下等确认（`sdd section`）
- 全部段 confirmed 后才有 tasks（`sdd tasks`）
- 红 → 绿 → 提交，一个 task 一个 diff

### L 重大

- M 的全部，外加：
- 写 spec 前先用 codegraph 查影响面，`sdd assess` 回报
- 每批（3–5 个 task）末做两阶段 review（`sdd review prepare`）
- review blocker 未清零不归档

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

完成标准里必须有反引号包起来的命令，否则 `sdd tasks` 会拒。

## 五、实施中

- 一次只做一个 task，做完立刻跑它的完成标准
- 默认连续做 3–5 个停一次，但不确定时必须马上停
- 偏差：trivial 记账，material 停
- commit message 带 task id

## 六、收尾

- 两阶段 review：先对照 spec 查多/漏/错，再查质量
- 有 blocker 不归档
- 踩到的坑写进 `.sdd/knowledge/`，下一次 `sdd knowledge search` 能命中
