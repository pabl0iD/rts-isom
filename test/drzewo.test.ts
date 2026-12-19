// Testy drzewa badań 0.62: wymagania krzyżowe, albo–albo, epoki z księgami, Biblioteka i skrybowie, mapy premii,
// zapis i migracja, źródła ksiąg i tempo trybu Korona, komputer stawiający Bibliotekę.
// Uruchom: npm run test:drzewo
import { Building, Game, Unit, loadGame, replayGame, techPaceFor } from '../src/sim/game';
import { BUILDINGS, BuildingKind, LIB_BASE, LIB_SCRIBE, OBJECT_RES, TECHS, TechId, TrophyId, UNITS, bldMaxHp, modArmor, modAtk, scribeWeight, unitCost } from '../src/sim/rules';
import { DESTS, placesView, saltPlot } from '../src/sim/places';
import { O } from '../src/sim/terrain';
import { findPath } from '../src/sim/pathfinding';
import { eraMust, eraNeeds, techNeeds } from '../src/sim/dev';
import { SkirmishAI } from '../src/sim/skirmish';
import { readFileSync } from 'node:fs';
import { DOC_ICON, SVG_BADAN, TECH_ICON } from '../src/client/ikony';
import { TECH_LIST } from '../src/sim/rules';

let failures = 0;
const check = (ok: boolean, msg: string) => { if (!ok) { failures++; console.log('  BŁĄD:', msg); } else if (process.env.VERBOSE) console.log('  ok:', msg); };
const only = process.argv[2];
const block = (name: string, f: () => void) => {
  if (only && !name.includes(only)) return;
  const t0 = Date.now(), f0 = failures;
  f();
  console.log(`${failures === f0 ? 'OK ' : 'ŹLE'} ${name} (${Date.now() - t0} ms)`);
};

type G = Game;
const priv = (g: Game) => g as unknown as { recountPop(): void; enterCrew(u: Unit, b: Building): void };
const RICH = { food: 20000, wood: 20000, stone: 20000, gold: 20000, iron: 20000 };
function fresh(seed = 'drzewo-1', size = 128): G {
  const g = new Game({ seed, size, type: 'kontynent' }, { mode: 'obrona', players: 1, beasts: false, events: false, nations: false }) as G;
  g.players[0].res = { ...RICH };
  return g;
}
const steps = (g: Game, s: number) => { for (let i = 0; i < Math.round(s * 30); i++) g.step(1 / 30); };
function at(g: Game, k: BuildingKind, done = true): Building {
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  for (let r = 4; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
    if (Math.max(Math.abs(dx), Math.abs(dy)) === r && g.canPlace(k, th.x + dx, th.y + dy, 0)) return g.addBuilding(k, 0, th.x + dx, th.y + dy, done);
  throw new Error(`brak miejsca: ${k}`);
}
function spot(g: Game, k: BuildingKind): [number, number] {
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  for (let r = 4; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
    if (Math.max(Math.abs(dx), Math.abs(dy)) === r && g.canPlace(k, th.x + dx, th.y + dy, 0)) return [th.x + dx, th.y + dy];
  throw new Error(`brak miejsca: ${k}`);
}
/** Dokłada chłopów (ludność) przy zamku. */
function addPeasants(g: G, n: number) {
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  g.spawnUnits(0, th.x + 1, th.y + 4, [['peasant', n]]);
  priv(g).recountPop();
}
const lastMsg = (g: Game) => g.messages.filter(m => m.team === 0).slice(-1)[0]?.text ?? '';
const research = (g: Game, b: Building, tech: TechId) => { g.command(0, { t: 'research', bld: b.id, tech }); return b.research === tech; };

block('T1 wymagania krzyżowe: Kusze z korbą bez Mechaniki', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1', 'epoka2', 'epoka3'); g.applyMods(0);
  const bar = at(g, 'barracks');
  check(!research(g, bar, 'kusze_korba'), 'korba bez Mechaniki odrzucona');
  check(lastMsg(g).includes('Mechanika'), `komunikat o Mechanice: ${lastMsg(g)}`);
  check(techNeeds(g, 0, 'kusze_korba').some(n => !n.ok && n.text.includes('Biblioteka')), 'techNeeds wskazuje budynek');
  P.techs.push('uniwersytet', 'mechanika');
  P.rare.ksiegi = 3;
  check(research(g, bar, 'kusze_korba'), `z Mechaniką badanie rusza (${lastMsg(g)})`);
  check(P.rare.ksiegi === 0, `pobrano 3 księgi (${P.rare.ksiegi})`);
});

block('T2 Uniwersytet wymaga ludności 60', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1', 'epoka2', 'epoka3', 'pismo', 'geometria'); g.applyMods(0);
  P.rare.ksiegi = 100;
  const lib = at(g, 'biblioteka');
  check(P.pop < 60, `ludność na starcie ${P.pop}`);
  check(!research(g, lib, 'uniwersytet'), 'Uniwersytet przy ludności <60 odrzucony');
  check(lastMsg(g).includes('ludność 60'), `komunikat: ${lastMsg(g)}`);
  for (let i = 0; i < 3; i++) at(g, 'house');
  addPeasants(g, 60 - P.pop);
  check(P.pop >= 60, `ludność ${P.pop}`);
  check(research(g, lib, 'uniwersytet'), 'Uniwersytet przy ludności 60 rusza');
  check(P.rare.ksiegi === 75, `Uniwersytet pobrał 25 ksiąg (zostało ${P.rare.ksiegi})`);
});

block('T3 albo–albo: Zaciąg wyklucza Pospolite', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1', 'epoka2'); g.applyMods(0);
  const bar = at(g, 'barracks'), bar2 = at(g, 'barracks');
  check(research(g, bar, 'zaciag'), 'Zaciąg rusza');
  check(!research(g, bar2, 'pospolite'), 'Pospolite odrzucone w trakcie badania Zaciągu');
  check(lastMsg(g).includes('albo–albo') && lastMsg(g).includes('Zaciąg'), `komunikat: ${lastMsg(g)}`);
  steps(g, TECHS.zaciag.time + 2);
  check(P.techs.includes('zaciag'), 'Zaciąg zbadany');
  check(!research(g, bar2, 'pospolite'), 'Pospolite odrzucone po Zaciągu');
  check(lastMsg(g).includes('albo–albo'), `komunikat: ${lastMsg(g)}`);
  // druga para jest niezależna
  check(research(g, bar2, 'dlugi_luk'), 'Długi łuk (inna para) rusza');
});

block('T4 Księstwo wymaga Biblioteki i 5 ksiąg', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1', 'narzedzia', 'pila', 'sieci', 'hodowla', 'blanki', 'feudalizm'); g.applyMods(0);
  at(g, 'stable'); at(g, 'forge');
  for (let i = 0; i < 2; i++) at(g, 'house');
  addPeasants(g, 35 - P.pop);
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  check(!research(g, th, 'epoka2'), 'bez Biblioteki odmowa');
  check(lastMsg(g).includes('Biblioteka'), `komunikat: ${lastMsg(g)}`);
  at(g, 'biblioteka');
  P.rare.ksiegi = 4;
  check(!research(g, th, 'epoka2'), 'z 4 księgami odmowa');
  check(lastMsg(g).includes('Księgi 4/5'), `komunikat: ${lastMsg(g)}`);
  check(eraNeeds(g, 0, 2).some(n => n.k === 'books' && n.text.includes('min')), `licznik czasu: ${eraNeeds(g, 0, 2).map(n => n.text).join(' | ')}`);
  P.rare.ksiegi = 5;
  check(research(g, th, 'epoka2'), `z 5 księgami zgoda (${eraNeeds(g, 0, 2).filter(n => !n.ok).map(n => n.text).join('; ')})`);
  check(P.rare.ksiegi === 0, `księgi po starcie: ${P.rare.ksiegi}`);
  g.command(0, { t: 'unresearch', bld: th.id });
  check(P.rare.ksiegi === 5, `anulowanie zwraca księgi: ${P.rare.ksiegi}`);
});

block('T5 Królestwo: 5 badań z Księstwa', () => {
  const g = fresh(), P = g.players[0];
  const e1: TechId[] = ['narzedzia', 'pila', 'sieci', 'hodowla', 'blanki', 'feudalizm', 'pismo', 'kronika', 'piki', 'strzemiona', 'wedzarnie', 'stocznia'];
  P.techs.push('epoka1', 'epoka2', ...e1, 'kuta_stal', 'cieciwy', 'narzedzia2', 'wozy'); g.applyMods(0);
  P.rare.ksiegi = TECHS.epoka3.cost.ksiegi!; P.rare.sol = 5;
  at(g, 'wieza'); at(g, 'warsztat');
  for (let i = 0; i < 4; i++) at(g, 'house');
  addPeasants(g, 50 - P.pop);
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  check(!research(g, th, 'epoka3'), '16 badań, ale 4 z Księstwa: odmowa');
  check(lastMsg(g).includes('5 badań z epoki Księstwo (masz 4)'), `komunikat: ${lastMsg(g)}`);
  P.techs.push('geometria');
  check(research(g, th, 'epoka3'), `5 z Księstwa: zgoda (${eraNeeds(g, 0, 3).filter(n => !n.ok).map(n => n.text).join('; ')})`);
});

block('T6 Korona wymaga Uniwersytetu i 2 kluczy', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1', 'epoka2', 'epoka3'); g.applyMods(0);
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  check(!research(g, th, 'epoka4'), 'bez Uniwersytetu odmowa');
  check(lastMsg(g).includes('Uniwersytet'), `komunikat: ${lastMsg(g)}`);
  check(JSON.stringify(eraMust(4)) === JSON.stringify(['uniwersytet', 'geometria', 'pismo', 'metalurgia', 'mechanika']), `eraMust(4) = ${eraMust(4)}`);
  // 30 badań, w tym 6 z Królestwa, Uniwersytet i jeden klucz
  P.techs.push('narzedzia', 'pila', 'sieci', 'hodowla', 'blanki', 'feudalizm', 'pismo', 'kronika', 'piki', 'strzemiona', 'wedzarnie', 'stocznia',
    'kuta_stal', 'cieciwy', 'narzedzia2', 'wozy', 'geometria', 'prawo', 'medycyna', 'gwardia', 'ostrza1', 'belty', 'pancerz1', 'kolczuga',
    'uniwersytet', 'metalurgia', 'musztra2', 'groty', 'ostrza2', 'ciezkajazda');
  g.applyMods(0);
  for (let i = 0; i < 6; i++) at(g, 'house');
  addPeasants(g, 80 - P.pop);
  P.rare.ksiegi = TECHS.epoka4.cost.ksiegi!; P.rare.sol = TECHS.epoka4.cost.sol!;
  check(!research(g, th, 'epoka4'), 'z jednym kluczem odmowa');
  check(lastMsg(g).includes('kluczy Uniwersytetu') && lastMsg(g).includes('(masz 1)'), `komunikat: ${lastMsg(g)}`);
  P.techs.push('statut'); g.applyMods(0);
  check(research(g, th, 'epoka4'), `z 2 kluczami, księgami i solą zgoda (${eraNeeds(g, 0, 4).filter(n => !n.ok).map(n => n.text).join('; ')})`);
  check(P.rare.ksiegi === 0 && P.rare.sol === 0, `pobrano księgi i sól Korony: ${JSON.stringify(P.rare)}`);
});

