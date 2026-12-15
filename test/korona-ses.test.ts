// Test Korony w sesjach (0.64): świat Korony liczony w pokoju gry przez sieć (u gospodarza), na wiele wieczorów.
// Nowy sezon, wyjście i powrót (namiestnik, tarcza, list), chwała, „Zakończ wieczór”, kontynuacja u innego gospodarza,
// wieczór niedomknięty, odrodzenie, wygasanie członkostwa, korona i koniec sezonu, determinizm, zgodność zapisów,
// rozmiar zapisu, świat żyje 2 h, wydajność (pętla A* chłopów). Bez sieci: RoomServer i łącza w pamięci.
// Uruchom: npm run test:sesje
import { createHash } from 'node:crypto';
import { RoomServer, type Conn } from '../src/net/rooms';
import { CHUNK, DEFAULT_OPTIONS, ServerMsg, chunks } from '../src/net/protocol';
import { Game, SaveData, loadGame } from '../src/sim/game';
import { KoronaSes } from '../src/net/korona-ses';
import { HOUSES, SESJE_RULES, SESJE_TECH_PACE } from '../src/sim/korona-rules';
import { UNITS } from '../src/sim/rules';

let failures = 0;
const check = (ok: boolean, msg: string) => { if (!ok) { failures++; console.log('  BŁĄD:', msg); } else console.log('  ok:', msg); };
const T0 = Date.now();
const took = () => `${Math.round((Date.now() - T0) / 1000)} s`;

interface FakeConn extends Conn { msgs: ServerMsg[]; saves: { d: SaveData; auto: boolean }[]; parts: Map<number, string[]>; open: boolean; }
function conn(): FakeConn {
  const c: FakeConn = {
    msgs: [], saves: [], parts: new Map(), open: true,
    send(d) {
      if (typeof d !== 'string') return;
      const m = JSON.parse(d) as ServerMsg;
      if (m.t === 'savepart') {
        const buf = c.parts.get(m.id) ?? Array(m.n).fill('');
        buf[m.i] = m.part; c.parts.set(m.id, buf);
        if (buf.every(x => x)) { c.parts.delete(m.id); c.saves.push({ d: JSON.parse(buf.join('')), auto: m.auto }); }
        return;
      }
      c.msgs.push(m);
    },
    isOpen: () => c.open, buffered: () => 0,
  };
  return c;
}
const last = <T extends ServerMsg['t']>(c: FakeConn, t: T) => [...c.msgs].reverse().find(m => m.t === t) as Extract<ServerMsg, { t: T }> | undefined;
let clock = Date.UTC(2026, 11, 19, 18, 0);
const server = () => new RoomServer({ manual: true, now: () => clock, silentMs: 1e12 });
const create = (rs: RoomServer, c: FakeConn, name: string, seed: string, houses = 6) => {
  rs.handle(c, { t: 'create', name, mode: 'podboj', params: { seed, size: 512, type: 'kontynent' }, opts: { ...DEFAULT_OPTIONS, kses: { houses } }, faction: 'europa' });
  return last(c, 'lobby')!.code;
};
const join = (rs: RoomServer, c: FakeConn, name: string, code: string) => rs.handle(c, { t: 'join', name, code, faction: 'azja' });
const loadInto = (rs: RoomServer, c: FakeConn, d: SaveData) => { const p = chunks(JSON.stringify(d)); p.forEach((part, i) => rs.handle(c, { t: 'loadpart', i, n: p.length, part })); };
type Mem = { name: string; team: number; glory: number; active: number; windows: number; ev: number; seen: number };
const members = (k: KoronaSes) => (k as unknown as { members: Mem[] }).members;
const mem = (k: KoronaSes, name: string) => members(k).find(m => m.name === name)!;
const soldier = (g: Game, t: number) => g.units.find(u => u.team === t && !UNITS[u.type].gatherer && !UNITS[u.type].animal && !UNITS[u.type].civil)
  ?? (() => { const th = g.buildings.find(x => x.team === t && x.kind === 'townhall') ?? g.buildings.find(x => x.team === t); return th ? g.spawnUnits(t, th.x + th.size + 1, th.y + 1, [['swordsman', 1]])[0] : undefined!; })();
