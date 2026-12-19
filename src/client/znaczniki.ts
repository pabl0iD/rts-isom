// 0.69: znaczniki wydarzeń na minimapie i mapie, lista „Wydarzenia” oraz tabliczki z imionami nad stolicami.
// Wszystko po stronie klienta: czyta tylko komunikaty z pozycją (GameMessage.x/y), które sesja i tak dostaje
// (lokalnie i przez sieć, już przefiltrowane dla tego gracza), więc niczego nie odsłania spod mgły wojny.
// Ataki na osadę gracza („Jesteśmy atakowani”, utrata budowli) obsługują alarmy, tutaj ich nie dublujemy.
import type { GameMessage } from '../sim/game';
import type { Session } from './session';
import type { Renderer } from './renderer';
import { toScreen } from './iso';
import { TEAM_COLORS } from './sprites';

/** Rodzaj znacznika: zagrożenie, okazja, ludy i dyplomacja, informacja. */
export type EvCat = 'zagrozenie' | 'okazja' | 'ludy' | 'info';
export const EV_CAT: Record<EvCat, { color: string; name: string; prio: number }> = {
  zagrozenie: { color: '#e8503a', name: 'zagrożenie', prio: 3 },
  okazja: { color: '#f2c94c', name: 'okazja', prio: 2 },
  ludy: { color: '#6fcf6a', name: 'ludy', prio: 1 },
  info: { color: '#e9e2cf', name: 'wieść', prio: 0 },
};

export interface MapEvent {
  id: number; x: number; y: number; cat: EvCat; icon: string;
  /** Krótka nazwa (lista, podpowiedź) i pełny tekst komunikatu. */
  label: string; text: string;
  /** Czas gry: kiedy się pojawiło i do kiedy trwa najdłużej (s). */
  t: number; until: number;
  /** Chwila pojawienia się (performance.now, do pulsowania). */
  born: number;
  /** Znacznik rodzaju (do gaszenia przez późniejsze komunikaty: smok padł, skarb odkopany, pożar ugaszony). */
  tag?: string;
  /** Wydarzenie trwa, póki w tym miejscu leży artefakt albo przedmiot (sprawdzane tylko, gdy miejsce widać). */
  item?: boolean;
}

interface Rule { re: RegExp; cat: EvCat; icon: string; label: string | ((m: GameMessage) => string); ttl: number; tag?: string; item?: boolean }

/** Komunikaty, które nie są wydarzeniami na mapie (sprawy własnych jednostek, ataki na osadę — te ma alarm). */
const SKIP = /Jesteśmy atakowani|Nadciąga fala wroga|w obozie wroga zbiera się|^Stracono|Wróg przejmuje|Wróg zajmuje|^Utracono|osiąga poziom|awansuje|nowy przedmiot|poznaje czar|wycofuje się na odpoczynek|nie dojd|nie dopłynie|za daleko od brzegu|Brak surowców|przerwane badanie|^Biblioteka|Koga przywiozła|Pierwszy kurs|czeka przed zamkiem|Twoja osada leży|Wkraczasz|Nowa stolica|Pole zgnilizny|w rozsypce|^Zatonęła|Przystań zablokowana|Następna za|wrogowie zdążyli|^Zajęto złoże|^Zdobyto|Ugaszono pożar|Grambuar łupi|Pielgrzymka wyrusza|^Ogłosiłeś/;

