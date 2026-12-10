/**
 * Documentation and skill text must stay in sync with the installed `se`
 * tool, and the user-facing detail page must match the five doctor checks.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { loadSkillPack } from '../lib/skills.js';

const skills = new Map(loadSkillPack().map((skill) => [skill.name, skill.content]));
for (const [name, content] of skills) {
  assert.doesNotMatch(content, /kind=(test|manual)/, `${name} uses the old evidence kind parameter`);
}
assert.match(skills.get('se-rules'), /review record/, 'rules name the review record step');
assert.match(skills.get('se-rules'), /kind=pass/, 'rules name the pass conclusion');
assert.match(skills.get('se-verify'), /review record/, 'verify checklist names the review record step');

const detail = readFileSync(new URL('../docs/DETAIL.md', import.meta.url), 'utf8');
assert.match(detail, /五项/, 'DETAIL lists the five doctor checks');
assert.match(detail, /审查中/, 'DETAIL documents the pending review state');
assert.match(detail, /review-record/, 'DETAIL names the pending review gap');

const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
assert.doesNotMatch(client, /function panelRow|function stageLabel|se-workflow-progress/, 'dead client helpers removed');

console.log('docs: skill and docs drift passed');
