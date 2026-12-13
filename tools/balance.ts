// Narzędzie balansu: pojedynki grup jednostek o równym budżecie, każda z każdą, z zamianą stron.
// Uruchom: npm run balance  (zapisuje docs/balans.html i wypisuje podsumowanie)
import { writeFileSync, mkdirSync } from 'node:fs';
import { Game, Unit } from '../src/sim/game';
import { Cost, UNITS, UnitType } from '../src/sim/rules';

/** Wartość surowców: złoto i żelazo są rzadsze. */
const W: Record<string, number> = { food: 1, wood: 1, stone: 1, gold: 1.5, iron: 1.3 };
export const value = (c: Cost) => Object.entries(c).reduce((s, [r, v]) => s + (v ?? 0) * (W[r] ?? 1), 0);
export const FIGHTERS: UnitType[] = ['swordsman', 'spearman', 'archer', 'crossbowman', 'horseman', 'horsearcher', 'knight', 'ninja', 'sorcerer', 'treant', 'axeman', 'berserker', 'czarodziej', 'katapulta'];
const BUDGET = 1500;

/** Wspólna arena: płaska łąka, dwóch ludzi bez komputera, bez bestii i wydarzeń. */
let arenaCache: [number, number] | null = null;
export function arena(): { g: Game; cx: number; cy: number } {
  const g = new Game({ seed: 'arena-balansu', size: 128, type: 'kontynent' }, { mode: 'podboj', players: 2, bots: 0, beasts: false, nations: false, events: false, missions: false, fog: false });
  (g as unknown as { peaceUntil: number }).peaceUntil = 0;
  // usuwamy startowe jednostki (zamki zostają: bez nich gra uznałaby obie strony za pokonane)
  for (const u of g.units) u.hp = 0;
  g.step(1 / 30);
  // najrówniejszy prostokąt 31×15 (najmniej wody, skał i uskoków); przeszkody z niego usuwamy
  const w = g.world;
  let best: [number, number] | null = null, bestBad = 1e9;
  if (arenaCache) { const [x, y] = arenaCache; for (let dy = -7; dy <= 7; dy++) for (let dx = -15; dx <= 15; dx++) w.setObj(x + dx, y + dy, 0); return { g, cx: x, cy: y }; }
  for (let y = 16; y < 112; y += 3) for (let x = 20; x < 108; x += 3) {
    let bad = 0;
    const h0 = w.gen.base(x, y).height;
    for (let dy = -7; dy <= 7; dy += 1) for (let dx = -15; dx <= 15; dx += 1) {
      const c = w.walkCost(x + dx, y + dy);
      if (!(c > 0 && c <= 1.45) || w.gen.base(x + dx, y + dy).height !== h0) bad++;
    }
    if (bad < bestBad) { bestBad = bad; best = [x, y]; }
  }
  if (best && bestBad < 30) {
    for (let dy = -7; dy <= 7; dy++) for (let dx = -15; dx <= 15; dx++) w.setObj(best[0] + dx, best[1] + dy, 0);
    arenaCache = best;
    return { g, cx: best[0], cy: best[1] };
  }
  throw new Error(`brak areny (najlepsza: ${bestBad} złych pól)`);
}

export interface Duel { a: UnitType; b: UnitType; na: number; nb: number; left: number; time: number; }
/** Bitwa: n jednostek A (drużyna 0, z lewej) przeciw n B (drużyna 1); wynik: (wartość ocalałych A − B) / budżet. */
export function duel(a: UnitType, b: UnitType, swap: boolean): Duel {
  const { g, cx, cy } = arena();
  // dwie drużyny w tej samej, neutralnej frakcji (bez premii frakcji)
  for (const P of g.players.slice(0, 2)) { P.faction = 'europa'; P.techs = ['epoka1', 'cz_ogien', 'cz_leczenie']; }
  const na = Math.max(1, Math.round(BUDGET / value(UNITS[a].cost))), nb = Math.max(1, Math.round(BUDGET / value(UNITS[b].cost)));
  const mk = (type: UnitType, n: number, team: number, side: number) => {
    const out: Unit[] = [];
    const cols = Math.ceil(Math.sqrt(n));
    for (let i = 0; i < n; i++) {
      const u = g.createUnit(type, team, cx + side * (6 + Math.floor(i / cols) * 0.9), cy - cols / 2 + (i % cols) * 0.9);
      out.push(u);
    }
    return out;
  };
  const A = mk(a, na, swap ? 1 : 0, swap ? 1 : -1), B = mk(b, nb, swap ? 0 : 1, swap ? -1 : 1);
  g.step(1 / 30);
  const ta = A[0].team, tb = B[0].team;
  g.command(ta, { t: 'amove', ids: A.map(u => u.id), x: Math.round(cx + (swap ? -1 : 1) * 8), y: cy });
  g.command(tb, { t: 'amove', ids: B.map(u => u.id), x: Math.round(cx + (swap ? 1 : -1) * 8), y: cy });
  let t = 0;
  const alive = (us: Unit[]) => us.filter(u => u.hp > 0);
  for (; t < 150; t += 1 / 30) {
    g.step(1 / 30);
    if (!alive(A).length || !alive(B).length) break;
    // co 5 s bezczynni ruszają na najbliższego wroga (strzelcy i katapulty nie stoją w miejscu)
    if (Math.round(t * 30) % 150 === 0) for (const [us, them, team] of [[A, B, ta], [B, A, tb]] as [Unit[], Unit[], number][]) {
      const idle = alive(us).filter(u => u.order.k === 'idle'), foe = alive(them)[0];
      if (idle.length && foe) g.command(team, { t: 'amove', ids: idle.map(u => u.id), x: Math.round(foe.x), y: Math.round(foe.y) });
    }
  }
  const worth = (us: Unit[], type: UnitType) => alive(us).reduce((s, u) => s + (u.hp / u.maxHp) * value(UNITS[type].cost), 0);
  return { a, b, na, nb, left: (worth(A, a) - worth(B, b)) / BUDGET, time: Math.round(t) };
}

