/** Dependency declaration changes: a version-only manifest edit must not cost an L. */
import assert from 'node:assert/strict';

import { dependencyChanged, isComparableManifest, isLockfile } from '../lib/dependency.js';

assert.equal(isLockfile('pnpm-lock.yaml'), true);
assert.equal(isLockfile('src/pnpm-lock.yaml'), true);
assert.equal(isLockfile('package.json'), false);
assert.equal(isComparableManifest('package.json'), true);
assert.equal(isComparableManifest('sub/package.json'), true);
assert.equal(isComparableManifest('pyproject.toml'), true);
assert.equal(isComparableManifest('requirements-dev.txt'), true);
assert.equal(isComparableManifest('yarn.lock'), false);

const before = JSON.stringify(
  {
    name: 'demo',
    version: '0.7.0',
    scripts: { test: 'node t.mjs' },
    dependencies: { a: '^1.0.0' },
  },
  null,
  2,
);

assert.equal(
  dependencyChanged({ path: 'package.json', args: { content: before.replace('0.7.0', '0.8.0') }, before }),
  false,
  'version-only write is not a dependency change',
);

const withDep = before.replace('"a": "^1.0.0"', '"a": "^1.0.0",\n    "b": "^2.0.0"');
assert.equal(
  dependencyChanged({ path: 'package.json', args: { content: withDep }, before }),
  true,
  'adding a dependency changes the declarations',
);

assert.equal(
  dependencyChanged({
    path: 'package.json',
    args: { old_string: '"version": "0.7.0"', new_string: '"version": "0.8.0"' },
    before,
  }),
  false,
  'version-only edit is not a dependency change',
);

assert.equal(
  dependencyChanged({
    path: 'package.json',
    args: { old_string: '"a": "^1.0.0"', new_string: '"a": "^1.0.0",\n    "b": "^2.0.0"' },
    before,
  }),
  true,
  'an edit that adds a dependency entry is a dependency change',
);

assert.equal(
  dependencyChanged({
    path: 'package.json',
    args: { old_string: '"test": "node t.mjs"', new_string: '"test": "node t2.mjs"' },
    before,
  }),
  false,
  'a scripts-only edit is not a dependency change',
);

// 读不到旧内容时只按变更文本判断，不再仅凭路径。
assert.equal(
  dependencyChanged({
    path: 'package.json',
    args: { old_string: '"version": "0.7.0"', new_string: '"version": "0.8.0"' },
  }),
  false,
  'without the old content a version-only edit stays out',
);
assert.equal(
  dependencyChanged({ path: 'package.json', args: { content: before } }),
  true,
  'a full manifest write without the old content is conservative',
);
assert.equal(
  dependencyChanged({
    path: 'package.json',
    args: {
      input: '*** Begin Patch\n*** Update File: package.json\n@@\n-  "version": "0.7.0"\n+  "version": "0.8.0"\n*** End Patch',
    },
  }),
  false,
  'a patch that only changes the version is not a dependency change',
);
assert.equal(
  dependencyChanged({
    path: 'package.json',
    args: {
      input: '*** Begin Patch\n*** Update File: package.json\n@@\n-  "scripts": {\n+  "devDependencies": {\n*** End Patch',
    },
  }),
  true,
  'a patch that adds a dependency section escalates',
);
assert.equal(
  dependencyChanged({ path: 'pnpm-lock.yaml', args: { content: 'lockfileVersion: 9' } }),
  true,
  'lockfiles always escalate',
);
assert.equal(
  dependencyChanged({ path: 'src/a.js', args: { content: 'export {}' } }),
  false,
  'source files are not manifests',
);
assert.equal(
  dependencyChanged({
    path: 'pyproject.toml',
    args: {
      old_string: '[project]\nname = "x"',
      new_string: '[project]\nname = "x"\ndependencies = ["a"]',
    },
  }),
  true,
  'pyproject dependency edits are caught by the keyword fallback',
);

console.log('dependency: 15 assertions passed');
