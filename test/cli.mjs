/** CLI resolution: local-directory installs must find the package's own bins. */
import assert from 'node:assert/strict';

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

console.log('cli tests passed');
