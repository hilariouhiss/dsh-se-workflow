/** Functional test of the sdd tool against a scratch project. */
import assert from 'node:assert/strict';
import { createSddTool } from '../lib/tool.js';
import { beginTurn, stateOf } from '../lib/state.js';

const ROOT = process.argv[2];
assert.ok(ROOT, 'pass the scratch project root as argv[2]');

const ctx = { tools: { definitions: () => [{ name: 'mcp__codegraph__explore' }, { name: 'sdd' }] } };
const config = {
  enforce: 'warn',
  tiers: { mediumFiles: 2, mediumLines: 30, largeFiles: 6, largeLines: 300 },
  escalators: { publicApi: true, schemaChange: true, newDependency: true, crossModule: true },
};
const tool = createSddTool({ ctx, config, rootOf: async () => ROOT, stateOf });

const agent = { id: 'tool-test' };
beginTurn(agent, 1, '给乘法补个边界用例');
const exec = { agent };

const status = await tool.execute({ action: 'status' }, exec);
assert.equal(status.tier, 'm', 'medium by default');
assert.ok(status.change, 'reads the in-flight change');
assert.equal(status.change.name, 'add-multiply');
assert.equal(status.change.done, 2);
assert.equal(status.change.total, 4);
assert.equal(status.missing.includes('red-test'), true, 'no red test yet');
assert.match(tool.output.render({ action: 'status' }, status)[0].text, /add-multiply/);

const doctor = await tool.execute({ action: 'doctor' }, exec);
assert.equal(doctor.ok, true, 'environment is complete in the scratch project');
assert.equal(doctor.checks.length, 5);

const assessed = await tool.execute({ action: 'assess', files: ['src/a.ts', 'lib/b.ts'] }, exec);
assert.equal(assessed.tier, 'l', 'cross-module assessment escalates');

const evidence = await tool.execute({ action: 'evidence', kind: 'test', command: 'node --test', ok: false }, exec);
assert.equal(evidence.evidence.red, 1, 'red evidence recorded');

const pass = await tool.execute({ action: 'pass', kind: 'quick', reason: '只是补用例' }, exec);
assert.ok(pass.passes.quick, 'pass recorded');

console.log('tool: status/doctor/assess/evidence/pass OK');
