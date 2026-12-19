// Świat gry: dane kafelków trzymane w chunkach 32×32, generowanych dopiero przy pierwszym użyciu.
import { MapGen, MapParams } from './mapgen';
import { O, T, TERRAIN, objectBlocks, isWaterLevel } from './terrain';

export const CHUNK = 32;
/** Bit w masce przejścia: liczymy drogę statku (po wodzie) zamiast pieszej. */
export const NAVAL = 1 << 30;
/** Bit w masce przejścia: droga omija Nawię (martwa ziemia i zgnilizna liczą się trzy razy drożej). */
export const AVOID = 1 << 29;
/** Bit w masce przejścia (0.69.1): droga omija zagrody (ich kafelki liczą się cztery razy drożej), żeby ludzie nie chodzili na skróty przez płot. */
export const PENS = 1 << 28;
const CHUNK_AREA = CHUNK * CHUNK;
const CW = CHUNK + 1;

export interface ChunkData {
  terrain: Uint8Array;
  /** Wysokości narożników kafelków ((CHUNK+1)², w poziomach); kafelek to łagodna powierzchnia między nimi. */
  corners: Float32Array;
  obj: Uint8Array;
  look: Uint8Array;
  /** Zajęte przez budynek: 0 wolne, 1 zablokowane, 2 + t brama drużyny t (przechodzą ona i jej sojusznicy). */
  block: Uint8Array;
  /** Wysokość kafelka (średnia narożników), liczona raz: A* pyta o nią miliony razy. */
  h: Float32Array;
  /** Rośnie przy każdej zmianie: renderer wie, że trzeba odświeżyć podręczny obraz. */
  revision: number;
}

export class World {
  readonly size: number;
  /** Kafelki zagród (0.69.1; liczone z budynków, nie zapisywane): tylko do kosztu drogi z bitem PENS. */
  pens: Uint8Array | null = null;
  setPen(x: number, y: number, on: boolean) {
    if (!this.inBounds(x, y)) return;
    if (!this.pens) { if (!on) return; this.pens = new Uint8Array(this.size * this.size); }
    this.pens[y * this.size + x] = on ? 1 : 0;
  }
  /** Wołane, gdy zmienia się przejezdność kafelka (budynek, wycięte drzewo): unieważnia zgrubną siatkę dróg. */
  onPass: ((x: number, y: number) => void) | null = null;
  readonly chunksPerSide: number;
  readonly gen: MapGen;
  private chunks: (ChunkData | undefined)[];
  private made = 0;
  generatedTiles = 0;
  /** Wszystkie zmiany obiektów od początku gry i te od ostatniej migawki (dla sieci). */
  readonly changed = new Map<number, number>();
  dirty: number[] = [];

  constructor(readonly params: MapParams) {
    this.size = params.size;
    this.chunksPerSide = Math.ceil(params.size / CHUNK);
    this.gen = new MapGen(params);
    this.chunks = new Array(this.chunksPerSide * this.chunksPerSide);
  }

