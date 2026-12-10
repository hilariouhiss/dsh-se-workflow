/**
 * DSH 0.2.3 compatibility regressions.
 *
 * - 0.2.3-alpha.2 removed `ctx.tools.definitions()`; the MCP probe must use
 *   `ctx.tools.getAll(agent)` and keep the old fallback for 0.2.2.
 * - 0.2.3-alpha.2 enabled `apply_patch` by default. Its `input` patch text is
 *   the only place the touched paths appear, so the gate must parse it.
 * - The plugin must declare the DSH versions it supports; without the
 *   declaration every DSH version loads it, including one that removed APIs.
 */

import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { attachGate } from '../lib/gate.js';
import { beginTurn, stateOf } from '../lib/state.js';
import * as toolModule from '../lib/tool.js';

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

await test('hasCodegraphTool reads ctx.tools.getAll on DSH 0.2.3', () => {
  assert.equal(typeof toolModule.hasCodegraphTool, 'function', 'export hasCodegraphTool');
  const ctx = { tools: { getAll: () => [{ name: 'mcp__codegraph__explore' }] } };
  assert.equal(toolModule.hasCodegraphTool(ctx, { id: 'agent' }), true);
});

await test('hasCodegraphTool keeps the 0.2.2 definitions fallback', () => {
  const ctx = { tools: { definitions: () => [{ name: 'mcp__codegraph__explore' }] } };
  assert.equal(toolModule.hasCodegraphTool(ctx, { id: 'agent' }), true);
  assert.equal(toolModule.hasCodegraphTool({ tools: { getAll: () => [] } }, { id: 'agent' }), false);
});

await test('apply_patch paths drive the gate instead of the empty path', async () => {
  const root = mkdtempSync(join(tmpdir(), 'compat-gate-'));
  try {
    const listeners = new Map();
    const ctx = {
      on(name, handler) {
        listeners.set(name, handler);
        return () => {};
      },
      logger: { warn() {}, error() {} },
    };
    const config = {
      enforce: 'strict',
      tiers: { mediumFiles: 2, mediumLines: 30, largeFiles: 6, largeLines: 300 },
      gate: { testCommands: ['node --test'] },
    };
    attachGate(ctx, { config, stateOf, rootOf: async () => root });

    const agent = { id: 'compat-gate' };
    beginTurn(agent, 1, '给列表加个筛选');
    stateOf(agent).engaged = true;
    const allow = async () => ({ kind: 'allow' });
    const pre = listeners.get('tools/pre-execute');
    assert.equal(typeof pre, 'function', 'gate pre-execute listener');

    const docs = await pre(
      {
        name: 'apply_patch',
        arguments: {
          input: '*** Begin Patch\n*** Add File: docs/x.md\n+hello\n*** End Patch',
        },
        agent,
        callId: 'patch-docs',
      },
      allow,
    );
    assert.equal(docs.kind, 'allow', 'a docs-only patch is not implementation');

    const source = await pre(
      {
        name: 'apply_patch',
        arguments: {
          input: '*** Begin Patch\n*** Update File: src/x.js\n@@\n-old\n+new\n*** End Patch',
        },
        agent,
        callId: 'patch-src',
      },
      allow,
    );
    assert.equal(source.kind, 'deny', 'a source patch still needs a red test');

    const mixed = await pre(
      {
        name: 'apply_patch',
        arguments: {
          input:
            '*** Begin Patch\n*** Add File: docs/y.md\n+doc\n*** Update File: src/y.js\n@@\n-a\n+b\n*** End Patch',
        },
        agent,
        callId: 'patch-mixed',
      },
      allow,
    );
    assert.equal(mixed.kind, 'deny', 'one source path is enough to gate the patch');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

await test('package.json declares the supported DSH versions', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.ok(pkg.engines && typeof pkg.engines.dsh === 'string', 'engines.dsh is declared');
  assert.match(pkg.engines.dsh, /0\.2\.3-alpha\.4/, 'current DSH 0.2.3-alpha.4 is accepted');
  assert.match(pkg.engines.dsh, /0\.2\.2-rc\.5/, 'the previous 0.2.2-rc.5 target is not dropped');
  assert.ok(pkg.scripts && typeof pkg.scripts.test === 'string', 'a test script is declared');
});

await test('plugin schemastery follows the DSH 0.2.3 line', () => {
  const installed = JSON.parse(
    readFileSync(new URL('../node_modules/@deepseek-ai/schemastery/package.json', import.meta.url), 'utf8'),
  );
  assert.match(installed.version, /^3\.20\.0-alpha\./, `installed ${installed.version}`);
});

if (failures.length > 0) {
  console.error(`compat: ${failures.length} failing`);
  process.exitCode = 1;
} else {
  console.log('compat: all assertions passed');
}
