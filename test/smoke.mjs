/** Smoke test for the pure logic: classification, tier merge, gate status. */
import assert from 'node:assert/strict';
import { classifyRequest, bucketOf, maxTier } from '../lib/classify.js';
import { beginTurn, gateStatus, noteFile, noteAssessment, stateOf, grantPass, overrideTier } from '../lib/state.js';
import { loadSkillPack } from '../lib/skills.js';

const agent = { id: 'test-agent' };

assert.equal(classifyRequest('把按钮文案改成深色').tier, 's', 'typo/文案 → S');
assert.equal(classifyRequest('给用户列表加个分页参数').tier, 'm', '加个 → M');
assert.equal(classifyRequest('重构鉴权模块，支持多租户').tier, 'l', '多租户 → L');
assert.equal(classifyRequest('发版 minor').tier, 's', '发版 → 初判 S');
assert.equal(classifyRequest('发版并重构鉴权').tier, 'l', '强信号优先于发版词');
assert.equal(maxTier('s', 'm', 'l'), 'l');

assert.equal(bucketOf('src/a.test.ts'), 'test');
assert.equal(bucketOf('docs/readme.md'), 'docs');
assert.equal(bucketOf('openspec/changes/x/tasks.md'), 'openspec');
assert.equal(bucketOf('package.json'), 'config');
assert.equal(bucketOf('db/migrations/001.sql'), 'migration');
assert.equal(bucketOf('src/api/users.ts'), 'api');
assert.equal(bucketOf('src/server.ts'), 'source');

// S stays S until the real surface grows.
let state = beginTurn(agent, 1, '改个 typo');
assert.equal(state.tier, 's');
noteFile(state, 'src/server.ts', 5);
assert.equal(state.tier, 's', 'one file stays S');
noteFile(state, 'src/config.ts', 5);
assert.equal(state.tier, 'm', 'second source file escalates to M');

// A dependency edit is a one-vote escalator.
state = beginTurn(agent, 2, '改个 typo');
noteFile(state, 'src/server.ts', 1);
assert.equal(state.tier, 's');
noteFile(state, 'package.json', 2);
assert.equal(state.tier, 'l', 'package.json escalates to L');

// Assessment escalates across modules and reports reasons.
state = beginTurn(agent, 3, '调整一下');
const merged = noteAssessment(state, { files: ['src/a/x.ts', 'lib/b/y.ts'] }, { crossModule: true });
assert.equal(merged.tier, 'l', 'cross-module assessment escalates to L');
assert.ok(merged.reasons.length > 0, 'reasons are reported');

// Gate: M without a red test is missing red-test; a pass clears it.
state = beginTurn(agent, 4, '给列表加个筛选');
assert.deepEqual(gateStatus(state).missing, ['red-test']);
grantPass(state, 'quick', '只是文案');
assert.equal(gateStatus(state).ok, true, 'a quick pass clears the gate');

// Explicit override is recorded.
overrideTier(state, 'l', '用户要求');
assert.equal(state.tier, 'l');
assert.ok(state.reasons.some((reason) => reason.includes('人工设定挡位')));

// State is per agent and resets per turn.
assert.ok(stateOf({ id: 'other' }).tier === 'm', 'a fresh agent starts at M');

const skills = loadSkillPack();
assert.equal(skills.length, 8, 'eight bundled skills');
assert.ok(skills.some((skill) => skill.name === 'se-knowledge'), 'knowledge skill is bundled');
assert.ok(skills.every((skill) => skill.content && skill.description), 'skills carry body and description');

console.log('smoke: 28 assertions passed');
