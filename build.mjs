// Buduje grę do jednego samodzielnego pliku dist/index.html
// (kod JS wklejany jest do szablonu src/index.html w miejsce znacznika /*BUNDLE*/)
// oraz serwer meczowy dist/server.cjs, który działa bez npm install.
import * as esbuild from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const watch = process.argv.includes('--watch');

async function inline(result) {
  const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const tpl = await readFile('src/index.html', 'utf8');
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
