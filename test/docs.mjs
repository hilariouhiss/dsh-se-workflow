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

console.log('docs: skill and docs drift passed');
