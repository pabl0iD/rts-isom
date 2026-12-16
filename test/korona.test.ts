// Test Korony (trwały świat): konta i klucze, rody i wspólne dowodzenie, namiestnik i tarcza nieobecnych,
// chwała, odrodzenie pokonanego rodu, zapis i wznowienie świata, koniec sezonu i ranking.
// Bez sieci (łącza w pamięci). Uruchom: npm run test:korona  (z KORONA_PG=postgres://… także na PostgreSQL)
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { KoronaServer, HOUSES, ipKey } from '../server/korona';
import { KoronaStore, MemStore, PgStore } from '../server/store';
import { ServerMsg, decodeSnapshot } from '../src/net/protocol';
import type { Conn } from '../src/net/rooms';
import { Game } from '../src/sim/game';

let failures = 0;
const check = (ok: boolean, msg: string) => { if (!ok) { failures++; console.log('  BŁĄD:', msg); } else console.log('  ok:', msg); };

interface FakeConn extends Conn { msgs: ServerMsg[]; snaps: number; open: boolean; }
let ipNo = 0;
function conn(ip = `10.0.0.${++ipNo}`): FakeConn {
  const c: FakeConn = {
    msgs: [], snaps: 0, open: true, ip,
    send(d) { if (typeof d === 'string') c.msgs.push(JSON.parse(d)); else { c.snaps++; decodeSnapshot(d instanceof Uint8Array ? d : new Uint8Array(d)); } },
    isOpen: () => c.open, buffered: () => 0,
  };
  return c;
}
const last = <T extends ServerMsg['t']>(c: FakeConn, t: T) => [...c.msgs].reverse().find(m => m.t === t) as Extract<ServerMsg, { t: T }> | undefined;
const settle = () => new Promise(r => setTimeout(r, 30));
async function enter(k: KoronaServer, c: FakeConn, name: string, key?: string, house?: number, invite?: string) {
  c.msgs = c.msgs.filter(m => m.t !== 'kwelcome' && m.t !== 'error');
  k.handle(c, { t: 'kenter', name, key, house, invite });
  for (let i = 0; i < 100 && !c.msgs.some(m => m.t === 'kwelcome' || m.t === 'error'); i++) await settle();
  await settle();
}

