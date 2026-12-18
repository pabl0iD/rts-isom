// 0.67: latopis z kroniki — wybór zdarzeń, zdania, pieśń gęślarza, rodzaj gramatyczny imion.
// Uruchom: npm run test:latopis (także w npm test)
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { ChronEntry } from '../src/sim/chronicle';
import { Game, SaveData, loadGame } from '../src/sim/game';
import { ilu, latopis, latopisZdanie, miejsceKonca, piesn, rodzaj, wycinekRyciny } from '../src/sim/latopis';
import { migrateSave } from '../src/sim/migrate';

let failures = 0;
const check = (ok: boolean, msg: string) => { if (!ok) { failures++; console.log('  BŁĄD:', msg); } else console.log('  ok:', msg); };
const clean = (s: string) => !/undefined|NaN|null|\{|\}|\s\s|\s[,.;]/.test(s);

console.log('1. Rodzaj imion');
const R: [string, string][] = [['Gracz 1', 'm'], ['Hrabina Wanda', 'f'], ['Baron Bolko', 'm'], ['Księżna Świętosława', 'f'], ['Wojewoda Dobek', 'm'], ['Ania', 'f'],
  ['Kuba', 'm'], ['Najeźdźcy', 'mo'], ['Nieumarli z Nawii', 'mo'], ['Bestie', 'nm'], ['Opactwo na Łysej Górze', 'n'], ['Ród Orła', 'm'], ['Horda', 'f'], ['Wiślanie', 'mo'], ['Banu Rih', 'mo'], ['Pieczyngowie', 'mo']];
for (const [n, r] of R) check(rodzaj(n) === r, `${n}: ${rodzaj(n)} (oczekiwano ${r})`);

