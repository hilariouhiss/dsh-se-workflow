/**
 * The system-prompt section must read the live autonomy, not a snapshot taken
 * at activation. The plugin's own config page marks autonomy volatile, so
 * `se status` and the prompt must agree after a change.
 */

import assert from 'node:assert/strict';

import { apply } from '../index.js';

const sections = [];
let live = 'standard';
const rawConfig = {};
Object.defineProperty(rawConfig, 'autonomy', { get: () => live, enumerable: true });

const ctx = {
  logger: { warn() {}, error() {} },
  on() {
    return () => {};
  },
  inject(_deps, callback) {
    callback(ctx);
    return () => {};
  },
  tools: {
    register() {
      return () => {};
    },
    getAll() {
      return [];
    },
  },
  systemPrompt: {
    section(section) {
      sections.push(section);
      return () => {};
    },
  },
  skills: {
    register() {
      return () => {};
    },
  },
};

apply(ctx, rawConfig);

assert.equal(sections.length, 1, 'one prompt section');
assert.equal(typeof sections[0].text, 'function', 'section text is evaluated live');
assert.match(sections[0].text(), /标准（standard）/, 'initial live autonomy');
assert.match(sections[0].text(), /se status/, 'prompt names the renamed command');
assert.match(sections[0].text(), /review record/, 'prompt names the review record step');
assert.match(sections[0].text(), /kind=pass/, 'prompt names the pass conclusion');
assert.match(sections[0].text(), /可选/, 'prompt presents the workflow as optional');
assert.match(sections[0].text(), /由你判断|自行判断/, 'prompt leaves the choice to the model');
assert.doesNotMatch(
  sections[0].text(),
  /用户提出改动需求后先调用/,
  'the prompt does not force a first se call',
);
assert.doesNotMatch(sections[0].text(), /\bsdd\b/, 'prompt has no old command name');
live = 'delegated';
assert.match(sections[0].text(), /放权（delegated）/, 'updated live autonomy');

console.log('prompt: live autonomy passed');