  get chunkCount(): number { return this.made; }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.size && y < this.size;
  }

  chunk(cx: number, cy: number): ChunkData {
    const key = cy * this.chunksPerSide + cx;
    let c = this.chunks[key];
    if (!c) {
      c = this.generateChunk(cx, cy);
      this.chunks[key] = c;
      this.made++;
    }
    return c;
  }

  hasChunk(cx: number, cy: number): boolean {
    return !!this.chunks[cy * this.chunksPerSide + cx];
  }

  /** Gotowy chunk policzony gdzie indziej (wątek generujący): ten sam wynik co generateChunk. */
  adopt(key: number, d: Pick<ChunkData, 'terrain' | 'corners' | 'obj' | 'look' | 'h'>) {
    if (this.chunks[key]) return;
    this.chunks[key] = { terrain: d.terrain, corners: d.corners, obj: d.obj, look: d.look, h: d.h, block: new Uint8Array(CHUNK_AREA), revision: 0 };
    this.made++; this.generatedTiles += CHUNK_AREA;
  }
  /** Klucze chunków jeszcze nie wygenerowanych. */
  missing(): number[] {
    const out: number[] = [];
    for (let k = 0; k < this.chunks.length; k++) if (!this.chunks[k]) out.push(k);
    return out;
  }
  /** Wygenerowanie chunka o kluczu (dla wątku generującego). */
  make(key: number): ChunkData { return this.chunk(key % this.chunksPerSide, Math.floor(key / this.chunksPerSide)); }

  private generateChunk(cx: number, cy: number): ChunkData {
    const c: ChunkData = {
      terrain: new Uint8Array(CHUNK_AREA), corners: new Float32Array(CW * CW),
      obj: new Uint8Array(CHUNK_AREA), look: new Uint8Array(CHUNK_AREA),
      block: new Uint8Array(CHUNK_AREA), h: new Float32Array(CHUNK_AREA), revision: 0,
    };
    const x0 = cx * CHUNK, y0 = cy * CHUNK;
    for (let ly = 0; ly < CHUNK; ly++) {
      for (let lx = 0; lx < CHUNK; lx++) {
        const x = x0 + lx, y = y0 + ly;
        if (x >= this.size || y >= this.size) continue;
        const t = this.gen.tile(x, y);
        const i = ly * CHUNK + lx;
        c.terrain[i] = t.terrain; c.obj[i] = t.obj; c.look[i] = t.look;
      }
    }
    // narożniki: przy wodzie i na brzegu mapy poziom 0, gdzie indziej łagodny teren z generatora
    const water = (x: number, y: number): boolean => {
      if (!this.inBounds(x, y)) return true;
      const t = x >= x0 && y >= y0 && x < x0 + CHUNK && y < y0 + CHUNK ? c.terrain[(y - y0) * CHUNK + (x - x0)] : this.gen.base(x, y).terrain;
      return isWaterLevel(t);
    };
    for (let j = 0; j < CW; j++) for (let i = 0; i < CW; i++) {
      const x = x0 + i, y = y0 + j;
      const wet = water(x - 1, y - 1) || water(x, y - 1) || water(x - 1, y) || water(x, y);
      c.corners[j * CW + i] = wet ? 0 : this.gen.cornerLevel(x, y);
    }
    for (let j = 0; j < CHUNK; j++) for (let i = 0; i < CHUNK; i++) {
      const k = j * CW + i;
      c.h[j * CHUNK + i] = (c.corners[k] + c.corners[k + 1] + c.corners[k + CW] + c.corners[k + CW + 1]) / 4;
    }
    this.generatedTiles += CHUNK_AREA;
    return c;
  }

  /** Wysokość narożnika kafelków (x, y ∈ 0..size). */
  corner(x: number, y: number): number {
    x = Math.max(0, Math.min(this.size, x)); y = Math.max(0, Math.min(this.size, y));
    const cx = Math.min(this.chunksPerSide - 1, Math.floor(x / CHUNK)), cy = Math.min(this.chunksPerSide - 1, Math.floor(y / CHUNK));
    return this.chunk(cx, cy).corners[(y - cy * CHUNK) * CW + (x - cx * CHUNK)];
  }

  /** Wysokość powierzchni w dowolnym punkcie (kafelki jako współrzędne zmiennoprzecinkowe). */
  surface(fx: number, fy: number): number {
    const x = Math.max(0, Math.min(this.size - 1e-6, fx)), y = Math.max(0, Math.min(this.size - 1e-6, fy));
    const ix = Math.floor(x), iy = Math.floor(y), u = x - ix, v = y - iy;
    const a = this.corner(ix, iy), b = this.corner(ix + 1, iy), c = this.corner(ix, iy + 1), d = this.corner(ix + 1, iy + 1);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }

  /** Średnia wysokość podstawy n×n i jej nierówność (różnica skrajnych narożników). */
  footprint(x: number, y: number, n: number): { h: number; uneven: number } {
    let sum = 0, lo = Infinity, hi = -Infinity;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const h = this.corner(x + i, y + j); sum += h; lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
    return { h: sum / ((n + 1) * (n + 1)), uneven: hi - lo };
  }

  private at(x: number, y: number): [ChunkData, number] {
    const c = this.chunk(Math.floor(x / CHUNK), Math.floor(y / CHUNK));
    return [c, (y % CHUNK) * CHUNK + (x % CHUNK)];
  }

  terrain(x: number, y: number): number {
    if (!this.inBounds(x, y)) return 0;
    const [c, i] = this.at(x, y); return c.terrain[i];
  }

  /** Wysokość kafelka: średnia z jego czterech narożników. */
  height(x: number, y: number): number {
    if (!this.inBounds(x, y)) return 0;
    const [c, i] = this.at(x, y); return c.h[i];
  }

  obj(x: number, y: number): number {
    if (!this.inBounds(x, y)) return O.NONE;
    const [c, i] = this.at(x, y); return c.obj[i];
  }

  look(x: number, y: number): number {
    if (!this.inBounds(x, y)) return 0;
    const [c, i] = this.at(x, y); return c.look[i];
  }

  setObj(x: number, y: number, o: number): void {
    if (!this.inBounds(x, y)) return;
    const [c, i] = this.at(x, y);
    if (c.obj[i] !== o) {
      c.obj[i] = o; c.revision++;
      this.onPass?.(x, y);
      const k = y * this.size + x;
      this.changed.set(k, o); this.dirty.push(k);
    }
  }

  /** true/false: budynek albo wolne; liczba: brama drużyny o tym numerze. */
  setBlock(x: number, y: number, v: boolean | number): void {
    if (!this.inBounds(x, y)) return;
    const [c, i] = this.at(x, y);
    c.block[i] = v === true ? 1 : v === false ? 0 : 2 + v;
    c.revision++;
    this.onPass?.(x, y);
  }

  blockAt(x: number, y: number): number {
    if (!this.inBounds(x, y)) return 1;
    const [c, i] = this.at(x, y); return c.block[i];
  }

  /**
   * Koszt wejścia na kafelek; 0 oznacza przeszkodę. `pass`: maska bitowa drużyn, których bramy są otwarte
   * dla idącego (on sam i jego sojusznicy); 0 = wszystkie bramy zamknięte.
   */
  /** Zima: płycizny, brody i jeziora skute lodem (przejście pieszo, statki stoją). */
  frozen = false;
  /** Czy kafelek zamarza zimą: płycizna, bród albo głęboka woda jeziora (nie morza). */
  freezes(t: number, x: number, y: number): boolean { return t === T.SHALLOW || t === T.FORD || (t === T.DEEP && this.lakeAt(x, y)); }
  /** Koszt przejścia przez teren z uwzględnieniem lodu. */
  tcost(t: number, x: number, y: number): number { return this.frozen && this.freezes(t, x, y) ? 1.4 : TERRAIN[t].cost; }
  /**
   * Jeziora: zbiorniki wody, które nie sięgają brzegu mapy i są nie większe niż 1/30 mapy (liczone raz, przy pierwszym pytaniu).
   * Tylko mapy do 512×512: na większych przeszukanie całej wody trwałoby za długo; tam zamarzają płycizny i brody.
   */
  private lakes: Uint8Array | null = null;
  lakeAt(x: number, y: number): boolean {
    if (this.size > 512 || !this.inBounds(x, y)) return false;
    if (!this.lakes) this.lakes = this.findLakes();
    return this.lakes[y * this.size + x] === 1;
  }
  private findLakes(): Uint8Array {
    const S = this.size, mask = new Uint8Array(S * S), seen = new Uint8Array(S * S), q = new Int32Array(S * S);
    const wet = (k: number) => { const t = this.terrain(k % S, (k / S) | 0); return t === T.DEEP || t === T.SHALLOW || t === T.FORD; };
    const max = (S * S) / 30;
    for (let k0 = 0; k0 < S * S; k0++) {
      if (seen[k0] || !wet(k0)) continue;
      let head = 0, tail = 0, edge = false;
      q[tail++] = k0; seen[k0] = 1;
      while (head < tail) {
        const k = q[head++], x = k % S, y = (k / S) | 0;
        if (x === 0 || y === 0 || x === S - 1 || y === S - 1) edge = true;
        if (x > 0 && !seen[k - 1] && wet(k - 1)) { seen[k - 1] = 1; q[tail++] = k - 1; }
        if (x < S - 1 && !seen[k + 1] && wet(k + 1)) { seen[k + 1] = 1; q[tail++] = k + 1; }
        if (y > 0 && !seen[k - S] && wet(k - S)) { seen[k - S] = 1; q[tail++] = k - S; }
        if (y < S - 1 && !seen[k + S] && wet(k + S)) { seen[k + S] = 1; q[tail++] = k + S; }
      }
      if (!edge && tail <= max) for (let i = 0; i < tail; i++) mask[q[i]] = 1;
    }
    return mask;
  }
  walkCost(x: number, y: number, pass = 0): number {
    if (pass & NAVAL) return this.sailCost(x, y);
    if (!this.inBounds(x, y)) return 0;
    const [c, i] = this.at(x, y);
    const b = c.block[i];
    if ((b && !(b >= 2 && (pass >> (b - 2)) & 1)) || objectBlocks(c.obj[i])) return 0;
    const t = c.terrain[i];
    const cost = pass & AVOID && (t === T.ASH || t === T.ROT) ? TERRAIN[t].cost * 3 : this.tcost(t, x, y);
    return pass & PENS && this.pens !== null && this.pens[y * this.size + x] ? cost * 4 : cost;
  }

  /** Koszt wpłynięcia statku na kafelek (0: ląd, lód, budowla albo ławica ryb). */
  sailCost(x: number, y: number): number {
    if (!this.inBounds(x, y)) return 0;
    const [c, i] = this.at(x, y);
    const t = c.terrain[i];
    if ((t !== T.DEEP && t !== T.SHALLOW && t !== T.FORD) || c.block[i] || objectBlocks(c.obj[i])) return 0;
    if (this.frozen && this.freezes(t, x, y)) return 0;
    return t === T.DEEP ? 1 : t === T.SHALLOW ? 1.15 : 1.6;
  }

  /** Ruch między sąsiednimi kafelkami: zbocze stromsze niż 1 poziom na kafelek jest nie do przejścia. */
  canStep(x0: number, y0: number, x1: number, y1: number, pass = 0): boolean {
    if (pass & NAVAL) return this.sailCost(x1, y1) > 0;
    if (x1 < 0 || y1 < 0 || x1 >= this.size || y1 >= this.size) return false;
    const c = this.chunk(x1 >> 5, y1 >> 5), i = (y1 & 31) * CHUNK + (x1 & 31);
    const b = c.block[i];
    if ((b && !(b >= 2 && (pass >> (b - 2)) & 1)) || objectBlocks(c.obj[i]) || this.tcost(c.terrain[i], x1, y1) === 0) return false;
    return Math.abs(c.h[i] - this.height(x0, y0)) <= 1;
  }
}
