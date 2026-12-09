#!/usr/bin/env node
/**
 * Packaged MCP entry for codegraph.
 *
 * The profile can move between machines, so the MCP row never embeds a
 * machine-specific shim path. This wrapper resolves the plugin's own
 * `@colbymchenry/codegraph` dependency at run time and forwards stdio to it.
 */

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);

let shim;
try {
  shim = join(dirname(require.resolve('@colbymchenry/codegraph/package.json')), 'npm-shim.js');
} catch {
  console.error('[se-workflow] 未找到 @colbymchenry/codegraph；运行 sdd doctor 查看修复命令。');
  process.exit(1);
}

const child = spawn(process.execPath, [shim, ...process.argv.slice(2)], { stdio: 'inherit' });

child.on('error', (error) => {
  console.error(`[se-workflow] codegraph 启动失败：${error.message}`);
  process.exit(1);
});

child.on('exit', (code) => process.exit(code ?? 0));

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    try {
      child.kill(signal);
    } catch {
      /* the child already exited */
    }
  });
}