const RULES: Rule[] = [
  // najpierw łupy po pokonanych bestiach (te komunikaty też zawierają imię bestii)
  { re: /leży przedmiot|Pierścień Życia|Serce Eenhedvera|Zostawił przedmioty|w gruzach leży artefakt/, cat: 'okazja', icon: '★', label: 'Łup do podjęcia', ttl: 300, item: true },
  { re: /ranny ucieka do swojego legowiska/, cat: 'okazja', icon: '☠', label: m => `${m.text.split(' ranny')[0]} ranny`, ttl: 90 },
  // zagrożenia
  { re: /pochód umarłych/i, cat: 'zagrozenie', icon: '☠', label: 'Pochód umarłych', ttl: 200, tag: 'pochod' },
  { re: /Fala \d+\/\d+: nadciąga Horda|Horda nadciąga/, cat: 'zagrozenie', icon: '⚔', label: m => /^Fala (\d+\/\d+)/.exec(m.text)?.[1] ? `Horda: fala ${/^Fala (\d+\/\d+)/.exec(m.text)![1]}` : 'Horda', ttl: 120 },
  { re: /Piraci!/, cat: 'zagrozenie', icon: '⚔', label: 'Piraci', ttl: 150, tag: 'najazd' },
  { re: /Zwiadowcy donoszą/, cat: 'zagrozenie', icon: '⚔', label: m => /\(([^)]+)\) nadciąga/.exec(m.text)?.[1] ? `Wojownicy: ${/\(([^)]+)\) nadciąga/.exec(m.text)![1]}` : 'Najazd', ttl: 150, tag: 'najazd' },
  { re: /smok wypełzł|Smok leci/i, cat: 'zagrozenie', icon: '☠', label: 'Smok', ttl: 300, tag: 'smok' },
  { re: /Grambuar/, cat: 'zagrozenie', icon: '☠', label: 'Grambuar', ttl: 300, tag: 'grambuar' },
  { re: /leci na (twoją )?osadę|wzbił się w powietrze/, cat: 'zagrozenie', icon: '☠', label: m => `${m.text.split(/ leci| wzbił/)[0]}`, ttl: 240, tag: 'eenhedver' },
  { re: /Liściec budzi się/, cat: 'zagrozenie', icon: '☠', label: 'Gniewny Liściec', ttl: 120 },
  { re: /odrodziło się legowisko/, cat: 'zagrozenie', icon: '☠', label: m => `Legowisko: ${m.text.split(': ').pop()}`, ttl: 240 },
  { re: /wilki! Idą|upiory pod osadą/, cat: 'zagrozenie', icon: '☠', label: m => /wilki/.test(m.text) ? 'Wilki' : 'Upiory', ttl: 120 },
  { re: /krucjatę przeciw tobie/, cat: 'zagrozenie', icon: '⚔', label: 'Krucjata przeciw tobie', ttl: 300 },
  { re: /Pożar: płonie/, cat: 'zagrozenie', icon: '♨', label: m => `Pożar: ${m.text.split('płonie ')[1]?.split('!')[0] ?? ''}`, ttl: 90, tag: 'pozar' },
  // okazje
  { re: /kryjówk|Pogłoska|Wieść niesie/, cat: 'okazja', icon: '★', label: 'Kryjówka artefaktu', ttl: 360, tag: 'kryjowka' },
  { re: /^Na mapie: /, cat: 'okazja', icon: '★', label: m => m.text.replace(/^Na mapie: /, '').replace(/ \(\d+, \d+\)$/, ''), ttl: 600, item: true },
  { re: /starą mapę|Krzyżyk wskazuje/, cat: 'okazja', icon: '✚', label: 'Skarb ze starej mapy', ttl: 900, tag: 'skarb' },
  { re: /Skarb odkopany/, cat: 'okazja', icon: '★', label: 'Skrzynia ze skarbem', ttl: 180, item: true },
  { re: /odczytał kamień wróżebny/, cat: 'okazja', icon: '★', label: 'Kamień wróżebny', ttl: 150 },
  { re: /zdobywa artefakt/, cat: 'info', icon: '!', label: m => m.text.split(' (')[0], ttl: 90 },
  // ludy, pielgrzymi, dyplomacja
  { re: /Pielgrzym/, cat: 'ludy', icon: '⚑', label: 'Pielgrzymi', ttl: 180 },
  { re: /ogłasza krucjatę/, cat: 'ludy', icon: '⚑', label: m => `Krucjata: ${m.text.split(' ogłasza')[0]}`, ttl: 240 },
  { re: /odradza się: nowy gród/, cat: 'info', icon: '!', label: m => `${m.text.split(' odradza')[0]}: nowy gród`, ttl: 180 },
  { re: /Nawia oczyszczona|Nekropolia runęła|Krypta zburzona/, cat: 'info', icon: '!', label: m => m.text.split(/[.!:]/)[0], ttl: 90 },
];

