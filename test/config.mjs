/** Config defaults and validation for the plugin row. */
import assert from 'node:assert/strict';

import { Config, resolveConfig } from '../index.js';

// 插件管理器只有在导出 Config schema 时才提供可写配置表单。
assert.ok(Config, '导出 Config schema');
const read = (value) =>
  value && typeof value === 'object' && typeof value.get === 'function' ? value.get() : value;
const schemaDefaults = Config({});
assert.equal(read(schemaDefaults.autonomy), 'standard', 'schema 默认挡位');
assert.equal(read(schemaDefaults.autoOpenReview), true, 'schema 默认自动打开');
assert.equal(read(schemaDefaults.panelPlacement), 'input', 'schema 默认显示在输入框上方');
assert.equal(schemaDefaults.enforce, 'warn', 'schema 默认 enforce');
assert.equal(read(Config({ autonomy: 'delegated' }).autonomy), 'delegated');
assert.equal(read(Config({ panelPlacement: 'sidebar' }).panelPlacement), 'sidebar');

// 设置表单只投影 volatile 字段：这两个字段必须可热更新，否则插件管理器不显示表单。
assert.equal(Config.dict?.autonomy?.meta?.volatile, true, 'autonomy 是 volatile');
assert.equal(Config.dict?.autoOpenReview?.meta?.volatile, true, 'autoOpenReview 是 volatile');
assert.equal(Config.dict?.panelPlacement?.meta?.volatile, true, 'panelPlacement 是 volatile');
const wrapped = resolveConfig({
  autonomy: { get: () => 'delegated' },
  autoOpenReview: { get: () => false },
  panelPlacement: { get: () => 'sidebar' },
});
assert.equal(wrapped.autonomy, 'delegated', 'resolveConfig 读取 volatile autonomy');
assert.equal(wrapped.autoOpenReview, false, 'resolveConfig 读取 volatile autoOpenReview');
assert.equal(wrapped.panelPlacement, 'sidebar', 'resolveConfig 读取 volatile panelPlacement');

// 缺省配置：新增字段有默认值，既有默认值不变。
const defaults = resolveConfig(undefined);
assert.equal(defaults.autonomy, 'standard', '默认挡位是 standard');
assert.equal(defaults.autoOpenReview, true, '默认自动打开待审文档');
assert.equal(defaults.panelPlacement, 'input', '默认显示在输入框上方');
assert.equal(defaults.enforce, 'warn', '既有默认值保持不变');

// 旧配置：没有新字段时补默认值，已有字段与 tiers 合并保留。
const legacy = resolveConfig({ enforce: 'strict', tiers: { mediumFiles: 3 } });
assert.equal(legacy.enforce, 'strict');
assert.equal(legacy.tiers.mediumFiles, 3);
assert.equal(legacy.tiers.largeFiles, 6, '未提供的 tiers 字段保留默认');
assert.equal(legacy.autonomy, 'standard', '旧配置补默认挡位');
assert.equal(legacy.autoOpenReview, true, '旧配置补默认自动打开');
assert.equal(legacy.panelPlacement, 'input', '旧配置补默认显示位置');

// 合法取值。
assert.equal(resolveConfig({ autonomy: 'delegated' }).autonomy, 'delegated');
assert.equal(resolveConfig({ autoOpenReview: false }).autoOpenReview, false);
assert.equal(resolveConfig({ panelPlacement: 'sidebar' }).panelPlacement, 'sidebar');

// 非法取值在激活时拒绝，并指出字段与合法值。
assert.throws(
  () => resolveConfig({ autonomy: 'yolo' }),
  /supervised.*standard.*delegated/,
  '错误里应列出合法取值',
);
for (const bad of ['Standard', 1, null]) {
  assert.throws(() => resolveConfig({ autonomy: bad }), /autonomy/, `非法挡位 ${String(bad)} 应拒绝`);
}
assert.throws(() => resolveConfig({ autoOpenReview: 'yes' }), /autoOpenReview/, '非布尔自动打开应拒绝');
assert.throws(
  () => resolveConfig({ panelPlacement: 'floating' }),
  /panelPlacement.*sidebar.*input/,
  '非法显示位置应列出合法取值',
);

// 未知字段保留，null 等同缺省。
assert.equal(resolveConfig({ foo: 1 }).foo, 1);
assert.equal(resolveConfig(null).autonomy, 'standard');

// 输入对象不被修改。
const raw = { autonomy: 'supervised' };
resolveConfig(raw);
assert.deepEqual(raw, { autonomy: 'supervised' });

console.log('config tests passed');
