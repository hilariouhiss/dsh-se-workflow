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
const effectCleanups = [];
const fakeReact = {
  createElement(type, props, ...children) {
    return { type, props: props ?? {}, children };
  },
  useState(initial) {
    const value = typeof initial === 'function' ? initial() : initial;
    return [value, (next) => setterCalls.push(next)];
  },
  useEffect(fn) {
    const cleanup = fn();
    if (typeof cleanup === 'function') effectCleanups.push(cleanup);
  },
};

const module = spec.factory((id) => {
  if (id === 'react') return fakeReact;
  throw new Error(`unexpected require: ${id}`);
});
assert.ok(Array.isArray(module.inject), '提供 inject 服务列表');
for (const service of ['slots', 'sidebarRight', 'sidebarRightTabs', 'locale', 'shortcuts', 'remote', 'remote.workspaceFiles', 'configForms']) {
  assert.ok(module.inject.includes(service), `inject 包含 ${service}`);
}
assert.equal(typeof module.apply, 'function', 'apply 存在');

// --- config page registration ------------------------------------------------
const registrations = [];
const locales = [];
const tabTypes = [];
const shortcuts = [];
const openedTabs = [];
const openedResources = [];
const readPaths = [];
const closedTabs = [];
const commandTarget = { paneId: 'pane-1' };
const panelOpened = [];
let configValue = { autonomy: 'standard', autoOpenReview: true, panelPlacement: 'sidebar' };
const configListeners = new Set();
const configForm = {
  getSnapshot() {
    return { status: 'ready', writable: true, value: configValue, revision: 1 };
  },
  subscribe(listener) {
    configListeners.add(listener);
    return () => configListeners.delete(listener);
  },
};
function setConfigValue(value) {
  configValue = value;
  for (const listener of [...configListeners]) listener();
}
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
const watchRequests = [];
const remoteStreams = [];
function fakeRemoteStream(options) {
  remoteStreams.push(options);
  const iterator = options.open(new AbortController().signal)[Symbol.asyncIterator]();
  return {
    dispose() {
      return Promise.resolve(iterator.return ? iterator.return() : undefined);
    },
    [Symbol.asyncIterator]() {
      return {
        async next() {
          const next = await iterator.next();
          if (next.done) return { value: undefined, done: true };
          return { value: { value: next.value, accept() {} }, done: false };
        },
      };
    },
  };
}
const ctx = {
  effect(fn) {
    const dispose = fn();
    return typeof dispose === 'function' ? dispose : () => {};
  },
  slots: {
    inject(name, callback) {
      const dispose = callback();
      return typeof dispose === 'function' ? dispose : () => {};
    },
    register(options, component) {
      const entry = { options, component, active: true };
      registrations.push(entry);
      return () => {
        entry.active = false;
      };
    },
  },
  locale: {
    register(namespace, dictionary) {
      locales.push({ namespace, dictionary });
    },
    bind(namespace) {
      return (key) => {
        if (key === 'panelTitle') return 'WF 标题';
        return key;
      };
    },
  },
  sidebarRightTabs: {
    register(definition) {
      const entry = { ...definition, active: true };
      tabTypes.push(entry);
      return () => {
        entry.active = false;
      };
    },
  },
  sidebarRight: {
    openResource(address) {
      openedResources.push(address);
    },
    mounted: {
      getSnapshot: () => 'session-1',
    },
    openTabs: {
      getSnapshot: () => [{ sessionId: 'session-1', tabId: 'tab-1', kind: module.__test.PANEL_KIND }],
    },
    close(tabId) {
      closedTabs.push(tabId);
    },
    commandTarget() {
      return commandTarget;
    },
    openTabFromTarget(kind, target) {
      panelOpened.push({ kind, target });
    },
  },
  shortcuts: {
    register(definition) {
      const entry = { ...definition, active: true };
      shortcuts.push(entry);
      return () => {
        entry.active = false;
      };
    },
  },
  configForms: {
    get(id) {
      assert.equal(id, 'se-workflow');
      return configForm;
    },
  },
  sessions: {
    binding(sessionId) {
      return {
        session: {
          projections: {
            faceOf(key) {
              assert.equal(key, 'workingDirectory');
              return { getSnapshot: () => 'C:/work' };
            },
          },
        },
      };
    },
  },
  remote: {
    $stream(options) {
      return fakeRemoteStream(options);
    },
    workspaceFiles: {
      async read(sessionId, path) {
        readPaths.push(path);
        return { ok: true, value: { text: JSON.stringify(snapshot) } };
      },
      changes(sessionId, path) {
        watchRequests.push({ sessionId, path });
        return (async function* () {
          yield { kind: 'ready' };
        })();
      },
    },
  },
};
module.apply(ctx);

