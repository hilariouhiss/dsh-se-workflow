# Tasks · hide-archived-change

### T1 · 面板校验 change 是否还在

- [x] T1 面板校验 change 是否还在
- 文件: client.js, test/client.mjs
- 动作: readState 读到带 change 的快照后读 `openspec/changes/<name>/.openspec.yaml`；NOT_FOUND 时清空 change/sections/evidence/missing/review；其它错误保留快照；补三个场景的测试
- 完成标准: `node test/client.mjs` 通过
- 依赖: 无
- 预期挡位: M
- 回滚: 删除 readState 的存在性校验与测试
