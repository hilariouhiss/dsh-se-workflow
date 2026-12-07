/** 自主挡位：标签、停点文本、prompt 与技能引用。 */
import assert from 'node:assert/strict';

import { AUTONOMY_LEVELS, autonomyLabel, autonomyPrompt, stopPoints } from '../lib/autonomy.js';
import { resolveConfig } from '../index.js';
import { loadSkillPack } from '../lib/skills.js';

assert.deepEqual(AUTONOMY_LEVELS, ['supervised', 'standard', 'delegated']);
assert.equal(autonomyLabel('supervised'), '盯紧');
assert.equal(autonomyLabel('standard'), '标准');
assert.equal(autonomyLabel('delegated'), '放权');

assert.match(stopPoints('supervised'), /每个任务后/, '盯紧挡逐任务停');
assert.match(stopPoints('standard'), /spec 全部写完/, '标准挡全部段写完停');
assert.match(stopPoints('delegated'), /material/, '放权挡只在 material 等异常停');

assert.match(autonomyPrompt('delegated'), /放权/, 'prompt 带挡位名');
assert.match(autonomyPrompt('delegated'), /material/, 'prompt 带停点');

assert.equal(resolveConfig({}).autonomy, 'standard', '默认挡位仍然是 standard');

const skills = new Map(loadSkillPack().map((skill) => [skill.name, skill.content]));
for (const name of ['se-rules', 'se-spec', 'se-tdd']) {
  const content = skills.get(name);
  assert.ok(content, `${name} 应存在`);
  assert.match(content, /sdd status/, `${name} 应引用 sdd status`);
  assert.match(content, /盯紧/, `${name} 应提到盯紧挡`);
}

console.log('autonomy tests passed');