/**
 * Gra w pokoju przez `sec` sekund, a rody ludzi (bez nikogo przy sterach) „bronią się”: co 20 s znikają obcy spoza rodów
 * w pobliżu ich grodu (bestie, ludy, Nawia) i gród wraca do pełnej wytrzymałości (w prawdziwej sesji gracz broni się sam).
 */
function play(r: RoomServer, code: string, sec: number, guard = [0, 1]) {
  const room = r.rooms.get(code)!;
  for (let t = 0; t < sec; t += 20) {
    r.advance(code, Math.min(20, sec - t));
    const g = room.game!, n = room.kor!.houses;
    for (const team of guard) {
      const th = g.buildings.find(b => b.team === team && b.kind === 'townhall');
      if (!th) continue;
      th.hp = th.maxHp;
      for (const u of g.units) if (u.team >= n && u.hp > 0 && Math.hypot(u.x - th.x, u.y - th.y) < 30) u.hp = 0;
    }
  }
}
const sha = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);

// W światach testów 1–12 ludzie nie grają: zjednoczenie ludów przez ród komputera (zwycięstwo jak na serwerze) kończyłoby
// grę w połowie scenariusza. Wyłączone do p. 13 (świat 2 h sprawdza je razem z resztą zasad).
const P = Game.prototype as unknown as { updateUnity(): void };
const unityOrig = P.updateUnity;
P.updateUnity = function () { /* wyłączone w testach 1–12 */ };

// ---------- 1. nowy sezon ----------
console.log('1. Nowy sezon');
const rs = server();
const a = conn(), b = conn();
const code = create(rs, a, 'Ala', 'sesja-t1');
join(rs, b, 'Bolek', code);
const lob = last(a, 'lobby')!;
check(!!lob.kor && lob.kor.houses === 6 && lob.kor.rows[0].lord === 'Ala' && lob.kor.rows[1].lord === 'Bolek' && lob.kor.rows.slice(2).every(r => r.cpu), 'poczekalnia: 6 rodów, 2 ludzi, 4 rody komputera');
rs.handle(a, { t: 'start' });
const room = rs.rooms.get(code)!;
let g = room.game!;
const K = () => room.kor!;
// rody Ali i Bolka nie mają w teście nikogo przy sterach: długi rozejm, żeby komputerowi sąsiedzi ich nie zmietli;
// korona w tym świecie niemożliwa (ród komputera bez ludzkich rywali potrafi zebrać 45% ziem w godzinę), koronę sprawdza p. 9
g.shield(0, 6 * 3600); g.shield(1, 6 * 3600);
const holdReal = g.war!.hold;
K().rules.hold = 1e7; g.war!.hold = 1e7;
check(g.names.slice(0, 6).join() === HOUSES.slice(0, 6).join() && room.players.length === 6 && room.players.slice(2).every(p => (p as { cpu?: boolean }).cpu), `gra z 6 rodami (${g.names.slice(0, 6).join(', ')}), 6 miejsc w pokoju`);
check([2, 3, 4, 5].every(t => g.keepers.get(t)?.keeper === false && g.keepers.get(t)?.grow === true) && !g.keepers.has(0) && !g.keepers.has(1), 'rody komputera: pełny komputer z grow; rody ludzi bez namiestnika');
const wr = g.war!.rules!;
check(wr.solo && wr.share === 0.45 && wr.reach === 24 && wr.decay === 0.25 && wr.claim === 300 && holdReal === 3600, `korona: ${JSON.stringify(wr)}, hold ${holdReal}`);
check(JSON.stringify(g.techPace) === JSON.stringify(SESJE_TECH_PACE) && !g.recordReplay, `tempo ${JSON.stringify(g.techPace)}, bez powtórki`);
check(last(a, 'start')?.opts.kses?.houses === 6 && last(a, 'start')?.team === 0 && last(b, 'start')?.team === 1, 'start: opts.kses, drużyna = ród');
check(last(a, 'kwelcome')?.ses === true && !!last(a, 'kinfo')?.info.ses, 'powitanie i stan Korony (ses) od startu');
check(g.params.size === 512, 'mapa 512');