/** Komunikaty, które kończą wcześniejsze wydarzenie (tag; `near`: tylko w promieniu tylu pól). */
const ENDS: { re: RegExp; tags: string[]; near?: number }[] = [
  { re: /pokonał legendarnego smoka|Smok padł/, tags: ['smok'] },
  { re: /powalił Grambuara|Grambuar padł/, tags: ['grambuar'] },
  { re: /zgładził Eenhedvera|Eenhedver padł/, tags: ['eenhedver'] },
  { re: /Najazd odparty|Piraci zatopieni|wycofują się|odpływają/, tags: ['najazd'] },
  { re: /Skarb odkopany/, tags: ['skarb'], near: 6 },
  { re: /Ugaszono pożar/, tags: ['pozar'], near: 3 },
  { re: /Nawia oczyszczona/, tags: ['pochod'] },
];

const MAX_SHOWN = 8;
/** Wydarzenia z bestią: rodzaj jednostki, za którą idzie znacznik, gdy ją widać. */
const BEAST_TAGS: Record<string, string> = { smok: 'smok', grambuar: 'grambuar', eenhedver: 'eenhedver' };

/** Kierunek od stolicy (na ekranie: góra to północ). */
export function dirFrom(dx: number, dy: number): string {
  const a = Math.atan2(dx + dy, dx - dy);
  const dirs = ['wsch.', 'pd.-wsch.', 'pd.', 'pd.-zach.', 'zach.', 'pn.-zach.', 'pn.', 'pn.-wsch.'];
  return dirs[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}

/** Czytelna barwa imienia na ciemnym tle (jak w czacie: ciemne barwy rozjaśnione). */
export function readable(hex: string): string {
  const n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum >= 0.5) return hex;
  const k = Math.min(0.55, (0.5 - lum) * 1.6), m = (v: number) => Math.round(v + (255 - v) * k);
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}

const NAMES_KEY = 'korona.imionaNaMapie';

export class Wydarzenia {
  events: MapEvent[] = [];
  private seen = new Set<string>();
  private game: Session | null = null;
  private nextId = 1;
  private cycle = { i: 0, t: 0 };
  /** Tabliczki z imionami graczy nad stolicami (ustawienie w menu, domyślnie włączone). */
  names = true;
  readonly btn: HTMLButtonElement;
  readonly box: HTMLDivElement;

  constructor(private readonly go: (x: number, y: number) => void) {
    try { this.names = localStorage.getItem(NAMES_KEY) !== '0'; } catch { /* bez pamięci */ }
    this.btn = document.createElement('button');
    this.btn.type = 'button'; this.btn.id = 'evBtn'; this.btn.className = 'evbtn hidden';
    this.btn.title = 'Wydarzenia na mapie (klawisz Home: skok do najnowszego)';
    this.btn.setAttribute('aria-label', 'Wydarzenia na mapie');
    this.box = document.createElement('div');
    this.box.id = 'evList'; this.box.className = 'evlist frame hidden'; this.box.setAttribute('role', 'dialog'); this.box.setAttribute('aria-label', 'Wydarzenia');
    this.btn.addEventListener('click', e => { e.stopPropagation(); this.toggle(); });
    document.addEventListener('pointerdown', e => { if (!this.box.classList.contains('hidden') && !this.box.contains(e.target as Node) && e.target !== this.btn) this.toggle(false); });
    document.body.append(this.box);
    addEventListener('keydown', e => { if (e.key === 'Escape' && !this.box.classList.contains('hidden')) { this.toggle(false); e.stopImmediatePropagation(); } }, true);
  }

  /** Licznik wydarzeń także na innym przycisku (telefon: „Mapa”, gdy minimapa jest schowana). */
  private badges: HTMLElement[] = [];
  badgeOn(btn: HTMLElement) { const b = document.createElement('span'); b.className = 'badge evbadge'; btn.append(b); this.badges.push(b); }

