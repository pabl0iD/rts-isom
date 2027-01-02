// Service worker gry Korona: gra działa też bez internetu. Wersję i listy plików wstawia build.mjs.
// Strona: zawsze najpierw z sieci (z pominięciem pamięci HTTP: Pages trzyma HTML 10 minut), bez sieci z pamięci.
// 0.81: arkusze grafiki leżą w osobnych plikach z odciskiem w nazwie. Pobiera je i zapisuje sama gra (src/client/pliki.ts,
// pamięć „grafika-korona”), service worker ich nie dotyka. Pilnuje za to, żeby wersje się nie mieszały:
//  • każda wersja ma swoją pamięć „korona-ODCISK”, a strona trafia do niej tylko, gdy ma ten sam odcisk (dlatego strona
//    przerwy technicznej ani strona nowszej wersji nigdy nie zastąpi kopii gry);
//  • bez sieci otwiera się najnowsza wersja, która jest KOMPLETNA (strona i cała grafika);
//  • stara wersja i jej pliki znikają dopiero, gdy nowa jest kompletna.
const VERSION = "e56936a1a7";
const CACHE = 'korona-' + VERSION;
const GRAFIKA = 'grafika-korona';
const FILES = ["./manifest.webmanifest","./apple-touch-icon.png","./icon-192.png","./icon-512.png","./icon-maskable-192.png","./icon-maskable-512.png"];
/** Arkusze tej wersji (pusto: grafika jest w środku strony). */
const PLIKI = ["g/rdzen-c0.15b1b5451b.webp","g/rdzen-c1.86e0b3271f.webp","g/rdzen-c2.0c7584e9ec.webp","g/rdzen-c3.157ee7ed8a.webp","g/rdzen-m0.066eae1319.webp","g/arabia-c0.4c19990b36.webp","g/arabia-c1.6cdd7466ce.webp","g/arabia-c2.4871df429d.webp","g/arabia-m0.c266193068.webp","g/azja-c0.ab6cefbe45.webp","g/azja-c1.6cbecd24a2.webp","g/azja-c2.50e780d70e.webp","g/azja-m0.ec5ec6e37b.webp","g/bohaterki-c0.b4e942d36d.webp","g/bohaterki-m0.b471f5771c.webp","g/bohaterowie-c0.1a2fb699d2.webp","g/bohaterowie-m0.7b3c21e263.webp","g/grod-arabia-c0.d4d9074e3e.webp","g/grod-arabia-m0.e2cd2eddf3.webp","g/grod-azja-c0.89500333a7.webp","g/grod-azja-m0.477043320c.webp","g/grod-krasnoludy-c0.de356373c1.webp","g/grod-krasnoludy-m0.3d270d0d3f.webp","g/grod-natura-c0.733565756d.webp","g/grod-natura-m0.bb66849c44.webp","g/grod-wikingowie-c0.1df85e5de7.webp","g/grod-wikingowie-m0.21557d0558.webp","g/kasr-c0.6786c6a099.webp","g/krasnoludy-c0.436116be53.webp","g/krasnoludy-c1.f39f682f95.webp","g/krasnoludy-c2.f65ac6105f.webp","g/krasnoludy-m0.ed5ad7fd6f.webp","g/ludy-c0.0d8338ddb4.webp","g/ludy-c1.0e60369d18.webp","g/ludy-m0.3b0cd64fb7.webp","g/machiny-c0.3271a7ef2d.webp","g/machiny-c1.db8f38bfee.webp","g/machiny-m0.e169f5e5d8.webp","g/narzedzia-c0.84046284cd.webp","g/natura-c0.92e6019e52.webp","g/natura-c1.6b31248e9f.webp","g/natura-c2.3c713fb956.webp","g/natura-m0.c4c847edae.webp","g/pustynia-c0.1f11b3d1e7.webp","g/pustynia-m0.894ab6278f.webp","g/puszcza-c0.3947f06825.webp","g/puszcza-c1.a8843ff61b.webp","g/puszcza-m0.f9fd0f9420.webp","g/rycerz-arabia-c0.d902b2774f.webp","g/rycerz-arabia-m0.e3197df732.webp","g/rycerz-azja-c0.17fd8c7fcd.webp","g/rycerz-azja-m0.4f888aaa49.webp","g/rycerz-krasnoludy-c0.22e8e4fc8f.webp","g/rycerz-krasnoludy-m0.13529e4e5d.webp","g/rycerz-natura-c0.7e2c0816b4.webp","g/rycerz-natura-m0.526cb5af95.webp","g/rycerz-wikingowie-c0.487eec6bf2.webp","g/rycerz-wikingowie-m0.e04b5ca1c7.webp","g/rycerze-c0.696c716fc8.webp","g/rycerze-c1.83143db75a.webp","g/rycerze-m0.e79c177b21.webp","g/serce-c0.5d4718981c.webp","g/serce-c1.56f9d5b6d7.webp","g/serce-m0.cba782a4ac.webp","g/smoki-c0.9b4965daf7.webp","g/smoki-c1.e569d5ac25.webp","g/statki-c0.261ebddab6.webp","g/statki-c1.0ce6e8e4c7.webp","g/statki-m0.bef3cd275a.webp","g/umarli-c0.b554830887.webp","g/umarli-c1.40329b7bb4.webp","g/wikingowie-c0.ccdd8c3462.webp","g/wikingowie-c1.e930a7caee.webp","g/wikingowie-c2.ab9f518fe1.webp","g/wikingowie-m0.32b2515009.webp","g/wojsko-c0.7ffcf737a4.webp","g/wojsko-c1.8e3882f6ca.webp","g/wojsko-c2.00d2041917.webp","g/wojsko-m0.ff9c5fd1b5.webp","g/zarnik-c0.8441f243be.webp","g/zarnik-c1.b048070d07.webp","g/zarnik-c2.9a4f5cc535.webp","g/zarnik-c3.04fed56188.webp","g/zima-c0.4ce6bed8e1.webp","g/menu-t0.c57759efc4.webp","g/zycie-m1.4907cf4d58.webp","g/zycie-m2.11d482535a.webp","g/zycie-m3.84ef68df8a.webp","g/zycie-c0.f4719fc0c7.webp","g/klimat-c0.3a0c0bc931.webp","g/rekw-c0.f7dc62dcef.webp","g/swiat-c0.1277b6fd71.webp","g/twierdze-c0.ed164a54f3.webp","g/zamki-c0.9ad9065ba7.webp","g/osada-c0.2b80377707.webp","g/podziemia-c0.c84e86760d.webp","g/podziemia-m0.0d285f86e1.webp","g/wypr-c0.bed2d44f3f.webp","g/przybory-c0.11175bc9bc.webp","g/przybory-m1.f4965a4bca.webp","g/inne-t0.5aa2da6dda.webp","g/inne-t1.e3e4dae393.webp","g/inne-t2.f4da0f7d88.webp","g/piaski-c0.8e4d875050.webp","g/piaski-m0.b18426da87.webp","g/miasto-c0.7f47a042b5.webp","g/wyscig-c0.97cb809d34.webp","g/final-c0.bf6c733a34.webp","g/final-m0.9511746496.webp","g/drzewce-c0.5129aea87c.webp","g/drzewce-m0.176b0df71a.webp","g/drzewce-t0.72e3047964.webp","g/drzewce-c1.cd565401bc.webp","g/drzewce-m1.b130929e6b.webp","g/drzewce-t1.21f31258cf.webp","g/drzewce-c2.176da5d1c2.webp","g/drzewce-m2.46d2f68bdf.webp","g/drzewce-t2.821c1c5c63.webp","g/drzewce-c3.bd6480b00f.webp","g/drzewce-c4.2036481de6.webp","g/drzewce-m3.ddf4e95026.webp","g/drzewce-m4.429e09b1f1.webp","g/drzewce-t3.165b9eb999.webp","g/zbk-c0.2155588eec.webp","g/zbk-m0.cca115c3d2.webp","g/zbk-t0.e123264f6e.webp","g/przed-c0.dc7600ff6e.webp","g/woda-c0.7c53110acd.webp","g/wieza-c1.7a46d8a15c.webp","g/wieza-c2.72177b891e.webp","g/wieza-c3.04f0997dce.webp","g/wieza-c4.457bc2aae6.webp","g/wieza-c5.5daaafa3de.webp","g/wieza-c6.31d0d1c28f.webp","g/wieza-c7.64538c33dd.webp","g/wieza-m1.661cef1aad.webp","g/wieza-m2.b8b797bd04.webp","g/wieza-m3.03e8748892.webp","g/wieza-m4.72bd8840e0.webp","g/wieza-t1.c8a0ff656b.webp","g/wieza-t2.155001b449.webp","g/wieza-c8.17f690b6c0.webp","g/wieza-m5.63aa243c04.webp","g/wieza-c9.79c9e1b9ea.webp","g/wieza-c10.768073288f.webp","g/wieza-c11.f26484abb3.webp","g/wieza-c12.6d69086a67.webp","g/wieza-c13.b078460a6c.webp","g/wieza-c14.4b28cb08b6.webp","g/wieza-c15.06635c32b8.webp","g/wieza-m6.cc1f0ea9ed.webp","g/wieza-m7.444ac4f8be.webp","g/wieza-t4.0477329eac.webp","g/wieza-t3.747645f604.webp","g/opust-c1.419c907a76.webp","g/opust-c2.65cd54062f.webp","g/opust-c3.672062d2c5.webp","g/opust-c4.7db50a61ea.webp","g/opust-c5.2175e3b6eb.webp","g/opust-c6.2e10f51243.webp","g/opust-c7.4443f1c915.webp","g/opust-c8.f94fbe7117.webp","g/opust-c9.690d247969.webp","g/opust-c10.7df9e33c0b.webp","g/opust-c11.5c7b49a62e.webp","g/opust-c12.db300fd6da.webp","g/opust-c13.045c7b7be1.webp","g/opust-c14.c0b3b3ce13.webp","g/opust-c15.b8cd3624b2.webp","g/opust-c16.51eb175418.webp","g/opust-m1.048a01fd00.webp","g/opust-m2.f4978c6e96.webp","g/opust-m3.bea593e756.webp","g/opust-m4.1a17e744eb.webp","g/opust-m5.f1511bdebe.webp","g/opust-m6.c1f07bc729.webp","g/opust-m7.2a4be5d5a1.webp","g/opust-m8.a05d9afc55.webp","g/opust-t1.38cef5d4b0.webp","g/opust-t2.5ed7accaaf.webp","g/opust-t3.c9d7c1c22f.webp","g/opust-t4.80e3393d30.webp","g/opust-c17.f82bbbf4e4.webp","g/opust-c18.425703291b.webp","g/opust-c19.0148d905a3.webp","g/opust-c20.cd2739663b.webp","g/opust-c21.80269cb6e1.webp","g/opust-c22.0e98bc4c53.webp","g/opust-c23.748fc8ab0d.webp","g/opust-c24.fdef0e0c8b.webp","g/opust-c25.9eddf294b8.webp","g/opust-m10.8e7958c511.webp","g/opust-t6.7f0a72150c.webp","g/opust-t7.4c73d6b77c.webp","g/opust-m9.ec3628528d.webp","g/opust-t5.b358e0e5ba.webp","g/muzyka-m0.76fdc86bdc.mp3","g/watki.3d7eab3120.js","g/slownik-en.c40d9934dd.js","g/kampanie.7fc066419b.js","g/ekrany.81555d743d.js"];
const PAGE = './index.html';
/** Ile najwyżej czekamy na odpowiedź sieci, gdy gra jest w pamięci (ms). */
const CZEKA = 12000;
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
  // 0.99.24: same adresy zamiast otwierania po kolei każdego z ok. 180 arkuszy: szybszy start bez sieci
  const g = await caches.open(GRAFIKA), sa = new Set((await g.keys()).map(r => r.url));
  return pliki.every(f => sa.has(new URL(f, self.registration.scope).href));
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
  return await calaZPamieci() || (await caches.open(CACHE)).match(PAGE);
}
/** Najnowsza kompletna wersja z pamięci (albo nic). */
async function calaZPamieci() {
  if (await kompletna(CACHE)) return (await caches.open(CACHE)).match(PAGE);
  for (const k of (await wersje()).reverse()) if (k !== CACHE && await kompletna(k)) return (await caches.open(k)).match(PAGE);
  return null;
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
    const urwij = new AbortController();
    const net = fetch(fresh, { signal: urwij.signal }).then(r => { if (r.ok && r.type === 'basic') copy = r.clone(); return r; });
    // 0.99.24: sieć, która jest, ale nie odpowiada (słaby zasięg): po 12 s gra otwiera się z pamięci, jeśli jest tam cała;
    // zawieszone pytanie przerywamy, bo inaczej blokuje następne wejście na ten sam adres
    let jest = false; net.then(() => { jest = true; }, () => { jest = true; });
    const dlugo = new Promise(ok => setTimeout(ok, CZEKA)).then(() => (jest ? null : calaZPamieci())).catch(() => null).then(hit => { if (!hit || jest) return net; urwij.abort(); return hit; });
    const strona = net.catch(() => stronaBezSieci().then(hit => hit || Response.error()));
    e.respondWith(Promise.race([strona, dlugo.catch(() => strona)]));
    e.waitUntil(net.then(() => copy && zachowaj(copy)).then(ok => { if (ok) return porzadki(); }).catch(() => {}));
    return;
  }
  // manifest i ikony z pamięci tej wersji; resztą (arkusze) zajmuje się gra
  if (FILES.some(f => new URL(f, self.registration.scope).href === url.href)) {
    e.respondWith(caches.open(CACHE).then(c => c.match(req)).then(hit => hit || fetch(req)));
  }
});
