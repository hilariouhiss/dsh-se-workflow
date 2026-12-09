/** CLI resolution and the packaged codegraph MCP entry. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { resolveCli } from '../lib/doctor.js';

assert.match(
  resolveCli('openspec'),
  /node_modules[\\/]\.bin[\\/]openspec/,
  'openspec 应从插件包内 node_modules/.bin 解析',
);
assert.match(
  resolveCli('codegraph'),
  /node_modules[\\/]\.bin[\\/]codegraph/,
  'codegraph 应从插件包内 node_modules/.bin 解析',
);

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
assert.ok(pkg.files.includes('bin'), 'package files include the MCP wrapper');

const wrapper = fileURLToPath(new URL('../bin/codegraph-mcp.js', import.meta.url));
const version = spawnSync(process.execPath, [wrapper, '--version'], { encoding: 'utf8', timeout: 60_000 });
assert.equal(version.status, 0, `packaged codegraph wrapper failed: ${version.stderr}`);
assert.match(`${version.stdout}${version.stderr}`, /\d+\.\d+/, 'wrapper forwards argv to the bundled CLI');

const patch = readFileSync(new URL('../cordis.patch.yml', import.meta.url), 'utf8');
assert.doesNotMatch(patch, /[A-Za-z]:[\\/]/, 'patch must not hardcode one machine\'s absolute path');
assert.match(patch, /bin\/codegraph-mcp\.js/, 'patch starts the packaged wrapper');
const expression = patch.match(/- !!js "([^"]+)"/)?.[1];
assert.ok(expression, 'patch carries a dynamic wrapper path');
const evaluate = new Function('ctx', 'expr', 'with (ctx) { return eval(expr) }');
assert.equal(
  evaluate({ get: () => ({ dir: '/profile' }) }, expression),
  '/profile/node_modules/@local/dsh-se-workflow/bin/codegraph-mcp.js',
  'the wrapper path follows the profile directory',
);

console.log('cli tests passed');
