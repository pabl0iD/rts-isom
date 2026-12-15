// Mgła wojny: co widzi sojusz. Kafelek jest widoczny, gdy w tej turze odświeżania ma bieżący znacznik;
// dzięki temu nie trzeba czyścić całej siatki (2048² na mapie ultra) przy każdym przeliczeniu.

export interface SightSource { x: number; y: number; r: number; }

/** Stany kafelka dla interfejsu: nieodkryty, odkryty (pamiętany teren), widoczny teraz. */
export const FOG_HIDDEN = 0, FOG_EXPLORED = 1, FOG_VISIBLE = 2;

export class Vision {
  readonly stamp: Uint16Array;
  readonly explored: Uint8Array;
  cur = 1;
  /** Zmienia się po każdym przeliczeniu: renderer wie, kiedy odświeżyć teksturę mgły. */
  revision = 0;
  /** Wrogie budynki raz zobaczone: zostają na mapie jak w Tzarze, choć już ich nie widać. */
  readonly seenBuildings = new Set<number>();
  /** Granice obszaru zmienionego od ostatniego odczytu (do przesłania tylko kawałka tekstury). */
  dirty = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 };
  private discs = new Map<number, Int8Array>();
  private prevBox = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 };

  constructor(readonly size: number) {
    this.stamp = new Uint16Array(size * size);
    this.explored = new Uint8Array(size * size);
  }

  private disc(r: number): Int8Array {
    const R = Math.ceil(r);
    let d = this.discs.get(R);
    if (!d) {
      // dla każdego wiersza dy: połowa szerokości koła
      d = new Int8Array(2 * R + 1);
      for (let dy = -R; dy <= R; dy++) d[dy + R] = Math.floor(Math.sqrt(Math.max(0, (r + 0.5) ** 2 - dy * dy)));
      this.discs.set(R, d);
    }
    return d;
  }

  update(sources: Iterable<SightSource>) {
    const { size, stamp, explored } = this;
    if (++this.cur >= 65535) { this.cur = 1; stamp.fill(0); }
    const cur = this.cur;
    // obszar tej tury; razem z obszarem poprzedniej obejmuje też kafelki, które właśnie przestały być widoczne
    const box = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 };
    for (const s of sources) {
      const R = Math.ceil(s.r), cx = Math.floor(s.x), cy = Math.floor(s.y);
      const d = this.disc(s.r);
      for (let dy = -R; dy <= R; dy++) {
        const y = cy + dy;
        if (y < 0 || y >= size) continue;
        const hw = d[dy + R];
        const x0 = Math.max(0, cx - hw), x1 = Math.min(size - 1, cx + hw), row = y * size;
        for (let x = x0; x <= x1; x++) { stamp[row + x] = cur; explored[row + x] = 1; }
      }
      if (cx - R < box.x0) box.x0 = Math.max(0, cx - R);
      if (cy - R < box.y0) box.y0 = Math.max(0, cy - R);
      if (cx + R > box.x1) box.x1 = Math.min(size - 1, cx + R);
      if (cy + R > box.y1) box.y1 = Math.min(size - 1, cy + R);
    }
    for (const b of [box, this.prevBox]) {
      if (b.x1 < 0) continue;
      const d = this.dirty;
      d.x0 = Math.min(d.x0, b.x0); d.y0 = Math.min(d.y0, b.y0); d.x1 = Math.max(d.x1, b.x1); d.y1 = Math.max(d.y1, b.y1);
    }
    this.prevBox = box;
    this.revision++;
  }

  visible(x: number, y: number): boolean {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return false;
    return this.stamp[y * this.size + x] === this.cur;
  }

  /** Czy prostokąt (budynek) jest choć częściowo widoczny. */
  visibleRect(x: number, y: number, n: number): boolean {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (this.visible(x + i, y + j)) return true;
    return false;
  }

  isExplored(x: number, y: number): boolean {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return false;
    return this.explored[y * this.size + x] === 1;
  }

  state(i: number): number {
    return this.stamp[i] === this.cur ? FOG_VISIBLE : this.explored[i] ? FOG_EXPLORED : FOG_HIDDEN;
  }

  /** Odkrywa okrąg (mapa od mnichów albo beduinów). */
  exploreDisc(cx: number, cy: number, r: number) {
    const S = this.size;
    for (let y = Math.max(0, cy - r); y <= Math.min(S - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(S - 1, cx + r); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
      this.explored[y * S + x] = 1;
    }
    const d = this.dirty;
    d.x0 = Math.min(d.x0, cx - r); d.y0 = Math.min(d.y0, cy - r); d.x1 = Math.max(d.x1, cx + r); d.y1 = Math.max(d.y1, cy + r);
    this.revision++;
  }

  /** 0.63 (Wielka kartografia): cała mapa odkryta (teren), bez bieżącego widoku. */
  exploreAll() {
    this.explored.fill(1);
    this.dirty = { x0: 0, y0: 0, x1: this.size - 1, y1: this.size - 1 };
    this.revision++;
  }

  /** Odkrywa całą mapę (mgła wyłączona albo koniec gry). */
  revealAll() {
    this.explored.fill(1);
    this.stamp.fill(this.cur);
    this.dirty = { x0: 0, y0: 0, x1: this.size - 1, y1: this.size - 1 };
    this.revision++;
  }

  /** Odkryty teren jako krótki tekst (długości serii 0/1 w systemie 36-kowym), do zapisu gry. */
  exportExplored(): string {
    const e = this.explored, out: string[] = [];
    let cur = 0, run = 0;
    for (let i = 0; i < e.length; i++) {
      if (e[i] === cur) run++;
      else { out.push(run.toString(36)); cur = e[i]; run = 1; }
    }
    out.push(run.toString(36));
    return out.join(',');
  }

  loadExplored(s: string) {
    let i = 0, cur = 0;
    for (const part of s.split(',')) {
      const n = parseInt(part, 36) || 0;
      if (cur) this.explored.fill(1, i, Math.min(this.explored.length, i + n));
      i += n; cur ^= 1;
    }
    this.dirty = { x0: 0, y0: 0, x1: this.size - 1, y1: this.size - 1 };
  }

  takeDirty() {
    const d = this.dirty;
    this.dirty = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 };
    return d.x1 < 0 ? null : d;
  }
}
