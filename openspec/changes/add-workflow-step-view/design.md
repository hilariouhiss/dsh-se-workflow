# 设计：工作流步骤视图

## D1 · 六步与当前步

步骤顺序固定为：`triage`、`spec`、`tasks`、`implement`、`verify`、`archive`。

当前步按快照数据推导，优先级从高到低：

1. 无进行中的 change、无 draft/confirmed spec 段 → `triage`。
2. 有 draft spec 段 → `spec`。
3. 有 change 且 `done < total` → `tasks`。
4. 有 change 且 `done === total`：
   - 绿证据 > 0 且 `missing` 为空 → `archive`；
   - 否则 → `verify`。
5. `stage === 'verify'` → `verify`。
6. `stage` 为 `red` / `green` / `quick` → `implement`。
7. 其余 → `triage`。

状态：当前步之前为 `done`，当前步为 `current`，之后为 `pending`；S 挡的 `spec`/`tasks` 为 `skipped`，不因当前步在后而变成 `done`。

被否决的方案：按 `next` 文本动态生成节点（形态不稳定，难建立心智）；横向流程图（侧栏宽度不够）。

## D2 · 节点内容

每个节点：状态圆点 + 竖线 + 标题 + 一行细节。

| 步骤 | 细节 |
|---|---|
| 分诊 | `挡位 M` |
| 规格 | `2 已确认 · 1 草稿` |
| 任务 | `3/5` |
| 实现 | `红 1 · 绿 2` |
| 验证 | `缺口 validate、green-test` 或 `无缺口` |
| 归档 | `待归档` / `待验证后归档` / `无进行中的 change` |

复用现有 DSH 颜色/间距 token；当前节点加左侧高亮和浅色底，完成节点用勾，pending 降低不透明度。

## D3 · 保留待审与自动打开

节点替代原来的 overview/evidence/change 卡片；待审文档卡片保留在节点下方，手动“打开”和自动打开的去重逻辑不变。

## D4 · 测试

- 纯函数 `deriveSteps(state)` 覆盖：无 change、draft 段、任务未完成、验证/归档、S 挡跳过。
- `renderPanel` 断言六个 `data-step` 节点、当前步的 `data-status="current"`、细节文本、待审卡片仍在。
- 现有 loading/error、手动打开、自动打开测试保持通过。