block('T7 rzadkie w koszcie i zwrot', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1', 'epoka2', 'pismo'); g.applyMods(0);
  const lib = at(g, 'biblioteka');
  P.rare.ksiegi = 1;
  check(!research(g, lib, 'geometria'), 'przy 1 księdze odmowa');
  check(lastMsg(g).includes('Za mało ksiąg'), `komunikat: ${lastMsg(g)}`);
  P.rare.ksiegi = 3;
  check(research(g, lib, 'geometria'), 'Geometria rusza');
  check(P.rare.ksiegi === 1, `pobrano 2 księgi (zostało ${P.rare.ksiegi})`);
  g.command(0, { t: 'unresearch', bld: lib.id });
  check(P.rare.ksiegi === 3, `zwrot ksiąg (${P.rare.ksiegi})`);
});

block('T8 Biblioteka: limit 1', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1'); g.applyMods(0);
  const peas = g.units.filter(u => u.team === 0 && u.type === 'peasant').map(u => u.id);
  const s1 = spot(g, 'biblioteka');
  g.command(0, { t: 'build', ids: [peas[0]], kind: 'biblioteka', x: s1[0], y: s1[1] });
  const s2 = spot(g, 'biblioteka');
  g.command(0, { t: 'build', ids: [peas[1]], kind: 'biblioteka', x: s2[0], y: s2[1] });
  check(g.buildings.filter(b => b.kind === 'biblioteka').length === 1, `Bibliotek: ${g.buildings.filter(b => b.kind === 'biblioteka').length}`);
  check(lastMsg(g).includes('Masz już'), `komunikat: ${lastMsg(g)}`);
});

block('T9 Biblioteka: pierwszy skryba sam', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1'); g.applyMods(0);
  const pe = g.units.find(u => u.team === 0 && u.type === 'peasant')!;
  const s1 = spot(g, 'biblioteka');
  g.command(0, { t: 'build', ids: [pe.id], kind: 'biblioteka', x: s1[0], y: s1[1] });
  const pop0 = P.pop;
  const b = g.buildings.find(x => x.kind === 'biblioteka')!;
  for (let i = 0; i < 30 * 200 && !b.done; i++) g.step(1 / 30);
  check(b.done, 'Biblioteka ukończona');
  check((b.crew?.length ?? 0) >= 1 && b.crew![0].id === pe.id, `skrybów: ${b.crew?.length} (pierwszy to budowniczy)`);
  check(!g.units.includes(pe), 'chłop zniknął z mapy');
  check(P.pop === pop0, `ludność bez zmian: ${pop0} → ${P.pop}`);
  check(P.libs === 1, `libs = ${P.libs}`);
  check(g.messages.some(m => m.text.startsWith('Biblioteka gotowa')), 'komunikat o skrybie');
});

block('T10 Biblioteka: tempo ksiąg', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1'); g.applyMods(0);
  const b = at(g, 'biblioteka');
  steps(g, 90.1);
  check(P.rare.ksiegi === 1, `pusta Biblioteka po 90 s: ${P.rare.ksiegi}`);
  P.rare.ksiegi = 0;
  g.command(0, { t: 'scribe', bld: b.id });
  g.command(0, { t: 'scribe', bld: b.id });
  g.command(0, { t: 'scribe', bld: b.id });
  check(lastMsg(g).includes('wszystkie miejsca dla skrybów zajęte (2)'), `trzeci skryba odrzucony: ${lastMsg(g)}`);
  steps(g, 180);
  check(b.crew?.length === 2, `skrybów: ${b.crew?.length}`);
  check(P.rare.ksiegi >= 4, `2 chłopów, po 180 s: ${P.rare.ksiegi} ksiąg`);
  const dv = g.bookRate(0) * 60;
  check(Math.abs(dv - (1 / LIB_BASE + 2 / LIB_SCRIBE) * 60) < 1e-9, `tempo ${dv}/min`);
});

block('T11 Biblioteka: kapłan 1,5, po Skryptorium 2', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1'); g.applyMods(0);
  const b = at(g, 'biblioteka');
  const k = g.createUnit('kaplan', 0, b.x - 1, b.y);
  priv(g).enterCrew(k, b);
  check(Math.abs(g.bookRateOf(b) - (1 / 90 + 1.5 / 120)) < 1e-12, `kapłan: ${g.bookRateOf(b)}`);
  P.techs.push('skryptorium');
  check(Math.abs(g.bookRateOf(b) - (1 / 90 + 2 / 120)) < 1e-12, `kapłan po Skryptorium: ${g.bookRateOf(b)}`);
  const s = g.createUnit('swordsman', 0, b.x - 1, b.y);
  check(!g.canCrew(s, b), 'miecznik nie zostanie skrybą');
});

block('T12 Uniwersytet: 4 miejsca i ×1,25', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1'); g.applyMods(0);
  const b = at(g, 'biblioteka');
  const r0 = g.bookRateOf(b);
  check(g.crewCap(b) === 2, `miejsca: ${g.crewCap(b)}`);
  P.techs.push('uniwersytet'); g.applyMods(0);
  check(g.crewCap(b) === 4, `miejsca po Uniwersytecie: ${g.crewCap(b)}`);
  check(Math.abs(g.bookRateOf(b) / r0 - 1.25) < 1e-9, `×${g.bookRateOf(b) / r0}`);
});

block('T13 Biblioteka: zburzenie i odbudowa za pół ceny', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1'); g.applyMods(0);
  const peas = g.units.filter(u => u.team === 0 && u.type === 'peasant');
  const s1 = spot(g, 'biblioteka');
  g.command(0, { t: 'build', ids: [peas[0].id], kind: 'biblioteka', x: s1[0], y: s1[1] });
  const b = g.buildings.find(x => x.kind === 'biblioteka')!;
  for (let i = 0; i < 30 * 200 && !b.done; i++) g.step(1 / 30);
  g.command(0, { t: 'scribe', bld: b.id });
  steps(g, 30);
  check(b.crew?.length === 2, `skrybów: ${b.crew?.length}`);
  check(!g.capturable(b, 1), 'Biblioteki nie da się przejąć');
  const pop0 = P.pop;
  b.hp = 0;
  steps(g, 1);
  check(!g.buildings.includes(b), 'Biblioteka zburzona');
  check(g.units.includes(peas[0]) && P.pop === pop0, `skrybowie wrócili na mapę (ludność ${pop0} → ${P.pop})`);
  const c = g.buildCost(0, 'biblioteka');
  check(c.wood === 88 && c.stone === 50 && c.gold === 38, `odbudowa: ${JSON.stringify(c)}`);
  const w0 = P.res.wood;
  const s2 = spot(g, 'biblioteka');
  g.command(0, { t: 'build', ids: [peas[0].id], kind: 'biblioteka', x: s2[0], y: s2[1] });
  check(w0 - P.res.wood === 88, `pobrano ${w0 - P.res.wood} drewna`);
});

block('T14 mapy premii', () => {
  const g = fresh(), P = g.players[0];
  const m0 = { ...P.mods };
  const atk0 = modAtk('spearman', P.faction, P.mods);
  P.techs.push('piki', 'pospolite', 'zaciag', 'metalurgia', 'dlugi_luk'); g.applyMods(0);
  check(modAtk('spearman', P.faction, P.mods) === atk0 + 1, `Piki: ${atk0} → ${modAtk('spearman', P.faction, P.mods)}`);
  check(modArmor('peasant', P.faction, P.mods) === 1, `Pospolite: pancerz chłopa ${modArmor('peasant', P.faction, P.mods)}`);
  check(modAtk('peasant', P.faction, P.mods) === UNITS.peasant.atk + 3, `Pospolite: atak chłopa ${modAtk('peasant', P.faction, P.mods)}`);
  check(unitCost('swordsman', P.mods).food === 51, `Zaciąg: miecznik ${JSON.stringify(unitCost('swordsman', P.mods))}`);
  check(unitCost('knight', P.mods).iron === 40, `Metalurgia (×0,8): rycerz ${JSON.stringify(unitCost('knight', P.mods))}`);
  const a = g.createUnit('archer', 0, g.spawns[0][0] + 2, g.spawns[0][1] + 2);
  const r1 = g.rangeOf(a);
  P.mods.uRange = {};
  const r0 = g.rangeOf(a);
  g.applyMods(0);
  check(Math.abs((r1 - r0) / (r0 / (UNITS.archer.range + P.mods.range)) - 1) < 1e-9, `Długi łuk: ${r0} → ${r1}`);
  check(JSON.stringify(g.players[1]?.mods.uAtk ?? {}) === '{}', `osobne mapy graczy: ${JSON.stringify(g.players[1]?.mods.uAtk)}`);
  check(JSON.stringify(m0.uAtk) === '{}', 'mapy BASE_MODS nienaruszone');
});

