// Service worker gry Korona (wersja c871935ecf): strona z pamięci, gdy nie ma sieci.
// 0.66: strona zawsze najpierw z sieci z pominięciem pamięci HTTP (Pages trzyma HTML 10 minut), a strona przerwy
// technicznej (znacznik korona-przerwa) nigdy nie zastępuje kopii gry na czas bez sieci: po końcu przerwy
// zainstalowana aplikacja od razu dostaje grę, a nie przerwę z pamięci.
const CACHE = 'korona-c871935ecf';
const FILES = ["./manifest.webmanifest","./apple-touch-icon.png","./icon-192.png","./icon-512.png","./icon-maskable-192.png","./icon-maskable-512.png"];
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