console.log('2. Pełna kronika (sztuczna): zdania, wybór, pieśń');
const names = ['Ania', 'Hrabina Wanda', 'Baron Bolko', 'Bestie'];
let id = 1;
const E = (e: Omit<ChronEntry, 'id'>): ChronEntry => ({ id: id++, ...e });
const all: ChronEntry[] = [
  E({ t: 0, k: 'start', w: 1, s: 'kontynent', n: [192, 3, 1] }),
  E({ t: 300, k: 'epoch', w: 1, tm: [0], n: [1] }),
  E({ t: 420, k: 'vet', w: 1, tm: [0], s: 'archer', nm: 'Wit Sokole Oko', pk: 'c', pv: 0, x: 40, y: 40 }),
  E({ t: 610, k: 'battle', w: 2, tm: [0, 2], n: [6, 19, 80], pk: 'd', pv: 2, x: 120, y: 60 }),
  E({ t: 900, k: 'epoch', w: 1, tm: [0], n: [2] }),
  E({ t: 1000, k: 'build', w: 2, tm: [0], s: 'forteca', pk: 'c', pv: 0, x: 44, y: 44 }),
  E({ t: 1200, k: 'hero', w: 2, tm: [0, 1], s: 'hwarrior', n: [6, 31], nm: 'Racibor', pk: 'c', pv: 1, x: 150, y: 150 }),
  E({ t: 1250, k: 'battle', w: 3, tm: [1, 0], n: [14, 30, 240], pk: 'c', pv: 1, x: 150, y: 152 }),
  E({ t: 1400, k: 'boss', w: 2, tm: [0], s: 'troll', pk: 'd', pv: 8, x: 96, y: 96 }),
  E({ t: 1600, k: 'fallen', w: 2, tm: [0, 3], s: 'swordsman', n: [22], nm: 'Bolko Twardy', pk: 'd', pv: 5, x: 20, y: 160 }),
  E({ t: 1800, k: 'fall', w: 3, tm: [2, 0], s: 'townhall', pk: 'c', pv: 2, x: 160, y: 40 }),
  E({ t: 1810, k: 'defeat', w: 3, tm: [2], s: 'koniec – brak wojska i budynków' }),
  E({ t: 2000, k: 'king', w: 3, tm: [1, 0], pk: 'c', pv: 1, x: 150, y: 150 }),
  E({ t: 2001, k: 'defeat', w: 3, tm: [1], s: 'król poległ – koniec panowania' }),
  E({ t: 2002, k: 'win', w: 3, tm: [0] }),
  E({ t: 700, k: 'news', w: 1, s: 'Kupcy przybyli' }),
  E({ t: 800, k: 'trade', w: 1, tm: [0], pl: 'Gildia', x: 1, y: 1 }),
  E({ t: 1500, k: 'unity', w: 3, tm: [0], n: [1] }),
];
for (const e of all) {
  const s = latopisZdanie(e, names);
  if (e.k === 'news') { check(s === '', 'zwykła wieść: bez zdania'); continue; }
  console.log('   ', e.k.padEnd(7), s);
  check(s.length > 10 && clean(s) && /[.!]$/.test(s), `${e.k}: zdanie czyste i zakończone`);
}
const L = latopis(all, { names, me: 0, seed: 'gniezno-966', mode: 'podboj', outcome: 'win', winners: [0] });
console.log('   tytuł:', L.heading);
for (const e of L.events) console.log(`    Dzień ${e.day} · ${e.gdzie || '—'} · ${e.txt}`);
console.log('   pieśń:\n     ' + L.song.join('\n     '));
console.log('   godni:', L.worthy.join(', '));
check(L.heading === 'Wojna, którą wygrała Ania', 'tytuł zgodny z rodzajem (wygrała Ania)');
check(L.events.length >= 6 && L.events.length <= 9, `zdarzeń 6–9 (${L.events.length})`);
check(L.events.every((e, i) => !i || L.events[i - 1].t <= e.t), 'zdarzenia po kolei');
check(L.events[L.events.length - 1].k === 'win', 'ostatnie: zwycięstwo');
check(L.events.filter(e => e.k === 'battle').length <= 3, 'najwyżej 3 bitwy');
check(L.song.length >= 4 && L.song.length <= 8 && L.song.length % 2 === 0, `pieśń 4–8 wersów (${L.song.length})`);
check(L.song.every((l, i) => clean(l) && (i % 2 || /^[A-ZŁŚŻŹĆŃÓĘĄ0-9]/.test(l))), 'wersy czyste, dwuwiersze od wielkiej litery');
check(L.song.every(l => !/\d/.test(l)), 'pieśń bez cyfr (liczby słowami)');
check(ilu(7) === 'Kilku wojów' && ilu(77) === 'Kilkudziesięciu wojów' && ilu(1500) === 'Wojów bez liku', 'liczebnik w pieśni');
check(L.worthy[0] === 'Racibor †' || L.worthy.includes('Racibor †'), 'Racibor wśród godnych pamięci, z krzyżem');
check(L.worthy.includes('Wit Sokole Oko'), 'żyjący weteran bez krzyża');
const L2 = latopis(all, { names, me: 0, seed: 'gniezno-966', mode: 'podboj', outcome: 'win', winners: [0] });
check(JSON.stringify(L) === JSON.stringify(L2), 'ten sam wynik dla tej samej partii');
const songs = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(s => piesn(all, { names, me: 0, seed: s, mode: 'podboj', outcome: 'win', winners: [0] }).join('|')));
check(songs.size >= 3, `różne ziarna, różne pieśni (${songs.size} z 8)`);
const P = latopis(all, { names, me: 2, seed: 'x', mode: 'podboj', outcome: 'lose', winners: [0] });
console.log('   porażka (Baron Bolko):', P.heading, '\n     ' + P.song.join('\n     '));
check(P.heading === 'Wojna, którą wygrała Ania' && P.events.some(e => e.k === 'fall'), 'porażka: tytuł zwycięzcy, upadek własnego grodu w latopisie');
const N = latopis(all, { names, me: 0, seed: 'x', mode: 'najazd', outcome: 'win' });
check(N.heading.includes('Horda') && N.song.some(l => l.includes('Horda')), 'Najazd: własny tytuł i zakończenie pieśni');
const W = latopis(all, { names, me: 0, seed: 'x', mode: 'wojna', outcome: null, evening: { no: 2, from: 1000, to: 1700 } });
console.log('   wieczór 2:', W.heading, W.events.map(e => e.k).join(','), '\n     ' + W.song.join('\n     '));
check(W.heading === 'Wieczór 2' && W.events.every(e => e.t >= 999 && e.t <= 1701), 'latopis wieczoru: tylko zdarzenia z wieczoru');
const empty = latopis([], { names, me: 0, seed: 'x', mode: 'podboj', outcome: 'lose' });
check(empty.events.length === 0 && empty.song.length >= 4, 'pusta kronika: pieśń jest, zdarzeń brak');

console.log('3. Kronika z prawdziwej gry (zapis 0.65.0, podbój 12 min) i krótka gra z bitwą');
const d = migrateSave(JSON.parse(gunzipSync(readFileSync('test/stare/0.65.0-podboj.zapis.json.gz')).toString('utf8')) as SaveData);
const g: Game = loadGame(d);
for (let i = 0; i < 30 * 120; i++) g.step(1 / 30);
const real = g.chronicle.view(0, true);
const RL = latopis(real, { names: g.names, me: 0, seed: g.params.seed, mode: g.mode, outcome: null });
console.log(`   wpisów ${real.length}; latopis: zdarzeń ${RL.events.length}`);
for (const e of RL.events) console.log(`    Dzień ${e.day} · ${e.gdzie || '—'} · ${e.txt}`);
console.log('     ' + RL.song.join('\n     '));
check(RL.events.every(e => clean(e.txt)) && RL.song.length >= 4, 'prawdziwa kronika: zdania czyste, pieśń jest');

