// 0.67: wielkie chwile w kadrze i trasa wypraw. Klient patrzy na nowe wpisy kroniki (upadek grodu, śmierć króla,
// zjednoczenie, epoka, koniec gry albo wieczoru) i na bitwy w kadrze, a w ważnej chwili prosi o kadr. Zrzut robi
// pętla klatki tuż po narysowaniu sceny (WebGL bez preserveDrawingBuffer: obraz jest ważny tylko w tej chwili):
// dwa drawImage do małego płótna 400×300 i asynchroniczne kodowanie WebP. Najwyżej MAX kadrów na partię, co najmniej
// GAP sekund gry odstępu; słabsze ustępują ważniejszym. Kadry i trasa trwającej gry są w IndexedDB (magazyn kadry).
import type { ChronEntry } from '../sim/chronicle';
import type { Unit } from '../sim/game';
import { UNITS } from '../sim/rules';
import { miejsceKonca } from '../sim/latopis';
import { KadryRow, kadryDelete, kadryGet, kadryPut } from './saves';

/** p: kadr z miejscem zdarzenia (0.68: także kadr końca przesunięty na miejsce ostatniej bitwy). */
export interface Shot { t: number; k: string; w: number; cap: string; img: Blob; p?: 1; }

/** Najwięcej kadrów na partię, odstęp między kadrami (s gry), czas czekania na spojrzenie gracza (ms). */
export const MAX = 8;
const GAP = 45, WAIT = 20000, SHOT_W = 400, SHOT_H = 300;
/** Bitwa w kadrze: tylu walczących (co najmniej dwóch stron) i sprawdzanie co tyle sekund. */
const FIGHT_N = 12, FIGHT_EVERY = 2;
/** Trasa wypraw: próbka co tyle sekund gry; wojsko dalej niż FAR pól od własnego grodu, co najmniej MIN_ARMY żołnierzy. */
const TRACK_EVERY = 20, FAR = 25, MIN_ARMY = 5, TRACK_MAX = 240;

const ERA = ['Osada', 'Gród', 'Księstwo', 'Królestwo', 'Korona'];

/** go: kadr w miejscu (x, y) niezależnie od tego, gdzie patrzy gracz: pętla klatki na chwilę przesuwa tam kamerę. */
interface Want { k: string; w: number; cap: string; x?: number; y?: number; until: number; t: number; now: boolean; go?: boolean; }

export interface ChwileView {
  me: number; time: number; names: string[]; chronicle: ChronEntry[];
  units: Unit[]; buildings: { kind: string; team: number; x: number; y: number; size: number }[];
  outcome: 'win' | 'lose' | null;
  /** 0.68: poznane ziemie (mgła): kadr końca wieczoru tylko w poznanym miejscu. */
  known?: (x: number, y: number) => boolean;
}

export class Chwile {
  key = '';
  shots: Shot[] = [];
  track: [number, number][][] = [];
  private want: Want | null = null;
  private lastId = 0;
  private lastShot = -1e9;
  /** Waga ostatniego kadru (ważniejsza chwila tuż po słabszej może go zastąpić). */
  private lastW = 0;
  private fightAt = 0;
  private trackAt = -1e9;
  private away = false;
  private pending: Promise<void> | null = null;
  private dirty = false;
  private saveAt = 0;
  private cnv: HTMLCanvasElement | null = null;
  private cnv2: HTMLCanvasElement | null = null;
  /** Ile ms zajął ostatni zrzut (dla pomiaru w testach). */
  lastMs = 0;
  /** Pomiar: [ms terenu w klatce, czy teren szedł przez gpu()]. */
  lastParts: number[] = [];
  /** Wyłączone (powtórka, widz). */
  off = false;

  /** Nowa albo wczytana gra: klucz gry; kadry tej samej gry wracają z IndexedDB. */
  begin(key: string, time: number, chronicle: ChronEntry[]) {
    const same = key === this.key && !this.off;
    this.off = false;
    // stare wpisy kroniki (wczytany zapis) nie robią kadrów
    this.lastId = chronicle.reduce((m, e) => Math.max(m, e.id), 0);
    // ta sama gra wczytana z zapisu: kadry z „przyszłości” wczytanego zapisu odpadają
    if (same) { this.shots = this.shots.filter(s => s.t <= time + 1); this.want = null; return; }
    this.key = key; this.shots = []; this.track = []; this.want = null; this.lastShot = -1e9; this.lastW = 0; this.trackAt = -1e9; this.away = false;
    void kadryGet(key).then(r => {
      if (!r || this.key !== key) return;
      // kadry z dalszej części gry niż wczytany zapis nie pasują (gra poszła inaczej)
      this.shots = r.shots.filter(s => s.t <= time + 1).concat(this.shots).slice(0, MAX);
      if (time > 60) this.track = r.track.map(s => s.slice()).filter(s => s.length);
      this.lastShot = Math.max(this.lastShot, ...this.shots.map(s => s.t));
    }).catch(() => { /* bez IndexedDB: tylko w pamięci */ });
  }

