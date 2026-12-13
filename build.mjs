// Buduje grę do jednego samodzielnego pliku dist/index.html
// (kod JS wklejany jest do szablonu src/index.html w miejsce znacznika /*BUNDLE*/)
// oraz serwer meczowy dist/server.cjs, który działa bez npm install.
import * as esbuild from 'esbuild';
import { readFile, writeFile, mkdir, copyFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { existsSync, statSync, readFileSync } from 'node:fs';

const watch = process.argv.includes('--watch');

async function inline(result) {
  const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  let tpl = await readFile('src/index.html', 'utf8');
  // arkusze sprite'ów z modeli 3D (npm run sprites) trafiają do strony jako data URL
  if (existsSync('assets/sprites/sprites.json')) {
    const json = JSON.parse(await readFile('assets/sprites/sprites.json', 'utf8'));
    const dataUrl = async name => {
      // WebP (npm run sprites:webp) jest 2–3 razy lżejszy od PNG; bierzemy go, gdy jest świeży
      const png = 'assets/sprites/' + name, webp = png.replace(/\.png$/, '.webp');
      const useWebp = existsSync(webp) && (!existsSync(png) || statSync(webp).mtimeMs >= statSync(png).mtimeMs - 120000);
      return (useWebp ? 'data:image/webp;base64,' : 'data:image/png;base64,') + (await readFile(useWebp ? webp : png)).toString('base64');
    };
    const images = {};
    for (const name of json.sheets) images[name] = await dataUrl(name);
    const tag = `<script>window.__SPRITES__=${JSON.stringify({ json, images })}</script>`;
    // arkusze nacji: zwykły tekst (nie kod JS), dekodowany dopiero, gdy nacja jest w grze
    let extra = '';
    for (const names of Object.values(json.groups ?? {})) for (const name of names) extra += `<script type="text/plain" id="spr:${name}">${await dataUrl(name)}</script>\n`;
    tpl = tpl.replace('<script>/*BUNDLE*/', () => tag + '\n' + extra + '<script>/*BUNDLE*/');
    console.log(`arkusze sprite'ów: ${json.sheets.length} + nacje ${Object.keys(json.groups ?? {}).length} (${((tag.length + extra.length) / 1024 / 1024).toFixed(1)} MB)`);
  }
  // wątek generujący teren wielkich map: osobny pakiet, w stronie jako tekst (uruchamiany z Bloba)
  const gw = await esbuild.build({ entryPoints: ['src/client/genworker.ts'], bundle: true, format: 'iife', target: 'es2020', minify: true, write: false });
  const gwText = gw.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  tpl = tpl.replace('<script>/*BUNDLE*/', () => `<script type="text/plain" id="genworker">${gwText}</script>\n<script>/*BUNDLE*/`);
  await mkdir('dist', { recursive: true });
  const html = tpl.replace('/*BUNDLE*/', () => js);
  await writeFile('dist/index.html', html);
  console.log(`dist/index.html gotowy (${(js.length / 1024).toFixed(0)} KB JS)`);
  await pwa(createHash('sha1').update(html).digest('hex').slice(0, 10));
}

/** Aplikacja instalowana z przeglądarki: manifest, ikony i service worker (gra działa też bez internetu). */
async function pwa(version) {
  const icons = (await readdir('assets/pwa')).filter(f => f.endsWith('.png'));
  for (const f of icons) await copyFile('assets/pwa/' + f, 'dist/' + f);
  const manifest = {
    name: 'Korona: izometryczny RTS', short_name: 'Korona', lang: 'pl',
    description: 'Strategia czasu rzeczywistego w rzucie izometrycznym, w stylu Tzara.',
    start_url: './', scope: './', display: 'fullscreen', display_override: ['fullscreen', 'standalone'], orientation: 'any',
    background_color: '#1b130b', theme_color: '#2a1e13',
    icons: [
      { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
  await writeFile('dist/manifest.webmanifest', JSON.stringify(manifest, null, 2));
  const files = ['./', './index.html', './manifest.webmanifest', ...icons.map(f => './' + f)];
  await writeFile('dist/sw.js', `// Service worker gry Korona (wersja ${version}): strona z pamięci, gdy nie ma sieci.
const CACHE = 'korona-${version}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('korona-') && k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin && req.mode === 'navigate') {
    // strona: najpierw sieć (nowa wersja), bez sieci z pamięci
    e.respondWith(fetch(req).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); return r; })
      .catch(() => caches.match('./index.html')));
    return;
  }
  if (url.origin === location.origin || url.hostname.endsWith('gstatic.com') || url.hostname.endsWith('googleapis.com')) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
      if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return r;
    })));
  }
});
`);
  console.log(`PWA: manifest, ${icons.length} ikon, sw.js (${version})`);
}

const options = {
  entryPoints: ['src/client/main.ts'],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  minify: !watch,
  write: false,
  legalComments: 'none',
  define: { __VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version) },
};

const serverOptions = {
  entryPoints: ['server/main.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node18',
  outfile: 'dist/server.cjs',
  external: ['bufferutil', 'utf-8-validate', 'pg-native'],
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
