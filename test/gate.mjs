/** Gate helpers: warning append behaviour. */
import assert from 'node:assert/strict';
import { appendWarning } from '../lib/gate.js';

const note = '[se-workflow] 缺 red-test';

// Accept with its own content: append after it.
const withContent = appendWarning({ kind: 'accept', content: [{ type: 'text', text: 'ok' }] }, undefined, note);
assert.equal(withContent.content.length, 2);
assert.match(withContent.content[1].text, /red-test/);

// Accept without content means "keep the result": take the base from the result.
const fromResult = appendWarning({ kind: 'accept' }, { content: [{ type: 'text', text: 'created' }] }, note);
assert.equal(fromResult.content.length, 2);
assert.match(fromResult.content[1].text, /red-test/);

// Block decisions and empty bases are left untouched.
const blocked = { kind: 'block', feedback: [] };
assert.equal(appendWarning(blocked, undefined, note), blocked);
assert.deepEqual(appendWarning({ kind: 'accept' }, { content: undefined }, note), { kind: 'accept' });

// A value-only accept must not be converted into content.
const valueOnly = { kind: 'accept', value: { ok: true } };
assert.equal(appendWarning(valueOnly, undefined, note), valueOnly);

console.log('gate: 6 assertions passed');
