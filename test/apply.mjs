/**
 * End-to-end test of apply(): real wiring, real CLIs, stubbed Cordis context.
 *
 * This exercises the installed code path without the Host process: listeners,
 * tool registration, skill registration, prompt section, triage, the gate, and
 * `se doctor` against a real project that has openspec and a codegraph index.
 */

import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { apply } from '../index.js';
import { ponytailRoot } from '../lib/ponytail.js';
import { makeScratch } from './fixture.mjs';

const externalRoot = process.argv[2];
const ROOT = externalRoot ?? (await makeScratch('se-apply-'));
if (!externalRoot) process.on('exit', () => rmSync(ROOT, { recursive: true, force: true }));
// Force the first status through the production auto-index wiring.
if (!externalRoot) rmSync(join(ROOT, '.codegraph'), { recursive: true, force: true });

const listeners = new Map();
const registeredTools = [];
const registeredSkills = [];
const registeredSections = [];

/** Cordis-shaped context recording every registration. */
const ctx = {
  logger: { warn() {}, error() {} },
  on(name, handler) {
    listeners.set(name, handler);
    return () => listeners.delete(name);
  },
  inject(_deps, callback) {
    callback(ctx);
    return () => {};
  },
  tools: {
    register(definition) {
      registeredTools.push(definition);
      return () => {};
    },
    getAll: () => [
      { name: 'mcp__codegraph__explore' },
      ...registeredTools.map((definition) => ({ name: definition.name })),
    ],
  },
  systemPrompt: {
    section(section) {
      registeredSections.push(section);
      return () => {};
    },
  },
  skills: {
    register(skill) {
      registeredSkills.push(skill);
      return () => {};
    },
  },
  // The live cwd deliberately differs from the Session header below; the tool
  // must resolve the live one.
  workingDirectory: {
    get() {
      return ROOT;
    },
  },
};

apply(ctx, { enforce: 'warn' });

// --- registrations -----------------------------------------------------------
assert.equal(registeredTools.length, 1, 'one tool registered');
assert.equal(registeredTools[0].name, 'se');
assert.ok(registeredSkills.length >= 7, `at least seven skills, got ${registeredSkills.length}`);
{
  const names = registeredSkills.map((skill) => skill.name).sort();
  for (const expected of ['se-debug', 'se-impact', 'se-router', 'se-rules', 'se-spec', 'se-tdd', 'se-verify']) {
    assert.ok(names.includes(expected), `skill ${expected} registered`);
  }
  // Ponytail is upstream-provided: present exactly when its package resolves.
  assert.equal(names.includes('ponytail'), ponytailRoot() !== null, 'ponytail follows its dependency');
}
assert.equal(registeredSections.length, 1, 'one prompt section');
const sectionText =
  typeof registeredSections[0].text === 'function' ? registeredSections[0].text() : registeredSections[0].text;
assert.match(sectionText, /先有会失败的测试/);
assert.match(sectionText, /可选/, 'the prompt presents the workflow as optional');
assert.match(registeredTools[0].description, /可选|自行判断/, 'the tool description presents the choice');
assert.ok(
  sectionText.length < 800,
  `L0 section must stay small, got ${sectionText.length} chars`,
);

// Session was created in a different workspace; the live working directory is ROOT.
const agent = {
  id: 'apply-test',
  session: { header: { cwd: String.raw`C:\stale-workspace` } },
};
const tool = registeredTools[0];
const onPreStep = listeners.get('agent/pre-step');
const onPre = listeners.get('tools/pre-execute');
assert.ok(onPreStep, 'pre-step listener');
assert.ok(onPre, 'pre-execute listener');

// --- a real turn: the requirement is classified ------------------------------
await onPreStep(
  {
    agent,
    turn: 1,
    step: 1,
    messages: [{ role: 'user', content: [{ type: 'text', text: '给用户列表加个筛选参数' }] }],
    signal: new AbortController().signal,
  },
  async () => ({ kind: 'enter', messages: [] }),
);

let status = await tool.execute({ action: 'status' }, { agent });
assert.equal(status.tier, 'm', 'a feature request starts at M');
assert.ok(status.change, 'reads the in-flight change from openspec/');
assert.equal(status.change.name, 'add-multiply');
assert.ok(existsSync(join(ROOT, '.codegraph')), 'the first status builds the codegraph index');

// --- doctor against the real project and the real CLIs -----------------------
const doctor = await tool.execute({ action: 'doctor' }, { agent });
assert.equal(doctor.root, ROOT, 'doctor resolves the live cwd, not the stale header');
for (const id of ['openspecCli', 'projectInit', 'codegraphIndex', 'mcpWired', 'codegraphCli']) {
  const check = doctor.checks.find((entry) => entry.id === id);
  assert.equal(check.ok, true, `${id} should pass, got: ${check.detail}`);
}
assert.equal(doctor.ok, true);

// --- the gate counts the real surface ---------------------------------------
const allow = async () => ({ kind: 'allow' });
for (const file of ['src/list.js', 'src/filter.js']) {
  const decision = await onPre(
    { name: 'write', arguments: { file_path: file, content: 'a\nb\nc\n' }, agent, callId: `w-${file}` },
    allow,
  );
  assert.deepEqual(decision, { kind: 'allow' }, 'warn mode never blocks');
}

status = await tool.execute({ action: 'status' }, { agent });
assert.equal(status.sourceFiles, 2, 'two source files counted');
assert.ok(
  status.reasons.some((reason) => reason.includes('实际改动')),
  `escalation reason recorded: ${JSON.stringify(status.reasons)}`,
);
assert.match(tool.output.render({ action: 'status' }, status)[0].text, /实际改动：2 个源码文件/);

// --- assess escalates and is reported ---------------------------------------
const assessed = await tool.execute({ action: 'assess', files: ['src/api/list.ts'], publicApi: true }, { agent });
assert.equal(assessed.tier, 'l', 'public contract touched → L');

console.log('apply: 23 assertions passed');