  /** Prośba o kadr (np. koniec gry): now — od razu, gdziekolwiek patrzy gracz; go (z at) — w miejscu at (kamera jedzie tam na jedną klatkę). */
  request(k: string, w: number, cap: string, time: number, at?: [number, number], now = false, go = false) {
    if (this.off) return;
    if (this.want && this.want.w > w) return;
    if (!now && time - this.lastShot < GAP && w < 4 && w <= this.lastW) return;
    if (!this.room(w)) return;
    this.want = { k, w, cap, x: at?.[0], y: at?.[1], until: performance.now() + (now ? 8000 : WAIT), t: time, now, go: go && !!at };
  }

  /** Czy jest miejsce na kadr o wadze w (pełny album: wypiera najsłabszy, jeśli słabszy). */
  private room(w: number) { return this.shots.length < MAX || this.shots.some(s => s.w < w); }

  /** Co ok. 0,2 s z pętli interfejsu: nowe wpisy kroniki, bitwa w kadrze, trasa wypraw. */
  observe(v: ChwileView, view: { cx: number; cy: number; r: number }, seen: (u: Unit) => boolean) {
    if (this.off || !this.key) return;
    for (const e of v.chronicle) {
      if (e.id <= this.lastId) continue;
      this.lastId = Math.max(this.lastId, e.id);
      // wpisy sprzed chwili (gra sieciowa: kronika przychodzi po wejściu) nie robią kadrów
      if (e.t >= v.time - 30) this.onEntry(e, v);
    }
    // bitwa w toku w kadrze
    if (v.time - this.fightAt >= FIGHT_EVERY && !v.outcome) {
      this.fightAt = v.time;
      const teams = new Set<number>(); let n = 0;
      for (const u of v.units) {
        if (!u.working || u.moving || u.type === 'peasant') continue;
        const d = UNITS[u.type]; if (!d || d.animal || !d.atk) continue;
        if (Math.abs(u.x - view.cx) > view.r || Math.abs(u.y - view.cy) > view.r || !seen(u)) continue;
        n++; teams.add(u.team);
      }
      if (n >= FIGHT_N && teams.size >= 2) this.request('bitwa', n >= 30 ? 3 : 2, n >= 30 ? 'Wielka bitwa' : 'Bitwa', v.time, [view.cx, view.cy]);
    }
    // trasa wypraw: środek wojska daleko od własnego grodu
    if (v.time - this.trackAt >= TRACK_EVERY) {
      this.trackAt = v.time;
      const halls = v.buildings.filter(b => b.team === v.me && (b.kind === 'townhall' || b.kind === 'forteca' || b.kind === 'warownia'));
      let sx = 0, sy = 0, n = 0;
      for (const u of v.units) {
        if (u.team !== v.me || u.type === 'peasant') continue;
        const d = UNITS[u.type]; if (!d || d.animal || !d.atk) continue;
        if (halls.some(b => (b.x + b.size / 2 - u.x) ** 2 + (b.y + b.size / 2 - u.y) ** 2 < FAR * FAR)) continue;
        sx += u.x; sy += u.y; n++;
      }
      if (n >= MIN_ARMY) {
        const p: [number, number] = [Math.round(sx / n), Math.round(sy / n)];
        if (this.away && this.track.length) {
          const seg = this.track[this.track.length - 1], last = seg[seg.length - 1];
          if (!last || Math.hypot(last[0] - p[0], last[1] - p[1]) >= 6) seg.push(p);
        } else {
          // początek wyprawy: od najbliższego grodu
          const h = halls.sort((a, b) => Math.hypot(a.x - p[0], a.y - p[1]) - Math.hypot(b.x - p[0], b.y - p[1]))[0];
          this.track.push(h ? [[h.x + h.size / 2, h.y + h.size / 2], p] : [p]);
        }
        this.away = true; this.dirty = true;
        while (this.track.reduce((s, q) => s + q.length, 0) > TRACK_MAX && this.track.length > 1) this.track.shift();
      } else this.away = false;
    }
    if (this.dirty && performance.now() - this.saveAt > 30000) this.persist();
  }

