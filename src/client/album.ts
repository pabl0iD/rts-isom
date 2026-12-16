// 0.67: pamiątka po partii i Album partii. Na końcu gry (i po każdym wieczorze Korony w sesjach / Wielkiej Wojny)
// składamy latopis z kroniki, rysujemy rycinę świata, dokładamy kadry wielkich chwil i zapisujemy to w Albumie
// (IndexedDB: tekst + trzy rodzaje obrazków WebP). Okno latopisu: podgląd stronicy, kadry, Udostępnij, pion/poziom.
import type { Session } from './session';
import { MODE_NAMES } from '../sim/game';
import { MAP_TYPES } from '../sim/mapgen';
import { latopis } from '../sim/latopis';
import { drawRycina } from './rycina';
import { Format, LatopisCard, drawLatopis, fontsReady, shareImage } from './pamiatki';
import { Chwile, Shot } from './chwile';
import { AlbumRow, albumDelete, albumList, albumPut } from './saves';
import { TEAM_COLORS } from './sprites';
import { Powieksz } from './powieksz';

declare const __VERSION__: string;

/** Drużyny, które nie są rodami (granic nie rysujemy). */
const NOT_RULERS = new Set(['Bestie', 'Nieumarli z Nawii', 'Buntownicy']);

export interface Pamiatka { card: LatopisCard; map: HTMLCanvasElement; shots: Shot[]; row: AlbumRow<LatopisCard>; }

const toBlob = (c: HTMLCanvasElement, q = 0.8) => new Promise<Blob | null>(r => c.toBlob(b => (b && b.type === 'image/webp' ? r(b) : c.toBlob(r, 'image/jpeg', q)), 'image/webp', q));
const bitmap = async (b: Blob | null): Promise<CanvasImageSource | null> => {
  if (!b) return null;
  try { return await createImageBitmap(b); } catch { /* starsza przeglądarka */ }
  return await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = URL.createObjectURL(b); });
};
/** Kolejność kadrów do medalionów: najpierw chwile z miejscem (upadek grodu, król, bitwa, bohater, potwór), bo kadr
 *  zwycięstwa czy epoki bywa widokiem na pusty gród; drugi medalion innego rodzaju niż pierwszy. Reszta wg czasu. */
const PLACED = new Set(['fall', 'king', 'bitwa', 'hero', 'boss']);
function medalFirst(list: Shot[]): Shot[] {
  const rank = (s: Shot) => s.w + (PLACED.has(s.k) ? 2.5 : 0);
  const by = list.slice().sort((a, b) => rank(b) - rank(a) || a.t - b.t);
  const first = by[0]; if (!first) return [];
  const second = by.find(s => s !== first && s.k !== first.k) ?? by[1];
  const rest = list.filter(s => s !== first && s !== second).sort((a, b) => a.t - b.t);
  return [first, ...(second ? [second] : []), ...rest];
}
function hm(sec: number) { const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60); return h ? `${h} h ${m} min` : `${Math.max(1, m)} min`; }

