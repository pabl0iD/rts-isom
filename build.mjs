// Buduje grę do jednego samodzielnego pliku dist/index.html
// (kod JS wklejany jest do szablonu src/index.html w miejsce znacznika /*BUNDLE*/)
// oraz serwer meczowy dist/server.cjs, który działa bez npm install.
import * as esbuild from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const watch = process.argv.includes('--watch');

async function inline(result) {
  const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  let tpl = await readFile('src/index.html', 'utf8');
  // arkusze sprite'ów z modeli 3D (npm run sprites) trafiają do strony jako data URL
  if (existsSync('assets/sprites/sprites.json')) {
    const json = JSON.parse(await readFile('assets/sprites/sprites.json', 'utf8'));
    const images = {};
    for (const name of json.sheets) images[name] = 'data:image/png;base64,' + (await readFile('assets/sprites/' + name)).toString('base64');
    const tag = `<script>window.__SPRITES__=${JSON.stringify({ json, images })}</script>`;
    tpl = tpl.replace('<script>/*BUNDLE*/', () => tag + '\n<script>/*BUNDLE*/');
    console.log(`arkusze sprite'ów: ${json.sheets.length} (${(tag.length / 1024 / 1024).toFixed(1)} MB)`);
  }
  await mkdir('dist', { recursive: true });
  await writeFile('dist/index.html', tpl.replace('/*BUNDLE*/', () => js));
  console.log(`dist/index.html gotowy (${(js.length / 1024).toFixed(0)} KB JS)`);
}

const options = {
  entryPoints: ['src/client/main.ts'],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  minify: !watch,
  write: false,
  legalComments: 'none',
};

const serverOptions = {
  entryPoints: ['server/main.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node18',
  outfile: 'dist/server.cjs',
  external: ['bufferutil', 'utf-8-validate'],
  legalComments: 'none',
  logLevel: 'warning',
};

if (watch) {
  const sctx = await esbuild.context(serverOptions);
  await sctx.watch();
  const ctx = await esbuild.context({
    ...options,
    plugins: [{ name: 'inline', setup(b) { b.onEnd(r => r.errors.length || inline(r)); } }],
  });
  await ctx.watch();
  console.log('Obserwuję zmiany…');
} else {
  await inline(await esbuild.build(options));
  await esbuild.build(serverOptions);
  console.log('dist/server.cjs gotowy');
}