block('T15 zapis: księgi, skrybowie i migracja Ostrzy', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1'); g.applyMods(0);
  const b = at(g, 'biblioteka');
  g.command(0, { t: 'scribe', bld: b.id });
  steps(g, 40);
  P.rare.ksiegi = 7; P.libs = 1;
  check(b.crew?.length === 1 && (b.bk ?? 0) > 0, `skryba ${b.crew?.length}, bk ${b.bk}`);
  const save = JSON.parse(JSON.stringify(g.toSave()));
  const g2 = loadGame(save);
  const b2 = g2.buildings.find(x => x.kind === 'biblioteka')!;
  check(g2.players[0].rare.ksiegi === 7 && g2.players[0].libs === 1, `po wczytaniu: ${JSON.stringify(g2.players[0].rare)}, libs ${g2.players[0].libs}`);
  check(b2.crew?.length === 1 && b2.bk === b.bk, `skryba i postęp księgi: ${b2.crew?.length}, ${b2.bk}`);
  steps(g, 60); steps(g2, 60);
  check(g.players[0].rare.ksiegi === g2.players[0].rare.ksiegi && g.players[0].pop === g2.players[0].pop, `po wczytaniu to samo: ${g.players[0].rare.ksiegi}/${g2.players[0].rare.ksiegi}`);
  // stary zapis: Stal damasceńska bez Stali kutej, bez ksiąg
  const g3 = fresh();
  g3.players[0].techs.push('epoka1', 'epoka2', 'epoka3', 'ostrza1');
  g3.applyMods(0);
  const sw = g3.createUnit('swordsman', 0, g3.spawns[0][0] + 2, g3.spawns[0][1] + 2);
  const atkOld = g3.atkOf(sw) + 2; // dawna Stal damasceńska: +2
  g3.players[0].techs.push('ostrza2');
  const old = JSON.parse(JSON.stringify(g3.toSave()));
  for (const p of old.players) { delete p.rare; delete p.libs; }
  // zapis sprzed 0.66 nie ma rewizji (rev) ani wersji gry (gv): przechodzi cały łańcuch migracji
  delete old.rev; delete old.gv;
  const g4 = loadGame(old);
  check(g4.players[0].techs.includes('kuta_stal'), 'migracja: Stal kuta dopisana');
  check(g4.players[0].rare.ksiegi === 0 && g4.players[0].rare.sol === 0, `stary zapis: ${JSON.stringify(g4.players[0].rare)}`);
  check(g4.atkOf(g4.unit(sw.id)!) === atkOld, `atak bez zmian: ${atkOld} → ${g4.atkOf(g4.unit(sw.id)!)}`);
});

block('T16 źródła ksiąg i techPace', () => {
  const g = new Game({ seed: 'ruiny-3', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: true, events: false }) as G;
  const site = g.places?.s.sites.find(s => s.kind === 'ruiny');
  check(!!site, 'są ruiny');
  if (site) {
    for (const id of site.guards) { const u = g.unit(id); if (u) u.hp = 0; }
    steps(g, 1);
    site.guards = [];
    const u = g.units.find(x => x.team === 0 && x.type === 'peasant')!;
    u.x = site.x + 1.5; u.y = site.y + 0.5; u.path = []; u.order = { k: 'idle' };
    const k0 = g.players[0].rare.ksiegi;
    steps(g, 1.5);
    check(g.players[0].rare.ksiegi === k0 + 3, `ruiny: ${k0} → ${g.players[0].rare.ksiegi}`);
  }
  const h = fresh(), P = h.players[0];
  P.dyn = undefined; P.techs.push('epoka1'); h.applyMods(0);
  h.techPace = { era: 3, time: 1.5, rare: 0.25 };
  at(h, 'biblioteka');
  const th = h.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  P.techs = P.techs.filter(t => t !== 'epoka1');
  th.research = 'epoka1'; th.rt = 0;
  const k = P.mods.work * P.mods.research;
  steps(h, 180 / k - 1);
  check(!P.techs.includes('epoka1'), 'epoka1 jeszcze trwa przed 180 s');
  steps(h, 2);
  check(P.techs.includes('epoka1'), `epoka1 trwa 180 s (×3) (k ${k})`);
  steps(h, 360 - 181 + 0.2);
  check(P.rare.ksiegi === 1, `pusta Biblioteka po 360 s przy rare 0,25: ${P.rare.ksiegi}`);
  // runda 12: okresowe źródła z mapy też w tempie rozwoju (miejsca mocy co 5 min, przy rare 0,25 co 20 min)
  const m = new Game({ seed: 'ruiny-3', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: false, events: false }) as G;
  const sh = m.places?.s.sites.find(s => s.kind === 'gaj' || s.kind === 'kapliczka');
  check(!!sh, 'jest miejsce mocy');
  if (sh) {
    sh.owner = 0;
    const PM = m.players[0], at5 = (n: number) => { m.steps = n; const k0 = PM.rare.ksiegi; m.places!.update(m); return PM.rare.ksiegi - k0; };
    check(at5(9000) === 1, 'miejsce mocy: księga co 5 min (rare 1)');
    m.techPace = { era: 3, time: 1.5, rare: 0.25 };
    check(m.rareEvery() === 4, `rareEvery ${m.rareEvery()}`);
    check(at5(9000) === 0 && at5(27000) === 0 && at5(36000) === 1, 'rare 0,25: księga co 20 min');
    m.techPace = { era: 1.8, time: 1.25, rare: 0.5 };
    check(at5(9000) === 0 && at5(18000) === 1, 'rare 0,5: co 10 min');
  }
});

block('T20 mapy ultra: wolniejsze tempo rozwoju', () => {
  check(JSON.stringify(techPaceFor(256)) === JSON.stringify({ era: 1, time: 1, rare: 1 }) && techPaceFor(512).era === 1, `256/512: ${JSON.stringify(techPaceFor(256))}`);
  const p1 = techPaceFor(1024), p2 = techPaceFor(2048);
  check(p1.era > 1 && p1.time > 1 && p1.rare < 1, `1024 wolniej: ${JSON.stringify(p1)}`);
  check(p2.era > p1.era && p2.time >= p1.time && p2.rare < p1.rare, `2048 jeszcze wolniej: ${JSON.stringify(p2)}`);
  const g = fresh('drzewo-1', 128);
  check(g.techPace.era === 1 && g.techPace.rare === 1, `gra 128: ${JSON.stringify(g.techPace)}`);
  const big = new Game({ seed: 'ultra-1', size: 1024, type: 'kontynent' }, { mode: 'podboj', players: 1, beasts: false, nations: false, events: false, missions: false, nawia: false });
  check(JSON.stringify(big.techPace) === JSON.stringify(p1), `gra 1024: ${JSON.stringify(big.techPace)}`);
  const save = JSON.parse(JSON.stringify(big.toSave()));
  check(JSON.stringify(save.techPace) === JSON.stringify(p1) && JSON.stringify(loadGame(save).techPace) === JSON.stringify(p1), 'tempo w zapisie gry');
  const over = new Game({ seed: 'drzewo-1', size: 128, type: 'kontynent' }, { mode: 'obrona', players: 1, techPace: { era: 3, time: 1.5, rare: 0.25 } });
  check(over.techPace.era === 3 && over.techPace.rare === 0.25, `opcja nadpisuje: ${JSON.stringify(over.techPace)}`);
});

block('T19 komputer stawia Bibliotekę', () => {
  const g = new Game({ seed: 'bib-ai-2', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 1, bots: 1, difficulty: 'sredni', beasts: false, events: false });
  // gracz 0 też komputer (jak w narzędziu tempo)
  const ai0 = new SkirmishAI(0, 'sredni', g.world.gen.seedNum >>> 0);
  g.players[0].bot = 'sredni';
  ai0.delay(g.peaceUntil);
  g.bots.unshift(ai0);
  const teams = g.bots.map(b => b.team);
  steps(g, 12 * 60);
  for (const t of teams) {
    const P = g.players[t];
    const lib = g.buildings.find(b => b.team === t && b.kind === 'biblioteka' && b.done);
    // 0.68: także księgi zapłacone za badanie w toku (wcześniej test zależał od tego, czy badanie skończyło się przed 12. minutą)
    const spent = P.techs.reduce((s, x) => s + (TECHS[x].cost.ksiegi ?? 0), 0) + g.buildings.filter(b => b.team === t && b.research).reduce((s, b) => s + (TECHS[b.research!].cost.ksiegi ?? 0), 0);
    check(!!lib, `drużyna ${t}: Biblioteka ukończona`);
    check((lib?.crew?.length ?? 0) >= 1, `drużyna ${t}: skrybów ${lib?.crew?.length ?? 0}`);
    check(P.rare.ksiegi + spent >= 3, `drużyna ${t}: księgi ${P.rare.ksiegi} + wydane ${spent}`);
  }
});

/** Biblioteka postawiona przez jednego chłopa (do ukończenia). */
function builtLibrary(g: Game): Building {
  const pe = g.units.find(u => u.team === 0 && u.type === 'peasant')!;
  const s1 = spot(g, 'biblioteka');
  g.command(0, { t: 'build', ids: [pe.id], kind: 'biblioteka', x: s1[0], y: s1[1] });
  const b = g.buildings.find(x => x.kind === 'biblioteka')!;
  for (let i = 0; i < 30 * 200 && !b.done; i++) g.step(1 / 30);
  return b;
}

block('R12-1 Biblioteka: dwóch skrybów po ukończeniu, podpowiedź o wolnym miejscu raz', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1'); g.applyMods(0);
  const pop0 = P.pop;
  const b = builtLibrary(g);
  const going = g.units.filter(u => u.team === 0 && u.order.k === 'garrison' && u.order.bld === b.id).length;
  check(b.done && (b.crew?.length ?? 0) >= 1 && (b.crew?.length ?? 0) + going === 2, `od razu budowniczy w środku, drugi chłop w drodze albo już w środku: ${b.crew?.length} + ${going}`);
  check(g.messages.some(m => m.team === 0 && m.text.includes('Dwóch chłopów zostało skrybami')), `komunikat: ${g.messages.filter(m => m.team === 0).map(m => m.text).join(' | ')}`);
  steps(g, 40);
  check(b.crew?.length === 2, `po 40 s skrybów: ${b.crew?.length}`);
  check(P.pop === pop0, `ludność bez zmian: ${pop0} → ${P.pop}`);
  const free = () => g.messages.filter(m => m.team === 0 && m.text.startsWith('Biblioteka ma wolne miejsca')).length;
  steps(g, 150);
  check(free() === 0, 'pełna Biblioteka: bez podpowiedzi');
  g.command(0, { t: 'unscribe', bld: b.id });
  steps(g, 110);
  check(free() === 0, 'wolne miejsce krócej niż 2 min: bez podpowiedzi');
  steps(g, 15);
  check(free() === 1, `po 2 min wolnego miejsca: jedna podpowiedź (${free()})`);
  steps(g, 300);
  check(free() === 1, `bez powtórzeń (${free()})`);
});

