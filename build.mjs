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
  // czcionki wbudowane (Cinzel, Alegreya Sans; OFL): gra wygląda tak samo bez internetu (wcześniej z Google Fonts)
  if (existsSync('assets/fonts')) {
    const LAT = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
    const EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
    let css = '';
    for (const f of (await readdir('assets/fonts')).filter(f => f.endsWith('.woff2'))) {
      const m = /^(cinzel|alegreya-sans)-(latin-ext|latin)-(\d+)-(normal|italic)\.woff2$/.exec(f);
      if (!m) continue;
      const fam = m[1] === 'cinzel' ? 'Cinzel' : 'Alegreya Sans';
      css += `@font-face{font-family:'${fam}';font-style:${m[4]};font-weight:${m[3]};font-display:swap;src:url(data:font/woff2;base64,${(await readFile('assets/fonts/' + f)).toString('base64')}) format('woff2');unicode-range:${m[2] === 'latin' ? LAT : EXT}}\n`;
    }
    tpl = tpl.replace(/<link rel="preconnect"[^>]*fonts\.googleapis[^>]*>\s*/g, '').replace(/<link rel="preconnect"[^>]*fonts\.gstatic[^>]*>\s*/g, '').replace(/<link href="https:\/\/fonts\.googleapis[^>]*>/, () => `<style>${css}</style>`);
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
  const files = ['./manifest.webmanifest', ...icons.map(f => './' + f)];
  await writeFile('dist/sw.js', `// Service worker gry Korona (wersja ${version}): strona z pamięci, gdy nie ma sieci.
// 0.66: strona zawsze najpierw z sieci z pominięciem pamięci HTTP (Pages trzyma HTML 10 minut), a strona przerwy
// technicznej (znacznik korona-przerwa) nigdy nie zastępuje kopii gry na czas bez sieci: po końcu przerwy
// zainstalowana aplikacja od razu dostaje grę, a nie przerwę z pamięci.
const CACHE = 'korona-${version}';
const FILES = ${JSON.stringify(files)};
const PAGE = './index.html';
/** Czy odpowiedź to strona przerwy (znacznik w pierwszych 8 KB; dalej nie czytamy). */
async function isBreak(r) {
  try {
    const rd = r.body.getReader(), dec = new TextDecoder();
    let s = '';
    while (s.length < 8192) { const { value, done } = await rd.read(); if (done) break; s += dec.decode(value, { stream: true }); }
    rd.cancel().catch(() => {});
    return /name="korona-przerwa"/.test(s);
  } catch (e) { return false; }
}
/** Kopia gry na czas bez sieci: tylko prawdziwa strona gry. */
async function keepPage(c, r) {
  if (!r || !r.ok || r.type !== 'basic' || await isBreak(r.clone())) return false;
  await c.put(PAGE, r.clone()); await c.put('./', r);
  return true;
}
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
    let ok = false;
    try { ok = await keepPage(c, await fetch(new Request('./', { cache: 'reload' }))); } catch (err) { /* bez sieci */ }
    // w czasie przerwy (albo bez sieci) zostaje poprzednia kopia gry, jeśli to gra (starszy SW mógł nadpisać
    // ./index.html stroną przerwy, ale ./ z jego instalacji to jeszcze gra)
    for (const key of [PAGE, './']) { if (ok) break; const old = await caches.match(key); if (old) ok = await keepPage(c, old); }
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('korona-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // strona przerwy sprawdza, czy gra wróciła: zawsze z sieci, bez zapisu w pamięci
  if (url.origin === location.origin && url.searchParams.has('przerwa')) return;
  if (url.origin === location.origin && req.mode === 'navigate') {
    // strona: najpierw sieć (nowa wersja, bez 10 minut z pamięci HTTP), bez sieci z pamięci
    let fresh = req;
    try { fresh = new Request(req, { cache: 'no-cache' }); } catch (err) { /* starsza przeglądarka */ }
    let copy = null;
    const net = fetch(fresh).then(r => { if (r.ok && r.type === 'basic') copy = r.clone(); return r; });
    e.respondWith(net.catch(() => caches.match(PAGE).then(hit => hit || Response.error())));
    e.waitUntil(net.then(() => copy && caches.open(CACHE).then(c => keepPage(c, copy))).catch(() => {}));
    return;
  }
  if (url.origin === location.origin || url.hostname.endsWith('gstatic.com') || url.hostname.endsWith('googleapis.com')) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
      if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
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
