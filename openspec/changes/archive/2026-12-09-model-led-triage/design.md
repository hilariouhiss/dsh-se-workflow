# Design

## Context

参见 `proposal.md` 的 Why。当前判定链是三层并集、只升不降（`lib/classify.js#classifyRequest`、`lib/state.js#noteFile`、`se assess`）；`se tier` 虽然随时可调，但技能与提示要求“下调只在用户明确要求时做”，等于把启发式的初判钉成结论。两个已复现的缺陷：无信号默认 M；`newDependency` 只看路径（`lib/classify.js#escalatorsOf`）。

## Goals / Non-Goals

**Goals:**

- S0（需求文本）的判断权交给模型，同时保留机械证据作为硬下限。
- 依赖升级按写入内容判定，版本号这类单点编辑不再升 L。
- `se status` 让“这个挡位是怎么来的”一眼可见。

**Non-Goals:**

- 不新增“未定级就不能写代码”的硬门禁；未改判时初判继续生效，避免模型漏判就卡死。
- 不改自主挡位（确认节奏）、TDD 门禁、面板与快照格式。
- 不放宽机械证据：assess、写盘、升级器仍然只能让挡位上升。

## Decisions

1. **初判可被模型改判（含下调），下调必须写理由。** 备选：只修规则（A 方案）——词表补不齐“等类型”，否决；无初判兜底、模型必须先定级（C 方案）——模型漏判会卡住流程，否决。初判保留为兜底，但明确标为未锁定。
2. **锁定点是 `se assess` 或第一次非 docs/openspec 写入，而不是“挡位真的升了”。** 代码已经写了，挡位判断就该冻结；否则模型可以在写盘后再下调。只写文档/openspec 不锁，因为写规格本来就是流程的一部分。
3. **不把“未定级”做成硬门禁。** 靠 `se status` 的下一步提示与技能规则推动模型定级；门禁继续只管既有 TDD 纪律，避免每轮强制额外调用与 strict 模式的额外出路。
4. **依赖升级按内容判定。** 锁文件/解析图（`pnpm-lock.yaml`、`package-lock.json`、`yarn.lock`、`go.sum`、`Cargo.lock`、`poetry.lock`、`Pipfile.lock`、`composer.lock`）保持路径一票升 L；`package.json`、`pyproject.toml`、`requirements*.txt` 通过比较依赖声明判断：`edit` 用旧内容套用替换后比较、`write` 读取旧内容后比较（`ctx.get('fs')`，不可用则退化）、`apply_patch` 看增删行里的依赖字段；都拿不到时只按变更文本出现依赖字段判断，不再仅凭路径升 L。备选“把 package.json 从升级器里删掉”会漏掉没有锁文件的项目，否决。
5. **发版词只改初判。** 它们进入弱信号表，不参与机械判定，也不覆盖更强信号。
6. **状态字段 additive。** `tierSource`、`heuristicTier`、`provisional` 新增到 `se status` 返回值；不改既有字段语义。

## Risks / Trade-offs

- [模型为省事选 S] → 机械证据锁定下调、理由写入 `overrides`、面板与 `se status` 可见；S 仍需红-绿与 evidence。
- [依赖条目级编辑漏升 L]（只改 `dependencies` 里一行且不写锁文件）→ 锁文件通常同时被改；无法比较时按变更文本关键字判断。宁可少升也不误升，符合本次目标。
- [旧内容读取失败（远端文件系统/权限）] → 退化为关键字判断，不阻塞写入。
- [`se tier` 下调要求理由] 是有意的摩擦；上调不要求理由。

## Migration Plan

无数据迁移：挡位状态是每轮派生缓存，重启即按新逻辑重建；旧配置字段不变。