block('R12-2 zburzona Biblioteka: zwrot ksiąg badania, skrybowie wychodzą zawsze', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1', 'epoka2', 'epoka3', 'pismo', 'geometria'); g.applyMods(0);
  addPeasants(g, 60);
  const b = at(g, 'biblioteka');
  for (let i = 0; i < 2; i++) priv(g).enterCrew(g.createUnit('peasant', 0, b.x - 1, b.y), b);
  check(b.crew?.length === 2, `skrybów: ${b.crew?.length}`);
  const ids = b.crew!.map(u => u.id);
  P.rare.ksiegi = 25;
  check(research(g, b, 'uniwersytet'), `Uniwersytet w toku (${lastMsg(g)})`);
  check(P.rare.ksiegi === 0, `pobrano 25 ksiąg: ${P.rare.ksiegi}`);
  const gold0 = P.res.gold, pop0 = P.pop;
  // otoczenie zabudowane: w promieniu 7 nie ma wolnego pola (wcześniej skrybowie znikali z gry)
  for (let y = b.y - 8; y < b.y + b.size + 8; y++) for (let x = b.x - 8; x < b.x + b.size + 8; x++)
    if (x < b.x || y < b.y || x >= b.x + b.size || y >= b.y + b.size) g.world.setBlock(x, y, true);
  b.hp = 0;
  steps(g, 1 / 30);
  check(!g.buildings.includes(b), 'Biblioteka zburzona');
  check(P.rare.ksiegi === 25, `księgi wróciły: ${P.rare.ksiegi}`);
  check(P.res.gold === gold0, `surowce badania przepadają jak w innych budynkach (złoto ${gold0} → ${P.res.gold})`);
  check(ids.every(id => g.units.some(u => u.id === id && u.hp > 0)), `skrybowie na mapie: ${ids.filter(id => g.units.some(u => u.id === id)).length}/2`);
  check(P.pop === pop0, `ludność bez zmian: ${pop0} → ${P.pop}`);
  check(g.messages.some(m => m.team === 0 && m.text.includes('zwrot: 25 ksiąg')), 'komunikat o zwrocie');
  // epoka w zamku przerwana przez zburzenie zamku też oddaje księgi
  const g2 = fresh(), P2 = g2.players[0];
  P2.techs.push('epoka1', 'epoka2'); g2.applyMods(0);
  const th = g2.buildings.find(x => x.team === 0 && x.kind === 'townhall')!;
  th.research = 'epoka3'; th.rt = 0; P2.rare.ksiegi = 0;
  th.hp = 0; steps(g2, 1 / 30);
  check(P2.rare.ksiegi === (TECHS.epoka3.cost.ksiegi ?? 0), `zamek: zwrot ${P2.rare.ksiegi} ksiąg`);
});

block('R12-3 unscribe: wypuszcza po jednym skrybie', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1'); g.applyMods(0);
  const b = at(g, 'biblioteka');
  g.command(0, { t: 'scribe', bld: b.id }); g.command(0, { t: 'scribe', bld: b.id });
  steps(g, 40);
  check(b.crew?.length === 2, `skrybów: ${b.crew?.length}`);
  const last = b.crew![1], pop0 = P.pop;
  g.command(0, { t: 'unscribe', bld: b.id });
  check(b.crew?.length === 1 && g.units.includes(last) && last.order.k === 'idle', `po jednym: ${b.crew?.length}, wyszedł ostatni`);
  check(P.pop === pop0, `ludność bez zmian: ${pop0} → ${P.pop}`);
  g.command(1, { t: 'unscribe', bld: b.id });
  check(b.crew?.length === 1, 'cudza drużyna nie wypuszcza');
  g.command(0, { t: 'unscribe', bld: b.id });
  check(!b.crew?.length, `pusta: ${b.crew?.length}`);
  g.command(0, { t: 'unscribe', bld: b.id });
  check(!b.crew?.length && g.units.filter(u => u.team === 0 && u.type === 'peasant').length >= 2, 'pusta Biblioteka: nic się nie dzieje');
  // zapis gry: komenda nie zmienia formatu, a zapis z jednym skrybą wczytuje się
  g.command(0, { t: 'scribe', bld: b.id }); steps(g, 40);
  const l = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  const lb = l.buildings.find(x => x.kind === 'biblioteka')!;
  l.command(0, { t: 'unscribe', bld: lb.id });
  check(!lb.crew?.length, 'po wczytaniu: unscribe działa');
});

block('R12-4 Długi łuk: +1 ataku łucznikom (i zasięg), kusznicy bez zmian', () => {
  const g = fresh(), P = g.players[0];
  const a0 = modAtk('archer', P.faction, P.mods), x0 = modAtk('crossbowman', P.faction, P.mods);
  P.techs.push('dlugi_luk'); g.applyMods(0);
  check(modAtk('archer', P.faction, P.mods) === a0 + 1, `łucznik: ${a0} → ${modAtk('archer', P.faction, P.mods)}`);
  check(modAtk('crossbowman', P.faction, P.mods) === x0, 'kusznik bez zmian');
  check((P.mods.uRange.archer ?? 0) === 1, `zasięg łucznika +${P.mods.uRange.archer}`);
  // komputer: wybory albo–albo zależne od drużyny, frakcji i armii (wcześniej zawsze Zaciąg i Pawęże)
  const h = new Game({ seed: 'drzewo-1', size: 128, type: 'kontynent' }, { mode: 'podboj', players: 1, bots: 1, beasts: false, events: false, nations: false });
  const pick = (team: number, grp: string) => (new SkirmishAI(team, 'sredni', 1) as unknown as { doctrine(g: Game, x: string): TechId }).doctrine(h, grp);
  h.players[0].faction = 'europa'; h.players[1].faction = 'europa';
  const luk = new Set([pick(0, 'w_luk'), pick(1, 'w_luk')]);
  check(luk.has('pawezy') && luk.has('dlugi_luk'), `w_luk różnie dla drużyn: ${[...luk]}`);
  for (const u of h.units.filter(u => u.team === 0 && u.type !== 'peasant')) u.hp = 0;
  h.step(1 / 30);
  const th = h.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  h.spawnUnits(0, th.x + 1, th.y + 5, [['archer', 6]]);
  check(pick(0, 'w_luk') === 'dlugi_luk', `łucznicy w armii: ${pick(0, 'w_luk')}`);
  h.spawnUnits(0, th.x + 1, th.y + 6, [['crossbowman', 12]]);
  check(pick(0, 'w_luk') === 'pawezy', `kusznicy w armii: ${pick(0, 'w_luk')}`);
  h.spawnUnits(0, th.x + 1, th.y + 7, [['swordsman', 10]]);
  check(pick(0, 'w_lud') === 'zaciag', `duża armia: ${pick(0, 'w_lud')}`);
  const k = new SkirmishAI(0, 'sredni', 1); k.keeper = true;
  check((k as unknown as { doctrine(g: Game, x: string): TechId }).doctrine(h, 'w_lud') === 'pospolite', 'namiestnik: Pospolite ruszenie');
});

// ---------------- 0.63: sól i żupy, trofea, badania zwieńczające ----------------

/** Droga pieszo (A*) kończy się najwyżej 2,5 kafelka od celu. */
const walk = (g: Game, a: [number, number], b: [number, number]) => {
  const p = findPath(g.world, a[0], a[1], b[0], b[1], 200000);
  // 0.68: do 3 pól (koniec trasy na skos przy placu żupy: 2,8)
  return p.length >= 2 ? Math.hypot(p[p.length - 2] - b[0], p[p.length - 1] - b[1]) <= 3 : Math.hypot(a[0] - b[0], a[1] - b[1]) <= 3;
};
const zupy = (g: Game) => g.places!.s.sites.filter(s => s.kind === 'zupa');
const nearOf = (g: Game, t: number) => zupy(g).find(s => s.home === t)!;
const match = (seed: string, size: number, n: number, extra: Record<string, unknown> = {}) =>
  new Game({ seed, size, type: (extra.type as 'kontynent') ?? 'kontynent' }, { mode: 'podboj', players: n, beasts: false, nations: false, events: false, ...extra }) as G;

block('T21 żupy: bliska na gracza, symetrycznie', () => {
  for (const size of [256, 384]) for (const n of [2, 4]) for (const seed of ['t21-a', 't21-b', 't21-z']) {
    const g = match(seed, size, n), tag = `${size}/${n}/${seed}`;
    const d: number[] = [];
    for (let t = 0; t < n; t++) {
      const mine = zupy(g).filter(s => s.home === t);
      check(mine.length === 1, `${tag}: drużyna ${t} ma 1 bliską żupę (${mine.length})`);
      const z = mine[0];
      if (!z) continue;
      const s: [number, number] = [g.spawns[t][0] + 3, g.spawns[t][1] + 3];
      d.push(Math.hypot(z.x - s[0], z.y - s[1]));
      check(g.spawns.every(o => Math.hypot(o[0] - z.x, o[1] - z.y) >= 18), `${tag}: żupa ${t} ≥18 od grodów`);
      check(walk(g, s, [z.x, z.y]), `${tag}: żupa ${t} osiągalna lądem`);
      check(!g.players[t].saltDole, `${tag}: bez dostaw awaryjnych`);
    }
    if (d.length > 1) check((Math.max(...d) - Math.min(...d)) / Math.max(...d) <= 0.15, `${tag}: odległości gród–żupa ${d.map(x => x.toFixed(1)).join(', ')}`);
  }
  // żupy nie ruszają losowania: ruiny, jaskinie i gaje te same co bez żup
  const proto = (match('t21-a', 256, 2).places!.constructor as { prototype: { addSaltWorks(g: Game): number } }).prototype;
  const orig = proto.addSaltWorks;
  const a = new Game({ seed: 't21-a', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: true, events: false });
  proto.addSaltWorks = () => 0;
  const b = new Game({ seed: 't21-a', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: true, events: false });
  proto.addSaltWorks = orig;
  const key = (g: Game) => g.places!.s.sites.filter(s => s.kind !== 'zupa').map(s => `${s.kind}@${s.x},${s.y}`).join(' ');
  check(key(a) === key(b) && key(a).length > 0, `miejsca bez zmian: ${key(a)} | ${key(b)}`);
  check(zupy(a).length === 3 && zupy(b).length === 0, `żupy: ${zupy(a).length} / ${zupy(b).length}`);
});

block('T22 żupy na Wyspach', () => {
  for (const n of [2, 3, 4]) for (const seed of ['z-1', 'z-3', 't21-c']) {
    const g = match(seed, 256, n, { type: 'wyspy' }), tag = `wyspy ${n}/${seed}`;
    for (let t = 0; t < n; t++) {
      const z = nearOf(g, t);
      check(!!z, `${tag}: drużyna ${t} ma bliską żupę`);
      if (z) check(walk(g, [g.spawns[t][0] + 3, g.spawns[t][1] + 3], [z.x, z.y]), `${tag}: żupa ${t} osiągalna lądem`);
      check(!g.players[t].saltDole, `${tag}: drużyna ${t} bez dostaw awaryjnych`);
    }
  }
});