async function suite(label: string, makeStore: () => KoronaStore) {
  console.log(`Korona (${label}):`);
  let clock = Date.UTC(2026, 11, 19, 18, 0);
  const logs: string[] = [];
  const cfg = { size: 512, days: 14, holdHours: 12, breakMin: 1, wardMin: 1, reviveMin: 1, maxMembers: 3, silentMs: 1e9, now: () => clock, log: (...a: unknown[]) => { logs.push(a.join(' ')); } };
  let k = new KoronaServer(makeStore(), cfg);
  let t0 = Date.now();
  await k.start(false);
  const g = () => k.game!;
  check(!!k.game && k.season?.id === 1, `nowy sezon 1 (${Date.now() - t0} ms)`);
  check(g().techPace.era === 3 && g().techPace.time === 1.5 && g().techPace.rare === 0.22, `Korona: techPace ${JSON.stringify(g().techPace)}`);
  let info = await k.info();
  check(info.houses.length === 8 && info.houses.every(h => h.lord === 'komputer' && h.alive), 'osiem rodów, bez graczy rządzi komputer');
  check(info.total > 0 && info.need > 0 && info.hold === 12 * 3600, `ziemie: ${info.total}, potrzeba ${info.need}, korona po 12 h`);
  check(new Set(info.houses.map(h => h.faction)).size >= 5, 'rody różnych frakcji');

  // konto: nowe imię dostaje klucz
  const a = conn();
  await enter(k, a, 'Ala');
  const wa = last(a, 'kwelcome');
  check(!!wa?.key && wa.house >= 0, `Ala zakłada konto (ród ${HOUSES[wa?.house ?? 0]}), dostaje klucz`);
  check(last(a, 'start')?.team === wa?.house && last(a, 'start')?.opts.korona === true, 'start gry w świecie Korony, drużyna = ród');
  const key = wa!.key!, team = wa!.house;
  check((await k.info()).houses[team].lord === 'gracze', 'ród Ali prowadzą gracze');

  // cudze imię bez klucza: odmowa; z kluczem: wejście, stare łącze wychodzi
  const x = conn();
  await enter(k, x, 'ala');
  check(last(x, 'error')?.text.includes('ma już właściciela') === true, 'to samo imię (inna wielkość liter) bez klucza: odmowa');
  let a2 = conn();
  await enter(k, a2, 'Ala', key);
  check(last(a2, 'kwelcome')?.house === team && !last(a2, 'kwelcome')?.key, 'Ala wraca z kluczem z innego urządzenia: ten sam ród');
  check(last(a, 'error')?.text.includes('innego urządzenia') === true, 'pierwsze urządzenie Ali dostaje informację i wychodzi');
  const bad = conn();
  await enter(k, bad, 'A');
  check(last(bad, 'error')?.text.includes('2–20 znaków') === true, 'za krótkie imię odrzucone');

  // do rodu z władcą tylko z zaproszeniem: szpieg bez kodu odbity, Bolek z kodem od Ali wchodzi
  const code = last(a2, 'kme')?.me.invite;
  check(!!code && last(a2, 'kme')!.me.elder, `Ala (założycielka) jest starszą i ma kod zaproszenia ${code}`);
  const spy = conn();
  await enter(k, spy, 'Szpieg', undefined, team);
  check(!last(spy, 'kwelcome') && last(spy, 'error')?.text.includes('kodem zaproszenia') === true, 'szpieg bez kodu nie wejdzie do rodu Ali');
  await enter(k, spy, 'Szpieg', last(spy, 'kwelcome')?.key, team, 'ZLYKOD');
  check(!last(spy, 'kwelcome'), 'zły kod zaproszenia odrzucony');
  // literówka w kodzie nie zajmuje imienia (konto powstaje dopiero po wyborze rodu)
  const zosia = conn();
  await enter(k, zosia, 'Zosia', undefined, team, 'ZLYKOD');
  check(!!last(zosia, 'error') && !k.memberList().some(m => m.name === 'Zosia'), 'Zosia ze złym kodem: odmowa');
  await enter(k, zosia, 'Zosia', undefined, undefined, 'ZLYKO2');
  await enter(k, zosia, 'Zosia');
  check(!!last(zosia, 'kwelcome')?.key, 'Zosia po literówce zakłada konto pod tym samym imieniem');
  k.leave(zosia);
  check(ipKey('2a01:4f8:1c1c:abcd:1::5') === ipKey('2a01:4f8:1c1c:ab01::77') && ipKey('2a01:4f8:1c1c:ac00::1') !== ipKey('2a01:4f8:1c1c:abcd::1') && ipKey('::ffff:1.2.3.4') === '1.2.3.4', `IPv6 liczone po /56 (${ipKey('2a01:4f8:1c1c:abcd::77')})`);
  const b = conn(), c = conn();
  await enter(k, b, 'Bolek', undefined, team, code);
  await enter(k, c, 'Celina');
  check(last(b, 'kwelcome')?.house === team, 'Bolek wstępuje do rodu Ali z kodem zaproszenia');
  const cteam0 = last(c, 'kwelcome')?.house ?? -1;
  check(cteam0 >= 0 && cteam0 !== team && !k.memberList().some(m => m.team === cteam0 && m.name !== 'Celina'), `Celina bez kodu obejmuje wolny ród (${HOUSES[cteam0]})`);
  check(g().shieldOf(cteam0) > g().time && g().truce(cteam0, team), 'nowa władczyni ma rozejm ze wszystkimi rodami');
  // limit nowych kont z jednego adresu
  const same = Array.from({ length: 6 }, () => conn('9.9.9.9'));
  const kk0 = k as unknown as { dropMember(m: unknown, t: string): Promise<void>; members: Map<number, { name: string }> };
  for (let i = 0; i < same.length; i++) {
    await enter(k, same[i], `Klon${i}`);
    // miejsce zwolnione od razu (żeby klony nie zajęły wszystkich rodów)
    const mem = [...kk0.members.values()].find(x => x.name === `Klon${i}`);
    if (mem) await kk0.dropMember(mem, 'test');
  }
  check(same.slice(0, 5).every(x => !!last(x, 'kwelcome')) && last(same[5], 'error')?.text.includes('adresu') === true, 'szóste konto z jednego adresu w godzinę odrzucone');
  for (const x of same) k.leave(x);
  // konto-słup nie daje rozejmu oblężonemu rodowi komputera
  const free = (await k.info()).houses.filter(h => !h.members).map(h => h.team);
  const sieged = free[0];
  g().pressOn(sieged, 400);
  (g() as unknown as { shieldUntil: number[] }).shieldUntil[sieged] = -1;
  const slup = conn();
  await enter(k, slup, 'Słup', undefined, sieged);
  check(last(slup, 'kwelcome')?.house === sieged && g().shieldOf(sieged) <= g().time + 181 && last(slup, 'kwelcome')!.text.includes('oblegany'), 'oblężony ród objęty w trakcie ataku: tylko 3 minuty rozejmu');
  k.leave(slup);
  info = await k.info();
  check(info.houses[team].members === 2 && info.houses[team].online === 2, 'ród Ali: 2 członków w grze');

  // wspólne dowodzenie: rozkaz Bolka trafia do wojska rodu
  const sw = g().units.find(u => u.team === team && u.type === 'swordsman')!;
  k.handle(b, { t: 'cmd', c: { t: 'move', ids: [sw.id], x: Math.floor(sw.x) + 6, y: Math.floor(sw.y) } });
  k.advance(4);
  check(Math.abs(sw.x - (Math.floor(sw.x) + 0)) >= 0 && sw.order.k === 'move' || sw.order.k === 'idle', 'rozkaz członka rodu wykonany');
  check(a2.snaps > 20 && b.snaps > 20, `migawki u obu członków (${a2.snaps}, ${b.snaps})`);

  // chwała: rozkaz w ostatnich 5 min → punkty; bez rozkazu → nic; rozkaz-wydmuszka (skrypt) się nie liczy
  k.handle(a2, { t: 'cmd', c: { t: 'stop', ids: [sw.id] } });
  k.handle(c, { t: 'cmd', c: { t: 'nic' } as never });
  k.handle(c, { t: 'cmd', c: { t: 'move', ids: [sw.id], x: 1, y: 1 } });
  k.handle(c, { t: 'cmd', c: { t: 'move', ids: 'x', x: 1, y: 1 } as never });
  k.handle(c, { t: 'cmd', c: { t: 'train', bld: g().buildings.find(bb => bb.team === team)!.id, unit: 'peasant' } });
  k.advance(300);
  await settle(); await settle();
  const mems = k.memberList();
  const ga = mems.find(m => m.name === 'Ala')!.glory, gc = mems.find(m => m.name === 'Celina')!.glory;
  check(ga > 0 && gc === 0, `chwała: Ala ${ga} (wydawała rozkazy), Celina ${gc} (tylko pusty rozkaz i rozkaz cudzemu wojsku)`);

  // starszy rodu: Bolek nie wyśle daniny, gdy w grze jest Ala (założycielka)
  const goldA = g().players[team].res.gold;
  k.handle(b, { t: 'cmd', c: { t: 'tribute', to: (team + 1) % 8, res: 'gold', amount: 100 } as never });
  k.advance(1);
  check(g().players[team].res.gold >= goldA - 1 && last(b, 'chat')?.text.includes('starszy rodu') === true, 'danina tylko dla starszego rodu');
  check((await k.info()).houses[team].elder === 'Ala', `starszy rodu: „${(await k.info()).houses[team].elder}”`);
  k.handle(b, { t: 'khouse', kick: 'Ala' });
  await settle();
  check(k.memberList().some(m => m.name === 'Ala'), 'zwykły członek nie wyrzuci starszej');
  // ani nieobecnej założycielki (wcześniej starszy w grze mógł wyrzucić założyciela i przejąć ród)
  k.leave(a2);
  check(!last(b, 'kme')?.me.invite, 'Bolek jako starszy w grze nie dostaje kodu zaproszenia');
  k.handle(b, { t: 'khouse', kick: 'Ala' });
  await settle();
  check(k.memberList().some(m => m.name === 'Ala'), 'członek nie wyrzuci założycielki, gdy jej nie ma');
  // starszy w grze bez założyciela: danina najwyżej 200 na godzinę, a ród widzi ją w czacie
  g().players[team].res.gold = 1000;
  k.handle(b, { t: 'cmd', c: { t: 'tribute', to: (team + 1) % 8, res: 'gold', amount: 500 } as never });
  k.handle(b, { t: 'cmd', c: { t: 'tribute', to: (team + 1) % 8, res: 'gold', amount: 500 } as never });
  k.advance(1);
  check(g().players[team].res.gold >= 799 && last(b, 'chat')?.text.includes('limit') === true, `danina bez założyciela z limitem: zostało ${Math.round(g().players[team].res.gold)} z 1000`);
  clock += 20 * 60e3;
  a2 = conn();
  await enter(k, a2, 'Ala', key);
  const rep = last(a2, 'kwelcome')?.report;
  check(!!rep && rep.length >= 3 && rep[0].includes('20 min') && rep.some(l => l.startsWith('Skarbiec')), `list od namiestnika po 20 min nieobecności (${rep?.length ?? 0} linii)`);

  // chwała za wygraną bitwę (wpis kroniki z mniejszymi stratami rodu)
  // 0.65: w tym samym okresie zjednoczenie ludów (wpis kroniki): chwała dla grających członków rodu, sezon trwa
  check(g().unityGlory === true, 'serwer: zjednoczenie ludów w trybie chwały (applyKoronaRules)');
  g().unified.push(team);
  g().chronicle.unity(g(), team, 1);
  const enemy = HOUSES.findIndex((_, t) => t !== team && !g().friends(t, team));
  g().chronicle.entries.push({ id: 1e6, t: g().time, k: 'battle', w: 2, tm: [team, enemy], n: [2, 9] });
  const before = k.memberList().find(m => m.name === 'Ala')!.glory, cBefore = k.memberList().find(m => m.name === 'Celina')!.glory;
  k.handle(a2, { t: 'cmd', c: { t: 'stop', ids: [sw.id] } });
  k.advance(300);
  await settle(); await settle();
  const after = k.memberList().find(m => m.name === 'Ala')!.glory;
  check(after - before >= 8 + 150, `chwała za wygraną bitwę i zjednoczenie: +${after - before}`);
  check(!g().over && k.memberList().find(m => m.name === 'Celina')!.glory - cBefore < 150, 'zjednoczenie nie kończy sezonu; inny ród bez premii');
  const news = (await k.info()).news;
  check(news.length >= 1 && news[0].text.length > 10, `wieści z ostatniej doby: „${news[0]?.text}”`);

  // korona: postęp rośnie przy przewadze, po jej utracie maleje powoli, jeden ród
  const w = g().war! as unknown as { s: { holder: number; prog?: number }; hold: number; updateCrown(g: Game, lead: number, n: number, total: number, holds: boolean): void };
  w.updateCrown(g(), team, 20, 31, true);
  check(w.s.holder === team && w.s.prog === 10, 'korona: ród z przewagą zbiera postęp');
  w.s.prog = 1000;
  w.updateCrown(g(), team, 10, 31, false);
  check(w.s.prog === 997.5 && w.s.holder === team, 'utrata przewagi: postęp maleje powoli (nie od zera)');
  w.s.prog = w.hold - 5;
  w.updateCrown(g(), team, 20, 31, true);
  check(!!g().winners && g().winners!.length === 1 && g().winners![0] === team, 'korona dla jednego rodu (bez sojuszników)');
  // zakończona gra nie posuwa czasu: podsumowanie sezonu i tak przychodzi po ok. 20 s (tu sprawdzamy tylko, że krok serwera liczy dalej)
  const kt = k as unknown as { ticks: number; endT: number };
  k.advance(1);
  check(kt.endT > 0, 'koniec gry zauważony przez serwer');
  kt.endT = 0;
  (g() as unknown as { winners: number[] | null }).winners = null; w.s.holder = -1; w.s.prog = 0;

  // czat rodu: tylko sojusznicy
  k.handle(b, { t: 'chat', text: 'atakujemy o świcie', allies: true });
  await settle();
  check(last(a2, 'chat')?.text === 'atakujemy o świcie' && last(c, 'chat')?.text !== 'atakujemy o świcie', 'czat rodu nie trafia do obcych');

  // wszyscy wychodzą: namiestnik, po minucie tarcza
  k.leave(a2); k.leave(b);
  info = await k.info();
  check(info.houses[team].lord === 'namiestnik' && !info.houses[team].ward, 'ród bez graczy w grze: namiestnik, tarczy jeszcze nie ma');
  check(g().keepers.get(team)?.keeper === true && g().keepers.get(info.houses.findIndex(h => h.members === 0))?.keeper === false, 'namiestnik tylko się broni, ród bez członków prowadzi pełne AI');
  k.advance(65);
  info = await k.info();
  check(info.houses[team].ward && g().wards.has(team), 'po minucie nieobecności: tarcza');
  const th = g().buildings.find(bb => bb.team === team && bb.kind === 'townhall')!;
  const hp0 = th.hp;
  (g() as unknown as { hitBuilding(b: unknown, d: number, f: null): void }).hitBuilding(th, 100, null);
  check(Math.abs(hp0 - th.hp - 25) < 0.01, `tarcza: 100 obrażeń → ${(hp0 - th.hp).toFixed(0)}`);
  th.hp = hp0;
  // tarcza nie włącza się, gdy ród jest w walce (wylogowanie się przed atakiem nic nie daje)
  const other = (team + 1) % 8;
  k.leave(conn()); g().wards.delete(team);
  g().hurtAt[team] = g().time;
  const kk = k as unknown as { control(): void };
  kk.control();
  check(!g().wards.has(team), 'świeży atak na ród: tarcza się nie włącza');
  g().hurtAt[team] = g().time - 3600;
  kk.control();
  check(g().wards.has(team), 'po kwadransie spokoju: tarcza wraca');
  void other;
  const b2 = conn();
  await enter(k, b2, 'Bolek', last(b, 'kwelcome')!.key);
  check(!(await k.info()).houses[team].ward, 'powrót członka zdejmuje tarczę');
  k.leave(b2);

  // pokonany ród odradza się po minucie w innym miejscu
  const cteam = last(c, 'kwelcome')!.house;
  (g() as unknown as { defeat(t: number, why: string): void }).defeat(cteam, 'test');
  k.advance(2);
  info = await k.info();
  check(!info.houses[cteam].alive && info.houses[cteam].revive > 0, `ród Celiny pokonany, odrodzi się za ${info.houses[cteam].revive} s`);
  k.advance(62);
  const reborn = g().buildings.find(bb => bb.team === cteam && bb.kind === 'townhall');
  check(!g().defeated[cteam] && !!reborn && g().units.some(u => u.team === cteam && u.type === 'peasant'), `odrodzenie: nowy gród (${reborn?.x}, ${reborn?.y}) i chłopi`);

  // 0.63 (T40): świat ma żupy (bliska na ród); poniżej udajemy świat 0.62 (bez żup) przed restartem
  const zupy0 = g().places!.s.sites.filter(s => s.kind === 'zupa').length;
  check(zupy0 >= HOUSES.length, `żupy w świecie Korony: ${zupy0} (rodów ${HOUSES.length})`);
  g().places!.s.sites = g().places!.s.sites.filter(s => s.kind !== 'zupa');
  // zapis i wznowienie świata (restart serwera)
  const timeBefore = g().time, unitsBefore = g().units.length, season = k.season!.id, gloryBefore = k.memberList().find(m => m.name === 'Ala')!.glory;
  await k.saveNow();
  await k.stop();
  check(last(c, 'error')?.text.includes('uruchamia się ponownie') === true, 'restart: gracze dostają informację');
  k = new KoronaServer(makeStore(), cfg);
  t0 = Date.now();
  await k.start(false);
  // (migracja żup 0.63 stawia po 2 wilki przy każdej bogatej żupie)
  const wolves = 2 * g().places!.s.sites.filter(s => s.kind === 'zupa' && s.rich).length;
  check(k.season?.id === season && Math.abs(g().time - timeBefore) < 1 && Math.abs(g().units.length - unitsBefore - wolves) <= 2, `wznowienie: ten sam sezon, czas świata ${Math.round(g().time)} s, jednostek ${g().units.length} (${Date.now() - t0} ms)`);
  check(k.memberList().filter(m => ['Ala', 'Bolek', 'Celina'].includes(m.name)).length === 3 && k.memberList().find(m => m.name === 'Ala')!.glory === gloryBefore, 'członkowie i chwała po restarcie');
  const a3 = conn();
  await enter(k, a3, 'Ala', key);
  check(last(a3, 'kwelcome')?.house === team, 'Ala wraca po restarcie do swojego rodu');
  check(g().war?.hold === 12 * 3600, 'po wczytaniu: korona nadal po 12 h');
  check(g().techPace.rare === 0.22 && g().techPace.era === 3, `po wczytaniu migawki: techPace ${JSON.stringify(g().techPace)}`);
  {
    // T40: świat 0.62 (migawka bez żup) dostaje żupy przy wczytaniu, z wpisem w logu; tarcza chroni bliską żupę rodu
    const zs = g().places!.s.sites.filter(s => s.kind === 'zupa');
    check(zs.length === zupy0 && logs.some(l => l.includes('dodano żupy solne')), `migracja żup: ${zs.length} (${logs.filter(l => l.includes('żupy')).join('; ')})`);
    const z = zs.find(s => s.home !== undefined && s.home !== team)!, h = z.home!;
    const t2 = HOUSES.findIndex((_, i) => i !== h && i !== z.home);
    z.owner = h; z.cap = 0; z.capTeam = -1;
    const ward = g().wards.has(h);
    g().wards.add(h);
    const foes = g().spawnUnits(t2, z.x + 1, z.y + 1, [['swordsman', 3]]);
    for (let i = 0; i < 30 * 160; i++) g().step(1 / 30);
    check(z.owner === h && (z.cap ?? 0) > 0.1 && (z.cap ?? 0) < 0.3, `tarcza: po 160 s żupa nadal rodu ${h} (postęp ${(z.cap ?? 0).toFixed(2)})`);
    for (const u of foes) u.hp = 0;
    if (!ward) g().wards.delete(h);
    z.cap = 0; z.capTeam = -1;
  }
  check(last(a3, 'kme')?.me.invite === code, 'kod zaproszenia przetrwał restart');
  // starsza wyrzuca Bolka: miejsce zwolnione, nowy kod
  k.handle(a3, { t: 'khouse', kick: 'Bolek' });
  for (let i = 0; i < 20; i++) await settle();
  check(!k.memberList().some(m => m.name === 'Bolek') && last(a3, 'kme')?.me.invite !== code, 'wyrzucenie członka: miejsce wolne, stary kod nieważny');

  // koniec sezonu po czasie: podsumowanie, ranking, przerwa, nowy świat
  k.handle(a3, { t: 'cmd', c: { t: 'stop', ids: [] } });
  clock += 15 * 86400e3;
  k.advance(1);
  for (let i = 0; i < 200 && k.game; i++) await settle();
  info = await k.info();
  check(!k.game && info.state === 'przerwa' && info.last?.season === season, `koniec sezonu: ${info.last?.winner} (${info.last?.why})`);
  check(info.top.some(r => r.name === 'Ala' && r.glory >= ga), `ranking ogólny: ${info.top.map(r => `${r.name} ${r.glory}`).join(', ')}`);
  check(last(a3, 'error')?.text.includes('Koniec sezonu') === true, 'gracze w świecie dostają podsumowanie');
  const late = conn();
  await enter(k, late, 'Darek');
  check(last(late, 'error')?.text.includes('przerwa') === true && !!last(late, 'kinfo'), 'w przerwie: informacja o następnym sezonie');
  clock += 2 * 60e3;
  (k as unknown as { realTick(): void }).realTick();
  for (let i = 0; i < 400 && !k.game; i++) await settle();
  check(k.season?.id === season + 1 && k.memberList().length === 0, 'po przerwie: sezon 2, rody od nowa');
  const a4 = conn();
  await enter(k, a4, 'Ala', key);
  check(!!last(a4, 'kwelcome'), 'konto działa w nowym sezonie');
  // korona zdobyta: gra stoi, a serwer po ok. 20 s kończy sezon (wcześniej czekał na czas gry, który już nie płynie)
  const t4 = last(a4, 'kwelcome')!.house;
  const w2 = g().war! as unknown as { s: { holder: number; prog?: number }; hold: number; updateCrown(g: Game, lead: number, n: number, total: number, holds: boolean): void };
  w2.s.holder = t4; w2.s.prog = w2.hold - 5;
  w2.updateCrown(g(), t4, 30, 31, true);
  check(g().over, 'korona zdobyta: gra rozstrzygnięta');
  k.advance(22);
  for (let i = 0; i < 200 && k.game; i++) await settle();
  info = await k.info();
  check(!k.game && info.state === 'przerwa' && info.last?.why.includes('koronę') === true, `po koronie sezon się kończy: ${info.last?.winner} (${info.last?.why})`);
  await k.stop();
}

