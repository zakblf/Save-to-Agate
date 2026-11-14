// Builds the extension into dist/: the scripts bundled with esbuild, the
// pages, the style and the icons copied. `--watch` rebuilds on change;
// `--e2e` adds the access the end-to-end test needs to drive a tab.
import * as esbuild from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const watch = process.argv.includes('--watch');
const e2e = process.argv.includes('--e2e');
const out = e2e ? 'dist-e2e' : 'dist';

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync('static', out, { recursive: true });

if (e2e) {
  const manifest = JSON.parse(readFileSync(`${out}/manifest.json`, 'utf8'));
  manifest.permissions.push('tabs');
  manifest.host_permissions = ['<all_urls>'];
  writeFileSync(`${out}/manifest.json`, JSON.stringify(manifest, null, 2));
}

const options = {
  entryPoints: {
    popup: 'src/popup.ts',
    options: 'src/options.ts',
    background: 'src/background.ts',
    inject: 'src/inject.ts',
  },
  outdir: out,
  bundle: true,
  format: 'iife',
  target: 'chrome127',
  minify: !watch,
  sourcemap: watch ? 'inline' : false,
  legalComments: 'none',
  logLevel: 'info',
};

if (watch) {
  const context = await esbuild.context(options);
  await context.watch();
} else {
  await esbuild.build(options);
}