block('T23 bogate żupy', () => {
  for (const [size, n, want] of [[256, 2, 1], [384, 2, 2], [512, 6, 4]] as [number, number, number][]) {
    const g = new Game({ seed: 't23-' + size, size, type: 'kontynent' }, { mode: 'podboj', players: n, beasts: true, nations: false, events: false });
    const rich = zupy(g).filter(s => s.rich);
    check(rich.length === want, `${size}/${n}: bogatych ${rich.length} (cel ${want})`);
    for (const z of rich) {
      check(!g.world.gen.inNawia(z.x, z.y), `${size}: bogata żupa poza Nawią`);
      check(g.spawns.every(o => Math.hypot(o[0] - z.x, o[1] - z.y) >= 30), `${size}: bogata ≥30 od grodów`);
      const wolves = g.units.filter(u => u.team === g.beastTeam && u.type === 'wolf' && Math.hypot(u.x - z.x - 0.5, u.y - z.y - 0.5) <= 3);
      check(wolves.length >= 2, `${size}: 2 wilki na straży (${wolves.length})`);
    }
  }
});

block('T24 zajmowanie żupy', () => {
  const g = match('t24', 128, 2), z = nearOf(g, 0), z1 = nearOf(g, 1), P = g.players[0];
  const cd0 = g.places!.cdMul(g, 0), wi0 = P.dev.deeds[2], ha0 = P.dev.deeds[1];
  // waga 3 i co najmniej dwie jednostki: trzej miecznicy (dwóch waży 2)
  const us = g.spawnUnits(0, z.x + 1, z.y + 1, [['swordsman', 3]]);
  steps(g, 89);
  check(z.owner === -1, `po 89 s jeszcze niczyja (${z.owner}, ${z.cap})`);
  steps(g, 2);
  check(z.owner === 0, `po 90 s nasza (${z.owner})`);
  check(P.dev.deeds[2] === wi0 && P.dev.deeds[1] >= ha0 + 3, `czyny: wiara ${wi0}→${P.dev.deeds[2]}, handel ${ha0}→${P.dev.deeds[1]}`);
  check(g.places!.cdMul(g, 0) === cd0, 'łaska patrona bez zmian');
  // żupa nie leczy: ranny przy żupie i ranny daleko od niej (poza zamkiem) goją się tak samo
  const far = g.spawnUnits(0, z.x + 12, z.y + 12, [['swordsman', 1]])[0];
  us[0].hp = 30; far.hp = 30;
  steps(g, 5);
  check(us[0].hp === far.hp, `żupa nie leczy (${us[0].hp} / ${far.hp})`);
  // wróg w promieniu 6 wstrzymuje zajmowanie
  const f = g.spawnUnits(0, z1.x + 1, z1.y + 1, [['swordsman', 3]]);
  const foe = g.spawnUnits(1, z1.x + 4, z1.y + 1, [['swordsman', 1]]);
  steps(g, 40);
  check((z1.cap ?? 0) === 0 && z1.owner === -1, `wróg obok: bez postępu (${z1.cap})`);
  for (const u of foe) u.hp = 0;
  steps(g, 1);
  // cudzą żupę przejmuje się 150 s, a z tarczą nieobecnych (właściciel tej bliskiej żupy) 600 s
  z1.owner = 1; z1.cap = 0; z1.capTeam = -1;
  g.wards.add(1);
  steps(g, 590);
  check(z1.owner === 1, `z tarczą po 590 s nadal cudza (cap ${z1.cap?.toFixed(3)})`);
  steps(g, 15);
  check(z1.owner === 0, `z tarczą po 605 s nasza (${z1.owner})`);
  g.wards.delete(1);
  z1.owner = 1; z1.cap = 0; z1.capTeam = -1;
  steps(g, 151);
  check(z1.owner === 0, `bez tarczy 150 s (${z1.owner}, ${z1.cap})`);
  void f;
});

block('T25 dochód soli', () => {
  const g = match('t25', 128, 2), P = g.players[0];
  const z = nearOf(g, 0);
  z.owner = 0;
  steps(g, 60);
  check(Math.abs(P.rare.sol - 1) <= 0.02, `bliska: po 60 s ${P.rare.sol.toFixed(3)}`);
  z.owner = -1; z.rich = true; P.rare.sol = 0; z.owner = 0;
  steps(g, 30);
  check(Math.abs(P.rare.sol - 1) <= 0.02, `bogata: po 30 s ${P.rare.sol.toFixed(3)}`);
  z.rich = undefined; P.rare.sol = 0;
  P.techs.push('szlak_solny'); g.applyMods(0);
  steps(g, 60);
  check(Math.abs(P.rare.sol - 1.25) <= 0.02, `Szlak solny: ${P.rare.sol.toFixed(3)}`);
  P.rare.sol = 0; g.techPace = { era: 1, time: 1, rare: 0.5 };
  steps(g, 60);
  check(Math.abs(P.rare.sol - 0.625) <= 0.02, `rare 0,5: ${P.rare.sol.toFixed(3)}`);
  P.rare.sol = 0; g.techPace = { era: 1, time: 1, rare: 0.5, salt: 0.6 };
  steps(g, 60);
  check(Math.abs(P.rare.sol - 0.75) <= 0.02, `salt 0,6 nadpisuje rare: ${P.rare.sol.toFixed(3)}`);
  check(Math.abs(g.places!.saltRate(g, 0) - 0.75) < 1e-9, `saltRate ${g.places!.saltRate(g, 0)}`);
});

block('T26 Królestwo wymaga 5 soli', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1', 'epoka2', 'narzedzia', 'pila', 'sieci', 'hodowla', 'blanki', 'feudalizm', 'pismo', 'kronika', 'piki', 'strzemiona', 'wedzarnie', 'stocznia', 'kuta_stal', 'cieciwy', 'narzedzia2', 'wozy', 'geometria'); g.applyMods(0);
  P.rare.ksiegi = 40; P.rare.sol = 4.9;
  at(g, 'wieza'); at(g, 'warsztat');
  for (let i = 0; i < 4; i++) at(g, 'house');
  addPeasants(g, 50 - P.pop);
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  check(!research(g, th, 'epoka3'), 'przy 4,9 soli odmowa');
  check(lastMsg(g).includes('Sól 4/5'), `komunikat: ${lastMsg(g)}`);
  P.rare.sol = 5;
  check(research(g, th, 'epoka3'), `przy 5 zgoda (${eraNeeds(g, 0, 3).filter(n => !n.ok).map(n => n.text).join('; ')})`);
  check(P.rare.sol === 0, `sól −5: ${P.rare.sol}`);
  g.command(0, { t: 'unresearch', bld: th.id });
  check(P.rare.sol === 5, `anulowanie zwraca 5: ${P.rare.sol}`);
});

block('T27 inne źródła soli', () => {
  // kurs kogi do faktorii kupców
  const g = new Game({ seed: 't27', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: false, events: false }) as G;
  const K = g.nations!.list.find(N => N.kind === 'kupcy')!;
  const P = g.players[0];
  const port = g.addBuilding('przystan', K.team, 20, 20, true), home = g.addBuilding('przystan', 0, 60, 60, true);
  const kog = g.createUnit('kog', 0, 21, 23);
  const run = (leg: 0 | 1) => {
    const o = { k: 'trade' as const, port: port.id, home: home.id, leg, dx: 0, dy: 0, trips: 1, earned: 0, rs: leg === 1 ? kogRs : undefined };
    const u = kog; const at = leg === 0 ? port : home;
    u.x = at.x + 1.5; u.y = at.y + 3.5;
    (g as unknown as { updateTrade(u: Unit, o: object, dt: number): void }).updateTrade(u, o, 1 / 30);
    return o;
  };
  let kogRs: number | undefined;
  kogRs = run(0).rs;
  check(kogRs === 1, `w faktorii: sól na pokładzie ${kogRs}`);
  P.rare.sol = 0; run(1);
  check(P.rare.sol === 1, `kurs: +1 sól (${P.rare.sol})`);
  P.techs.push('szlak_solny'); g.applyMods(0);
  kogRs = run(0).rs; P.rare.sol = 0; run(1);
  check(Math.abs(P.rare.sol - 1.25) < 1e-9, `kurs ze Szlakiem: ${P.rare.sol}`);
  // kupcy-sojusznik: worek soli co 3 minuty (i Mapy stepowe przy pierwszym darze)
  K.rep[1] = 60;
  const P1 = g.players[1]; P1.rare.sol = 0;
  steps(g, 181);
  check(P1.rare.sol >= 1 && P1.rare.sol < 2.01, `kupcy-sojusznik po 3 min: ${P1.rare.sol}`);
  check(!!P1.trophies?.includes('mapy'), `dar kupców: Mapy stepowe (${P1.trophies})`);
  // jaskinia: 2 worki soli i Smocza łuska
  const h = new Game({ seed: 't29-a', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: true, events: false }) as G;
  const cave = h.places!.s.sites.find(s => s.kind === 'jaskinia');
  check(!!cave, 'jest jaskinia');
  if (cave) {
    for (const id of cave.guards) { const u = h.unit(id); if (u) u.hp = 0; }
    steps(h, 1); cave.guards = [];
    const u = h.units.find(x => x.team === 0 && x.type === 'peasant')!;
    u.x = cave.x + 1.5; u.y = cave.y + 0.5; u.path = []; u.order = { k: 'idle' };
    h.players[0].rare.sol = 0;
    steps(h, 1.5);
    check(h.players[0].rare.sol === 2, `jaskinia: sól ${h.players[0].rare.sol}`);
    check(!!h.players[0].trophies?.includes('luska'), `jaskinia: Smocza łuska (${h.players[0].trophies})`);
  }
});

/** Bohater z drużyną 11 rycerzy (wyprawa pewna sukcesu). */
function party(g: Game, strong = true): [number, number[]] {
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  const [hero] = g.spawnUnits(0, th.x + 1, th.y + 5, [['hwarrior', 1]]);
  const knights = strong ? g.spawnUnits(0, th.x + 3, th.y + 6, [['knight', 11]]).map(u => u.id) : [];
  return [hero.id, knights];
}

