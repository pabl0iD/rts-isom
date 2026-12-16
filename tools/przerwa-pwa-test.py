#!/usr/bin/env python3
# Test PWA i strony przerwy (0.66): SW gry zainstalowany → strona przerwy → gra; odświeżenie, ponowne otwarcie
# i samo-sprawdzanie otwartej przerwy pokazują grę, a bez sieci gra (nie przerwa) z pamięci SW.
# Serwer naśladuje GitHub Pages (Cache-Control: max-age=600, Last-Modified). Wymaga Pythona z playwright i Chrome.
# Użycie (z katalogu repozytorium, po npm run build i node tools/przerwa.mjs):
#   python3 tools/przerwa-pwa-test.py [commit_starej_wersji=26ff88d] [chrome=/usr/bin/google-chrome]
import asyncio, os, shutil, subprocess, sys, tempfile, threading, time, functools, http.server
from playwright.async_api import async_playwright
OLD = sys.argv[1] if len(sys.argv) > 1 else '26ff88d'
CHROME = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
ROOT = tempfile.mkdtemp(prefix='korona-pwa-')
SITE, V = ROOT + '/site', ROOT + '/v'
for d in ['site', 'v/g65', 'v/p65', 'v/p66', 'v/g66']: os.makedirs(f'{ROOT}/{d}')
for d in ['g65', 'p65', 'p66', 'g66']:
    for f in os.listdir('dist'):
        if f.endswith('.png') or f == 'manifest.webmanifest': shutil.copyfile('dist/' + f, f'{V}/{d}/{f}')
def show(path, out): open(out, 'wb').write(subprocess.check_output(['git', 'show', f'{OLD}:{path}']))
show('dist/index.html', f'{V}/g65/index.html'); show('dist/sw.js', f'{V}/g65/sw.js')
show('dist/przerwa.html', f'{V}/p65/index.html'); show('dist/sw.js', f'{V}/p65/sw.js')
shutil.copyfile('dist/przerwa.html', f'{V}/p66/index.html'); shutil.copyfile('dist/sw.js', f'{V}/p66/sw.js')
shutil.copyfile('dist/index.html', f'{V}/g66/index.html'); shutil.copyfile('dist/sw.js', f'{V}/g66/sw.js')
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self): self.send_header('Cache-Control', 'max-age=600'); super().end_headers()
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=SITE))
threading.Thread(target=srv.serve_forever, daemon=True).start()
U = f'http://localhost:{srv.server_address[1]}/'
GAME_T, BREAK_T = 'Korona: izometryczny RTS', 'przerwa'
res = []
def switch(v):
    time.sleep(1.1)  # Last-Modified ma sekundy
    for f in os.listdir(V + '/' + v):
        shutil.copyfile(f'{V}/{v}/{f}', f'{SITE}/{f}')
        os.utime(f'{SITE}/{f}')
def rec(name, ok, info=''):
    res.append((name, ok)); print(('OK   ' if ok else 'BŁĄD ') + name + (f' — {info}' if info else ''), flush=True)
async def title(pg):
    await pg.wait_for_load_state('domcontentloaded')
    return await pg.title()
async def controlled(pg, timeout=90):
    for _ in range(timeout * 2):
        if await pg.evaluate("!!navigator.serviceWorker && !!navigator.serviceWorker.controller"): return True
        await pg.wait_for_timeout(500)
    return False
async def sw_cache(pg):
    return await pg.evaluate("""async () => { const k = await caches.keys(); const out = {}; for (const n of k) { const c = await caches.open(n); const r = await c.match('./index.html'); out[n] = r ? ((await r.text()).includes('name="korona-przerwa"') ? 'przerwa' : 'gra') : '-'; } return out; }""")
async def sw_ver(pg):
    return await pg.evaluate("navigator.serviceWorker.controller ? navigator.serviceWorker.controller.scriptURL : null") and await pg.evaluate("caches.keys()")
async def wait_sw_cache(pg, want, timeout=120):
    for _ in range(timeout):
        k = await pg.evaluate("caches.keys()")
        if want in k and len(k) == 1: return k
        await pg.wait_for_timeout(1000)
    return await pg.evaluate("caches.keys()")
async def new_ctx(b):
    return await b.new_context(viewport={'width': 412, 'height': 915}, is_mobile=True, has_touch=True)

