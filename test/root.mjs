/**
 * Root resolution: the live working directory must win over the Session's
 * original cwd, because `working_directory` changes a separate projection.
 *
 * Regression: `sdd doctor` reported the workspace it was launched from
 * (default-workspace) while the agent worked in E:\ordo.
 */

import assert from 'node:assert/strict';
import { createRootOf } from '../lib/root.js';

const SESSION = String.raw`C:\Users\hiss\Documents\deepseek-harness\default-workspace`;
const PROJECT = String.raw`E:\ordo`;

const agent = { id: 'root-test', session: { header: { cwd: SESSION } } };

// 1. The live directory wins; `get` receives the Session (not the Agent).
{
  const seen = [];
  const ctx = {
    workingDirectory: {
      get(session) {
        seen.push(session);
        return PROJECT;
      },
    },
  };
  const rootOf = createRootOf({ ctx, config: {}, fallbackCwd: SESSION });
  assert.equal(await rootOf(agent), PROJECT, 'live cwd beats session.header.cwd');
  assert.equal(seen[0], agent.session, 'get() is called with the session');
}

// 2. Cordis context: direct property access throws without inject; get() is safe.
{
  const service = { get: () => PROJECT };
  const ctx = {
    get(name) {
      return name === 'workingDirectory' ? service : undefined;
    },
  };
  Object.defineProperty(ctx, 'workingDirectory', {
    get() {
      throw new Error('cannot get property "workingDirectory" without inject');
    },
  });
  const rootOf = createRootOf({ ctx, config: {}, fallbackCwd: SESSION });
  assert.equal(await rootOf(agent), PROJECT, 'uses ctx.get when the property is not readable');
}

// 3. The live directory follows a later change (the whole point of the fix).
{
  let current = SESSION;
  const ctx = { workingDirectory: { get: () => current } };
  const rootOf = createRootOf({ ctx, config: {}, fallbackCwd: SESSION });
  assert.equal(await rootOf(agent), SESSION);
  current = PROJECT;
  assert.equal(await rootOf(agent), PROJECT, 'a change is observed on the next call');
}

// 3. An explicit projectRoot still wins over everything.
{
  const ctx = { workingDirectory: { get: () => PROJECT } };
  const rootOf = createRootOf({ ctx, config: { projectRoot: 'D:\\pinned' }, fallbackCwd: SESSION });
  assert.equal(await rootOf(agent), 'D:\\pinned');
}

// 4. No working-directory service: fall back to the original session cwd.
{
  const rootOf = createRootOf({ ctx: {}, config: {}, fallbackCwd: PROJECT });
  assert.equal(await rootOf(agent), SESSION);
}

// 5. `get` unavailable: use ensure(agent).
{
  const ctx = { workingDirectory: { ensure: async (owner) => (owner === agent ? PROJECT : null) } };
  const rootOf = createRootOf({ ctx, config: {}, fallbackCwd: SESSION });
  assert.equal(await rootOf(agent), PROJECT);
}

// 6. defaultDirectory is used when the session has no original cwd.
{
  const ctx = { workingDirectory: { defaultDirectory: 'D:\\default' } };
  const rootOf = createRootOf({ ctx, config: {}, fallbackCwd: SESSION });
  assert.equal(await rootOf({ session: {} }), 'D:\\default');
}

// 7. A throwing `get` falls through instead of crashing.
{
  const ctx = {
    workingDirectory: {
      get() {
        throw new Error('projection not ready');
      },
    },
  };
  const rootOf = createRootOf({ ctx, config: {}, fallbackCwd: PROJECT });
  assert.equal(await rootOf(agent), SESSION);
}

// 8. No agent / no session: process fallback.
{
  const rootOf = createRootOf({ ctx: {}, config: {}, fallbackCwd: PROJECT });
  assert.equal(await rootOf(undefined), PROJECT);
  assert.equal(await rootOf({ id: 'no-session' }), PROJECT);
}

// 9. Non-string results are ignored.
{
  const ctx = { workingDirectory: { get: () => 42 } };
  const rootOf = createRootOf({ ctx, config: {}, fallbackCwd: PROJECT });
  assert.equal(await rootOf(agent), SESSION);
}

console.log('root tests passed');