block('T28 trofea z wypraw', () => {
  const g = fresh(), P = g.players[0];
  check(DESTS.length === 4, `celów wypraw: ${DESTS.length}`);
  const want: TrophyId[] = ['mapy', 'kamien', 'luska', 'kostur'];
  for (let d = 0; d < 4; d++) {
    const [h, ks] = party(g);
    g.command(0, { t: 'expedition', id: h, dest: d, ids: ks });
    steps(g, DESTS[d].time + 2);
    check(!!P.trophies?.includes(want[d]), `cel ${d} (${DESTS[d].name}): ${want[d]} (${P.trophies})`);
    for (const u of g.units) if (u.team === 0 && (u.type === 'knight' || u.type === 'hwarrior')) u.hp = 0;
    steps(g, 0.2);
  }
  const [h, ks] = party(g);
  g.command(0, { t: 'expedition', id: h, dest: 0, ids: ks });
  steps(g, DESTS[0].time + 2);
  check(P.trophies?.length === 4, `ponowna wyprawa nie dubluje: ${P.trophies}`);
  const f = fresh(), [hf] = party(f, false);
  f.command(0, { t: 'expedition', id: hf, dest: 2, ids: [] });
  steps(f, DESTS[2].time + 2);
  check(!f.players[0].trophies?.length, `porażka nic nie daje: ${f.players[0].trophies}`);
});

block('T29 trofea bez bohatera', () => {
  // ruiny: Kamień Olbrzymów
  const g = new Game({ seed: 't29-a', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: true, events: false }) as G;
  const site = g.places!.s.sites.find(s => s.kind === 'ruiny')!;
  for (const id of site.guards) { const u = g.unit(id); if (u) u.hp = 0; }
  steps(g, 1); site.guards = [];
  const pe = g.units.find(x => x.team === 0 && x.type === 'peasant')!;
  pe.x = site.x + 1.5; pe.y = site.y + 0.5; pe.path = []; pe.order = { k: 'idle' };
  steps(g, 1.5);
  check(!!g.players[0].trophies?.includes('kamien'), `ruiny: kamień (${g.players[0].trophies})`);
  // Eenhedver zgładzony przez drużynę 0: Smocza łuska
  const W = g.wilds!;
  const een = g.createUnit('eenhedver', g.beastTeam, 30, 30);
  W.s.een.id = een.id; W.s.een.hit = 0;
  een.hp = 0; een.by = 0;
  steps(g, 0.2);
  check(!!g.players[0].trophies?.includes('luska'), `Eenhedver: łuska (${g.players[0].trophies})`);
  // zburzona krypta: Kostur Welesa (drużyna 1)
  const cr = g.buildings.find(b => b.kind === 'krypta');
  check(!!cr, 'jest krypta');
  if (cr) {
    g.nawia!.hit(cr, 1);
    cr.hp = 0;
    steps(g, 0.2);
    check(!!g.players[1].trophies?.includes('kostur'), `krypta: kostur (${g.players[1].trophies})`);
  }
  // plemię pustyni w sojuszu: Mapy stepowe raz
  const A = g.nations!.list.find(N => N.kind === 'arabowie')!;
  A.rep[1] = 60; A.giftAt = 0;
  steps(g, 61);
  check(!!g.players[1].trophies?.includes('mapy'), `pustynia: mapy (${g.players[1].trophies})`);
  const n = g.messages.filter(m => m.team === 1 && m.text.startsWith('Trofeum: Mapy')).length;
  steps(g, 121);
  check(g.messages.filter(m => m.team === 1 && m.text.startsWith('Trofeum: Mapy')).length === n && n === 1, `mapy tylko raz (${n})`);
});

block('T30 Wyprawa uczonych', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1', 'epoka2', 'epoka3'); g.applyMods(0);
  at(g, 'biblioteka');
  P.rare.ksiegi = 20; P.rare.sol = 20;
  const gold0 = P.res.gold;
  g.command(0, { t: 'scholars', trophy: 'luska' });
  check(lastMsg(g).includes('Uniwersytetu') && P.rare.ksiegi === 20, `bez Uniwersytetu odmowa: ${lastMsg(g)}`);
  P.techs.push('uniwersytet'); g.applyMods(0);
  g.command(0, { t: 'scholars', trophy: 'luska' });
  check(P.res.gold === gold0 - 500 && P.rare.ksiegi === 12 && P.rare.sol === 12, `koszt 500/8/8: ${gold0 - P.res.gold}, ${P.rare.ksiegi}, ${P.rare.sol}`);
  g.command(0, { t: 'scholars', trophy: 'kamien' });
  check(lastMsg(g).includes('już w drodze') && P.rare.ksiegi === 12, `druga w trakcie odmowa: ${lastMsg(g)}`);
  check(g.places!.scholarsOf(0)?.trophy === 'luska', 'uczeni w drodze');
  steps(g, 598);
  check(!P.trophies?.includes('luska'), 'przed 600 s bez trofeum');
  steps(g, 3);
  check(!!P.trophies?.includes('luska'), `po 600 s: łuska (${P.trophies})`);
  const kb = P.rare.ksiegi;
  g.command(0, { t: 'scholars', trophy: 'luska' });
  check(lastMsg(g).includes('Masz już') && P.rare.ksiegi === kb, `trofeum posiadane: odmowa (${lastMsg(g)})`);
  const h = fresh(); h.techPace = { era: 3, time: 1, rare: 1 };
  const Q = h.players[0]; Q.techs.push('epoka1', 'epoka2', 'epoka3', 'uniwersytet'); h.applyMods(0); at(h, 'biblioteka');
  Q.rare.ksiegi = 8; Q.rare.sol = 8;
  h.command(0, { t: 'scholars', trophy: 'mapy' });
  steps(h, 1790);
  check(!Q.trophies?.includes('mapy'), 'techPace.era 3: po 1790 s jeszcze nie');
  steps(h, 12);
  check(!!Q.trophies?.includes('mapy'), 'techPace.era 3: po 1800 s');
});

block('T31 badanie zwieńczające', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1', 'epoka2', 'epoka3', 'epoka4', 'pancerz1', 'kolczuga', 'pancerz2', 'zbroja_got'); g.applyMods(0);
  P.rare.ksiegi = 50; P.rare.sol = 50;
  const fo = at(g, 'forge');
  check(!research(g, fo, 'zbroje_smocze'), 'bez trofeum odmowa');
  check(lastMsg(g).includes('Trofeum: Smocza łuska'), `komunikat: ${lastMsg(g)}`);
  check(techNeeds(g, 0, 'zbroje_smocze').some(n => n.k === 'trophy' && !n.ok), 'techNeeds: wiersz trofeum');
  g.giveTrophy(0, 'luska', 'test');
  const sw = g.spawnUnits(0, fo.x + 3, fo.y + 3, [['swordsman', 1]])[0], ar0 = g.armorOf(sw);
  check(research(g, fo, 'zbroje_smocze'), `z trofeum rusza (${lastMsg(g)})`);
  steps(g, TECHS.zbroje_smocze.time / (P.mods.work * P.mods.research) + 2);
  check(P.techs.includes('zbroje_smocze'), 'zbadane');
  check(g.armorOf(sw) === ar0 + 1, `pancerz ${ar0} → ${g.armorOf(sw)}`);
  check(!!P.trophies?.includes('luska'), 'trofeum zostaje');
});

