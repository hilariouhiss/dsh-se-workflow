/** Run every test file; apply/tool create their own scratch project when no root is passed. */
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const TESTS = [
  'compat',
  'security',
  'invariants',
  'prompt',
  'docs',
  'smoke',
  'config',
  'autonomy',
  'root',
  'indexer',
  'state-dir',
  'gate',
  'dependency',
  'tasks',
  'deviations',
  'spec',
  'review',
  'knowledge',
  'metrics',
  'state-file',
  'client',
  'ponytail',
  'cli',
  'integration',
  'actions',
  'apply',
  'tool',
];

let failed = 0;
for (const name of TESTS) {
  console.log(`\n# ${name}`);
  const result = spawnSync(process.execPath, [join(HERE, `${name}.mjs`)], {
    cwd: join(HERE, '..'),
    stdio: 'inherit',
  });
  if (result.error) {
    console.error(result.error);
    failed += 1;
  } else if (result.status !== 0) {
    failed += 1;
  }
}

if (failed > 0) {
  console.error(`\n${failed} test file(s) failed`);
  process.exit(1);
}
console.log(`\nall ${TESTS.length} test files passed`);
