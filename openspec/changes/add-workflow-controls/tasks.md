# Tasks · add-workflow-controls

> Host 行为（T1–T4）→ Client UI、确认规则与收尾（T5–T10）。每批结束跑该批完成标准并停下验收；依赖关系见各任务。

### T1 · 配置字段与校验

- [x] T1 配置字段与校验
- 文件: index.js, test/config.mjs
- 动作: 在 `resolveConfig` 中加 `autonomy`（默认 `standard`）与 `autoOpenReview`（默认 `true`）；`autonomy` 仅接受三个枚举值，非法值在激活时抛错并列出合法值；`autoOpenReview` 统一为布尔；旧配置与既有字段保持不变
- 完成标准: `node test/config.mjs`
- 依赖: 无
- 预期挡位: M
- 回滚: 删除新增字段与校验，恢复原 `resolveConfig`

### T2 · 挡位状态、status 文本与技能

- [x] T2 挡位状态、status 文本与技能
- 文件: lib/autonomy.js, lib/tool.js, index.js, skills/se-rules/SKILL.md, skills/se-spec/SKILL.md, skills/se-tdd/SKILL.md, test/autonomy.mjs
- 动作: 新增 `lib/autonomy.js`（挡位枚举、标签、停点、prompt）；`lib/tool.js` 的 status 返回 `autonomy`/`autonomyLabel`/`stops` 并渲染；`index.js` 在 prompt 里追加挡位文本；三个技能把固定停点改为按挡位执行；测试覆盖三档停点、技能文本、status 文本与换挡位
- 完成标准: `node test/autonomy.mjs` 且 `node test/smoke.mjs`
- 依赖: T1
- 预期挡位: M
- 回滚: 恢复 state/tool/prompt 与三个技能文件

### T3 · 状态快照与 review 判定

- [x] T3 状态快照与 review 判定
- 文件: lib/state-file.js, test/state-file.mjs
- 动作: 新增快照组装与原子写（版本、内容变化时递增 revision、挡位/阶段/证据/缺口/change/偏差/autoOpenReview）；从 draft 段、刚写的 tasks、material 偏差派生 `review` 请求；路径限制在项目根内；写失败返回可读错误；不残留临时文件
- 完成标准: `node test/state-file.mjs`
- 依赖: T2
- 预期挡位: M
- 回滚: 删除 `lib/state-file.js` 与新增测试，恢复 sections/deviations 的导出

### T4 · 接入 sdd 工具

- [x] T4 接入 sdd 工具
- 文件: lib/tool.js, test/state-file.mjs
- 动作: 每个 `sdd` 动作成功后写快照，失败把 `snapshotError` 附在结果上（status/doctor 文本可见）；`status` 的返回值与文本包含挡位与停点；写盘失败不影响工具结果；工具集成验证放在 `test/state-file.mjs`（临时项目根）
- 完成标准: `node test/state-file.mjs` 且 `node test/integration.mjs`
- 依赖: T1, T2, T3
- 预期挡位: M
- 回滚: 移除工具内的快照调用，保留 `lib/state-file.js`

### T5 · Client 骨架与加载

- [x] T5 Client 骨架与加载
- 文件: package.json, client.js, test/client.mjs
- 动作: `package.json` 增加 `dsh.client`（web、immediately）与 client 导出；新增 `client.js` 用模块加载器注册；测试用假 `window.__ModuleLoader__` 加载并断言 id、inject、注册槽位
- 完成标准: `node test/client.mjs` 且 `node --check client.js`
- 依赖: T1
- 预期挡位: M
- 回滚: 删除 client.js 与 package.json 的 client 字段

### T6 · 配置页

- [x] T6 配置页
- 文件: client.js, test/client.mjs
- 动作: 注册 `plugins.row.config`，key 为 `@local/dsh-se-workflow#se-workflow`；渲染挡位单选与自动打开开关；保存调用 owner `form.mutate`；拿不到 `form` 时显示只读与 YAML 提示；字典内联在 client.js；补测试
- 完成标准: `node test/client.mjs`
- 依赖: T5
- 预期挡位: M
- 回滚: 删除配置页注册与文案，保留 client 骨架

### T7 · 工作流面板

- [x] T7 工作流面板
- 文件: client.js, test/client.mjs
- 动作: 注册 `se-workflow` 页签类型与 `sidebar.right.pane.tab` 主体；读 `.sdd/state.json`（1s，仅挂载时）；渲染挡位/阶段/证据/缺口/下一步/change/段/任务/偏差/待审列表；补纯函数测试
- 完成标准: `node test/client.mjs`
- 依赖: T3, T4, T5
- 预期挡位: M
- 回滚: 删除页签注册与面板组件

### T8 · 自动打开与收尾

- [x] T8 自动打开与收尾
- 文件: client.js, docs/DETAIL.md, docs/PLAN.md, locale/zh.json, locale/en.json, test/client.mjs
- 动作: 对新的 `(path, revision)` review 用文档预览打开并去重；`autoOpenReview` 关闭时只显示列表；更新 DETAIL/PLAN/插件描述；版本 0.5.0 已在 c61dca2；安装后手验新会话
- 完成标准: `node test/client.mjs` 且安装后新会话能看到配置页与“SDD 工作流”页签
- 依赖: T6, T7
- 预期挡位: M
- 回滚: 删除自动打开逻辑与文档/版本改动

### T9 · 结构化提问弹窗规则

- [x] T9 结构化提问弹窗规则
- 文件: skills/se-rules/SKILL.md, skills/se-spec/SKILL.md, skills/se-verify/SKILL.md, index.js, test/autonomy.mjs
- 动作: 在常驻规则、规格停点、收尾清单与系统 prompt 中明确：需要用户确认/选择时用结构化提问弹窗，不埋在正文；测试断言三个技能都包含该规则
- 完成标准: `node test/autonomy.mjs`
- 依赖: T2
- 预期挡位: S
- 回滚: 删除新增句子与测试断言

### T10 · 本地 link 安装的 CLI 解析

- [x] T10 本地 link 安装的 CLI 解析
- 文件: lib/doctor.js, test/cli.mjs
- 动作: `resolveCli` 先查插件包内 node_modules/.bin（本地目录安装时 openspec/codegraph 依赖在这里），再查 profile 的 .bin；tarball 安装仍走 profile 回退；补 `resolveCli` 断言
- 完成标准: `node test/cli.mjs` 且 `node test/actions.mjs`
- 依赖: 无
- 预期挡位: S
- 回滚: 恢复 `roots = [OWN_BIN]`
