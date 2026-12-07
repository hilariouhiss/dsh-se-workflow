/**
 * Documentation and skill text must not promise actions that the installed
 * `sdd` tool does not expose, and the user-facing detail page must match the
 * five doctor checks.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { loadSkillPack } from '../lib/skills.js';

const skills = new Map(loadSkillPack().map((skill) => [skill.name, skill.content]));
for (const [name, content] of skills) {
  assert.doesNotMatch(content, /sdd (review|knowledge)/, `${name} cites an unimplemented sdd action`);
  assert.doesNotMatch(content, /kind=(test|manual)/, `${name} uses the old evidence kind parameter`);
}

const detail = readFileSync(new URL('../docs/DETAIL.md', import.meta.url), 'utf8');
assert.match(detail, /五项/, 'DETAIL lists the five doctor checks');

const implementation = readFileSync(new URL('../docs/IMPLEMENTATION.md', import.meta.url), 'utf8');
assert.match(implementation, /历史设计稿/, 'IMPLEMENTATION marks itself as historical');

const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
assert.doesNotMatch(client, /function panelRow|function stageLabel|se-workflow-progress/, 'dead client helpers removed');
assert.match(client, /autoOpenHint[^\n]*面板/, 'auto-open hint states the panel requirement');

const plan = readFileSync(new URL('../docs/PLAN.md', import.meta.url), 'utf8');
assert.match(plan, /尚未实现/, 'PLAN marks the unimplemented B3 surface');
const tasks = readFileSync(new URL('../docs/TASKS.md', import.meta.url), 'utf8');
assert.match(tasks, /尚未实现/, 'TASKS marks the unimplemented B3 surface');

console.log('docs: skill and docs drift passed');