// ---------- 2. wyjście i powrót ----------
console.log('2. Wyjście i powrót');
rs.leave(b);
rs.advance(code, 2);
check(g.keepers.get(1)?.keeper === true && g.keepers.get(1)?.grow === true, 'Bolek wyszedł: namiestnik z grow');
play(rs, code, 605);
check(g.wards.has(1), 'po 10 min nieobecności i spokoju: tarcza');
g.wards.delete(1); g.hurtAt[1] = g.time; K().control(g);
check(!g.wards.has(1), 'świeży atak: tarcza się nie włącza (a włączona trwa mimo ataku)');
g.hurtAt[1] = g.time - 3600; K().control(g);
check(g.wards.has(1), 'po kwadransie spokoju: tarcza wraca');
play(rs, code, 595);
let b2 = conn();
join(rs, b2, 'Bolek', code);
let kw = last(b2, 'kwelcome');
check(!!kw?.ses && !!kw.report && kw.report.length >= 3 && kw.report[0].includes('20 min'), `powrót po 20 min: list od namiestnika (${kw?.report?.length ?? 0} linii: „${kw?.report?.[0]}”)`);
check(!g.wards.has(1) && !g.keepers.has(1) && last(b2, 'start')?.team === 1, 'powrót zdejmuje tarczę i namiestnika');
rs.leave(b2);
play(rs, code, 300);
b2 = conn();
join(rs, b2, 'Bolek', code);
kw = last(b2, 'kwelcome');
check(!!kw && !kw.report, 'powrót po 5 min: bez listu');

// ---------- 3. chwała ----------
console.log('3. Chwała');
const g0a = mem(K(), 'Ala').glory, g0b = mem(K(), 'Bolek').glory;
const swA = soldier(g, 0);
rs.handle(a, { t: 'cmd', c: { t: 'stop', ids: [swA.id] } });
rs.handle(b2, { t: 'cmd', c: { t: 'nic' } as never });
rs.handle(b2, { t: 'cmd', c: { t: 'move', ids: [swA.id], x: 1, y: 1 } });
play(rs, code, 301);
check(mem(K(), 'Ala').glory > g0a && mem(K(), 'Bolek').glory === g0b, `chwała: Ala +${mem(K(), 'Ala').glory - g0a} (rozkaz), Bolek +${mem(K(), 'Bolek').glory - g0b} (pusty i cudzy rozkaz)`);
mem(K(), 'Ala').windows = 36;
const g1a = mem(K(), 'Ala').glory;
rs.handle(a, { t: 'cmd', c: { t: 'stop', ids: [soldier(g, 0).id] } });
play(rs, code, 301);
check(mem(K(), 'Ala').glory === g1a, 'po 36 okresach w wieczorze: chwała nie rośnie');