const config = registrations.find((entry) => entry.options.name === 'plugins.row.config');
assert.ok(config, '注册了 plugins.row.config');
assert.equal(config.options.key, 'dsh-se-workflow#se-workflow');
assert.equal(config.options.locale, 'seWorkflow');
assert.ok(
  registrations.some(
    (entry) =>
      entry.options.name === 'plugins.row.config' &&
      entry.options.key === '@local/dsh-se-workflow#se-workflow',
  ),
  '本地 link 安装名也能打开配置页',
);
const dictionary = locales.find((entry) => entry.namespace === 'seWorkflow').dictionary.zh;
assert.equal(dictionary.confirmPaceHint, undefined, '设置页不再复述确认节奏');
assert.equal(dictionary.autoOpenHint, undefined, '自动打开不再复述');
assert.equal(dictionary.panelDescription, '查看挡位、规格与验证进度', '入口有一行说明');
assert.equal(dictionary.shortcutNoSession, '先打开一个会话');
assert.equal(dictionary.reviewRecord, '审查中·结论未记录', '审查中缺口用可读文案');
assert.equal(dictionary.confirmPace, '确认节奏', '设置页用确认节奏');
assert.equal(dictionary.placement, '显示位置');
assert.equal(dictionary.placementSidebar, '右侧栏');
assert.equal(dictionary.placementInput, '输入框上方');
assert.equal(dictionary.supervised, '步步确认');
assert.equal(dictionary.standard, '关键点确认');
assert.equal(dictionary.delegated, '少打断');
assert.equal(dictionary.panelTitle, '软件工程工作流', '面板和插件同名');
assert.equal(dictionary.idleHint, '没有进行中的 change', '空闲提示不再带 se 指令');
assert.equal(dictionary.next, undefined, '不再有模型下一步标签');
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
    value: { autonomy: 'standard', autoOpenReview: true, panelPlacement: 'sidebar' },
    revision: 3,
  },
  mutate(ops, revision) {
    mutateCalls.push({ ops, revision });
    return Promise.resolve(true);
  },
};
const t = (key) => key;
const tree = config.component({ t, view: 'page', form });
assert.match(JSON.stringify(tree), /--dsw-alias-label-primary/, '配置页使用 DSH token');
assert.doesNotMatch(JSON.stringify(tree), /confirmPaceHint|autoOpenHint/, '设置页没有重复说明段');
assert.match(JSON.stringify(tree), /se-workflow-option/, '确认节奏用卡片式选项');
assert.match(JSON.stringify(tree), /se-workflow-switch/, '自动打开用开关');
const placementInputs = findAll(tree, (node) => node.type === 'input' && node.props?.['data-placement']);
assert.equal(placementInputs.length, 2, '显示位置用两张卡片');
assert.deepEqual(
  placementInputs.map((node) => node.props['data-placement']),
  ['sidebar', 'input'],
  '显示位置卡片列出侧栏与输入框',
);
const placementCards = findAll(tree, (node) => node.props?.['data-placement-card']);
assert.equal(placementCards.length, 2, '显示位置用两张卡片');
assert.equal(
  placementCards.filter((node) => node.props['data-selected'] === true).length,
  1,
  '只有一个显示位置选项高亮',
);
assert.equal(
  placementCards.find((node) => node.props['data-selected'] === true).props['data-placement-card'],
  'sidebar',
  '当前显示位置高亮',
);
const autoInput = findAll(tree, (node) => node.type === 'input' && node.props['data-auto-open'])[0];
assert.equal(autoInput.props.role, 'switch', '自动打开开关声明 switch 语义');
assert.equal(autoInput.props['aria-checked'], true, '自动打开开关暴露 aria-checked');
assert.ok(
  findAll(tree, (node) => node.props?.['data-selected'] === true).length > 0,
  '当前挡位选项高亮',
);

const delegated = findAll(tree, (node) => node.props?.['data-autonomy'] === 'delegated')[0];
assert.ok(delegated, '渲染挡位单选');
delegated.props.onChange();
assert.ok(
  setterCalls.some((value) => value && value.autonomy === 'delegated'),
  '选择挡位更新草稿',
);

const placementToInput = placementInputs.find((node) => node.props['data-placement'] === 'input');
placementToInput.props.onChange();
assert.ok(
  setterCalls.some((value) => value && value.panelPlacement === 'input'),
  '选择输入框位置更新草稿',
);

setterCalls.length = 0;
const defaultPlacementForm = {
  state: {
    status: 'ready',
    writable: true,
    value: { autonomy: 'standard', autoOpenReview: true },
    revision: 6,
  },
  mutate() {
    return Promise.resolve(true);
  },
};
const defaultPlacementTree = config.component({ t, view: 'page', form: defaultPlacementForm });
const defaultPlacementRadio = findAll(
  defaultPlacementTree,
  (node) => node.type === 'input' && node.props?.['data-placement'] === 'input',
)[0];
assert.equal(defaultPlacementRadio.props.checked, true, '未配置时默认选中输入框');

const save = findAll(tree, (node) => node.type === 'button')[0];
assert.ok(save, '渲染保存按钮');
await save.props.onClick();
assert.deepEqual(mutateCalls[0]?.ops, [
  { op: 'set', path: ['autonomy'], value: 'standard' },
  { op: 'set', path: ['autoOpenReview'], value: true },
  { op: 'set', path: ['panelPlacement'], value: 'sidebar' },
]);
assert.equal(mutateCalls[0]?.revision, 3, '写入带 revision');
assert.equal(typeof module.__test.configOps, 'function', '导出 configOps 供测试');
assert.equal(typeof module.__test.readDraft, 'function', '导出 readDraft 供测试');
assert.deepEqual(
  module.__test.configOps({ autonomy: 'delegated', autoOpenReview: false, panelPlacement: 'input' }),
  [
    { op: 'set', path: ['autonomy'], value: 'delegated' },
    { op: 'set', path: ['autoOpenReview'], value: false },
    { op: 'set', path: ['panelPlacement'], value: 'input' },
  ],
  '选中的显示位置随保存写回',
);
assert.equal(module.__test.readDraft({ state: { value: {} } }).panelPlacement, 'input');
assert.equal(
  module.__test.readDraft({ state: { value: { panelPlacement: 'sidebar' } } }).panelPlacement,
  'sidebar',
);

const readonly = config.component({ t, view: 'page', form: undefined });
assert.match(JSON.stringify(readonly), /readonly/, '无 form 时显示只读提示');

setterCalls.length = 0;
const rejectedForm = {
  state: { status: 'ready', writable: true, value: { autonomy: 'standard', autoOpenReview: true }, revision: 4 },
  mutate() {
    return Promise.resolve(false);
  },
};
const rejectedTree = config.component({ t, view: 'page', form: rejectedForm });
await findAll(rejectedTree, (node) => node.type === 'button')[0].props.onClick();
assert.ok(setterCalls.includes('rejected'), '宿主拒绝时显示原因');

setterCalls.length = 0;
const throwingForm = {
  state: { status: 'ready', writable: true, value: { autonomy: 'standard', autoOpenReview: true }, revision: 5 },
  mutate() {
    return Promise.reject(new Error('boom'));
  },
};
const throwingTree = config.component({ t, view: 'page', form: throwingForm });
await findAll(throwingTree, (node) => node.type === 'button')[0].props.onClick();
assert.ok(
  setterCalls.some((value) => typeof value === 'string' && value.includes('boom')),
  '异常时显示原始原因',
);

