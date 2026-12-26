// Service worker gry Korona: gra działa też bez internetu. Wersję i listy plików wstawia build.mjs.
// Strona: zawsze najpierw z sieci (z pominięciem pamięci HTTP: Pages trzyma HTML 10 minut), bez sieci z pamięci.
// 0.81: arkusze grafiki leżą w osobnych plikach z odciskiem w nazwie. Pobiera je i zapisuje sama gra (src/client/pliki.ts,
// pamięć „grafika-korona”), service worker ich nie dotyka. Pilnuje za to, żeby wersje się nie mieszały:
//  • każda wersja ma swoją pamięć „korona-ODCISK”, a strona trafia do niej tylko, gdy ma ten sam odcisk (dlatego strona
//    przerwy technicznej ani strona nowszej wersji nigdy nie zastąpi kopii gry);
//  • bez sieci otwiera się najnowsza wersja, która jest KOMPLETNA (strona i cała grafika);
//  • stara wersja i jej pliki znikają dopiero, gdy nowa jest kompletna.
const VERSION = "93d6d07b9a";
const CACHE = 'korona-' + VERSION;
const GRAFIKA = 'grafika-korona';
const FILES = ["./manifest.webmanifest","./apple-touch-icon.png","./icon-192.png","./icon-512.png","./icon-maskable-192.png","./icon-maskable-512.png"];
/** Arkusze tej wersji (pusto: grafika jest w środku strony). */
const PLIKI = ["g/rdzen-c0.8a362004b3.webp","g/rdzen-c1.96bb448243.webp","g/rdzen-c2.46d402b700.webp","g/rdzen-m0.5bfb6e7838.webp","g/arabia-c0.e3355294f6.webp","g/arabia-c1.fedb03f214.webp","g/arabia-m0.9f394f2696.webp","g/azja-c0.c01d37aa38.webp","g/azja-c1.0942613e8b.webp","g/azja-m0.de912faa29.webp","g/bohaterowie-c0.2ebab4e185.webp","g/bohaterowie-m0.48f0a83564.webp","g/grod-arabia-c0.78f123815e.webp","g/grod-arabia-m0.e2cd2eddf3.webp","g/grod-azja-c0.cb2c119e5c.webp","g/grod-azja-m0.477043320c.webp","g/grod-krasnoludy-c0.766cebf793.webp","g/grod-krasnoludy-m0.3d270d0d3f.webp","g/grod-natura-c0.d97f77ff98.webp","g/grod-natura-m0.bb66849c44.webp","g/grod-wikingowie-c0.07d4d8a823.webp","g/grod-wikingowie-m0.21557d0558.webp","g/kasr-c0.74b228876d.webp","g/krasnoludy-c0.1140489ac2.webp","g/krasnoludy-c1.1eea7d3240.webp","g/krasnoludy-m0.a8a83cb972.webp","g/ludy-c0.96d9f75397.webp","g/ludy-c1.d2900c3576.webp","g/ludy-m0.c1c6f11336.webp","g/machiny-c0.2de995664c.webp","g/machiny-c1.cc806815bf.webp","g/machiny-m0.133937b245.webp","g/natura-c0.f448824fcd.webp","g/natura-c1.40b5c87b80.webp","g/natura-m0.364f55f94f.webp","g/pustynia-c0.262cac306d.webp","g/pustynia-m0.efc45efa5a.webp","g/puszcza-c0.7cf8fbfd8f.webp","g/puszcza-c1.0fabbdf54e.webp","g/puszcza-m0.f9fd0f9420.webp","g/rycerze-c0.1d461d13d4.webp","g/rycerze-m0.8dbcd3564a.webp","g/serce-c0.ce5fe15c51.webp","g/serce-m0.afffa977a6.webp","g/smoki-c0.9b4965daf7.webp","g/smoki-c1.e569d5ac25.webp","g/statki-c0.261ebddab6.webp","g/statki-c1.0ce6e8e4c7.webp","g/statki-m0.bef3cd275a.webp","g/umarli-c0.0544c3fa01.webp","g/wikingowie-c0.fe43db401f.webp","g/wikingowie-c1.fcca6a9ef1.webp","g/wikingowie-m0.025ca80032.webp","g/wojsko-c0.013c8b1c2e.webp","g/wojsko-c1.338e6c8051.webp","g/wojsko-m0.ebd500379e.webp","g/zarnik-c0.8441f243be.webp","g/zarnik-c1.b048070d07.webp","g/zarnik-c2.9a4f5cc535.webp","g/zarnik-c3.04fed56188.webp","g/zima-c0.4ce6bed8e1.webp","g/klimat-c0.07c3229322.webp","g/rekw-c0.f7dc62dcef.webp","g/swiat-c0.1277b6fd71.webp","g/twierdze-c0.ed164a54f3.webp","g/zamki-c0.9ad9065ba7.webp","g/osada-c0.2b80377707.webp","g/podziemia-c0.c84e86760d.webp","g/podziemia-m0.0d285f86e1.webp","g/piaski-c0.8e4d875050.webp","g/piaski-m0.900745202f.webp","g/miasto-c0.7f47a042b5.webp","g/wyscig-c0.97cb809d34.webp","g/final-c0.bf6c733a34.webp","g/final-m0.9511746496.webp","g/drzewce-c0.5129aea87c.webp","g/drzewce-m0.176b0df71a.webp","g/drzewce-t0.72e3047964.webp","g/drzewce-c1.cd565401bc.webp","g/drzewce-m1.b130929e6b.webp","g/drzewce-t1.21f31258cf.webp","g/drzewce-c2.176da5d1c2.webp","g/drzewce-m2.46d2f68bdf.webp","g/drzewce-t2.821c1c5c63.webp","g/drzewce-c3.bd6480b00f.webp","g/drzewce-c4.2036481de6.webp","g/drzewce-m3.ddf4e95026.webp","g/drzewce-m4.429e09b1f1.webp","g/drzewce-t3.165b9eb999.webp","g/zbk-c0.8490ce81f3.webp","g/zbk-m0.cca115c3d2.webp","g/zbk-t0.e123264f6e.webp","g/przed-c0.dc7600ff6e.webp","g/kampanie.7f0a24ca1b.js","g/ekrany.24e5385085.js"];
const PAGE = './index.html';
/** Lista arkuszy wersji, zapisana w jej pamięci (następna wersja musi wiedzieć, czy ta jest kompletna). */
const LISTA = './arkusze-wersji.json';

