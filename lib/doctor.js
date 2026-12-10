/**
 * Environment probes for `se doctor`.
 *
 * Every probe answers one question the workflow depends on, and every failure
 * returns one copy-pasteable fix command instead of an explanation.
 */

import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const isWindows = process.platform === 'win32';
const cache = new Map();
const CACHE_MS = 15_000;
const indexJobs = new Map();

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * The nearest ancestor `node_modules/.bin` above a running module.
 *
 * A checkout lives at `<repo>/lib`, so its own `node_modules` is a child, not
 * an ancestor; the package-local candidate below covers it. An installed
 * package lives at `<profile>/node_modules/[<scope>/]<pkg>/lib` (the profile
 * `.bin`) or at `<profile>/node_modules/.pnpm/<hash>/node_modules/<pkg>/lib`
 * (the instance's own `.bin`); walking up finds both.
 * @param {string} moduleDir - directory containing the running module.
 * @returns {string | null} bin directory or null
 */
function ancestorBin(moduleDir) {
  let dir = moduleDir;
  while (true) {
    if (basename(dir) === 'node_modules') return join(dir, '.bin');
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/**
 * Locate a CLI next to the installed plugin, then in the profile, then PATH.
 * Using the plugin's own location means the probe does not depend on an
 * environment variable the Host process may not export.
 * @param {string} name - executable name, e.g. `openspec`.
 * @param {{ moduleDir?: string, profileDir?: string }} [options] - test seams.
 * @returns {string} candidate path or the bare name
 */
export function resolveCli(name, options = {}) {
  const suffixes = isWindows ? [`${name}.cmd`, `${name}.exe`, name] : [name];
  const moduleDir = options.moduleDir ?? HERE;
  const profile = options.profileDir === undefined ? process.env.DSH_PROFILE_DIR : options.profileDir;
  const roots = [
    join(moduleDir, '..', 'node_modules', '.bin'),
    ancestorBin(moduleDir),
    profile ? join(profile, 'node_modules', '.bin') : null,
  ].filter((root) => Boolean(root));
  for (const root of new Set(roots)) {
    for (const suffix of suffixes) {
      const candidate = join(root, suffix);
      if (existsSync(candidate)) return candidate;
    }
  }
  return isWindows ? `${name}.cmd` : name;
}

/**
 * Quote one token for `cmd.exe /c`.
 *
 * `cmd.exe` treats `&`, `|`, `<`, `>`, `^` as syntax unless they stay inside a
 * quoted argument; `%` and `!` can expand even inside quotes, so reject them
 * rather than trying to escape the whole cmd language.
 * @param {unknown} value - token.
 * @returns {string} quoted token
 * @throws {Error} when the token cannot be made safe for cmd.exe
 */
export function quoteArgument(value) {
  const text = String(value);
  if (/[\r\n"%!]/.test(text)) {
    throw new Error(`unsafe command argument: ${text.slice(0, 40)}`);
  }
  return `"${text}"`;
}

/**
 * Run one CLI with a hard timeout; never throws.
 * @param {string} name - executable name.
 * @param {string[]} args - arguments.
 * @param {string} cwd - working directory.
 * @param {number} [timeoutMs] - timeout.
 * @returns {Promise<{ ok: boolean, code: number, stdout: string, stderr: string }>} result
 */
export function runCli(name, args, cwd, timeoutMs = 8000) {
  const executable = resolveCli(name);
  // .cmd shims need a command interpreter; going through cmd.exe avoids
  // `shell: true`, which deprecates argument arrays.
  const file = isWindows ? process.env.ComSpec || 'cmd.exe' : executable;
  const argv = isWindows
    ? ['/d', '/s', '/c', `"${[executable, ...args].map(quoteArgument).join(' ')}"`]
    : args.map(String);

  return new Promise((resolve) => {
    execFile(
      file,
      argv,
      {
        cwd,
        timeout: timeoutMs,
        windowsHide: true,
        windowsVerbatimArguments: isWindows,
        maxBuffer: 8 * 1024 * 1024,
      },
      (error, stdout, stderr) => {
        const code = error && typeof error.code === 'number' ? error.code : error ? 1 : 0;
        resolve({
          ok: !error,
          code,
          command: `${file} ${argv.join(' ')}`,
          stdout: String(stdout ?? ''),
          stderr: `${error ? String(error.message ?? '') : ''}\n${String(stderr ?? '')}`.trim(),
        });
      },
    );
  });
}

/**
 * Cached CLI version probe.
 * @param {string} name - executable name.
 * @param {string} cwd - working directory.
 * @returns {Promise<{ available: boolean, version?: string }>} probe
 */
async function versionOf(name, cwd) {
  const key = `${name}::${cwd}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const result = await runCli(name, ['--version'], cwd, 6000);
  const text = `${result.stdout}\n${result.stderr}`.trim();
  const value = result.ok
    ? { available: true, version: (text.split('\n')[0] || '').slice(0, 120), command: result.command }
    : { available: false, command: result.command, error: (result.stderr || '').slice(0, 200) };
  cache.set(key, { at: Date.now(), value });
  return value;
}

/**
 * Inspect the four environment facts the workflow depends on.
 * @param {{ root: string, hasCodegraphTool: boolean }} where - project root and MCP wiring.
 * @returns {Promise<object>} doctor report
 */
export async function doctor({ root, hasCodegraphTool }) {
  const [openspec, codegraph] = await Promise.all([
    versionOf('openspec', root),
    versionOf('codegraph', root),
  ]);

  const projectInit = existsSync(join(root, 'openspec'));
  const codegraphIndex = existsSync(join(root, '.codegraph'));

  const checks = [
    {
      id: 'openspecCli',
      ok: openspec.available,
      detail: openspec.available
        ? `${openspec.version} (${openspec.command})`
        : `未找到：${openspec.command ?? '?'} ${openspec.error ?? ''}`.trim(),
      fix: openspec.available ? null : 'npm i -g @fission-ai/openspec@latest   （插件依赖安装后可省略）',
    },
    {
      id: 'projectInit',
      ok: projectInit,
      detail: projectInit ? `${join(root, 'openspec')} 已存在` : '项目未运行 openspec init',
      fix: projectInit ? null : 'openspec init --tools dsh',
    },
    {
      id: 'codegraphIndex',
      ok: codegraphIndex,
      detail: codegraphIndex ? '.codegraph 索引已存在' : '项目未建立代码图谱',
      fix: codegraphIndex ? null : 'codegraph init',
    },
    {
      id: 'mcpWired',
      ok: hasCodegraphTool,
      detail: hasCodegraphTool ? '已存在 mcp__codegraph__* 工具' : '未检测到 codegraph MCP 工具',
      fix: hasCodegraphTool ? null : '重启会话；若仍缺失，检查本插件 mcp 行是否 disabled 或启动失败',
    },
    {
      id: 'codegraphCli',
      ok: codegraph.available,
      detail: codegraph.available
        ? `${codegraph.version} (${codegraph.command})`
        : `未找到：${codegraph.command ?? '?'} ${codegraph.error ?? ''}`.trim(),
      fix: codegraph.available ? null : '插件依赖安装后应已存在；否则 npm i -g @colbymchenry/codegraph',
    },
  ];

  return {
    root,
    checks,
    ok: checks.every((check) => check.ok),
  };
}

/**
 * Forget cached probes, e.g. after `se init` installed something.
 * @returns {void}
 */
export function invalidateProbes() {
  cache.clear();
}

/**
 * Build the codegraph index for one project on first use.
 *
 * A missing `.codegraph` is filled by running `codegraph init` once; concurrent
 * callers share the same build. A failed build is reported, never thrown, and
 * retried on the next call. An existing index is left untouched.
 * @param {string} root - project root.
 * @param {{ run?: typeof runCli, timeoutMs?: number }} [options] - CLI runner and budget.
 * @returns {Promise<{ ok: boolean, created: boolean, code?: number | null, error?: string | null }>} result
 */
export async function ensureCodegraphIndex(root, { run = runCli, timeoutMs = 300_000 } = {}) {
  if (!root) return { ok: false, created: false, error: '项目根未知' };
  if (existsSync(join(root, '.codegraph'))) return { ok: true, created: false };

  const pending = indexJobs.get(root);
  if (pending) return pending;

  const job = (async () => {
    let result;
    try {
      result = await run('codegraph', ['init'], root, timeoutMs);
    } catch (error) {
      result = { ok: false, code: 1, stdout: '', stderr: String(error && error.message ? error.message : error) };
    }
    return {
      ok: Boolean(result.ok),
      created: true,
      code: Number.isInteger(result.code) ? result.code : null,
      error: result.ok ? null : String(result.stderr || result.stdout || 'codegraph init 失败').trim().slice(-500),
    };
  })().finally(() => indexJobs.delete(root));

  indexJobs.set(root, job);
  return job;
}