// ---------- 4. Zakończ wieczór ----------
console.log('4. Zakończ wieczór');
const ev0 = g.war!.s.evening;
rs.handle(b2, { t: 'cmd', c: { t: 'evening' } });
check(g.war!.s.evening === ev0 && !room.paused, 'gość nie kończy wieczoru');
const nSaves = b2.saves.length;
rs.handle(a, { t: 'cmd', c: { t: 'evening' } });
const s1 = b2.saves.slice(nSaves).find(x => !x.auto)?.d;
check(!!s1 && s1.v === 3 && s1.korona?.evenings.length === 1 && s1.korona.open === false, `zapis wieczoru u gościa: v ${s1?.v}, wieczorów ${s1?.korona?.evenings.length}, open ${s1?.korona?.open}`);
check(!!room.paused && g.war!.s.evening === ev0 + 1 && last(b2, 'paused')?.on === true, `pauza, wieczór ${g.war!.s.evening}`);
check(s1!.korona!.evenings[0].who.includes('Ala') && s1!.korona!.evenings[0].who.includes('Bolek') && s1!.korona!.evenings[0].rep.length >= 25, `kronika wieczorów: ${JSON.stringify(s1!.korona!.evenings[0].who)}`);
rs.handle(a, { t: 'pause', on: false });
rs.handle(a, { t: 'cmd', c: { t: 'stop', ids: [soldier(g, 0).id] } });
play(rs, code, 301);
check(mem(K(), 'Ala').glory > g1a, 'następny wieczór: chwała znowu rośnie');

// ---------- 7. odrodzenie (w tym samym świecie) ----------
console.log('7. Odrodzenie');
(g as unknown as { defeat(t: number, w: string): void }).defeat(1, 'test');
(g as unknown as { defeat(t: number, w: string): void }).defeat(3, 'test');
rs.advance(code, 2);
const rv = (K().save(clock)).reviveAt;
check(Math.abs(rv[1] - g.time - 600) < 3 && Math.abs(rv[3] - g.time - 1200) < 3, `pokonani: ród Bolka za ${Math.round(rv[1] - g.time)} s, ród komputera za ${Math.round(rv[3] - g.time)} s`);
const rvSave = K().saveGame(g, clock);
const rvBack = KoronaSes.fromSave(rvSave, clock).save(clock);
check(rvBack.reviveAt[1] === rv[1] && rvBack.reviveAt[3] === rv[3], 'reviveAt przeżywa zapis i wczytanie');
play(rs, code, 605);
check(!g.defeated[1] && g.defeated[3] && g.shieldOf(1) > g.time, 'ród członka odrodzony po 10 min (z rozejmem), ród komputera jeszcze nie');
play(rs, code, 600, [0]);
check(!g.defeated[3], 'ród komputera odrodzony po 20 min');

