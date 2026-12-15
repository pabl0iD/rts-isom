// Pomiar wydajności świata Korony w sesjach (0.64; dawniej /tmp/r64/bench/bench.ts): ms na krok symulacji u gospodarza.
// Świat jak w sesji (opcje świata Korony, zasady SESJE_RULES), wszystkie rody pod komputerem z `grow` (górne oszacowanie:
// człowiek nie kosztuje AI, ale buduje podobnie), odrodzenie pokonanych jak w sesji (controlHouse co 30 kroków),
// migawki dla każdego rodu co 2 kroki (15 Hz). Raport co 10 min gry: średni i p99 czas kroku, koszt migawek,
// KB/s na gracza, tysiące węzłów A* na krok, jednostki, budowle, epoki rodów; na końcu rozmiar zapisu.
// Użycie: npm run sesje:perf -- <mapa> <rody> <minuty> [tempo JSON] [ziarno]   (np. npm run sesje:perf -- 512 6 30)
import { Game } from '../src/sim/game';
import { ClientView, DEFAULT_OPTIONS, encodeSnapshot } from '../src/net/protocol';
import { pathStats } from '../src/sim/pathfinding';
import { HOUSES, SESJE_RULES, SESJE_TECH_PACE, applyKoronaRules, controlHouse, houseFactions, koronaGameOptions } from '../src/sim/korona-rules';
const [size = '512', n = '6', mins = '30', pace = JSON.stringify(SESJE_TECH_PACE), seed = 'sesja-1'] = process.argv.slice(2);
const N = +n;
const names = HOUSES.slice(0, N);
const t0 = Date.now();
const g = new Game({ seed, size: +size, type: 'kontynent' }, koronaGameOptions(names, houseFactions(1, N), JSON.parse(pace), DEFAULT_OPTIONS.waves));
applyKoronaRules(g, { ...SESJE_RULES, pace: JSON.parse(pace) });
const tInit = Date.now() - t0;
const clk = { offSince: names.map(() => 0), reviveAt: names.map(() => -1) };
const control = () => { for (let t = 0; t < N; t++) controlHouse(g, t, 0, 0, clk, SESJE_RULES); };
control();
const W = 600; // okno 10 min
let win = 0, winMax = 0, winN = 0, nodes0 = pathStats.expanded;
const T = +mins * 60;
const all: number[] = [];
const views = names.map(() => new ClientView());
let since = 0, enc = 0, encN = 0, bytes = 0, sum = 0, sumN = 0, revived = 0;
const p99s: number[] = [];
while (g.time < T && !g.over) {
  const a = performance.now(); g.step(1 / 30); const d = performance.now() - a;
  if (g.steps % 30 === 0) { const dead = g.defeated.filter(Boolean).length; control(); revived += Math.max(0, dead - g.defeated.filter(Boolean).length); }
  if (g.steps % 2 === 0) {
    const keys = g.world.dirty; g.world.dirty = [];
    const e0 = performance.now();
    for (let t = 0; t < N; t++) bytes += encodeSnapshot(g, t, since, keys, views[t]).length;
    enc += performance.now() - e0; encN++; since = g.time;
  }
  win += d; winN++; sum += d; sumN++; if (d > winMax) winMax = d; all.push(d);
  if (winN >= W * 30) {
    const sorted = all.slice(-winN).sort((x, y) => x - y);
    const p99 = sorted[Math.floor(sorted.length * 0.99)];
    p99s.push(p99);
    console.log(`${Math.round(g.time / 60)} min: śr ${(win / winN).toFixed(2)} ms, migawki ${N}× ${(enc / encN).toFixed(2)} ms/15Hz ${(bytes / encN * 15 / N / 1024).toFixed(1)} KB/s/gracz, p99 ${p99.toFixed(1)}, max ${winMax.toFixed(0)}, A* ${((pathStats.expanded - nodes0) / winN / 1000).toFixed(1)} tys./krok | jedn ${g.units.length} bud ${g.buildings.length} epoki ${g.players.slice(0, N).map(p => p.techs.filter(x => x.startsWith('epoka')).length).join('')} pokonane ${g.defeated.slice(0, N).filter(Boolean).length}`);
    win = 0; winN = 0; winMax = 0; enc = 0; encN = 0; bytes = 0; nodes0 = pathStats.expanded;
    all.length = 0;
  }
}
const save = JSON.stringify(g.toSave());
const ws = g.war?.view(g);
console.log(`BENCH size=${size} N=${N} init=${tInit}ms śr=${(sum / Math.max(1, sumN)).toFixed(2)}ms p99max=${Math.max(0, ...p99s).toFixed(1)} zapis=${(save.length / 1e6).toFixed(2)} MB ziemie=${ws?.total} potrzeba=${ws?.need} odrodzenia=${revived}${g.over ? ' KONIEC GRY' : ''}`);