  private onEntry(e: ChronEntry, v: ChwileView) {
    const mine = !!e.tm?.includes(v.me), at: [number, number] | undefined = e.x !== undefined ? [e.x, e.y!] : undefined;
    const nm = (t?: number) => (t !== undefined && t >= 0 ? v.names[t] ?? '' : '');
    switch (e.k) {
      case 'fall': if (e.s === 'townhall' || e.s === 'nekropolia') this.request('fall', 4, e.s === 'nekropolia' ? 'Upadek Nekropolii' : 'Upadek grodu', v.time, at); break;
      case 'king': this.request('king', 4, 'Śmierć króla', v.time, at); break;
      case 'unity': this.request('unity', 4, `Zjednoczenie: ${nm(e.tm?.[0])}`.slice(0, 32), v.time, undefined, true); break;
      case 'epoch': if (mine && (e.n?.[0] ?? 0) >= 1) this.request('epoch', 2, `Epoka: ${ERA[e.n![0]] ?? ''}`, v.time, undefined, true); break;
      case 'hero': if (mine) this.request('hero', 3, `Poległ ${e.nm ?? 'bohater'}`.slice(0, 32), v.time, at); break;
      case 'boss': if (mine) this.request('boss', 3, 'Potwór ubity', v.time, at); break;
      case 'build': if (mine && e.s === 'forteca') this.request('build', 1, 'Forteca', v.time, at); break;
      // 0.68: koniec wieczoru w miejscu ostatniego ważnego zdarzenia wieczoru (a nie tam, gdzie akurat patrzy gracz)
      case 'session': if (!e.n?.[1]) { const sp = miejsceKonca(v.chronicle, v.me, { from: v.time - 1800, known: v.known }); this.request('session', 5, `Koniec wieczoru ${e.n?.[0] ?? ''}`, v.time, sp ?? undefined, true, !!sp); } break;
      default: break;
    }
  }

  /** Czy czeka prośba o kadr (tani test w każdej klatce). */
  get wanted() { return !!this.want && !this.pending && !this.off; }
  /** 0.68: miejsce, do którego pętla klatki ma na chwilę przesunąć kamerę (kadr końca), albo null. */
  get goTo(): [number, number] | null { const w = this.want; return w?.go && w.x !== undefined && this.wanted ? [w.x, w.y!] : null; }

  /** Z pętli klatki, tuż po narysowaniu sceny: czy zrobić kadr teraz. onScreen: czy miejsce zdarzenia jest w kadrze. */
  ready(onScreen: (x: number, y: number) => boolean): boolean {
    const w = this.want;
    if (!w || this.pending) return false;
    if (performance.now() > w.until) { this.want = null; return false; }
    return w.now || w.go || w.x === undefined || onScreen(w.x, w.y!);
  }