// --- guide entry: standard card, theme icon, description, shortcut -----------
const tabType = tabTypes.find((entry) => entry.kind === module.__test.PANEL_KIND);
assert.ok(tabType, '注册 se-workflow 页签类型');
const guideEntry = tabType.guide?.[0];
assert.ok(guideEntry, '注册右侧栏 guide 入口');
assert.equal(guideEntry.id, 'workflow');
assert.equal(guideEntry.order, 10);
assert.equal(guideEntry.title(), 'WF 标题');
assert.equal(guideEntry.description(), 'panelDescription');
assert.equal(guideEntry.commandId, 'se-workflow.open');
assert.equal(
  registrations.some((entry) => entry.options.name === 'sidebar.right.tab.guide.entry'),
  false,
  '入口使用标准 guide 卡片，不再自定义',
);
assert.equal(typeof guideEntry.icon, 'function', '入口提供图标组件');
const iconText = JSON.stringify(guideEntry.icon({ size: 22, className: 'se-icon' }));
assert.match(iconText, /var\(--dsw-alias-|currentColor/, '图标使用主题 token');
assert.doesNotMatch(iconText, /#1f2a44/, '图标不再写死暗色方块');
const shortcut = shortcuts.find((entry) => entry.id === 'se-workflow.open');
assert.ok(shortcut, '注册软件工程工作流快捷键');
assert.deepEqual(shortcut.defaults['web:windows'], { code: 'KeyS', modifiers: ['control', 'alt'] });
const handled = shortcut.resolve({ target: {} });
assert.equal(handled.status, 'handled');
handled.run();
assert.deepEqual(panelOpened, [{ kind: 'se-workflow', target: commandTarget }]);
ctx.sidebarRight.commandTarget = () => undefined;
assert.equal(shortcut.resolve({ target: {} }).status, 'blocked', '没有会话时阻止');

// --- tab title: icon precedes the label, like native tab types ----------------
const title = registrations.find(
  (entry) =>
    entry.options.name === 'sidebar.right.pane.tab.title' &&
    entry.options.key === module.__test.PANEL_ID,
);
assert.ok(title, '注册侧栏标签页标题');
const titleTree = title.component({
  useTabInfo: () => ({ tab: { title: '软件工程工作流' } }),
  t: (key) => (key === 'panelTitle' ? '软件工程工作流' : key),
});
assert.equal(Array.isArray(titleTree), true, '标签页标题由图标和文字组成');
assert.equal(titleTree[0].type, guideEntry.icon, '标签页标题复用同一个主题图标');
assert.equal(titleTree[0].props.size, 16, '标题图标使用原生的 16px');
assert.equal(titleTree[1], '软件工程工作流', '标签页标题跟面板同名');

// --- workflow panel type, body, and data read --------------------------------
assert.ok(module.__test, '提供测试用纯函数');
assert.equal(typeof tabType.title, 'function');
assert.equal(tabType.title(''), 'WF 标题');
assert.equal(tabType.guide?.[0]?.title(), 'WF 标题', '右侧栏 guide 入口可见');

const panel = registrations.find(
  (entry) =>
    entry.options.name === 'sidebar.right.pane.tab' &&
    entry.options.key === module.__test.PANEL_ID,
);
assert.ok(panel, '注册工作流面板 body');
assert.equal(panel.options.locale, 'seWorkflow', '面板注册声明 locale，槽位才会注入 t');
const injected = panel.options.inject('session-1');
assert.equal(injected.sessionId, 'session-1');
const read = await injected.readState('C:/work');
assert.equal(read.change.name, 'change-x', 'readState 解析状态快照');
assert.equal(readPaths[0], 'C:/work/.sdd/sessions/session-1.json', '读 live cwd 的会话快照');
injected.openReview('C:/work', 'openspec/changes/x/spec.md');
assert.deepEqual(openedResources, [
  'dsh-resource://file/session/session-1/C:/work/openspec/changes/x/spec.md',
]);
openedResources.length = 0;
injected.openReview('C:/work dir', 'a#b/spec.md');
assert.deepEqual(
  openedResources,
  ['dsh-resource://file/session/session-1/C:/work%20dir/a%23b/spec.md'],
  'resource address is component-encoded',
);
const fallbackRead = await injected.readState();
assert.equal(fallbackRead.change.name, 'change-x', '无 live root 时回退到相对快照');
assert.equal(readPaths.at(-2), '.sdd/sessions/session-1.json', '回退读取相对路径');
openedResources.length = 0;
injected.openReview(undefined, 'openspec/changes/x/spec.md');
assert.deepEqual(
  openedResources,
  ['dsh-resource://file/session/session-1/openspec/changes/x/spec.md'],
  '无 live root 时回退相对地址',
);
const sessionRead = ctx.remote.workspaceFiles.read;
const fallbackPaths = [];
ctx.remote.workspaceFiles.read = async (session, path) => {
  fallbackPaths.push(path);
  if (path.includes('/.sdd/sessions/')) return { ok: false, error: { code: 'NOT_FOUND' } };
  return sessionRead(session, path);
};
const legacy = await injected.readState('C:/work');
assert.equal(legacy.change.name, 'change-x', '旧版项目快照作为会话快照缺失时的回退');
assert.deepEqual(fallbackPaths, [
  'C:/work/.sdd/sessions/session-1.json',
  'C:/work/.sdd/state.json',
  'C:/work/openspec/changes/change-x/.openspec.yaml',
]);
ctx.remote.workspaceFiles.read = sessionRead;
const originalWorkspaceRead = ctx.remote.workspaceFiles.read;
ctx.remote.workspaceFiles.read = async () => ({ ok: false, error: { code: 'NOT_FOUND' } });
const idle = await injected.readState();
assert.equal(idle.idle, true, 'missing state file renders idle');
assert.equal(idle.change, null);

// 快照指向的 change 已归档/被删：面板必须回到空闲态。
ctx.remote.workspaceFiles.read = async (session, path) => {
  if (path.includes('/.sdd/sessions/')) return { ok: true, value: { text: JSON.stringify(snapshot) } };
  return { ok: false, error: { code: 'NOT_FOUND' } };
};
const archived = await injected.readState('C:/work');
assert.equal(archived.change, null, '已归档的 change 被清空');
assert.equal(module.__test.deriveSteps(archived).idle, true, '面板回到空闲态');

// change 还在：保留快照。
ctx.remote.workspaceFiles.read = async (session, path) => {
  if (path.includes('/.sdd/sessions/')) return { ok: true, value: { text: JSON.stringify(snapshot) } };
  if (path.endsWith('/openspec/changes/change-x/.openspec.yaml')) {
    return { ok: true, value: { text: 'schema: spec-driven' } };
  }
  return { ok: false, error: { code: 'NOT_FOUND' } };
};
const kept = await injected.readState('C:/work');
assert.equal(kept.change.name, 'change-x', 'change 还在时保留快照');

// 读取失败但不是 NOT_FOUND：不误判为空闲。
ctx.remote.workspaceFiles.read = async (session, path) => {
  if (path.includes('/.sdd/sessions/')) return { ok: true, value: { text: JSON.stringify(snapshot) } };
  return { ok: false, error: { code: 'EACCES' } };
};
const keptOnError = await injected.readState('C:/work');
assert.equal(keptOnError.change.name, 'change-x', '读取失败不误判为空闲');
ctx.remote.workspaceFiles.read = originalWorkspaceRead;

assert.equal(module.__test.reviewKey(snapshot), 'openspec/changes/x/spec.md@段 1 待确认');
assert.equal(
  module.__test.reviewKey({ ...snapshot, revision: 8 }),
  module.__test.reviewKey(snapshot),
  'revision 变化不重复打开同一 review',
);

const panelTree = module.__test.renderPanel(snapshot, null, t, () => {});
assert.match(JSON.stringify(panelTree), /change-x/, '面板渲染 change');
assert.doesNotMatch(JSON.stringify(panelTree), /写实现/, '面板不展示模型下一步');
assert.doesNotMatch(JSON.stringify(panelTree), /"next"/, '面板没有下一步标签');
assert.match(JSON.stringify(panelTree), /段 1 待确认/, '面板渲染待审项');
assert.match(
  JSON.stringify(module.__test.renderPanel(null, null, t, () => {})),
  /panelLoading/,
  '无快照时显示加载提示',
);

// --- step model and vertical nodes ------------------------------------------
assert.equal(typeof module.__test.deriveSteps, 'function', '提供 deriveSteps');
const stepOf = (model, key) => model.steps.find((step) => step.key === key);
const taskState = {
  ...snapshot,
  sections: { drafts: [], confirmed: [2] },
  stage: 'red',
  change: { name: 'change-x', done: 1, total: 3 },
};
const taskModel = module.__test.deriveSteps(taskState);
assert.equal(taskModel.current, 'tasks');
assert.equal(stepOf(taskModel, 'triage').status, 'done');
assert.equal(stepOf(taskModel, 'spec').status, 'done');
assert.equal(stepOf(taskModel, 'tasks').status, 'current');
assert.equal(stepOf(taskModel, 'implement').status, 'pending');

const draftModel = module.__test.deriveSteps(snapshot);
assert.equal(draftModel.current, 'spec', '有草稿段时规格为当前');
assert.equal(stepOf(draftModel, 'triage').status, 'done');
assert.equal(stepOf(draftModel, 'spec').status, 'current');
assert.equal(stepOf(draftModel, 'tasks').status, 'pending');

const verifyState = {
  ...snapshot,
  sections: { drafts: [], confirmed: [2] },
  stage: 'verify',
  change: { name: 'change-x', done: 3, total: 3 },
  evidence: { red: 1, green: 2, manual: 0 },
  missing: ['validate'],
};
const verifyModel = module.__test.deriveSteps(verifyState);
assert.equal(verifyModel.current, 'verify');
assert.equal(stepOf(verifyModel, 'implement').status, 'done');
assert.equal(stepOf(verifyModel, 'verify').status, 'current');
assert.equal(stepOf(verifyModel, 'archive').status, 'pending');

const reviewPending = { ...verifyState, missing: ['review-record'] };
const reviewPendingModel = module.__test.deriveSteps(reviewPending);
assert.equal(reviewPendingModel.current, 'verify', '审查中停在验证步');
const reviewPendingTree = module.__test.renderPanel(reviewPending, null, t, () => {});
const reviewPendingText = JSON.stringify(reviewPendingTree);
assert.match(reviewPendingText, /reviewRecord/, '审查中缺口显示可读文案');
assert.doesNotMatch(reviewPendingText, /review-record/, '审查中缺口不显示原始 id');

const archiveModel = module.__test.deriveSteps({ ...verifyState, missing: [] });
assert.equal(archiveModel.current, 'archive');
assert.equal(stepOf(archiveModel, 'verify').status, 'done');
assert.equal(stepOf(archiveModel, 'archive').status, 'current');

// 面板在验证/归档步仍然显示实现证据（快照保留证据后的回归）。
const verifyTree = module.__test.renderPanel(verifyState, null, t, () => {});
const verifyNodes = findAll(verifyTree, (node) => node.props?.['data-step']);
const implementDetail = JSON.stringify(
  verifyNodes.find((node) => node.props['data-step'] === 'implement'),
);
assert.match(implementDetail, /red 1/, '实现节点仍显示红证据');
assert.match(implementDetail, /green 2/, '实现节点仍显示绿证据');
const archiveTree = module.__test.renderPanel({ ...verifyState, missing: [] }, null, t, () => {});
const archiveImplement = findAll(archiveTree, (node) => node.props?.['data-step'] === 'implement');
assert.match(JSON.stringify(archiveImplement[0]), /red 1/, '进入归档后证据仍显示');

const quickModel = module.__test.deriveSteps({
  ...snapshot,
  tier: 's',
  stage: 'quick',
  sections: { drafts: [], confirmed: [] },
  change: null,
});
assert.equal(quickModel.idle, true, 'S 挡没有 change 时回到空闲态');
assert.equal(quickModel.current, 'triage');
const quickTree = module.__test.renderPanel(
  { ...snapshot, tier: 's', stage: 'quick', sections: { drafts: [], confirmed: [] }, change: null },
  null,
  t,
  () => {},
);
assert.equal(
  findAll(quickTree, (node) => node.props?.['data-step']).length,
  1,
  'S 挡没有 change 时只渲染一个节点',
);

const quickChangeModel = module.__test.deriveSteps({
  ...snapshot,
  tier: 's',
  stage: 'quick',
  sections: { drafts: [], confirmed: [] },
  change: { name: 'quick', done: 0, total: 2 },
});
assert.equal(quickChangeModel.current, 'implement', 'S 挡有 change 时直接进入实现');
assert.equal(stepOf(quickChangeModel, 'spec').status, 'skipped');
assert.equal(stepOf(quickChangeModel, 'tasks').status, 'skipped');

const emptyModel = module.__test.deriveSteps({
  ...snapshot,
  tier: 'm',
  stage: 'assess',
  sections: { drafts: [], confirmed: [] },
  change: null,
});
assert.equal(emptyModel.current, 'triage');
assert.equal(stepOf(emptyModel, 'triage').status, 'current');

const idleState = {
  ...snapshot,
  change: null,
  sections: { drafts: [], confirmed: [] },
  stage: 'verify',
  evidence: { red: 1, green: 1, manual: 0 },
  next: '跑完整测试 + se validate，确认影响面与 diff 一致，再 se archive。',
};
const idleModel = module.__test.deriveSteps(idleState);
assert.equal(idleModel.idle, true, '无进行中 change 的时间闲态');
assert.equal(idleModel.current, 'triage', '空闲时回到分诊');
assert.equal(stepOf(idleModel, 'verify').status, 'pending');
const idleTree = module.__test.renderPanel(idleState, null, t, () => {});
const idleNodes = findAll(idleTree, (node) => node.props?.['data-step']);
assert.equal(idleNodes.length, 1, '空闲只渲染一个节点，不进入六步流程');
assert.equal(idleNodes[0].props['data-step'], 'triage');
assert.equal(idleNodes[0].props['data-status'], 'waiting');
assert.match(JSON.stringify(idleTree), /data-idle/, '空闲态有独立标记');
assert.match(JSON.stringify(idleNodes[0]), /waitingTriage/, '空闲节点显示等待分诊');
const idleFooter = findAll(idleTree, (node) => node.props?.className === 'se-workflow-footer')[0];
assert.match(JSON.stringify(idleFooter), /confirmPace/, '空闲时也显示确认节奏');
assert.doesNotMatch(JSON.stringify(idleTree), /data-current-step/, '空闲不渲染六步列表');
assert.match(JSON.stringify(idleTree), /idleHint/, '空闲时显示没有进行中的 change');
assert.equal((JSON.stringify(idleTree).match(/idleHint/g) ?? []).length, 1, '空闲提示只出现一次');
assert.doesNotMatch(JSON.stringify(idleTree), /"next"/, '空闲态没有下一步行');
assert.doesNotMatch(JSON.stringify(idleTree), /跑完整测试/, '不显示上一轮的 archive 提示');

const taskTree = module.__test.renderPanel(taskState, null, t, () => {});
const taskNodes = findAll(taskTree, (node) => node.props?.['data-step']);
assert.equal(taskNodes.length, 6, '渲染六个步骤节点');
assert.equal(
  taskNodes.find((node) => node.props['data-step'] === 'tasks').props['data-status'],
  'current',
);
assert.match(JSON.stringify(taskTree), /1\/3/, '任务节点显示进度');
assert.match(JSON.stringify(taskTree), /change-x/, '任务节点显示 change 名');
const taskFooter = findAll(taskTree, (node) => node.props?.className === 'se-workflow-footer')[0];
assert.ok(taskFooter, '面板有底部状态区');
assert.match(JSON.stringify(taskFooter), /confirmPace/, '底部显示确认节奏');
assert.match(JSON.stringify(taskFooter), /standard/, '底部显示当前确认节奏');
const taskHeader = findAll(taskTree, (node) => node.props?.className === 'se-workflow-header')[0];
assert.ok(taskHeader, '有面板头');
const headerText = JSON.stringify(taskHeader);
assert.doesNotMatch(headerText, /changeSize|currentStage|autonomyLevel/, '右上角不重复状态');
const triageNode = taskNodes.find((node) => node.props['data-step'] === 'triage');
assert.match(JSON.stringify(triageNode), /changeSize tierM/, '分诊节点显示改动规模');

const styledPanel = JSON.stringify(module.__test.renderPanel(snapshot, null, t, () => {}));
assert.match(styledPanel, /--dsw-alias-label-primary/, '面板使用 DSH 主题色 token');
assert.match(styledPanel, /--dsw-radius-lg/, '面板使用 DSH 圆角 token');
assert.match(styledPanel, /se-workflow-step/, '面板用纵向步骤组织信息');
assert.doesNotMatch(styledPanel, /#[0-9a-f]{3,8}\b/i, '面板不写死十六进制颜色');
const manualOpened = [];
const reviewTree = module.__test.renderPanel(snapshot, null, t, (path) => manualOpened.push(path));
const reviewButton = findAll(reviewTree, (node) => node.props?.['data-open-review'])[0];
assert.ok(reviewButton, '面板提供手动打开按钮');
reviewButton.props.onClick();
assert.deepEqual(manualOpened, ['openspec/changes/x/spec.md']);

// --- panel mount: auto-open once, dedupe, and the off switch ----------------
const originalSetInterval = globalThis.setInterval;
let poll = null;
globalThis.setInterval = (fn) => {
  poll = fn;
  return 0;
};
const autoOpened = [];
let autoRevision = 101;
const autoProps = {
  t,
  readState: async () => ({
    ...snapshot,
    revision: autoRevision,
    review: { reason: '自动', path: 'auto.md' },
    autoOpenReview: true,
  }),
  openReview: (root, path) => autoOpened.push(path),
};
panel.component(autoProps);
await new Promise((resolve) => setTimeout(resolve, 10));
assert.deepEqual(autoOpened, ['auto.md'], '面板挂载后自动打开一次');
if (poll) {
  await poll();
  await new Promise((resolve) => setTimeout(resolve, 10));
}
assert.deepEqual(autoOpened, ['auto.md'], '同一 review 不重复打开');
autoRevision = 102;
if (poll) {
  await poll();
  await new Promise((resolve) => setTimeout(resolve, 10));
}
assert.deepEqual(autoOpened, ['auto.md'], '无关 revision 变化不重复打开同一 review');

// --- hidden documents pause polling ----------------------------------------
const originalDocument = globalThis.document;
const mockSetInterval = globalThis.setInterval;
let hiddenIntervals = 0;
globalThis.document = {
  visibilityState: 'hidden',
  addEventListener() {},
  removeEventListener() {},
};
globalThis.setInterval = () => {
  hiddenIntervals += 1;
  return 0;
};
panel.component(autoProps);
await new Promise((resolve) => setTimeout(resolve, 10));
assert.equal(hiddenIntervals, 0, 'hidden document does not start polling');
delete globalThis.document;
globalThis.setInterval = mockSetInterval;
if (originalDocument !== undefined) globalThis.document = originalDocument;

const projectionRoots = [];
const projectionOpened = [];
panel.component({
  ...autoProps,
  useProjection: (key) => {
    assert.equal(key, 'workingDirectory');
    return 'C:/hook';
  },
  readState: async (root) => {
    projectionRoots.push(root);
    return {
      ...snapshot,
      revision: 103,
      review: { reason: '投影', path: 'proj.md' },
      autoOpenReview: true,
    };
  },
  openReview: (root, path) => projectionOpened.push({ root, path }),
});
await new Promise((resolve) => setTimeout(resolve, 10));
assert.deepEqual(projectionRoots, ['C:/hook'], 'panel reads the workingDirectory projection');
assert.deepEqual(projectionOpened, [{ root: 'C:/hook', path: 'proj.md' }], 'auto-open carries the hook root');

const noOpen = [];
panel.component({
  ...autoProps,
  readState: async () => ({
    ...snapshot,
    revision: 102,
    review: { reason: '不自动', path: 'no.md' },
    autoOpenReview: false,
  }),
  openReview: (root, path) => noOpen.push(path),
});
await new Promise((resolve) => setTimeout(resolve, 10));
assert.deepEqual(noOpen, [], '关闭自动打开时不打开');

const warnings = [];
const originalWarn = console.warn;
console.warn = (...args) => warnings.push(args);
setterCalls.length = 0;
panel.component({
  ...autoProps,
  readState: async () => ({
    ...snapshot,
    revision: 103,
    review: { reason: '失败', path: 'fail.md' },
    autoOpenReview: true,
  }),
  openReview: () => {
    throw new Error('preview missing');
  },
});
await new Promise((resolve) => setTimeout(resolve, 10));
assert.ok(
  warnings.some((args) => String(args[0]).includes('auto-open')),
  '自动打开失败时记录警告',
);
assert.ok(
  !setterCalls.includes('autoOpenFailed'),
  '自动打开失败不把整个面板换成错误页',
);
console.warn = originalWarn;

// --- placement: exclusive sidebar vs input dock -----------------------------
const activeOf = (list) => list.filter((entry) => entry.active !== false);
assert.ok(
  activeOf(registrations).some((entry) => entry.options.name === 'sidebar.right.pane.tab'),
  '侧栏模式注册工作流页签',
);
assert.equal(
  activeOf(registrations).some((entry) => entry.options.name === 'conversation.input.dock'),
  false,
  '侧栏模式不注册输入框面板',
);
setConfigValue({ ...configValue, panelPlacement: 'input' });
assert.equal(
  activeOf(registrations).some((entry) => entry.options.name === 'sidebar.right.pane.tab'),
  false,
  '输入框模式注销工作流页签',
);
assert.equal(
  activeOf(registrations).some((entry) => entry.options.name === 'sidebar.right.pane.tab.title'),
  false,
  '输入框模式注销页签标题',
);
assert.equal(
  activeOf(tabTypes).some((entry) => entry.kind === module.__test.PANEL_KIND),
  false,
  '输入框模式注销右侧栏页签类型',
);
assert.equal(
  activeOf(shortcuts).some((entry) => entry.id === 'se-workflow.open'),
  false,
  '输入框模式注销快捷键',
);
const dockEntry = activeOf(registrations).find(
  (entry) => entry.options.name === 'conversation.input.dock',
);
assert.ok(dockEntry, '输入框模式注册 dock');
assert.equal(dockEntry.options.locale, 'seWorkflow', 'dock 声明 locale');
assert.deepEqual(closedTabs, ['tab-1'], '切到输入框时关闭已打开的侧栏页签');
const dockInjected = dockEntry.options.inject('session-1');
assert.equal(dockInjected.sessionId, 'session-1');
const dockRead = await dockInjected.readState('C:/work');
assert.equal(dockRead.change.name, 'change-x', 'dock 复用快照读取');
setConfigValue({ panelPlacement: 'sidebar' });
assert.ok(
  activeOf(registrations).some((entry) => entry.options.name === 'sidebar.right.pane.tab'),
  '切回侧栏恢复页签',
);
assert.ok(
  activeOf(tabTypes).some((entry) => entry.kind === module.__test.PANEL_KIND),
  '切回侧栏恢复页签类型',
);
assert.ok(
  activeOf(shortcuts).some((entry) => entry.id === 'se-workflow.open'),
  '切回侧栏恢复快捷键',
);
assert.equal(
  activeOf(registrations).some((entry) => entry.options.name === 'conversation.input.dock'),
  false,
  '切回侧栏注销 dock',
);
setConfigValue({});
assert.ok(
  activeOf(registrations).some((entry) => entry.options.name === 'conversation.input.dock'),
  '缺省配置回退到输入框',
);

// --- input dock: collapsed row, expanded body, idle and error --------------
assert.equal(typeof module.__test.renderDock, 'function', '提供 renderDock');
const dockToggled = [];
const collapsedDock = module.__test.renderDock(
  taskState,
  null,
  t,
  () => {},
  false,
  () => dockToggled.push(1),
);
assert.ok(collapsedDock, '有流程时渲染输入框面板');
const dockHead = findAll(collapsedDock, (node) => node.props?.className === 'se-workflow-dock-head')[0];
assert.ok(dockHead, '面板有一行标题');
assert.match(JSON.stringify(dockHead), /panelTitle/, '收起行显示工作流标题');
assert.equal(dockHead.props['aria-expanded'], false, '收起行声明 aria-expanded=false');
assert.match(JSON.stringify(dockHead), /tasks/, '收起行显示当前步骤');
assert.match(JSON.stringify(dockHead), /change-x/, '收起行显示当前步骤细节');
assert.doesNotMatch(
  JSON.stringify(collapsedDock),
  /"data-step"/,
  '收起时不渲染六步节点',
);
dockHead.props.onClick();
assert.equal(dockToggled.length, 1, '点击标题切换展开');
const expandedDock = module.__test.renderDock(taskState, null, t, () => {}, true, () => {});
const dockSteps = findAll(expandedDock, (node) => node.props?.['data-step']);
assert.equal(dockSteps.length, 6, '展开显示六步节点');
const expandedHead = findAll(expandedDock, (node) => node.props?.className === 'se-workflow-dock-head')[0];
assert.equal(expandedHead.props['aria-expanded'], true, '展开行声明 aria-expanded=true');
const dockReviewButton = findAll(expandedDock, (node) => node.props?.['data-open-review'])[0];
assert.ok(dockReviewButton, '展开显示待审文档卡片');
const dockReviewOpened = [];
const expandedReviewDock = module.__test.renderDock(
  taskState,
  null,
  t,
  (path) => dockReviewOpened.push(path),
  true,
  () => {},
);
findAll(expandedReviewDock, (node) => node.props?.['data-open-review'])[0].props.onClick();
assert.deepEqual(dockReviewOpened, ['openspec/changes/x/spec.md'], '待审文档可手动打开');
const dockBody = findAll(expandedDock, (node) => node.props?.className === 'se-workflow-dock-body')[0];
assert.ok(dockBody, '展开有滚动区');
assert.doesNotMatch(JSON.stringify(dockBody), /se-workflow-footer/, '底部状态固定在滚动区外');
assert.match(JSON.stringify(expandedDock), /se-workflow-footer/, '展开显示底部状态');
assert.equal(
  module.__test.renderDock(idleState, null, t, () => {}, false, () => {}),
  null,
  '空闲时输入框面板不渲染',
);
assert.equal(
  module.__test.renderDock(undefined, null, t, () => {}, false, () => {}),
  null,
  '加载时不闪出空面板',
);
const dockError = module.__test.renderDock(null, 'EACCES', t, () => {}, false, () => {});
assert.match(JSON.stringify(dockError), /panelError/, '读取失败显示一行错误');
assert.match(JSON.stringify(dockError), /EACCES/, '错误带原始原因');
assert.equal(
  findAll(dockError, (node) => node.props?.className === 'se-workflow-dock-error')[0].props.title,
  'EACCES',
  '错误行带完整原因提示',
);
const dockOpened = [];
const dockComponent = activeOf(registrations).find(
  (entry) => entry.options.name === 'conversation.input.dock',
).component;
dockComponent({
  t,
  readState: async () => ({
    ...snapshot,
    revision: 201,
    review: { reason: 'dock', path: 'dock.md' },
    autoOpenReview: true,
  }),
  openReview: (root, path) => dockOpened.push(path),
});
await new Promise((resolve) => setTimeout(resolve, 10));
assert.deepEqual(dockOpened, ['dock.md'], '输入框面板自动打开待审文档');

// --- event-driven refresh: watch is the main path, poll is the fallback -----
function createWatchController() {
  const state = { calls: 0, disposed: 0, roots: [], streams: [] };
  return {
    state,
    push(frame) {
      const stream = state.streams.at(-1);
      if (stream) stream.push(frame);
    },
    watch(root) {
      state.calls += 1;
      state.roots.push(root);
      const frames = [];
      const waiters = [];
      let closed = false;
      const wake = () => {
        for (const resolve of waiters.splice(0)) resolve();
      };
      const stream = {
        push(frame) {
          frames.push({ value: frame, accept() {} });
          wake();
        },
        dispose() {
          state.disposed += 1;
          closed = true;
          wake();
          return Promise.resolve();
        },
        [Symbol.asyncIterator]() {
          return {
            async next() {
              for (;;) {
                const item = frames.shift();
                if (item) return { value: item, done: false };
                if (closed) return { value: undefined, done: true };
                await new Promise((resolve) => waiters.push(resolve));
              }
            },
            async return() {
              closed = true;
              wake();
              return { value: undefined, done: true };
            },
          };
        },
      };
      state.streams.push(stream);
      return stream;
    },
  };
}

const watchSetInterval = globalThis.setInterval;
const watchClearInterval = globalThis.clearInterval;
let watchPolls = 0;
globalThis.setInterval = () => {
  watchPolls += 1;
  return 0;
};
globalThis.clearInterval = () => {};

const primaryWatch = createWatchController();
const primaryReads = [];
const primaryBefore = effectCleanups.length;
panel.component({
  t,
  useProjection: () => 'C:/hook',
  readState: async (root) => {
    primaryReads.push(root);
    return { ...snapshot, revision: 900, review: null };
  },
  openReview: () => {},
  watchState: primaryWatch.watch,
});
await new Promise((resolve) => setTimeout(resolve, 10));
assert.equal(primaryWatch.state.calls, 1, '挂载后订阅快照变更流');
assert.deepEqual(primaryWatch.state.roots, ['C:/hook'], '订阅使用工作目录投影');
assert.equal(primaryReads.length, 1, '挂载先读一次快照');
assert.equal(watchPolls, 0, '有变更流时不启动轮询');
primaryWatch.push({ kind: 'ready' });
primaryWatch.push({
  kind: 'change',
  change: { absolutePath: 'C:/hook/.sdd/sessions/session-1.json', version: 2 },
});
await new Promise((resolve) => setTimeout(resolve, 10));
assert.equal(primaryReads.length, 2, '收到 change 帧后重读快照');
const primaryCleanup = effectCleanups[primaryBefore];
assert.equal(typeof primaryCleanup, 'function', '面板注册清理函数');
primaryCleanup();
assert.equal(primaryWatch.state.disposed, 1, '卸载时释放变更流');

watchPolls = 0;
const fallbackReads = [];
const fallbackBefore = effectCleanups.length;
panel.component({
  t,
  useProjection: () => 'C:/hook',
  readState: async () => {
    fallbackReads.push(1);
    return { ...snapshot, revision: 901, review: null };
  },
  openReview: () => {},
  watchState: () => null,
});
await new Promise((resolve) => setTimeout(resolve, 10));
assert.equal(watchPolls, 1, '没有变更流时退回轮询');
assert.equal(fallbackReads.length, 1, '退化路径仍读一次快照');
effectCleanups[fallbackBefore]();

watchPolls = 0;
const throwingBefore = effectCleanups.length;
panel.component({
  t,
  useProjection: () => 'C:/hook',
  readState: async () => ({ ...snapshot, revision: 902, review: null }),
  openReview: () => {},
  watchState: () => {
    throw new Error('watch unavailable');
  },
});
await new Promise((resolve) => setTimeout(resolve, 10));
assert.equal(watchPolls, 1, '变更流抛错时退回轮询');
effectCleanups[throwingBefore]();

// 订阅建立后宿主才拒绝（SSH 的 watch-unsupported）：迭代报错也要退回轮询。
watchPolls = 0;
const erroringReads = [];
const erroringBefore = effectCleanups.length;
panel.component({
  t,
  useProjection: () => 'C:/hook',
  readState: async () => {
    erroringReads.push(1);
    return { ...snapshot, revision: 904, review: null };
  },
  openReview: () => {},
  watchState: () => ({
    dispose() {
      return Promise.resolve();
    },
    [Symbol.asyncIterator]() {
      return {
        async next() {
          throw new Error('workspace-file/watch-unsupported');
        },
      };
    },
  }),
});
await new Promise((resolve) => setTimeout(resolve, 10));
assert.equal(watchPolls, 1, '变更流报错时退回轮询');
assert.equal(erroringReads.length, 1, '报错前的首读保留');
effectCleanups[erroringBefore]();

const previousDocument = globalThis.document;
const visibilityListeners = new Set();
globalThis.document = {
  visibilityState: 'hidden',
  addEventListener(type, listener) {
    if (type === 'visibilitychange') visibilityListeners.add(listener);
  },
  removeEventListener(type, listener) {
    if (type === 'visibilitychange') visibilityListeners.delete(listener);
  },
};
const hiddenWatch = createWatchController();
const hiddenReads = [];
const hiddenBefore = effectCleanups.length;
panel.component({
  t,
  useProjection: () => null,
  readState: async () => {
    hiddenReads.push(1);
    return { ...snapshot, revision: 903, review: null };
  },
  openReview: () => {},
  watchState: hiddenWatch.watch,
});
await new Promise((resolve) => setTimeout(resolve, 10));
assert.equal(hiddenReads.length, 0, '页面隐藏时不读快照');
assert.equal(hiddenWatch.state.calls, 0, '页面隐藏时不订阅变更流');
globalThis.document.visibilityState = 'visible';
for (const listener of visibilityListeners) listener();
await new Promise((resolve) => setTimeout(resolve, 10));
assert.equal(hiddenReads.length, 1, '重新可见时立即读快照');
assert.equal(hiddenWatch.state.calls, 1, '重新可见时恢复订阅');
effectCleanups[hiddenBefore]();
if (previousDocument === undefined) delete globalThis.document;
else globalThis.document = previousDocument;
globalThis.setInterval = watchSetInterval;
globalThis.clearInterval = watchClearInterval;

// apply 层：watchState 订阅当前会话的快照路径
const probeStream = injected.watchState('C:/work');
assert.ok(probeStream, '注入 watchState 并返回变更流');
const probeIterator = probeStream[Symbol.asyncIterator]();
const probeFirst = await probeIterator.next();
assert.equal(probeFirst.value.value.kind, 'ready', '变更流先给 ready 帧');
assert.deepEqual(
  watchRequests.at(-1),
  { sessionId: 'session-1', path: 'C:/work/.sdd/sessions/session-1.json' },
  'watchState 订阅当前会话快照',
);
await probeStream.dispose();
const savedStreamMethod = ctx.remote.$stream;
delete ctx.remote.$stream;
assert.equal(injected.watchState('C:/work'), null, '宿主没有变更流时返回 null');
ctx.remote.$stream = savedStreamMethod;

const originalClearInterval = globalThis.clearInterval;
let cleared = 0;
globalThis.clearInterval = () => {
  cleared += 1;
};
for (const cleanup of effectCleanups) cleanup();
assert.ok(cleared >= 1, '卸载时清理轮询');
globalThis.clearInterval = originalClearInterval;
globalThis.setInterval = originalSetInterval;

console.log('client tests passed');