block('T32 pola Mods 0.63', () => {
  // Bastei: forty strzelają o kafelek dalej (bez mgły: fort widzi tylko na 8 kafelków)
  const g = new Game({ seed: 'drzewo-1', size: 128, type: 'kontynent' }, { mode: 'obrona', players: 1, fog: false, beasts: false, events: false, nations: false }) as G;
  const P = g.players[0]; P.res = { ...RICH };
  P.techs.push('epoka1', 'epoka2', 'epoka3'); g.applyMods(0);
  const fo = at(g, 'forteca'), cx = fo.x + fo.size / 2, cy = fo.y + fo.size / 2;
  const R0 = BUILDINGS.forteca.fort!.range + fo.size / 2;
  let foe: Unit | null = null;
  for (let a = 0; a < 64 && !foe; a++) {
    const x = Math.floor(cx + Math.cos(a / 10) * (R0 + 0.6)), y = Math.floor(cy + Math.sin(a / 10) * (R0 + 0.6));
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    if (d > R0 + 0.05 && d < R0 + 0.95 && g.world.walkCost(x, y) > 0 && !g.world.blockAt(x, y)) { foe = g.createUnit('swordsman', 1, x, y); foe.stance = 2; }
  }
  check(!!foe, 'wróg tuż za zasięgiem fortu');
  if (foe) {
    const hp0 = foe.hp;
    steps(g, 4);
    check(foe.hp === hp0, `bez Bastei fort nie sięga (${hp0} → ${foe.hp})`);
    P.techs.push('bastei'); g.applyMods(0);
    steps(g, 6);
    check(foe.hp < hp0, `z Bastei sięga (${hp0} → ${foe.hp})`);
    foe.hp = 0; steps(g, 0.1);
  }
  // Kasztelanie: załoga fortu +4, Biblioteka bez zmian
  const lib = at(g, 'biblioteka');
  const c0 = g.crewCap(fo), l0 = g.crewCap(lib);
  P.techs.push('kasztelanie'); g.applyMods(0);
  check(g.crewCap(fo) === c0 + 4 && g.crewCap(lib) === l0, `załoga ${c0}→${g.crewCap(fo)}, Biblioteka ${l0}→${g.crewCap(lib)}`);
  // Mury Olbrzymów: 3 pkt/s
  const wall = at(g, 'wall');
  wall.maxHp = 1000; wall.hp = 500;
  P.techs.push('mury_olbrz'); g.applyMods(0);
  steps(g, 10);
  check(Math.abs(wall.hp - 530) <= 3, `mur po 10 s: ${wall.hp}`);
  // Szkoła weteranów: nowi miecznicy z 1. stopniem
  P.techs.push('weterani'); g.applyMods(0);
  const bar = at(g, 'barracks');
  g.command(0, { t: 'train', bld: bar.id, unit: 'swordsman' });
  const before = new Set(g.units.map(u => u.id));
  steps(g, UNITS.swordsman.time / (P.mods.work * P.mods.drill) + 1);
  const nu = g.units.find(u => !before.has(u.id) && u.type === 'swordsman');
  check(nu?.rank === 1, `nowy miecznik: stopień ${nu?.rank}`);
  // Podymne i Młyn: złoto od domów i żywność od farm
  const h = fresh(), Q = h.players[0];
  Q.techs.push('epoka1', 'epoka2'); h.applyMods(0);
  for (let i = 0; i < 6; i++) at(h, 'house');
  for (let i = 0; i < 2; i++) at(h, 'farm');
  const gold = () => Q.res.gold, food = () => Q.res.food;
  let g0 = gold(), f0 = food(); steps(h, 60); const dg0 = gold() - g0, df0 = food() - f0;
  Q.techs.push('podatki', 'mlyn'); h.applyMods(0);
  g0 = gold(); f0 = food(); steps(h, 60); const dg1 = gold() - g0, df1 = food() - f0;
  check(Math.abs(dg1 - dg0 - 7.2) < 0.05, `Podymne: +${(dg1 - dg0).toFixed(2)} złota/min (6 domów)`);
  check(Math.abs(df1 - df0 - 6) < 0.05, `Młyn: +${(df1 - df0).toFixed(2)} żywności/min (2 farmy)`);
  // Psy pasterskie: 9 zwierząt w zagrodzie
  const pen = at(h, 'pen');
  for (let i = 0; i < 8; i++) { const a = h.createUnit('pig', 0, pen.x + 1, pen.y + 1); a.home = pen.id; }
  h.command(0, { t: 'train', bld: pen.id, unit: 'pig' });
  steps(h, UNITS.pig.time + 2);
  check(pen.stalled && pen.queue.length === 1, `bez psów: zagroda pełna przy 8 (stalled ${pen.stalled})`);
  Q.techs.push('pasterze'); h.applyMods(0);
  steps(h, UNITS.pig.time / Q.mods.work + 2);
  check(h.units.filter(u => u.home === pen.id).length === 9, `z psami: ${h.units.filter(u => u.home === pen.id).length} zwierząt`);
  // Prawo górnicze: złoża wyczerpują się o 25% wolniej
  Q.techs.push('prawo_gornicze'); h.applyMods(0);
  const pe = h.units.find(u => u.team === 0 && u.type === 'peasant')!;
  let tree: [number, number] | null = null;
  for (let r = 2; r < 20 && !tree; r++) for (let dy = -r; dy <= r && !tree; dy++) for (let dx = -r; dx <= r && !tree; dx++) {
    const x = Math.floor(pe.x) + dx, y = Math.floor(pe.y) + dy;
    if (h.world.inBounds(x, y) && h.resourceLeft(x, y) > 0 && OBJECT_RES[h.world.obj(x, y)]?.res === 'wood') tree = [x, y];
  }
  if (tree) {
    const full = h.resourceLeft(tree[0], tree[1]);
    h.command(0, { t: 'gather', ids: [pe.id], x: tree[0], y: tree[1] });
    for (let i = 0; i < 30 * 120 && pe.carryN < 4; i++) h.step(1 / 30);
    check(pe.carryN === 4 && Math.abs(h.resourceLeft(tree[0], tree[1]) - (full - 3)) < 1e-9, `drzewo po 4 zbiorach: ${full} → ${h.resourceLeft(tree[0], tree[1])}`);
  } else check(false, 'brak drzewa');
  // Sejm: +2 punkty ścieżek raz; Wielka kartografia: mapa odkryta
  const th = h.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  const pts0 = Q.dev.pts;
  th.research = 'sejm'; th.rt = TECHS.sejm.time - 0.01;
  steps(h, 0.2);
  check(Q.techs.includes('sejm') && Q.dev.pts === pts0 + 2, `Sejm: punkty ${pts0} → ${Q.dev.pts}`);
  h.applyMods(0);
  check(Q.dev.pts === pts0 + 2, 'ponowne applyMods nie dodaje punktów');
  const lb = at(h, 'biblioteka');
  lb.research = 'kartografia2'; lb.rt = TECHS.kartografia2.time - 0.01;
  steps(h, 0.2);
  const ex = h.visionFor(0)!.explored;
  check(Q.techs.includes('kartografia2') && ex.every(v => v === 1), `Wielka kartografia: odkryte ${ex.filter(v => v).length}/${ex.length}`);
  const sv = loadGame(JSON.parse(JSON.stringify(h.toSave())));
  check(sv.visionFor(0)!.explored.every(v => v === 1), 'po wczytaniu mapa dalej odkryta');
});

block('T33 Katedra', () => {
  check(scribeWeight('kaplan', ['katedra']) === 2 && scribeWeight('mnich', ['katedra']) === 2 && scribeWeight('kaplan', []) === 1.5, 'kapłan i mnich piszą za dwóch');
});

block('T34 trebusz', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1', 'epoka2', 'epoka3'); g.applyMods(0);
  const ws = at(g, 'warsztat');
  g.command(0, { t: 'train', bld: ws.id, unit: 'trebusz' });
  check(!ws.queue.length && lastMsg(g).includes('Przeciwwaga'), `bez Przeciwwagi odmowa (${lastMsg(g)})`);
  P.techs.push('przeciwwaga'); g.applyMods(0);
  g.command(0, { t: 'train', bld: ws.id, unit: 'trebusz' });
  check(ws.queue[0] === 'trebusz', 'z Przeciwwagą szkolenie rusza');
  g.command(0, { t: 'cancel', bld: ws.id });
  // cel: wrogi dom 12,5 kafelka od trebusza
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  let house: Building | null = null, tb: Unit | null = null;
  for (let r = 16; r < 40 && !tb; r++) for (let a = 0; a < 24 && !tb; a++) {
    const hx = Math.round(th.x + Math.cos(a / 4) * r), hy = Math.round(th.y + Math.sin(a / 4) * r);
    if (!g.canPlace('house', hx, hy, 1)) continue;
    for (let k = 0; k < 16 && !tb; k++) {
      const x = Math.floor(hx + 1 + Math.cos(k / 2.5) * 13.5), y = Math.floor(hy + 1 + Math.sin(k / 2.5) * 13.5);
      const d = Math.hypot(Math.max(hx - x - 0.5, 0, x + 0.5 - hx - 2), Math.max(hy - y - 0.5, 0, y + 0.5 - hy - 2));
      if (d > 12.3 && d < 12.9 && g.world.inBounds(x, y) && g.world.walkCost(x, y) > 0 && !g.world.blockAt(x, y)) {
        house = g.addBuilding('house', 1, hx, hy, true);
        tb = g.createUnit('trebusz', 0, x, y);
      }
    }
  }
  check(!!tb && !!house, 'trebusz i cel ustawione');
  if (!tb || !house) return;
  const foe = g.createUnit('swordsman', 1, Math.floor(house.x + 2), Math.floor(house.y + 2)); foe.stance = 2;
  const near = g.createUnit('swordsman', 1, Math.floor(tb.x + 3), Math.floor(tb.y)); near.stance = 2;
  const x0 = tb.x, y0 = tb.y, hp0 = house.hp, f0 = foe.hp;
  P.techs.push('ogien_grecki'); g.applyMods(0);
  g.command(0, { t: 'attack', ids: [tb.id], bld: house.id });
  let toUnit = false;
  for (let i = 0; i < 30 * 12; i++) { g.step(1 / 30); if (g.projectiles.some(p => p.from === tb!.id && p.unit !== undefined)) toUnit = true; if (house.hp < hp0) break; }
  check(house.hp < hp0, `trebusz trafia dom z 12,5 kafelka (${hp0} → ${house.hp})`);
  check(Math.hypot(tb.x - x0, tb.y - y0) < 0.3, `strzela z miejsca (przesunięcie ${Math.hypot(tb.x - x0, tb.y - y0).toFixed(2)})`);
  check((house.fire ?? 0) > 0, `Ogień grecki: dom płonie (${house.fire})`);
  check(foe.hp === f0, `odłamki nie ranią ludzi (${f0} → ${foe.hp})`);
  check(!toUnit, 'nie strzela do wojska obok');
  // bez rozkazu: wróg 3 kafelki obok, trebusz go nie ostrzeliwuje
  g.command(0, { t: 'stop', ids: [tb.id] });
  let shotUnit = false;
  for (let i = 0; i < 30 * 8; i++) { g.step(1 / 30); if (g.projectiles.some(p => p.from === tb!.id && p.unit !== undefined)) shotUnit = true; }
  check(!shotUnit && near.hp > 0, 'wróg obok: trebusz nie strzela do ludzi');
  const sp0 = g.speedOf(tb);
  P.techs.push('lawety'); g.applyMods(0);
  check(Math.abs(g.speedOf(tb) / sp0 - 1.2) < 1e-9, `Lawety: ×${(g.speedOf(tb) / sp0).toFixed(3)}`);
});

block('T35 Uniwersytet: model i wytrzymałość', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1', 'epoka2', 'epoka3', 'pismo', 'geometria'); g.applyMods(0);
  const lib = at(g, 'biblioteka'), base = bldMaxHp('biblioteka', P.faction);
  check(lib.maxHp === base && !lib.lv, `Biblioteka ${lib.maxHp}`);
  lib.research = 'uniwersytet'; lib.rt = TECHS.uniwersytet.time - 0.01;
  steps(g, 0.2);
  check(lib.lv === 1 && lib.maxHp === 2 * base && lib.hp === 2 * base, `Uniwersytet: lv ${lib.lv}, ${lib.hp}/${lib.maxHp}`);
  const sv = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  const l2 = sv.buildings.find(b => b.kind === 'biblioteka')!;
  check(l2.lv === 1 && l2.maxHp === 2 * base, `po wczytaniu: lv ${l2.lv}, ${l2.maxHp}`);
  lib.hp = 0; steps(g, 0.1);
  const [x, y] = spot(g, 'biblioteka');
  const nb = g.addBuilding('biblioteka', 0, x, y, false);
  check(nb.lv === 1 && nb.maxHp === 2 * base, `odbudowa: od razu ${nb.maxHp}`);
  // stary zapis z Uniwersytetem bez poziomu Biblioteki
  const old = JSON.parse(JSON.stringify(sv.toSave()));
  for (const b of old.buildings) if (b.kind === 'biblioteka') { delete b.lv; b.maxHp = base; b.hp = base / 2; }
  const g3 = loadGame(old), l3 = g3.buildings.find(b => b.kind === 'biblioteka')!;
  check(l3.lv === 1 && l3.maxHp === 2 * base && l3.hp === base, `migracja: ${l3.hp}/${l3.maxHp}`);
});