  setNames(on: boolean) { this.names = on; try { localStorage.setItem(NAMES_KEY, on ? '1' : '0'); } catch { /* bez pamięci */ } }

  /** Nowe komunikaty z pozycją → znaczniki; wygasłe i zakończone znikają. Wołane przy odświeżaniu komunikatów. */
  update(game: Session) {
    if (game !== this.game) { this.game = game; this.events = []; this.seen.clear(); this.toggle(false); }
    const now = game.time;
    for (const m of game.messages) {
      if (now - m.t > 300) continue;
      const key = `${m.t.toFixed(2)}|${m.text}`;
      if (this.seen.has(key)) continue;
      this.seen.add(key);
      if (this.seen.size > 600) this.seen = new Set([...this.seen].slice(-300));
      this.take(m, now);
    }
    // bestia w zasięgu wzroku: znacznik idzie za nią i trwa, póki ją widać
    for (const e of this.events) {
      const type = e.tag && BEAST_TAGS[e.tag];
      if (!type) continue;
      const u = game.units.find(v => v.type === type && v.hp > 0 && !game.friendly(v.team, game.me) && (!game.vision || game.vision.visible(v.x, v.y)));
      if (u) { e.x = Math.floor(u.x); e.y = Math.floor(u.y); e.until = Math.max(e.until, now + 60); }
    }
    this.events = this.events.filter(e => e.until > now && !(e.item && this.itemGone(game, e)));
    this.refresh();
  }

  private take(m: GameMessage, now: number) {
    for (const end of ENDS) if (end.re.test(m.text)) {
      this.events = this.events.filter(e => !(e.tag && end.tags.includes(e.tag) && (end.near === undefined || m.x === undefined || Math.hypot(e.x - m.x, e.y - (m.y ?? 0)) <= end.near)));
    }
    const c = classify(m);
    if (!c || m.x === undefined || m.y === undefined) return;
    const { cat, icon, label, ttl } = c;
    const t = Math.min(now, m.t);
    // to samo wydarzenie w tym samym miejscu: odświeżamy zamiast dokładać
    const same = this.events.find(e => e.cat === cat && e.label === label && Math.hypot(e.x - m.x!, e.y - m.y!) < 8);
    if (same) { same.x = m.x; same.y = m.y; same.t = t; same.until = Math.max(same.until, t + ttl); same.text = m.text; return; }
    this.events.push({ id: this.nextId++, x: m.x, y: m.y, cat, icon, label, text: m.text, t, until: t + ttl, born: performance.now() - Math.max(0, now - m.t) * 1000, tag: c.tag, item: c.item });
  }

  /** Artefakt albo przedmiot podjęty: znika, ale tylko gdy miejsce widać (spod mgły nic nie wiemy). */
  private itemGone(g: Session, e: MapEvent): boolean {
    if (g.vision && !g.vision.visible(e.x, e.y)) return false;
    const near = (p: { x: number; y: number }) => Math.abs(p.x - e.x) <= 3 && Math.abs(p.y - e.y) <= 3;
    return !g.relics.some(near) && !g.loot.some(near);
  }

  /** Widoczne znaczniki: najważniejsze i najnowsze, najwyżej osiem. */
  shown(): MapEvent[] {
    return [...this.events].sort((a, b) => EV_CAT[b.cat].prio - EV_CAT[a.cat].prio || b.t - a.t).slice(0, MAX_SHOWN);
  }

  /** Skok kamery do najnowszego wydarzenia; kolejne naciśnięcia w ciągu 4 s idą do starszych. */
  jumpNext(): boolean {
    const list = [...this.events].sort((a, b) => b.t - a.t);
    if (!list.length) return false;
    const now = performance.now();
    this.cycle.i = now - this.cycle.t < 4000 ? (this.cycle.i + 1) % list.length : 0;
    this.cycle.t = now;
    const e = list[this.cycle.i];
    this.go(e.x, e.y);
    return true;
  }