/** Odcisk wydania z nagłówka strony ('' : wersja sprzed 0.81 albo nie gra). Czytamy tylko początek. */
async function wydanie(r) {
  try {
    const rd = r.body.getReader(), dec = new TextDecoder();
    let s = '';
    while (s.length < 8192) { const { value, done } = await rd.read(); if (done) break; s += dec.decode(value, { stream: true }); }
    rd.cancel().catch(() => {});
    const m = /name="korona-wydanie" content="([0-9a-f]+)"/.exec(s);
    return m ? m[1] : /name="korona-przerwa"/.test(s) ? 'przerwa' : '';
  } catch (e) { return 'przerwa'; }
}
/** Kopia gry na czas bez sieci: tylko strona dokładnie tej wersji. */
async function zachowaj(r) {
  if (!r || !r.ok || r.type !== 'basic' || await wydanie(r.clone()) !== VERSION) return false;
  await (await caches.open(CACHE)).put(PAGE, r);
  return true;
}
/** Czy wersja z tej pamięci da się uruchomić bez sieci w całości. */
async function kompletna(nazwa) {
  const c = await caches.open(nazwa), strona = await c.match(PAGE);
  if (!strona) return false;
  const lista = await c.match(LISTA);
  // sprzed 0.81: cała gra w jednym pliku (ale nie strona nowszej gry, którą zapisał tam stary service worker)
  if (!lista) return await wydanie(strona) === '';
  const pliki = await lista.json();
  if (!pliki.length) return true;
  const g = await caches.open(GRAFIKA);
  for (const f of pliki) if (!await g.match(f)) return false;
  return true;
}
const wersje = async () => (await caches.keys()).filter(k => k.startsWith('korona-'));
/** Gdy ta wersja jest kompletna: usuń starsze i arkusze, których już nie używa (przy innych otwartych kartach później). */
async function porzadki() {
  if (!await kompletna(CACHE)) return;
  await Promise.all((await wersje()).filter(k => k !== CACHE).map(k => caches.delete(k)));
  if ((await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).length > 1) return;
  if (!await caches.has(GRAFIKA)) return;
  const g = await caches.open(GRAFIKA), moje = new Set(PLIKI.map(f => new URL(f, self.registration.scope).href));
  for (const r of await g.keys()) if (!moje.has(r.url)) await g.delete(r);
}
/** Strona bez sieci: ta wersja, jeśli kompletna; inaczej starsza kompletna; w ostateczności to, co jest (brakuje tylko części grafiki). */
async function stronaBezSieci() {
  if (await kompletna(CACHE)) return (await caches.open(CACHE)).match(PAGE);
  for (const k of (await wersje()).reverse()) if (k !== CACHE && await kompletna(k)) return (await caches.open(k)).match(PAGE);
  return (await caches.open(CACHE)).match(PAGE);
}
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
    await c.put(LISTA, new Response(JSON.stringify(PLIKI), { headers: { 'content-type': 'application/json' } }));
    try { await zachowaj(await fetch(new Request('./', { cache: 'no-cache' }))); } catch (err) { /* bez sieci: strona zapisze się przy następnym wejściu */ }
  })());
});
/** Ze starszych wersji zostaje najwyżej jedna: najnowsza kompletna (na wypadek braku sieci, zanim ta się dociągnie). */
async function przytnij() {
  let mam = false;
  for (const k of (await wersje()).reverse()) if (k !== CACHE) { if (!mam && await kompletna(k)) mam = true; else await caches.delete(k); }
}
self.addEventListener('activate', e => { e.waitUntil(porzadki().then(przytnij).catch(() => {}).then(() => self.clients.claim())); });
self.addEventListener('message', e => { if (e.data && e.data.t === 'komplet') e.waitUntil(porzadki()); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // strona przerwy sprawdza, czy gra wróciła: zawsze z sieci, bez zapisu w pamięci
  if (url.searchParams.has('przerwa')) return;
  if (req.mode === 'navigate') {
    let fresh = req;
    try { fresh = new Request(req, { cache: 'no-cache' }); } catch (err) { /* starsza przeglądarka */ }
    let copy = null;
    const net = fetch(fresh).then(r => { if (r.ok && r.type === 'basic') copy = r.clone(); return r; });
    e.respondWith(net.catch(() => stronaBezSieci().then(hit => hit || Response.error())));
    e.waitUntil(net.then(() => copy && zachowaj(copy)).then(ok => { if (ok) return porzadki(); }).catch(() => {}));
    return;
  }
  // manifest i ikony z pamięci tej wersji; resztą (arkusze) zajmuje się gra
  if (FILES.some(f => new URL(f, self.registration.scope).href === url.href)) {
    e.respondWith(caches.open(CACHE).then(c => c.match(req)).then(hit => hit || fetch(req)));
  }
});