/** Macierz wyników: m[a][b] = średnia z obu stron (−1 … 1; dodatnie: wygrywa a). */
export function matrix(list = FIGHTERS): Record<string, Record<string, number>> {
  const m: Record<string, Record<string, number>> = {};
  for (const a of list) m[a] = {};
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    const r = (duel(a, b, false).left + duel(a, b, true).left) / 2;
    m[a][b] = r; m[b][a] = -r;
  }
  return m;
}

if (process.argv[1]?.includes('balance')) {
  const t0 = Date.now();
  const m = matrix();
  const list = FIGHTERS;
  const score = (a: string) => list.filter(b => b !== a).reduce((s, b) => s + m[a][b], 0) / (list.length - 1);
  const rows = list.slice().sort((a, b) => score(b) - score(a));
  console.log(`balans (${Math.round((Date.now() - t0) / 1000)} s), budżet ${BUDGET} na stronę; średni wynik (−1…1):`);
  for (const a of rows) console.log(`  ${UNITS[a].name.padEnd(16)} ${score(a).toFixed(2).padStart(6)}   wygrywa z: ${list.filter(b => b !== a && m[a][b] > 0.15).map(b => UNITS[b].name).join(', ') || '—'}`);
  const cell = (v: number) => { const h = v > 0 ? 120 : 0, l = 92 - Math.min(1, Math.abs(v)) * 45; return `<td style="background:hsl(${h},55%,${l}%)">${Math.round(v * 100)}</td>`; };
  const html = `<!DOCTYPE html><html lang="pl"><head><meta charset="utf-8"><title>Korona: balans jednostek</title>
<style>body{font-family:system-ui,sans-serif;background:#1b140c;color:#eadbbd;padding:16px}table{border-collapse:collapse;font-size:13px}td,th{border:1px solid #5a4630;padding:4px 6px;text-align:center;color:#111}th{color:#eadbbd;background:#2b2014}th.r{text-align:left}</style></head><body>
<h2>Balans jednostek: kto wygrywa przy równym budżecie (${BUDGET} na stronę)</h2>
<p>Komórka: wynik jednostki z wiersza przeciw jednostce z kolumny, od −100 (przegrana do zera) do +100 (wygrana bez strat); średnia z obu stron pola. Złoto liczone ×1,5, żelazo ×1,3.</p>
<table><tr><th></th>${rows.map(b => `<th>${UNITS[b].name}</th>`).join('')}<th>średnio</th></tr>
${rows.map(a => `<tr><th class="r">${UNITS[a].name}</th>${rows.map(b => a === b ? '<td style="background:#3a3024"></td>' : cell(m[a][b])).join('')}${cell(score(a))}</tr>`).join('\n')}
</table></body></html>`;
  mkdirSync('docs', { recursive: true });
  writeFileSync('docs/balans.html', html);
  // tabela „mocny przeciw / słaby przeciw” do podpowiedzi w grze
  const strong = (a: string) => list.filter(b => b !== a && m[a][b] >= 0.3).sort((x, y) => m[a][y] - m[a][x]).slice(0, 4);
  const weak = (a: string) => list.filter(b => b !== a && m[a][b] <= -0.3).sort((x, y) => m[a][x] - m[a][y]).slice(0, 4);
  const ts = `// Wygenerowane przez npm run balance (tools/balance.ts): z kim jednostka wygrywa i z kim przegrywa przy równym budżecie.
import type { UnitType } from './rules';
export const COUNTERS: Partial<Record<UnitType, { strong: UnitType[]; weak: UnitType[] }>> = {
${list.map(a => `  ${a}: { strong: [${strong(a).map(b => `'${b}'`).join(', ')}], weak: [${weak(a).map(b => `'${b}'`).join(', ')}] },`).join('\n')}
};
`;
  writeFileSync('src/sim/counters.ts', ts);
  console.log('zapisano docs/balans.html i src/sim/counters.ts');
}