// ---------- 5. kontynuacja u innego gospodarza ----------
console.log('5. Kontynuacja u innego gospodarza');
rs.handle(a, { t: 'cmd', c: { t: 'evening' } });
const s2 = b2.saves.filter(x => !x.auto).at(-1)!.d;
check(s2.korona!.evenings.length === 2, `drugi wieczór zamknięty (zapis u Bolka: wieczorów ${s2.korona!.evenings.length})`);
clock += 20 * 3600e3;
const rs2 = server();
const B = conn(), C = conn();
const code2 = create(rs2, B, 'Bolek', 'cokolwiek');
loadInto(rs2, B, s2);
let kl = last(B, 'lobby')!;
check(!!kl.kor && kl.kor.rows[0].lord === 'Ala' && !kl.kor.rows[0].present && kl.kor.rows[1].present && kl.kor.evening === 3 && kl.load?.kor?.members.join() === 'Ala,Bolek', `poczekalnia z zapisu: wieczór ${kl.kor?.evening}, rody ${kl.kor?.rows.map(r => r.lord || 'komputer').join(', ')}`);
join(rs2, C, 'Celina', code2);
rs2.handle(C, { t: 'kpick', house: 0 });
check(last(C, 'error')?.text.includes('ma władcę (Ala)') === true, `kpick rodu Ali: „${last(C, 'error')?.text}”`);
rs2.handle(C, { t: 'kpick', house: 4 });
kl = last(B, 'lobby')!;
check(kl.kor!.rows[4].pick === 'Celina' && !kl.kor!.rows[4].free, 'Celina wybiera wolny ród 4');
const ArmyC = s2.units.filter(u => u.team === 4).length;
rs2.handle(B, { t: 'start' });
const room2 = rs2.rooms.get(code2)!, g2 = room2.game!, K2 = room2.kor!;
check(K2.seatOf('Celina') === 4 && last(C, 'start')?.team === 4 && g2.shieldOf(4) > g2.time + 500, `Celina obejmuje ${HOUSES[4]}: rozejm ${Math.round(g2.shieldOf(4) - g2.time)} s (wojsko ${ArmyC})`);
check(last(C, 'kwelcome')?.text.includes('Obejmujesz władzę') === true, 'powitanie nowej władczyni');
check(g2.keepers.get(0)?.keeper === true && g2.keepers.get(0)?.grow === true && last(B, 'start')?.team === 1, 'Ala nieobecna: namiestnik; Bolek na swoim rodzie');
const k2s = K2.save(clock);
check(JSON.stringify(k2s.offSince) === JSON.stringify(s2.korona!.offSince) || k2s.offSince[0] === s2.korona!.offSince[0], 'offSince nieobecnej Ali zachowane');
check(mem(K2, 'Ala').glory === s2.korona!.members.find(m => m.name === 'Ala')!.glory && JSON.stringify(g2.toSave().shieldUntil?.slice(0, 4)) === JSON.stringify(s2.shieldUntil?.slice(0, 4)), 'chwała i rozejmy z zapisu zachowane');
rs2.advance(code2, 30);
rs2.handle(B, { t: 'cmd', c: { t: 'evening' } });
rs2.handle(B, { t: 'pause', on: false });
rs2.advance(code2, 5);
const A2 = conn();
join(rs2, A2, 'Ala', code2);
const kwa = last(A2, 'kwelcome');
check(!!kwa?.report && kwa.report[0].includes('1 wieczór') && kwa.report.some(l => /^Wieczór 3: \d+ ziem/.test(l)), `Ala wraca: list z linią wieczoru („${kwa?.report?.[0]}”; „${kwa?.report?.find(l => l.startsWith('Wieczór'))}”)`);

// ---------- 6. wieczór niedomknięty ----------
console.log('6. Wieczór niedomknięty');
rs2.advance(code2, 125);
const autoS = B.saves.filter(x => x.auto).at(-1)?.d;
check(!!autoS && autoS.korona!.open === true, `autozapis z otwartym wieczorem (pauza ${room2.paused}, koniec ${g2.over}${g2.over ? ` (${g2.winnerName}, pokonani ${g2.defeated.slice(0, 6).map(Number).join('')})` : ''}, czas ${Math.round(g2.time)}, autozapis o ${Math.round(room2.saveAt ?? -1)})`);
const auto = autoS ?? K2.saveGame(g2, clock);
for (const [ago, closes] of [[3 * 3600e3, true], [10 * 60e3, false]] as const) {
  const d = JSON.parse(JSON.stringify(auto)) as SaveData;
  d.korona!.savedAt = clock - ago;
  const rs3 = server(), H = conn();
  const c3 = create(rs3, H, 'Bolek', 'x');
  loadInto(rs3, H, d);
  const ev = last(H, 'lobby')!.kor!.evening;
  rs3.handle(H, { t: 'start' });
  const r3 = rs3.rooms.get(c3)!;
  const n = r3.kor!.evenings.length, e3 = r3.game!.war!.s.evening;
  check(closes ? n === d.korona!.evenings.length + 1 && e3 === d.war!.evening + 1 && ev === e3 : n === d.korona!.evenings.length && e3 === d.war!.evening && ev === e3,
    `zapis sprzed ${ago / 60e3} min: ${closes ? 'wieczór domknięty' : 'ten sam wieczór'} (wieczorów ${n}, wieczór ${e3}, poczekalnia ${ev})`);
}

