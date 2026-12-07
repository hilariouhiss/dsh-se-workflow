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
const tabTypes = [];
const openedTabs = [];
const openedResources = [];
const snapshot = {
  revision: 7,
  tier: 'm',
  tierName: 'M',
  stage: 'red',
  autonomy: 'standard',
  autonomyLabel: '标准',
  next: '写实现',
  evidence: { red: 1, green: 0, manual: 0 },
  missing: ['green-test'],
  change: { name: 'change-x', done: 1, total: 3 },
  sections: { drafts: [1], confirmed: [2] },
  deviations: [{ id: 'D1' }],
  review: { reason: '段 1 待确认', path: 'openspec/changes/x/spec.md' },
  autoOpenReview: true,
};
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
  sidebarRightTabs: {
    register(definition) {
      tabTypes.push(definition);
      return () => {};
    },
  },
  sidebarRight: {
    openTab(kind) {
      openedTabs.push(kind);
    },
    openResource(address) {
      openedResources.push(address);
    },
  },
  remote: {
    workspaceFiles: {
      async read() {
        return { ok: true, value: { text: JSON.stringify(snapshot) } };
      },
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

// --- workflow panel type, body, and data read --------------------------------
assert.ok(module.__test, '提供测试用纯函数');
const tabType = tabTypes.find((entry) => entry.kind === module.__test.PANEL_KIND);
assert.ok(tabType, '注册 se-workflow 页签类型');
assert.equal(typeof tabType.title, 'function');
assert.equal(tabType.title(''), 'SDD 工作流');
assert.equal(tabType.guide?.[0]?.title(), 'SDD 工作流', '右侧栏 guide 入口可见');

const panel = registrations.find(
  (entry) =>
    entry.options.name === 'sidebar.right.pane.tab' &&
    entry.options.key === module.__test.PANEL_ID,
);
assert.ok(panel, '注册工作流面板 body');
const injected = panel.options.inject('session-1');
assert.equal(injected.sessionId, 'session-1');
const read = await injected.readState();
assert.equal(read.change.name, 'change-x', 'readState 解析状态快照');
injected.openReview('openspec/changes/x/spec.md');
assert.deepEqual(openedResources, [
  'dsh-resource://file/session/session-1/openspec/changes/x/spec.md',
]);
assert.equal(module.__test.reviewKey(snapshot), 'openspec/changes/x/spec.md@7');
assert.notEqual(
  module.__test.reviewKey({ ...snapshot, revision: 8 }),
  module.__test.reviewKey(snapshot),
  'revision 变化后允许再次打开',
);

const openPanel = findAll(tree, (node) => node.type === 'button' && node.children?.[0] === 'openPanel')[0];
assert.ok(openPanel, '配置页提供打开面板按钮');
openPanel.props.onClick();
assert.deepEqual(openedTabs, ['se-workflow'], '打开右侧栏工作流页签');

const panelTree = module.__test.renderPanel(snapshot, null, t);
assert.match(JSON.stringify(panelTree), /change-x/, '面板渲染 change');
assert.match(JSON.stringify(panelTree), /段 1 待确认/, '面板渲染待审项');
assert.match(
  JSON.stringify(module.__test.renderPanel(null, null, t)),
  /panelLoading/,
  '无快照时显示加载提示',
);

console.log('client tests passed');
