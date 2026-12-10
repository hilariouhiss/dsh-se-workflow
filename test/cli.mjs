/** CLI resolution and the packaged codegraph MCP entry. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

const CLI_NAME = process.platform === 'win32' ? 'openspec.cmd' : 'openspec';

/**
 * Create a fake package layout whose CLI lives in one .bin directory.
 * @param {string} root - temp root.
 * @param {string} packageDir - package directory, relative to root.
 * @param {string} binRoot - directory that contains .bin, relative to root.
 * @returns {{ moduleDir: string, bin: string }} layout
 */
function layout(root, packageDir, binRoot) {
  const moduleDir = join(root, packageDir, 'lib');
  mkdirSync(moduleDir, { recursive: true });
  const bin = join(root, binRoot, '.bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, CLI_NAME), '', 'utf8');
  return { moduleDir, bin };
}

{
  const root = mkdtempSync(join(tmpdir(), 'se-cli-'));
  try {
    const unscoped = layout(root, 'unscoped/node_modules/dsh-se-workflow', 'unscoped/node_modules');
    assert.equal(
      resolveCli('openspec', { moduleDir: unscoped.moduleDir, profileDir: '' }),
      join(unscoped.bin, CLI_NAME),
      'an unscoped install finds the profile node_modules/.bin',
    );

    const scoped = layout(root, 'scoped/node_modules/@local/dsh-se-workflow', 'scoped/node_modules');
    assert.equal(
      resolveCli('openspec', { moduleDir: scoped.moduleDir, profileDir: '' }),
      join(scoped.bin, CLI_NAME),
      'a scoped install finds node_modules/.bin',
    );

    const pnpm = layout(
      root,
      'pnpm/node_modules/.pnpm/hash/node_modules/dsh-se-workflow',
      'pnpm/node_modules/.pnpm/hash/node_modules',
    );
    assert.equal(
      resolveCli('openspec', { moduleDir: pnpm.moduleDir, profileDir: '' }),
      join(pnpm.bin, CLI_NAME),
      'a pnpm real path uses its own node_modules/.bin',
    );

    const checkout = layout(root, 'repo', 'repo/node_modules');
    assert.equal(
      resolveCli('openspec', { moduleDir: checkout.moduleDir, profileDir: '' }),
      join(checkout.bin, CLI_NAME),
      'a checkout uses the package node_modules/.bin',
    );

    const bare = join(root, 'bare', 'lib');
    mkdirSync(bare, { recursive: true });
    const profileBin = join(root, 'profile', 'node_modules', '.bin');
    mkdirSync(profileBin, { recursive: true });
    writeFileSync(join(profileBin, CLI_NAME), '', 'utf8');
    assert.equal(
      resolveCli('openspec', { moduleDir: bare, profileDir: join(root, 'profile') }),
      join(profileBin, CLI_NAME),
      'the profile .bin remains a fallback',
    );
    assert.equal(
      resolveCli('openspec', { moduleDir: bare, profileDir: '' }),
      CLI_NAME,
      'no candidate falls back to the bare executable name',
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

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
  '/profile/node_modules/dsh-se-workflow/bin/codegraph-mcp.js',
  'the wrapper path follows the profile directory',
);

console.log('cli tests passed');