block('T36 zapis 0.63 i migracja', () => {
  const g = match('t36', 128, 2), P = g.players[0];
  P.techs.push('epoka1', 'epoka2', 'epoka3', 'uniwersytet'); g.applyMods(0);
  at(g, 'biblioteka');
  P.rare.sol = 12.5 + 8; P.rare.ksiegi = 8; P.res.gold += 500; P.trophies = ['kamien'];
  g.command(0, { t: 'scholars', trophy: 'luska' });
  check(!!g.places!.scholarsOf(0), 'uczeni w drodze');
  const z1 = nearOf(g, 1); z1.owner = 1;
  steps(g, 5);
  const save = JSON.parse(JSON.stringify(g.toSave()));
  const h = loadGame(save), Q = h.players[0];
  check(Math.abs(Q.rare.sol - P.rare.sol) < 1e-9 && JSON.stringify(Q.trophies) === JSON.stringify(P.trophies), `sól ${Q.rare.sol}, trofea ${Q.trophies}`);
  check(nearOf(h, 1).owner === 1 && h.places!.scholarsOf(0)?.trophy === 'luska', 'żupa rodu 1 i uczeni po wczytaniu');
  check(h.saltAdded === 0 && zupy(h).length === zupy(g).length, `bez ponownego dodawania żup (${h.saltAdded})`);
  steps(g, 30); steps(h, 30);
  check(Math.abs(g.players[1].rare.sol - h.players[1].rare.sol) < 1e-9 && g.time === h.time, `dalej tak samo: ${g.players[1].rare.sol} / ${h.players[1].rare.sol}`);
  // zapis 0.62: bez żup, bez trofeów i soli
  const old = JSON.parse(JSON.stringify(save));
  old.places.sites = old.places.sites.filter((s: { kind: string }) => s.kind !== 'zupa');
  delete old.places.scholars;
  for (const p of old.players) { delete p.trophies; if (p.rare) p.rare.sol = 0; }
  const m = loadGame(old);
  check(zupy(m).filter(s => s.home !== undefined).length === 2 && m.saltAdded >= 2, `migracja: żupy dodane (${m.saltAdded})`);
  check(JSON.stringify(m.players[0].trophies) === '[]', `stary zapis: trofea ${JSON.stringify(m.players[0].trophies)}`);
  const m2 = loadGame(JSON.parse(JSON.stringify(old)));
  check(JSON.stringify(zupy(m).map(s => [s.x, s.y])) === JSON.stringify(zupy(m2).map(s => [s.x, s.y])), 'migracja deterministyczna');
  // powtórka (wersja 3): ta sama gra z rozkazów
  const r = match('t36-r', 128, 2);
  r.external(0, { t: 'scholars', trophy: 'mapy' });
  const pe = r.units.find(u => u.team === 0 && u.type === 'peasant')!;
  r.external(0, { t: 'move', ids: [pe.id], x: pe.x + 4, y: pe.y });
  steps(r, 20);
  const rp = JSON.parse(JSON.stringify(r.toReplay()));
  check(rp.v === 6, `REPLAY_VERSION ${rp.v}`);  // 0.64: 4 (chłopi bez drogi do złoża); 0.68: 5 (komputer omija miejsca śmierci chłopów); 0.69.1: 6 (zagrody)
  const q = replayGame(rp);
  let i = 0;
  while (q.steps < r.steps) { while (i < rp.cmds.length && rp.cmds[i][0] === q.steps) { q.command(rp.cmds[i][1], rp.cmds[i][2]); i++; } q.step(1 / 30); }
  const qp = q.unit(pe.id)!, rpu = r.unit(pe.id)!;
  check(Math.abs(qp.x - rpu.x) < 1e-9 && Math.abs(qp.y - rpu.y) < 1e-9 && q.players[0].rare.sol === r.players[0].rare.sol, `powtórka zgodna (${qp.x.toFixed(2)}/${rpu.x.toFixed(2)})`);
});

block('T37 komputer zajmuje bliską żupę', () => {
  const g = new Game({ seed: 't37', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 1, bots: 1, difficulty: 'sredni', beasts: false, events: false });
  const ai0 = new SkirmishAI(0, 'sredni', g.world.gen.seedNum >>> 0);
  g.players[0].bot = 'sredni'; ai0.delay(g.peaceUntil); g.bots.unshift(ai0);
  steps(g, 16 * 60);
  for (const t of [0, 1]) { const z = nearOf(g, t); check(z?.owner === t, `drużyna ${t}: bliska żupa ${z?.owner} (sól ${g.players[t].rare.sol.toFixed(1)})`); }
});

block('T38 namiestnik i żupa', () => {
  const g = match('t38', 256, 2);
  g.setKeeper(0, true, false);
  steps(g, 10 * 60);
  const z = nearOf(g, 0);
  check(z.owner === 0, `namiestnik zajął niczyją bliską żupę (${z.owner})`);
  z.owner = 1; z.cap = 0; z.capTeam = -1;
  steps(g, 10 * 60);
  check(z.owner === 1, `cudzej nie odbija przez 10 min (${z.owner}, ${z.capTeam})`);
});

block('T41 żupy 0.63: plac bez budynków, karczowanie, odległość na mapie 128, tempo w widoku', () => {
  const g = match('t24', 128, 2), z = nearOf(g, 0);
  // na placu żupy (3×3) nie wolno nic postawić; tuż obok tak (o ile teren pozwala)
  check(!g.canPlace('house', z.x, z.y, 0) && !g.canPlace('wall', z.x + 1, z.y - 1, 0) && !g.canPlace('barracks', z.x - 3, z.y - 3, 0), 'na placu żupy nie da się budować');
  const ring: [number, number][] = [];
  for (let d = 2; d <= 6; d++) for (const [x, y] of [[z.x + d, z.y], [z.x - d - 1, z.y], [z.x, z.y + d], [z.x, z.y - d - 1]] as [number, number][]) ring.push([x, y]);
  check(ring.some(([x, y]) => g.canPlace('house', x, y, 0)), 'obok placu żupy da się budować');
  // inne miejsca też mają wolny plac
  for (const s of g.places!.s.sites) check(!g.canPlace('wall', s.x, s.y, 0), `${s.kind}: mur na miejscu zablokowany`);
  // stary zapis: budynek stoi na żupie, a żupę wciąż da się zająć jednostkami przy nim
  g.addBuilding('barracks', 0, z.x - 1, z.y - 1, true);
  const us = g.spawnUnits(0, z.x + 2, z.y, [['swordsman', 3]]);
  steps(g, 95);
  check(z.owner === 0, `żupa pod budynkiem zajęta (${z.owner}, ${z.cap?.toFixed(2)}; ${us.map(u => Math.hypot(u.x - z.x - 0.5, u.y - z.y - 0.5).toFixed(1)).join(', ')})`);
  // plac pod modelem bez drzew (na wszystkich ziarnach testowych tej grupy)
  let left = 0, all = 0;
  for (const seed of ['t21-a', 't21-b', 'z-1', 't24']) for (const type of ['kontynent', 'wyspy']) {
    const h = match(seed, 256, 2, { type });
    for (const s of zupy(h)) for (const [dx, dy] of saltPlot(!!s.rich)) { all++; if (OBJECT_RES[h.world.obj(s.x + dx, s.y + dy)] && h.world.obj(s.x + dx, s.y + dy) !== O.GOLD) left++; }
  }
  check(left <= all * 0.03, `drzewa i kamienie na placach żup: ${left} z ${all}`);
  // mapa 128 (kontynent, 2–4 graczy): bliska żupa co najmniej 12 kafelków od każdego zamku
  for (const n of [2, 3, 4]) for (const seed of ['t62-a', 't62-b', 't24', 'z-3', 'drzewo-1']) {
    const h = new Game({ seed, size: 128, type: 'kontynent' }, { mode: 'podboj', players: 1, bots: n - 1, beasts: true, nations: true, events: false });
    for (const s of zupy(h).filter(s => s.home !== undefined)) {
      const d = Math.min(...h.buildings.filter(b => b.kind === 'townhall').map(b => Math.hypot(b.x + 1.5 - s.x - 0.5, b.y + 1.5 - s.y - 0.5)));
      check(d >= 12, `128/${n}/${seed}: żupa ${s.home} ${d.toFixed(1)} od zamku`);
    }
  }
  // tempo w widoku miejsc (klient sieciowy nie zgaduje z rozmiaru mapy)
  const k = new Game({ seed: 't41', size: 128, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: false, nations: false, events: false, techPace: { era: 3, time: 1.5, rare: 0.22 } });
  const v = placesView(k, 0)!;
  check(v.tp?.era === 3 && Math.abs((v.tp?.salt ?? 0) - 0.22) < 1e-9, `tempo w widoku: ${JSON.stringify(v.tp)}`);
});

block('0.68: ikony badań — każde badanie i doktryna w drzewie ma własną, a rysunek istnieje', () => {
  // słownik ikon interfejsu (main.ts) czytamy z kodu: main.ts nie da się wczytać poza przeglądarką
  const src = readFileSync(new URL('../src/client/main.ts', import.meta.url), 'utf8');
  const s0 = src.indexOf('const SVG: Record<string, string> = {'), s1 = src.indexOf('\n  };\n', s0);
  const names = new Set([...src.slice(s0, s1).matchAll(/^\s+([a-z_0-9]+): '/gm)].map(m => m[1]));
  check(names.size > 100, `słownik ikon w main.ts: ${names.size}`);
  for (const k of Object.keys(SVG_BADAN)) check(!names.has(k), `nowa ikona ${k} nie nadpisuje istniejącej`);
  const tree = TECH_LIST.filter(t => !TECHS[t].era);
  const icon = (t: TechId) => DOC_ICON[t] ?? TECH_ICON[t];
  const seen = new Map<string, TechId>();
  for (const t of tree) {
    const n = icon(t);
    check(!!n, `${t}: ma ikonę`);
    if (!n) continue;
    check(names.has(n) || n in SVG_BADAN, `${t}: rysunek ${n} istnieje`);
    const o = seen.get(n);
    check(!o, `${t}: ikona ${n} nie powtarza się${o ? ` (już ma ją ${o})` : ''}`);
    seen.set(n, t);
  }
  // ten sam rysunek pod dwiema nazwami też jest powtórzeniem (np. piorun i grom)
  const body = (n: string) => SVG_BADAN[n] ?? /^\s+[a-z_0-9]+: '(.*)',$/m.exec(src.slice(src.indexOf(`    ${n}: '`, s0)))?.[1];
  const byBody = new Map<string, string>();
  for (const n of seen.keys()) { const b = body(n) ?? n, o = byBody.get(b); check(!o, `rysunek ${n} różny od ${o ?? '—'}`); byBody.set(b, n); }
});

void BUILDINGS;
console.log(failures ? `\nBŁĘDÓW: ${failures}` : '\nWszystkie testy drzewa przeszły.');
process.exit(failures ? 1 : 0);