// ---------- 8. wygasanie ----------
console.log('8. Wygasanie członkostwa');
{
  const r = server(), x = conn(), y = conn(), z = conn();
  const c8 = create(r, x, 'Ala', 'sesja-t8');
  join(r, y, 'Bolek', c8); join(r, z, 'Darek', c8);
  r.handle(x, { t: 'start' });
  const rm = r.rooms.get(c8)!;
  mem(rm.kor!, 'Bolek').active = 1000;
  r.leave(y); r.leave(z);
  for (let e = 0; e < 3; e++) { r.advance(c8, 10); r.handle(x, { t: 'cmd', c: { t: 'evening' } }); r.handle(x, { t: 'pause', on: false }); }
  check(rm.kor!.seatOf('Darek') === -1 && (rm.players[2] as { cpu?: boolean }).cpu === true && rm.kor!.seatOf('Bolek') === 1, `Darek (bez aktywności, 2 wieczory nieobecny) traci ród; Bolek (aktywny) zostaje`);
  // 9. korona: jeden ród, premie za miejsce tylko dla grających ≥ 30 min
  console.log('9. Korona');
  const gx = rm.game!;
  mem(rm.kor!, 'Ala').active = 1800;
  const glA = mem(rm.kor!, 'Ala').glory, glB = mem(rm.kor!, 'Bolek').glory;
  const w = gx.war! as unknown as { s: { holder: number; prog?: number }; hold: number; updateCrown(g: Game, lead: number, n: number, total: number, holds: boolean): void };
  w.s.holder = 0; w.s.prog = w.hold - 5;
  w.updateCrown(gx, 0, 20, 29, true);
  r.advance(c8, 1);
  const sum = rm.kor!.summary;
  check(!!gx.winners && gx.winners.length === 1 && gx.winners[0] === 0 && rm.kor!.over && sum?.winner === HOUSES[0], `korona: ${sum?.winner} (${sum?.why})`);
  check(mem(rm.kor!, 'Ala').glory === glA + 300 && mem(rm.kor!, 'Bolek').glory === glB, `premie: Ala +${mem(rm.kor!, 'Ala').glory - glA}, Bolek (krótko) +${mem(rm.kor!, 'Bolek').glory - glB}`);
  const fin = x.saves.filter(s => !s.auto).at(-1)?.d;
  check(!!fin?.korona?.summary && fin.korona.summary.houses.length === 6, 'zapis końcowy z podsumowaniem u gospodarza');
}

// ---------- 10. koniec sezonu po czasie ----------
console.log('10. Koniec sezonu po czasie');
{
  const d = JSON.parse(JSON.stringify(auto)) as SaveData;
  const gz = loadGame(d), kz = KoronaSes.fromSave(d, clock, gz);
  kz.adopt(gz);
  (gz as unknown as { time: number }).time = SESJE_RULES.seasonSec + 1;
  gz.step(1 / 30); kz.step(gz);
  check(gz.over && kz.over && !!kz.summary && kz.summary.why.startsWith('koniec sezonu') && gz.winners?.length === 1, `po 16 h: ${kz.summary?.winner} (${kz.summary?.why})`);
}

// ---------- 11. determinizm ----------
console.log('11. Determinizm');
{
  const run = () => {
    const gd = loadGame(JSON.parse(JSON.stringify(auto))), kd = KoronaSes.fromSave(auto, clock, gd);
    kd.online = t => t === 1;
    kd.adopt(gd);
    const sw = soldier(gd, 1), th = gd.buildings.find(x => x.team === 1 && x.kind === 'townhall');
    for (let i = 0; i < 20 * 60 * 30; i++) {
      if (i === 30 && sw) { gd.external(1, { t: 'move', ids: [sw.id], x: Math.floor(sw.x) + 5, y: Math.floor(sw.y) + 3 }); kd.onCmd(gd, 1, { t: 'move', ids: [sw.id], x: 0, y: 0 }); }
      if (i === 900 && th) gd.external(1, { t: 'train', bld: th.id, unit: 'peasant' });
      gd.step(1 / 30); kd.step(gd);
    }
    return sha({ g: gd.toSave(), k: kd.save(0) });
  };
  const h1 = run(), h2 = run();
  check(h1 === h2, `ten sam zapis i rozkazy, 20 min: ${h1} = ${h2}`);
}