/** Składa pamiątkę: latopis z kroniki, rycinę, kadry; zapisuje w Albumie. evening: latopis wieczoru (mgła na rycinie). */
export async function makePamiatka(s: Session, chw: Chwile, o: { outcome: 'win' | 'lose' | null; evening?: { no: number; from: number; to: number }; title?: string }): Promise<Pamiatka> {
  await fontsReady();
  const entries = s.chronicle, me = s.me;
  const win = entries.find(e => e.k === 'win');
  const winners = win?.tm ?? (o.outcome === 'win' ? [me] : undefined);
  const seed = s.world.params.seed;
  const L = latopis(entries, { names: s.names, me, seed, mode: s.mode, outcome: o.outcome, winners, evening: o.evening });
  const label = MAP_TYPES.find(m => m.type === s.world.params.type)?.label ?? '';
  const mode = o.title ?? MODE_NAMES[s.mode] ?? s.mode;
  const sub = o.evening
    ? `${mode} · ${label} ${s.world.size}×${s.world.size} · ${hm(o.evening.to - o.evening.from)} gry · ${s.names[me] ?? ''}`
    : `${mode} · ${label} ${s.world.size}×${s.world.size} · ${hm(s.time)} gry · ${s.names[me] ?? ''}`;
  const shots = medalFirst(chw.best(o.evening?.from, o.evening?.to).slice(0, 8));
  const card: LatopisCard = {
    id: `${seed}|${s.mode}|${o.evening ? `w${o.evening.no}` : 'k'}|${Date.now()}`, when: Date.now(), ver: __VERSION__, seed,
    heading: L.heading, sub, outcome: o.evening ? 'evening' : o.outcome, me: s.names[me] ?? '', events: L.events, song: L.song, worthy: L.worthy,
    caps: shots.map(x => x.cap),
  };
  // rycina: budowle (na koniec gry wszystkie, po wieczorze tylko widziane), bitwy i ruiny z kroniki, kurhany, trasa
  const nationTeams = new Set(s.nations.map(n => n.team));
  const rulers = s.names.map((n, t) => t).filter(t => !nationTeams.has(t) && !NOT_RULERS.has(s.names[t]) && s.buildings.some(b => b.team === t));
  const vis = o.evening ? s.vision : null;
  const known = vis ? (x: number, y: number) => vis.isExplored(x, y) : undefined;
  const inRange = (t: number) => !o.evening || (t >= o.evening.from - 1 && t <= o.evening.to + 1);
  // latopis wieczoru: wycinek świata z poznanymi ziemiami (kwadrat z marginesem), żeby rycina nie była pustym rombem
  let region: { x0: number; y0: number; L: number } | undefined;
  if (known) {
    const S = s.world.size, st = Math.max(2, Math.floor(S / 128));
    // kwantyle zamiast skrajów: daleki rekonesans (zwiadowca, wieść z mapą) nie zmniejsza całej ryciny; własne grody zawsze w kadrze
    const xs: number[] = [], ys: number[] = [];
    for (let y = 0; y < S; y += st) for (let x = 0; x < S; x += st) if (known(x, y)) { xs.push(x); ys.push(y); }
    if (xs.length) {
      xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
      const q = (v: number[], f: number) => v[Math.min(v.length - 1, Math.floor(v.length * f))];
      let x1 = q(xs, 0.04), x2 = q(xs, 0.96), y1 = q(ys, 0.04), y2 = q(ys, 0.96);
      for (const b of s.buildings) if (b.team === me && (b.kind === 'townhall' || b.kind === 'forteca' || b.kind === 'warownia')) { x1 = Math.min(x1, b.x); x2 = Math.max(x2, b.x + b.size); y1 = Math.min(y1, b.y); y2 = Math.max(y2, b.y + b.size); }
      const L = Math.min(S, Math.max(40, Math.max(x2 - x1, y2 - y1) + 20)), cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
      region = { x0: Math.round(Math.max(0, Math.min(S - L, cx - L / 2))), y0: Math.round(Math.max(0, Math.min(S - L, cy - L / 2))), L };
    }
  }
  const map = drawRycina({ region,
    world: s.world, rulers, color: t => TEAM_COLORS[s.color(t)] ?? '#8a6a3a',
    buildings: s.buildings.filter(b => b.done !== false && (!known || known(b.x, b.y))),
    battles: entries.filter(e => e.k === 'battle' && e.x !== undefined && e.w >= 2 && inRange(e.t)).map(e => ({ x: e.x!, y: e.y!, w: e.w })),
    ruins: entries.filter(e => e.k === 'fall' && e.s === 'townhall' && e.x !== undefined).map(e => ({ x: e.x!, y: e.y! })),
    barrows: s.barrows.filter(b => !known || known(Math.floor(b.x), Math.floor(b.y))).map(b => ({ x: b.x, y: b.y })),
    track: chw.track, known,
  }, 800);
  const imgs = (await Promise.all(shots.slice(0, 2).map(x => bitmap(x.img)))).filter(Boolean) as CanvasImageSource[];
  const page = drawLatopis(card, map, imgs, 'pion');
  const th = document.createElement('canvas'); th.width = 270; th.height = 338; th.getContext('2d')!.drawImage(page, 0, 0, 270, 338);
  const [mapB, thumbB] = await Promise.all([toBlob(map, 0.8), toBlob(th, 0.8)]);
  const row: AlbumRow<LatopisCard> = {
    id: card.id, when: card.when, card, map: mapB, thumb: thumbB, shots: shots.map(x => ({ ...x })),
    size: (mapB?.size ?? 0) + (thumbB?.size ?? 0) + shots.reduce((a, x) => a + x.img.size, 0),
  };
  try { await albumPut(row); } catch (e) { console.warn('Album: zapis nieudany', e); }
  return { card, map, shots, row };
}

// ---------- okna ----------

type El = <K extends keyof HTMLElementTagNameMap>(tag: K, props?: Record<string, unknown>, ...kids: (Node | string)[]) => HTMLElementTagNameMap[K];

export class AlbumUI {
  private shown: { row: AlbumRow<LatopisCard>; map: CanvasImageSource | null; imgs: CanvasImageSource[]; fmt: Format; page: HTMLCanvasElement } | null = null;
  /** 0.68: stronica na pełnym ekranie z powiększaniem palcami (telefon). */
  readonly zoom = new Powieksz();
  constructor(private $: (id: string) => HTMLElement, private el: El, private modal: (box: HTMLElement, on: boolean) => void, private tip: (t: string) => void) {
    $('latImg').addEventListener('click', () => { if (this.shown) this.zoom.show(this.shown.page); });
    $('albumClose').addEventListener('click', () => modal($('albumBox'), false));
    $('latClose').addEventListener('click', () => { this.zoom.close(); modal($('latBox'), false); });
    $('latShare').addEventListener('click', () => void this.share());
    $('latFmt').addEventListener('click', () => { if (this.shown) { this.shown.fmt = this.shown.fmt === 'pion' ? 'poziom' : 'pion'; this.redraw(); } });
    $('latDel').addEventListener('click', async () => {
      if (!this.shown || !confirm('Usunąć tę partię z Albumu?')) return;
      await albumDelete(this.shown.row.id).catch(() => undefined);
      modal($('latBox'), false); void this.openAlbum();
    });
  }

