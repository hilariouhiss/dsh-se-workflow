/** Client half: Web module-loader contract, config page, and package manifest. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));

assert.equal(pkg.dsh?.client?.platform, 'web', 'dsh.client.platform 必须是 web');
assert.equal(pkg.dsh.client.immediately, true, 'dsh.client.immediately');
assert.ok(Array.isArray(pkg.dsh.client.inject), 'dsh.client.inject 是数组');
assert.ok(pkg.exports['./client'], '导出 ./client');
assert.ok(pkg.files.includes('client.js'), 'files 包含 client.js');

const loaded = [];
globalThis.window = {
  __ModuleLoader__: {
    load(spec) {
      loaded.push(spec);
    },
  },
};

await import(new URL('client.js', root).href);
assert.equal(loaded.length, 1, '只加载一次模块');
const spec = loaded[0];
assert.equal(spec.id, pkg.name, '模块 id 等于包名');
assert.equal(typeof spec.factory, 'function', 'factory 存在');

const setterCalls = [];
const fakeReact = {
  createElement(type, props, ...children) {
    return { type, props: props ?? {}, children };
  },
  useState(initial) {
    const value = typeof initial === 'function' ? initial() : initial;
    return [value, (next) => setterCalls.push(next)];
  },
};

const module = spec.factory((id) => {
  if (id === 'react') return fakeReact;
  throw new Error(`unexpected require: ${id}`);
});
assert.ok(Array.isArray(module.inject), '提供 inject 服务列表');
for (const service of ['slots', 'sidebarRight', 'sidebarRightTabs', 'locale', 'remote', 'remote.workspaceFiles']) {
  assert.ok(module.inject.includes(service), `inject 包含 ${service}`);
}
assert.equal(typeof module.apply, 'function', 'apply 存在');

// --- config page registration ------------------------------------------------
const registrations = [];
const locales = [];
const ctx = {
  effect(fn) {
    const dispose = fn();
    return typeof dispose === 'function' ? dispose : () => {};
  },
  slots: {
    inject(name, callback) {
      callback();
      return () => {};
    },
    register(options, component) {
      registrations.push({ options, component });
      return () => {};
    },
  },
  locale: {
    register(namespace, dictionary) {
      locales.push({ namespace, dictionary });
    },
  },
};
module.apply(ctx);

const config = registrations.find((entry) => entry.options.name === 'plugins.row.config');
assert.ok(config, '注册了 plugins.row.config');
assert.equal(config.options.key, '@local/dsh-se-workflow#se-workflow');
assert.equal(config.options.locale, 'seWorkflow');
assert.ok(
  locales.some((entry) => entry.namespace === 'seWorkflow' && entry.dictionary.zh && entry.dictionary.en),
  '注册中英文案',
);
assert.equal(typeof config.component, 'function');

function findAll(node, predicate, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (predicate(node)) out.push(node);
  for (const child of node.children ?? []) findAll(child, predicate, out);
  return out;
}

const mutateCalls = [];
const form = {
  state: {
    status: 'ready',
    writable: true,
    value: { autonomy: 'standard', autoOpenReview: true },
    revision: 3,
  },
  mutate(ops, revision) {
    mutateCalls.push({ ops, revision });
    return Promise.resolve(true);
  },
};
const t = (key) => key;
const tree = config.component({ t, view: 'page', form });

const delegated = findAll(tree, (node) => node.props?.['data-autonomy'] === 'delegated')[0];
assert.ok(delegated, '渲染挡位单选');
delegated.props.onChange();
assert.ok(
  setterCalls.some((value) => value && value.autonomy === 'delegated'),
  '选择挡位更新草稿',
);

const save = findAll(tree, (node) => node.type === 'button')[0];
assert.ok(save, '渲染保存按钮');
await save.props.onClick();
assert.deepEqual(mutateCalls[0]?.ops, [
  { op: 'set', path: ['autonomy'], value: 'standard' },
  { op: 'set', path: ['autoOpenReview'], value: true },
]);
assert.equal(mutateCalls[0]?.revision, 3, '写入带 revision');

const readonly = config.component({ t, view: 'page', form: undefined });
assert.match(JSON.stringify(readonly), /readonly/, '无 form 时显示只读提示');

console.log('client tests passed');
