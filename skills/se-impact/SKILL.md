---
name: se-impact
description: 用 codegraph 做影响面分析，并把结论回报给 sdd。改代码或评估需求规模前用它。
whenToUse: 需要知道一处改动会波及哪些文件/符号；或要判断需求实际规模时。
---

# 影响面分析

## 先用图，再读文件

codegraph 的工具以 `mcp__codegraph__` 为前缀，通常可用：

- `explore` — 自然语言或符号名，一次返回相关源码 + 调用路径 + 影响范围。**首选**
- `callers` — 谁调用它（改动会波及谁）
- `callees` — 它调用谁（改动会依赖谁）
- `search` — 按名字定位符号
- `impact` — 指定符号的改动影响面
- `files` — 文件结构
- `status` — 索引是否健康

索引由插件在首次 `sdd status`/`doctor`/`assess`/`lint` 时自动建立；如果 `status` 报缺索引，先补一次 `sdd action=status`。

## 顺序

1. `explore` 一次，拿到结构
2. 对**准备修改的每个符号**跑 `callers`，看有多少外部依赖
3. 只有当图说不清时，才用 `read` 打开具体文件

不要用 grep 全仓扫描去替代图查询——那正是 codegraph 要省掉的开销。

## 必须回报

分析完立刻调：

```
sdd action=assess files=[<会改到的相对路径>] symbols=[<符号>] publicApi=<true|false> migration=<true|false>
```

- `files` 只列**你确认要改**的，不列"可能相关"的
- 工具会自己核对路径和数量，也会在路径命中 `api/`、`schema/`、`migrations/` 时强制按公开契约处理
- 返回的挡位若高于预期，按高挡位走，并在回复里告诉用户原因

## 判断公开契约

满足任一即为公开契约：改了导出符号的签名、改了接口/路由定义、改了数据结构或 schema、改了配置项含义。