  /** Lista partii w Albumie (miniatury stronic). */
  async openAlbum() {
    const box = this.$('albumList'), el = this.el;
    box.replaceChildren(el('p', { className: 'sub', textContent: 'Wczytuję…' }));
    this.modal(this.$('albumBox'), true);
    let rows: AlbumRow<LatopisCard>[] = [];
    try { rows = await albumList<LatopisCard>(); } catch { /* bez IndexedDB */ }
    box.replaceChildren();
    if (!rows.length) { box.append(el('p', { className: 'sub', textContent: 'Album jest pusty. Po każdej skończonej grze (i po każdym wieczorze Korony w sesjach) trafia tu latopis z mapą i kadrami wielkich chwil.' })); return; }
    const bytes = rows.reduce((a, r) => a + r.size, 0);
    this.$('albumInfo').textContent = `${rows.length} ${rows.length === 1 ? 'partia' : rows.length % 10 >= 2 && rows.length % 10 <= 4 && (rows.length % 100 < 12 || rows.length % 100 > 14) ? 'partie' : 'partii'} · ${(bytes / 1024 / 1024).toFixed(1)} MB · najstarsze znikają, gdy jest ich więcej niż 24.`;
    for (const r of rows) {
      const b = el('button', { type: 'button', className: 'acard', title: r.card.heading });
      const im = el('img', { alt: r.card.heading });
      if (r.thumb) { const u = URL.createObjectURL(r.thumb); im.src = u; im.onload = () => URL.revokeObjectURL(u); }
      b.append(im, el('b', { textContent: r.card.heading }), el('small', { textContent: `${new Date(r.when).toLocaleDateString('pl-PL')} · ${r.card.sub.split(' · ')[0]}${r.shots.length ? ` · kadry: ${r.shots.length}` : ''}` }));
      b.addEventListener('click', () => void this.openRow(r));
      box.append(b);
    }
  }

  /** Okno latopisu z Albumu (albo świeżo po grze). */
  async openRow(row: AlbumRow<LatopisCard>, map?: HTMLCanvasElement) {
    await fontsReady();
    const m = map ?? await bitmap(row.map);
    const imgs = (await Promise.all(row.shots.map(x => bitmap(x.img)))).filter(Boolean) as CanvasImageSource[];
    this.shown = { row, map: m, imgs, fmt: 'pion', page: document.createElement('canvas') };
    this.redraw();
    // kadry pod stronicą
    const sh = this.$('latShots'), el = this.el;
    sh.replaceChildren(...row.shots.map((x, i) => {
      const f = el('figure', {}); const c = document.createElement('canvas'); c.width = 400; c.height = 300;
      if (imgs[i]) c.getContext('2d')!.drawImage(imgs[i], 0, 0, 400, 300);
      f.append(c, el('figcaption', { textContent: x.cap }));
      f.addEventListener('click', () => void shareImage(c, `Korona ${x.cap}`, `Korona: ${x.cap}`));
      return f;
    }));
    sh.hidden = !row.shots.length;
    this.modal(this.$('latBox'), true);
  }

  private redraw() {
    const s = this.shown; if (!s) return;
    s.page = drawLatopis(s.row.card, s.map, s.imgs.slice(0, s.fmt === 'pion' ? 2 : 1), s.fmt);
    this.$('latImg').replaceChildren(s.page);
    this.$('latImg').classList.toggle('poziom', s.fmt === 'poziom');
    this.$('latFmt').textContent = s.fmt === 'pion' ? 'Wersja pozioma' : 'Wersja pionowa';
  }

  private async share() {
    const s = this.shown; if (!s) return;
    const r = await shareImage(s.page, `Latopis ${s.row.card.heading}`, `Korona: ${s.row.card.heading}`, s.row.card.song.slice(0, 2).join('\n'));
    if (r === 'file') this.tip('Latopis zapisany jako obrazek PNG');
  }

  /** Podgląd stronicy w oknie końca gry (klik: pełne okno latopisu). */
  preview(box: HTMLElement, p: Pamiatka, imgs?: CanvasImageSource[]) {
    void imgs;
    const page = drawLatopis(p.card, p.map, [], 'pion');
    box.replaceChildren(page);
    box.hidden = false;
    box.onclick = () => void this.openRow(p.row, p.map);
    // z kadrami (asynchronicznie dekodowane)
    void Promise.all(p.shots.slice(0, 2).map(x => bitmap(x.img))).then(list => {
      const ok = list.filter(Boolean) as CanvasImageSource[];
      if (ok.length) box.replaceChildren(drawLatopis(p.card, p.map, ok, 'pion'));
    });
  }

  async shareRow(p: Pamiatka) {
    await this.openRow(p.row, p.map);
    await this.share();
  }
}
