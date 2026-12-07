/**
 * Windows CLI safety regressions.
 *
 * `runCli` drives `.cmd` shims through `cmd.exe`, so every token must stay
 * inside one quoted argument and model-provided change names must not look
 * like options or paths. The same quoting is used by provenance's synchronous
 * codegraph query.
 */

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import * as doctorModule from '../lib/doctor.js';
import { beginTurn, stateOf } from '../lib/state.js';
import * as toolModule from '../lib/tool.js';
import { resolveConfig } from '../index.js';

const failures = [];

async function test(name, fn) {
  try {
    await fn();
    console.log(`ok ${name}`);
  } catch (error) {
    failures.push({ name, error });
    console.error(`not ok ${name}: ${error.message}`);
  }
}

await test('quoteArgument keeps cmd.exe metacharacters inside one argument', () => {
  assert.equal(typeof doctorModule.quoteArgument, 'function', 'export quoteArgument');
  for (const value of ['a&b', 'a|b', 'a<b', 'a>b', 'a^b', 'a b']) {
    assert.equal(doctorModule.quoteArgument(value), `"${value}"`, value);
  }
  for (const unsafe of ['a"b', 'a%PATH%b', 'a!b', 'a\nb']) {
    assert.throws(() => doctorModule.quoteArgument(unsafe), /unsafe/i, unsafe);
  }
});

await test('isSafeChangeName rejects shell, option and path syntax', () => {
  assert.equal(typeof toolModule.isSafeChangeName, 'function', 'export isSafeChangeName');
  assert.equal(toolModule.isSafeChangeName('add-multiply'), true);
  assert.equal(toolModule.isSafeChangeName('v1.2_3'), true);
  for (const bad of ['x & calc', 'a|b', '..', 'a/b', 'a"b', 'a%PATH%b', '', '-evil']) {
    assert.equal(toolModule.isSafeChangeName(bad), false, bad);
  }
});

await test('validate rejects an unsafe change name before spawning', async () => {
  if (typeof toolModule.isSafeChangeName !== 'function') {
    assert.fail('isSafeChangeName is not exported');
    return;
  }
  const root = mkdtempSync(join(tmpdir(), 'security-tool-'));
  try {
    const tool = toolModule.createSddTool({
      ctx: { tools: { getAll: () => [] } },
      config: resolveConfig({}),
      rootOf: async () => root,
      stateOf,
    });
    const agent = { id: 'security-tool' };
    beginTurn(agent, 1, '改个 typo');
    const result = await tool.execute({ action: 'validate', name: 'x & calc' }, { agent });
    assert.equal(result.ok, false);
    assert.match(result.error, /名称/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

await test('runCli still runs a quoted version probe', async () => {
  const result = await doctorModule.runCli('openspec', ['--version'], process.cwd(), 15000);
  assert.equal(result.ok, true, result.stderr);
  assert.match(`${result.stdout}${result.stderr}`, /\d+\.\d+/);
});

if (failures.length > 0) {
  console.error(`security: ${failures.length} failing`);
  process.exitCode = 1;
} else {
  console.log('security: all assertions passed');
}