  private sig = '';
  private refresh() {
    const n = this.events.length;
    const hasThreat = this.events.some(e => e.cat === 'zagrozenie');
    const sig = `${n}|${hasThreat}`;
    if (sig !== this.sig) {
      this.sig = sig;
      this.btn.classList.toggle('hidden', !n);
      this.btn.classList.toggle('threat', hasThreat);
      this.btn.textContent = `★ ${n}`;
      this.btn.setAttribute('aria-label', `Wydarzenia na mapie: ${n}`);
      for (const b of this.badges) { b.textContent = n ? `★${n}` : ''; b.classList.toggle('threat', hasThreat); }
    }
    if (!n) this.toggle(false);
    else if (!this.box.classList.contains('hidden')) this.renderList();
  }

  toggle(open = this.box.classList.contains('hidden')) {
    this.box.classList.toggle('hidden', !open);
    if (open) this.renderList();
  }

  private listSig = '';
  private renderList() {
    const g = this.game;
    if (!g) return;
    const cap = this.capital(g, g.me) ?? g.spawn;
    const list = [...this.events].sort((a, b) => b.t - a.t);
    const rows = list.map(e => {
      const ago = Math.max(0, Math.floor((g.time - e.t) / 60));
      const d = Math.round(Math.hypot(e.x - cap[0], e.y - cap[1]));
      return { e, when: ago < 1 ? 'teraz' : `${ago} min temu`, where: d < 12 ? 'przy stolicy' : `${d} pól na ${dirFrom(e.x - cap[0], e.y - cap[1])}` };
    });
    const sig = rows.map(r => `${r.e.id}${r.when}${r.where}${r.e.label}`).join('|');
    if (sig === this.listSig && this.box.childElementCount) return;
    this.listSig = sig;
    const h = document.createElement('h4'); h.textContent = 'Wydarzenia';
    const close = document.createElement('button'); close.type = 'button'; close.className = 'x'; close.textContent = '✕'; close.setAttribute('aria-label', 'Zamknij'); close.onclick = () => this.toggle(false);
    h.append(close);
    const ul = document.createElement('ul');
    for (const r of rows) {
      const li = document.createElement('li');
      const b = document.createElement('button'); b.type = 'button'; b.title = `${r.e.text}\nKliknij: pokaż na mapie`;
      const ic = document.createElement('i'); ic.textContent = r.e.icon; ic.style.background = EV_CAT[r.e.cat].color;
      const tx = document.createElement('span'); tx.className = 'l'; tx.textContent = r.e.label;
      const sm = document.createElement('small'); sm.textContent = `${r.when} · ${r.where}`;
      b.append(ic, tx, sm);
      b.onclick = () => { this.go(r.e.x, r.e.y); if (matchMedia('(pointer:coarse)').matches) this.toggle(false); };
      li.append(b); ul.append(li);
    }
    const tip = document.createElement('p'); tip.className = 'sub';
    tip.textContent = matchMedia('(pointer:coarse)').matches ? 'Stuknij wydarzenie, żeby przenieść tam widok.' : 'Kliknij wydarzenie albo naciśnij Home (kolejne naciśnięcia: starsze).';
    this.box.replaceChildren(h, ul, tip);
  }

  /** Stolica drużyny: Zamek najbliżej miejsca startu (jeśli go widać), inaczej nic. */
  capital(g: Session, team: number): [number, number] | null {
    let best: [number, number] | null = null, bd = Infinity;
    const sp = team === g.me ? g.spawn : null;
    for (const b of g.buildings) {
      if (b.team !== team || b.kind !== 'townhall') continue;
      const d = sp ? Math.hypot(b.x - sp[0], b.y - sp[1]) : b.id;
      if (d < bd) { bd = d; best = [b.x + 1.5, b.y + 1.5]; }
    }
    return best;
  }

  // ---------- rysowanie ----------

