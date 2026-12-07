# Tasks · keep-panel-evidence

### T1 · 快照沿用同 change 证据

- [x] T1 快照沿用同 change 证据
- 文件: lib/state-file.js, test/state-file.mjs
- 动作: buildSnapshot 在 change 相同、本回合 evidence 全零、上一份 evidence 非零时沿用 previous.evidence 与 previous.missing；change 不同或本回合有证据时不沿用；先写失败测试
- 完成标准: `node test/state-file.mjs` 通过，且新增用例在修复前失败
- 依赖: 无
- 预期挡位: M
- 回滚: 还原 buildSnapshot 对 evidence/missing 的赋值

### T2 · 面板回归断言

- [x] T2 面板回归断言
- 文件: test/client.mjs
- 动作: 用 change 完成、证据红 2/绿 3、缺口为空的快照断言实现节点显示 红 2 · 绿 3、归档为 current，防止步骤切换后数字消失
- 完成标准: `node test/client.mjs` 通过
- 依赖: T1
- 预期挡位: S
- 回滚: 删除新增断言