// ---------- 12. zgodność ----------
console.log('12. Zgodność zapisów');
{
  const r = server(), x = conn();
  r.handle(x, { t: 'create', name: 'Ala', mode: 'podboj', params: { seed: 'zwykla', size: 128, type: 'kontynent' }, opts: { ...DEFAULT_OPTIONS, bots: 1 }, faction: 'europa' });
  const c = last(x, 'lobby')!.code;
  r.handle(x, { t: 'start' });
  r.handle(x, { t: 'save' });
  check(x.saves.at(-1)?.d.v === 2 && !x.saves.at(-1)?.d.korona, 'zwykła gra sieciowa zapisuje v2 bez pola korona');
  void c;
  let ok = true; try { loadGame(auto); } catch { ok = false; }
  check(ok, 'loadGame czyta zapis v3');
  const cut = JSON.parse(JSON.stringify(auto)) as SaveData; delete cut.korona;
  const r2 = server(), h = conn();
  const c2 = create(r2, h, 'Bolek', 'x');
  loadInto(r2, h, cut);
  let err = '';
  try { r2.handle(h, { t: 'start' }); } catch (e) { err = String(e); }
  const gw = r2.rooms.get(c2)?.game;
  check(!err && !!gw && !!gw.war && !gw.war.rules && !r2.rooms.get(c2)!.kor, `zapis bez pola korona: zwykła Wielka Wojna${err ? ` (${err})` : ''}`);
}

// ---------- 13–14. świat żyje 2 h, rozmiar zapisu ----------
P.updateUnity = unityOrig;
console.log('13–14. Świat 512/6 przez 2 h gry (sami komputerowi władcy, z odrodzeniami)');
{
  const { game: gl, ses: kl2 } = KoronaSes.newSeason({ seed: 'sesja-2h', size: 512, type: 'kontynent' }, [], 6, clock);
  let revived = 0, worst = 0;
  for (let i = 0; i < 2 * 3600 * 30 && !gl.over; i++) {
    const dead = gl.defeated.filter(Boolean).length;
    const t0 = performance.now();
    gl.step(1 / 30); kl2.step(gl);
    worst = Math.max(worst, performance.now() - t0);
    if (gl.defeated.filter(Boolean).length < dead) revived++;
  }
  const alive = HOUSES.slice(0, 6).filter((_, t) => !gl.defeated[t]).length;
  check(!gl.over && alive >= 4, `po ${Math.round(gl.time / 60)} min: niepokonanych rodów ${alive} z 6, odrodzeń ${revived}, gra ${gl.over ? 'rozstrzygnięta' : 'trwa'} (${took()})`);
  const size = JSON.stringify(kl2.saveGame(gl, clock)).length;
  check(size < 400 * CHUNK / 2, `zapis po 2 h: ${(size / 1e6).toFixed(2)} MB (limit pokoju ${(400 * CHUNK / 1e6).toFixed(1)} MB; z zapasem na 8 rodów)`);
}

// ---------- 15. wydajność: pętla A* chłopów ----------
console.log('15. Wydajność (świat sesja-1 512/4 do 25 min)');
{
  const { game: gp, ses: kp } = KoronaSes.newSeason({ seed: 'sesja-1', size: 512, type: 'kontynent' }, [], 4, clock);
  let sum = 0, n = 0;
  while (gp.time < 25 * 60 && !gp.over) { const t0 = performance.now(); gp.step(1 / 30); kp.step(gp); sum += performance.now() - t0; n++; }
  check(sum / n < 5, `średni krok ${(sum / n).toFixed(2)} ms (próg 5 ms; wcześniej pętla A* dawała 12–15 ms)`);
}

console.log(failures ? `Błędy: ${failures} (${took()})` : `Korona w sesjach w porządku (${took()})`);
process.exit(failures ? 1 : 0);