  /** Chorągiewki wydarzeń i tabliczki z imionami na mapie (warstwa 2D nad sceną). */
  drawMap(g: CanvasRenderingContext2D, r: Renderer, game: Session) {
    const now = performance.now(), W = r.cssW, H = r.cssH, z = r.cam.zoom, w = game.world;
    g.save();
    g.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (this.names) this.drawNames(g, r, game);
    const s = Math.max(0.75, Math.min(1.25, 0.7 + z * 0.4));
    for (const e of this.shown()) {
      const h = w.height(Math.max(0, Math.min(w.size - 1, Math.floor(e.x))), Math.max(0, Math.min(w.size - 1, Math.floor(e.y))));
      const [px, py] = r.worldToScreen(...toScreen(e.x + 0.5, e.y + 0.5, h));
      if (px < -30 || py < -60 || px > W + 30 || py > H + 30) continue;
      const c = EV_CAT[e.cat].color, age = (now - e.born) / 1000;
      if (age < 8) {
        const k = (age % 1.6) / 1.6;
        g.strokeStyle = c; g.globalAlpha = (1 - k) * 0.9; g.lineWidth = 2.5;
        g.beginPath(); g.ellipse(px, py, 10 + k * 34 * s, (10 + k * 34 * s) / 2, 0, 0, Math.PI * 2); g.stroke();
        g.globalAlpha = 1;
      }
      // drzewce i proporzec z symbolem
      const top = py - 40 * s;
      g.strokeStyle = 'rgba(20,12,4,.95)'; g.lineWidth = 3.2;
      g.beginPath(); g.moveTo(px, py); g.lineTo(px, top); g.stroke();
      g.strokeStyle = '#d8c79a'; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = c; g.strokeStyle = 'rgba(20,12,4,.95)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(px, top); g.lineTo(px + 24 * s, top + 3 * s); g.lineTo(px + 19 * s, top + 9 * s); g.lineTo(px + 24 * s, top + 16 * s); g.lineTo(px, top + 18 * s); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = e.cat === 'info' ? '#2a1c0c' : '#1a0f05'; g.font = `bold ${Math.round(12 * s)}px sans-serif`;
      g.fillText(e.icon, px + 10 * s, top + 9.5 * s);
    }
    g.restore();
  }

  /** Tabliczki z imionami nad stolicami widocznych graczy (tylko odkryte; półprzezroczyste, nad budynkiem). */
  private drawNames(g: CanvasRenderingContext2D, r: Renderer, game: Session) {
    const z = r.cam.zoom;
    if (z < 0.3) return;
    const W = r.cssW, H = r.cssH, w = game.world;
    const best = new Map<number, { b: (typeof game.buildings)[number]; d: number }>();
    for (const b of game.buildings) {
      if (b.kind !== 'townhall' || b.team < 0 || b.team >= game.names.length || !b.done) continue;
      const sp = b.team === game.me ? game.spawn : null;
      const d = sp ? Math.hypot(b.x - sp[0], b.y - sp[1]) : b.id;
      const cur = best.get(b.team);
      if (!cur || d < cur.d) best.set(b.team, { b, d });
    }
    const fs = Math.round(Math.max(10, Math.min(15, 9 + z * 5)));
    g.font = `600 ${fs}px sans-serif`;
    for (const [team, { b }] of best) {
      if (!r.seesBuilding(b)) continue;
      const name = game.names[team];
      if (!name) continue;
      const h = w.footprint(b.x, b.y, 3).h;
      const [px, py0] = r.worldToScreen(...toScreen(b.x + 1.5, b.y + 1.5, h));
      const py = py0 - 116 * z - 4;
      if (px < -100 || px > W + 100 || py < -20 || py > H + 20) continue;
      const tw = g.measureText(name).width + 14, th = fs + 7;
      const col = TEAM_COLORS[game.color(team)];
      g.globalAlpha = 0.72;
      g.fillStyle = 'rgba(16,10,5,.85)';
      g.beginPath(); g.roundRect(px - tw / 2, py - th / 2, tw, th, 4); g.fill();
      g.globalAlpha = 0.85; g.strokeStyle = col; g.lineWidth = 1.5; g.stroke();
      g.globalAlpha = 0.95; g.fillStyle = readable(col);
      g.fillText(name, px, py + 0.5);
      g.globalAlpha = 1;
    }
  }

