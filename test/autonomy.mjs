/** 自主挡位：标签、停点文本、prompt 与技能引用。 */
import assert from 'node:assert/strict';

import { readFileSync } from 'node:fs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { AUTONOMY_LEVELS, autonomyLabel, autonomyPrompt, stopPoints } from '../lib/autonomy.js';
import { resolveConfig } from '../index.js';
import { loadSkillPack } from '../lib/skills.js';
import { beginTurn } from '../lib/state.js';
import { createSddTool } from '../lib/tool.js';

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
for (const name of ['se-rules', 'se-spec', 'se-verify']) {
  assert.match(skills.get(name) ?? '', /弹窗/, `${name} 应要求用提问弹窗确认`);
}
const indexSource = readFileSync(new URL('../index.js', import.meta.url), 'utf8');
assert.match(indexSource, /结构化提问弹窗/, '系统 prompt 应要求结构化提问弹窗');

// 工具返回值与文本都带挡位/停点；换挡位后文本随之变化。
{
  const root = mkdtempSync(join(tmpdir(), 'sdd-autonomy-'));
  const agent = { id: 'autonomy-status' };
  const state = beginTurn(agent, 1, '给列表加筛选');
  const tool = createSddTool({
    ctx: { tools: { definitions: () => [] } },
    config: resolveConfig({ autonomy: 'delegated' }),
    rootOf: async () => root,
    stateOf: () => state,
  });
  const result = await tool.execute({ action: 'status' }, { agent });
  assert.equal(result.autonomy, 'delegated');
  assert.equal(result.autonomyLabel, '放权');
  assert.match(result.stops, /material/, 'status 带 delegated 停点');
  const text = tool.output.render({ action: 'status' }, result)[0].text;
  assert.match(text, /自主挡位：放权/, '文本带挡位');
  assert.match(text, /material/, '文本带停点');
  assert.match(text, /下一步：/, '文本带下一步');
  rmSync(root, { recursive: true, force: true });
}

console.log('autonomy tests passed');