console.log('4. Kadr końca: miejsce ostatniego ważnego zdarzenia');
{
  const M = miejsceKonca(all, 0);
  check(!!M && M[0] === 150.5 && M[1] === 150.5, `koniec gry: śmierć króla (ostatnia wielka chwila) ${JSON.stringify(M)}`);
  const ev = miejsceKonca(all, 0, { from: 1000, to: 1500 });
  check(!!ev && ev[0] === 150.5 && ev[1] === 152.5, `wieczór 1000–1500: wielka bitwa ${JSON.stringify(ev)}`);
  const fog = miejsceKonca(all, 0, { known: (x, y) => x < 130 && y < 130 });
  check(!!fog && fog[0] === 96.5, `we mgle tylko poznane miejsca (potwór) ${JSON.stringify(fog)}`);
  check(miejsceKonca(all.filter(e => e.x === undefined || e.k === 'trade'), 0) === null, 'bez zdarzeń z miejscem: null');
  // stara bitwa nie wygrywa ze świeżym upadkiem grodu, świeża wielka bitwa ze starym upadkiem tak
  const B = (t: number, k: ChronEntry['k'], w: number, x: number, s?: string): ChronEntry => ({ id: t, t, k, w, tm: [0, 1], x, y: x, s });
  check(miejsceKonca([B(100, 'battle', 3, 10), B(1000, 'fall', 3, 20, 'townhall')], 0)![0] === 20.5, 'świeży upadek grodu przed starą bitwą');
  check(miejsceKonca([B(100, 'fall', 3, 10, 'townhall'), B(1500, 'battle', 3, 30)], 0)![0] === 30.5, 'świeża wielka bitwa przed dawnym upadkiem');
}

console.log('5. Wycinek ryciny: główne skupisko poznanych ziem, ważne miejsca, cała mapa przy większości poznanej');
{
  const disc = (cx: number, cy: number, r: number) => (x: number, y: number) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  const main = disc(120, 140, 30), far = disc(420, 60, 4);
  const R1 = wycinekRyciny(512, (x, y) => main(x, y) || far(x, y));
  console.log('   krótki wieczór 512:', JSON.stringify(R1));
  check(!!R1 && R1.L >= 60 && R1.L <= 90 && R1.x0 <= 90 && R1.x0 + R1.L >= 150 && R1.y0 <= 110 && R1.y0 + R1.L >= 170, 'plama 60 pól na 512: wycinek ok. 60–90 pól wokół niej, daleki zwiad pominięty');
  const R2 = wycinekRyciny(512, main, [[300, 300]]);
  check(!!R2 && R2.x0 + R2.L >= 302 && R2.y0 + R2.L >= 302 && R2.x0 <= 90, `własny gród poza plamą w kadrze ${JSON.stringify(R2)}`);
  check(wycinekRyciny(512, (x, y) => x < 400) === undefined, 'większość mapy poznana: cała mapa');
  check(wycinekRyciny(128, disc(64, 64, 50)) === undefined, 'mała mapa prawie cała poznana: cała mapa');
  check(wycinekRyciny(512, () => false) === undefined && wycinekRyciny(512, null) === undefined, 'nic nie poznane albo bez mgły: cała mapa');
  const R3 = wycinekRyciny(512, disc(10, 500, 5));
  check(!!R3 && R3.L === 26 && R3.x0 === 0 && R3.y0 === 512 - 26, `mała plama w rogu: najmniejszy bok 26 (S/20) i w granicach świata ${JSON.stringify(R3)}`);
  // plama jak w zapisie Wielkiej Wojny 0.67.0 po pierwszym wieczorze: gród z okolicą (ok. 18×28 pól) i mała plamka chłopa obok
  const ww = (x: number, y: number) => (x >= 316 && x <= 334 && y >= 332 && y <= 360) || (x >= 296 && x <= 302 && y >= 312 && y <= 318);
  const R4 = wycinekRyciny(512, ww, [[323.5, 337.5]]);
  check(!!R4 && R4.L <= 40 && R4.x0 >= 300 && R4.x0 <= 316 && R4.y0 <= 332 && R4.x0 + R4.L >= 335 && R4.y0 + R4.L >= 361, `wieczór WW 512: wycinek ciasno wokół grodu, plamka obok pominięta ${JSON.stringify(R4)}`);
}

console.log(failures ? `\nBŁĘDY: ${failures}` : '\nLatopis: wszystko w porządku');
process.exit(failures ? 1 : 0);