  /** Znaczniki na minimapie (osobna warstwa, rysowana po minimapie). */
  drawMini(g: CanvasRenderingContext2D, toMini: (x: number, y: number) => [number, number], big: boolean, game: Session, sees: (b: Session['buildings'][number]) => boolean) {
    const now = performance.now();
    if (this.names && big) {
      // przy dużej minimapie: inicjały przy odkrytych stolicach
      g.font = '600 9px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
      const done = new Set<number>();
      for (const b of game.buildings) {
        if (b.kind !== 'townhall' || b.team < 0 || b.team >= game.names.length || done.has(b.team) || !b.done) continue;
        if (!sees(b)) continue;
        const nm = game.names[b.team];
        if (!nm) continue;
        done.add(b.team);
        const [mx, my] = toMini(b.x + 1.5, b.y + 1.5);
        const txt = nm.length > 10 ? nm.split(/\s+/).map(p => p[0]).join('').slice(0, 3) : nm;
        g.lineWidth = 3; g.strokeStyle = 'rgba(10,6,2,.9)'; g.strokeText(txt, mx, my - 4);
        g.fillStyle = readable(TEAM_COLORS[game.color(b.team)]); g.fillText(txt, mx, my - 4);
      }
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const e of this.shown()) {
      const [mx, my] = toMini(e.x + 0.5, e.y + 0.5);
      const c = EV_CAT[e.cat].color, age = (now - e.born) / 1000;
      if (age < 8) {
        const k = (age % 1.2) / 1.2;
        g.strokeStyle = c; g.globalAlpha = 1 - k; g.lineWidth = 2;
        g.beginPath(); g.arc(mx, my, 6 + k * 12, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
      }
      g.fillStyle = c; g.strokeStyle = 'rgba(10,6,2,.95)'; g.lineWidth = 1.4;
      g.beginPath(); g.arc(mx, my, 6, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#1a0f05'; g.font = 'bold 9px sans-serif';
      g.fillText(e.icon, mx, my + 0.5);
    }
  }

  /** Znacznik pod punktem minimapy (piksele CSS) albo null. */
  hitMini(mx: number, my: number, toMini: (x: number, y: number) => [number, number]): MapEvent | null {
    let best: MapEvent | null = null, bd = 11;
    for (const e of this.shown()) {
      const [x, y] = toMini(e.x + 0.5, e.y + 0.5), d = Math.hypot(x - mx, y - my);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
}

/** Czy komunikat jest wydarzeniem na mapie, a jeśli tak: rodzaj, symbol, krótka nazwa i czas trwania (s). */
export function classify(m: GameMessage): { cat: EvCat; icon: string; label: string; ttl: number; tag?: string; item?: boolean } | null {
  if (m.x === undefined || m.y === undefined || SKIP.test(m.text)) return null;
  const r = RULES.find(q => q.re.test(m.text));
  if (r) return { cat: r.cat, icon: r.icon, label: typeof r.label === 'string' ? r.label : r.label(m), ttl: r.ttl, tag: r.tag, item: r.item };
  // reszta: ludy niezależne (wpisy z ludem) na zielono, inne groźne komunikaty na czerwono, opowieści z miejscem jako wieść
  if (m.n !== undefined && m.n >= 0) return { cat: 'ludy', icon: '⚑', label: shortText(m.text), ttl: 240 };
  if (m.kind === 'alert') return { cat: 'zagrozenie', icon: '⚔', label: shortText(m.text), ttl: 120 };
  if (m.kind === 'story') return { cat: 'info', icon: '!', label: shortText(m.text), ttl: 150 };
  return null;
}

function shortText(t: string): string {
  const s = t.split(/(?<=[.!:])\s/)[0].replace(/[.!:]$/, '');
  return s.length > 48 ? `${s.slice(0, 46)}…` : s;
}
