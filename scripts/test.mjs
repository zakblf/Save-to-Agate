// Runs the tests: each test/*.test.ts bundled for Node, then node --test.
import * as esbuild from 'esbuild';
import { readdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const out = '.test-build';
rmSync(out, { recursive: true, force: true });
const tests = readdirSync('test').filter((name) => name.endsWith('.test.ts'));
await esbuild.build({
  entryPoints: tests.map((name) => `test/${name}`),
  outdir: out,
  bundle: true,
  platform: 'node',
  // CommonJS: Defuddle's build is CommonJS, which ES modules can't
  // import by name.
  format: 'cjs',
  outExtension: { '.js': '.cjs' },
  target: 'node22',
  logLevel: 'warning',
});
const files = tests.map((name) => `${out}/${name.replace(/\.ts$/, '.cjs')}`);
const run = spawnSync(process.execPath, ['--require', './test/setup.cjs', '--test', ...files], { stdio: 'inherit' });
process.exit(run.status ?? 1);