async def main():
    newc = 'korona-' + open(f'{V}/g66/sw.js').read().split("const CACHE = 'korona-")[1].split("'")[0]
    oldc = 'korona-' + open(f'{V}/g65/sw.js').read().split("const CACHE = 'korona-")[1].split("'")[0]
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        # ---------- A: w telefonie SW gry 0.65; w czasie przerwy wdrożona 0.65 (stara przerwa, stary sw.js); 19.12 od razu 0.66 ----------
        print('A. stary SW (0.65) przez całą przerwę, przełączenie na 0.66 jednym wdrożeniem')
        ctx = await new_ctx(b); pg = await ctx.new_page()
        switch('g65'); await pg.goto(U); rec('A1 gra 0.65 i jej SW', await controlled(pg) or (await pg.reload()) is None and await controlled(pg), str(await pg.evaluate('caches.keys()')))
        await pg.reload(); await controlled(pg)
        switch('p65'); await pg.reload(); t = await title(pg); rec('A2 przerwa: odświeżenie pokazuje przerwę', BREAK_T in t, t)
        await pg.goto(U); t = await title(pg); rec('A3 przerwa: ponowne otwarcie pokazuje przerwę', BREAK_T in t, t)
        rec('A3b pamięć starego SW (informacyjnie)', True, str(await sw_cache(pg)))
        switch('g66')
        await pg.goto(U); t = await title(pg); rec('A4 po przełączeniu: zwykłe otwarcie (stary SW, pamięć HTTP ≤10 min)', True, f'tytuł: {t} (informacyjnie)')
        k = await wait_sw_cache(pg, newc); rec('A4b w tle zainstalował się SW 0.66', k == [newc], str(k))
        await pg.goto(U); t = await title(pg); rec('A4c następne otwarcie (bez odświeżania): już gra', t == GAME_T, t)
        switch('p65'); await pg.goto(U); switch('g66')
        await pg.reload(); t = await title(pg); rec('A5 po przełączeniu: odświeżenie pokazuje grę', t == GAME_T, t)
        k = await wait_sw_cache(pg, newc); rec('A6 SW 0.66 kontroluje stronę, stara pamięć usunięta', k == [newc], str(k))
        await pg.goto(U); t = await title(pg); rec('A7 kolejne otwarcie: gra', t == GAME_T, t)
        c = await sw_cache(pg); rec('A8 kopia strony w pamięci SW to gra', c.get(newc) == 'gra', str(c))
        await ctx.set_offline(True); await pg.reload(); t = await title(pg); rec('A9 bez sieci: gra z pamięci', t == GAME_T, t); await ctx.set_offline(False)
        await ctx.close()

        # ---------- B: 0.66 wypchnięta przed 19.12 przy PRZERWA=1 (nowa przerwa i nowy sw.js), potem przełączenie ----------
        print('B. 0.66 wdrożona jeszcze w czasie przerwy, potem PRZERWA=0')
        ctx = await new_ctx(b); pg = await ctx.new_page()
        switch('g65'); await pg.goto(U); await controlled(pg); await pg.reload(); ok = await controlled(pg)
        rec('B1 gra 0.65 i jej SW', ok, str(await pg.evaluate('caches.keys()')))
        switch('p66'); await pg.goto(U); t = await title(pg); rec('B2 przerwa (nowa) po otwarciu', BREAK_T in t, t)
        k = await wait_sw_cache(pg, newc); rec('B3 SW zaktualizował się w czasie przerwy', k == [newc], str(k))
        await pg.goto(U); c = await sw_cache(pg); rec('B4 nowy SW nie zapisał przerwy jako kopii gry (zostaje gra 0.65)', c.get(newc) == 'gra', str(c))
        await ctx.set_offline(True); await pg.goto(U); t = await title(pg); rec('B5 bez sieci w czasie przerwy: gra z pamięci zamiast przerwy', t == GAME_T, t); await ctx.set_offline(False)
        await pg.goto(U); t = await title(pg); rec('B6 z siecią: znów przerwa (prosto z sieci)', BREAK_T in t, t)
        # przerwa otwarta w tle; przełączenie; powrót do karty → sama się przeładowuje
        await pg.wait_for_timeout(500)
        await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        await pg.wait_for_timeout(1500); rec('B7 przerwa sprawdza i zostaje, póki trwa przerwa', BREAK_T in await pg.title(), await pg.title())
        switch('g66')
        async with pg.expect_navigation(timeout=30000):
            await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        t = await title(pg); rec('B8 otwarta przerwa sama przechodzi do gry po powrocie do karty', t == GAME_T, t)
        switch('p66'); await pg.goto(U); switch('g66')
        await pg.goto(U); t = await title(pg); rec('B9 otwarcie zaraz po przełączeniu (≤10 min od przerwy w pamięci HTTP): od razu gra', t == GAME_T, t)
        await ctx.close()

        # ---------- C: stary SW, a w czasie przerwy nowa strona przerwy (np. 0.66 wypchnięta z przerwą) i stary sw.js w pamięci telefonu ----------
        print('C. otwarta przerwa pod starym SW: samo-sprawdzanie i przeładowanie')
        ctx = await new_ctx(b); pg = await ctx.new_page()
        switch('g65'); await pg.goto(U); await controlled(pg); await pg.reload(); await controlled(pg)
        # stary SW, ale serwer oddaje już nową przerwę; sw.js zostaje stary (symulacja: nowa przerwa z sw.js 0.65)
        time.sleep(1.1); shutil.copyfile(f'{V}/p66/index.html', f'{SITE}/index.html'); os.utime(f'{SITE}/index.html')
        await pg.goto(U); t = await title(pg); rec('C1 przerwa pod starym SW', BREAK_T in t, t)
        await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); await pg.wait_for_timeout(1500)
        rec('C2 bez pętli przeładowań w czasie przerwy (stary SW ma w pamięci grę)', BREAK_T in await pg.title(), await pg.title())
        switch('g66')
        async with pg.expect_navigation(timeout=30000):
            await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        t = await title(pg); rec('C3 przerwa pod starym SW sama przechodzi do gry', t == GAME_T, t)
        await ctx.close()
        await b.close()
    bad = [n for n, ok in res if not ok]
    print('\nWYNIK:', 'wszystko OK' if not bad else f'błędy: {bad}')
    sys.exit(1 if bad else 0)

asyncio.run(main())