  /** Zrzut kadru: środek widoku (4:3) z dwóch płócien (teren WebGL i warstwa 2D) do 400×300, WebP w tle.
   *  W klatce tylko to, co nie czeka na kartę graficzną: teren idzie przez gpu() (blit i asynchroniczny odczyt,
   *  terrain.grab), warstwa 2D jednym drawImage do małego płótna. Złożenie i kodowanie dzieją się poza klatką.
   *  Bez gpu() (komputer z wygładzaniem krawędzi): migawki createImageBitmap, a w ostateczności drawImage w klatce. */
  capture(layers: HTMLCanvasElement[], gpu?: (sx: number, sy: number, sw: number, sh: number, ow: number, oh: number) => Promise<ImageData | null> | null) {
    const w = this.want; if (!w) return;
    this.want = null;
    const t0 = performance.now();
    const c = this.cnv ??= document.createElement('canvas'); c.width = SHOT_W; c.height = SHOT_H;
    const g = c.getContext('2d')!;
    // wycinek 4:3 ze środka, lekko przybliżony (85% krótszego boku), w pikselach danego płótna
    const crops = layers.filter(l => l.width && l.height).map(l => {
      let sw = l.width * 0.85, sh = sw * 0.75;
      if (sh > l.height * 0.85) { sh = l.height * 0.85; sw = sh / 0.75; }
      return { l, sx: Math.round((l.width - sw) / 2), sy: Math.round((l.height - sh) / 2), sw: Math.round(sw), sh: Math.round(sh) };
    });
    let snap: Promise<unknown> | null = null;
    const base = crops[0] && gpu ? gpu(crops[0].sx, crops[0].sy, crops[0].sw, crops[0].sh, SHOT_W, SHOT_H) : null;
    this.lastParts = [performance.now() - t0, base ? 1 : 0];
    if (base) {
      // warstwa 2D od razu do osobnego płótna (płótno 2D na karcie: kopia bez odczytu), teren dojdzie później
      const top = this.cnv2 ??= document.createElement('canvas'); top.width = SHOT_W; top.height = SHOT_H;
      const tg = top.getContext('2d')!;
      for (const k of crops.slice(1)) { try { tg.drawImage(k.l, k.sx, k.sy, k.sw, k.sh, 0, 0, SHOT_W, SHOT_H); } catch { /* płótno niedostępne */ } }
      snap = base.then(img => { if (img) g.putImageData(img, 0, 0); g.drawImage(top, 0, 0); });
    } else if (typeof createImageBitmap === 'function') {
      try {
        const ps = crops.map(k => createImageBitmap(k.l, k.sx, k.sy, k.sw, k.sh, { resizeWidth: SHOT_W, resizeHeight: SHOT_H, resizeQuality: 'medium' }).catch(() => null));
        snap = Promise.all(ps).then(bms => { for (const bm of bms) if (bm) { g.drawImage(bm, 0, 0, SHOT_W, SHOT_H); bm.close(); } });
      } catch { snap = null; }
    }
    if (!snap) for (const k of crops) { try { g.drawImage(k.l, k.sx, k.sy, k.sw, k.sh, 0, 0, SHOT_W, SHOT_H); } catch { /* płótno niedostępne */ } }
    this.lastMs = performance.now() - t0;
    const k = w.k, wt = w.w, cap = w.cap, t = w.t, placed = w.x !== undefined;
    // odstęp liczymy od chwili zrzutu (kodowanie trwa kilka klatek)
    this.lastShot = t; this.lastW = wt;
    this.pending = (snap ?? Promise.resolve())
      .then(() => { if (flat(g)) throw new Error('pusty kadr'); })
      .then(() => new Promise<Blob | null>(res => c.toBlob(b => res(b), 'image/webp', 0.72)))
      .then(b => (b && b.type === 'image/webp' ? b : new Promise<Blob | null>(res => c.toBlob(res, 'image/jpeg', 0.8))))
      .then(b => {
        if (!b) return;
        const shot: Shot = { t, k, w: wt, cap, img: b, ...(placed ? { p: 1 as const } : {}) };
        // ta sama chwila w lepszej odsłonie (bitwa → wielka bitwa): zastępuje słabszy kadr sprzed chwili
        const dup = this.shots.findIndex(s => s.k === k && s.w < wt && Math.abs(s.t - t) < GAP);
        if (dup >= 0) this.shots.splice(dup, 1);
        if (this.shots.length >= MAX) {
          // wypiera najsłabszy (przy równej wadze: najstarszy)
          let wi = 0; this.shots.forEach((s, i) => { if (s.w < this.shots[wi].w || (s.w === this.shots[wi].w && s.t < this.shots[wi].t)) wi = i; });
          if (this.shots[wi].w >= wt) return;
          this.shots.splice(wi, 1);
        }
        this.shots.push(shot); this.persist();
      })
      .catch(() => { /* bez kadru */ })
      .finally(() => { this.pending = null; });
  }

  /** Czeka na trwający zrzut (koniec gry: kadr zwycięstwa trafia do latopisu). */
  async flush(ms = 1500) {
    const t0 = performance.now();
    // czekamy klatkami (rAF), nie zegarem: przy ciężkich klatkach setTimeout bywa głodzony
    while ((this.want || this.pending) && performance.now() - t0 < ms) await new Promise(r => requestAnimationFrame(r));
  }

  /** Najlepsze kadry: najważniejsze pierwsze (do medalionów), potem w kolejności czasu. */
  best(from = -Infinity, to = Infinity): Shot[] {
    return this.shots.filter(s => s.t >= from - 1 && s.t <= to + 1).sort((a, b) => b.w - a.w || a.t - b.t);
  }

  persist() {
    if (!this.key) return;
    this.dirty = false; this.saveAt = performance.now();
    const row: KadryRow = { key: this.key, when: Date.now(), shots: this.shots.slice(), track: this.track.map(s => s.slice()) };
    void kadryPut(row).catch(() => { /* bez IndexedDB */ });
  }

  /** Koniec gry: kadry trafiły do Albumu, wpis kadrów znika. Wieczór: zostaje trasa, kadry z wieczoru znikają. */
  finish(evening: boolean) {
    if (evening) { this.shots = []; this.persist(); return; }
    const key = this.key;
    void kadryDelete(key).catch(() => { /* bez IndexedDB */ });
    this.shots = []; this.track = []; this.want = null; this.off = true;
  }
}

/** Kadr bez treści (pusty śnieg, morze, czerń przed wczytaniem terenu): mała wariancja jasności na siatce próbek. */
function flat(g: CanvasRenderingContext2D): boolean {
  try {
    const { data } = g.getImageData(0, 0, SHOT_W, SHOT_H);
    let n = 0, s = 0, s2 = 0;
    for (let y = 4; y < SHOT_H; y += 8) for (let x = 4; x < SHOT_W; x += 8) {
      const i = (y * SHOT_W + x) * 4, l = 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2];
      n++; s += l; s2 += l * l;
    }
    const m = s / n;
    return Math.sqrt(Math.max(0, s2 / n - m * m)) < 16;
  } catch { return false; }
}
