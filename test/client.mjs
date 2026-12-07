/** Client half: Web module-loader contract and package manifest. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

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

const module = spec.factory((id) => {
  throw new Error(`unexpected require: ${id}`);
});
assert.ok(Array.isArray(module.inject), '提供 inject 服务列表');
for (const service of ['slots', 'sidebarRight', 'sidebarRightTabs', 'locale', 'remote', 'remote.workspaceFiles']) {
  assert.ok(module.inject.includes(service), `inject 包含 ${service}`);
}
assert.equal(typeof module.apply, 'function', 'apply 存在');
module.apply({});

console.log('client tests passed');