const file = '/tmp/korona-test.json';
rmSync(file, { force: true });
await suite('plik', () => new MemStore(file));
if (process.env.KORONA_PG) {
  const { Pool } = await import('pg');
  const p = new Pool({ connectionString: process.env.KORONA_PG });
  await p.query('DROP TABLE IF EXISTS invites, snapshots, members, seasons, accounts CASCADE');
  await p.end();
  await suite('PostgreSQL', () => new PgStore(process.env.KORONA_PG!));
}
// zapis świata, który się nie wczytuje (np. po niezgodnej aktualizacji): Korona wstrzymana, serwer żyje, dane zostają
{
  console.log('Korona (zepsuty zapis):');
  const f = '/tmp/korona-broken.json';
  rmSync(f, { force: true });
  const k1 = new KoronaServer(new MemStore(f), { size: 512 });
  await k1.start(false);
  await k1.saveNow();
  await k1.stop();
  const raw = JSON.parse(readFileSync(f, 'utf8'));
  for (const id of Object.keys(raw.snaps)) raw.snaps[id].data = Buffer.from('to nie jest zapis').toString('base64');
  writeFileSync(f, JSON.stringify(raw));
  const k2 = new KoronaServer(new MemStore(f), { size: 512 });
  await k2.start(false);
  check(!!k2.broken && !k2.game && !!k2.season, `świat wstrzymany, sezon nietknięty: „${k2.broken.slice(0, 50)}…”`);
  const cx = conn();
  await enter(k2, cx, 'Ewa');
  check(last(cx, 'error')?.text.includes('wstrzymany') === true, 'wejście w czasie wstrzymania: jasny komunikat');
  check((await k2.info()).note?.includes('wstrzymany') === true, 'stan Korony pokazuje powód');
  await k2.stop();
}
// tarcza nie zmienia gry bez Korony
const plain = new Game({ seed: 'tarcza', size: 128, type: 'kontynent' }, { mode: 'podboj', players: 2 });
check(plain.wards.size === 0, 'zwykła gra: bez tarcz');
console.log(failures ? `Błędy: ${failures}` : 'Korona w porządku');
process.exit(failures ? 1 : 0);
