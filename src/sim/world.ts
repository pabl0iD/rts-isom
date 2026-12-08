// Świat gry: dane kafelków trzymane w chunkach 32×32, generowanych dopiero przy pierwszym użyciu.
import { MapGen, MapParams } from './mapgen';
import { O, TERRAIN, objectBlocks } from './terrain';

export const CHUNK = 32;
const CHUNK_AREA = CHUNK * CHUNK;

export interface ChunkData {
  terrain: Uint8Array;
  height: Uint8Array;
  obj: Uint8Array;
  look: Uint8Array;
  /** Zajęte przez budynek. */
  block: Uint8Array;
  /** Rośnie przy każdej zmianie: renderer wie, że trzeba odświeżyć podręczny obraz. */
  revision: number;
}

export class World {
  readonly size: number;
  readonly chunksPerSide: number;
  readonly gen: MapGen;
  private chunks = new Map<number, ChunkData>();
  generatedTiles = 0;
  /** Wszystkie zmiany obiektów od początku gry i te od ostatniej migawki (dla sieci). */
  readonly changed = new Map<number, number>();
  dirty: number[] = [];

  constructor(readonly params: MapParams) {
    this.size = params.size;
    this.chunksPerSide = Math.ceil(params.size / CHUNK);
    this.gen = new MapGen(params);
  }

  get chunkCount(): number { return this.chunks.size; }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.size && y < this.size;
  }

  chunk(cx: number, cy: number): ChunkData {
    const key = cy * this.chunksPerSide + cx;
    let c = this.chunks.get(key);
    if (!c) {
      c = this.generateChunk(cx, cy);
      this.chunks.set(key, c);
    }
    return c;
  }

  hasChunk(cx: number, cy: number): boolean {
    return this.chunks.has(cy * this.chunksPerSide + cx);
  }

  private generateChunk(cx: number, cy: number): ChunkData {
    const c: ChunkData = {
      terrain: new Uint8Array(CHUNK_AREA), height: new Uint8Array(CHUNK_AREA),
      obj: new Uint8Array(CHUNK_AREA), look: new Uint8Array(CHUNK_AREA),
      block: new Uint8Array(CHUNK_AREA), revision: 0,
    };
    const x0 = cx * CHUNK, y0 = cy * CHUNK;
    for (let ly = 0; ly < CHUNK; ly++) {
      for (let lx = 0; lx < CHUNK; lx++) {
        const x = x0 + lx, y = y0 + ly;
        if (x >= this.size || y >= this.size) continue;
        const t = this.gen.tile(x, y);
        const i = ly * CHUNK + lx;
        c.terrain[i] = t.terrain; c.height[i] = t.height; c.obj[i] = t.obj; c.look[i] = t.look;
      }
    }
    this.generatedTiles += CHUNK_AREA;
    return c;
  }

  private at(x: number, y: number): [ChunkData, number] {
    const c = this.chunk(Math.floor(x / CHUNK), Math.floor(y / CHUNK));
    return [c, (y % CHUNK) * CHUNK + (x % CHUNK)];
  }

  terrain(x: number, y: number): number {
    if (!this.inBounds(x, y)) return 0;
    const [c, i] = this.at(x, y); return c.terrain[i];
  }

  height(x: number, y: number): number {
    if (!this.inBounds(x, y)) return 0;
    const [c, i] = this.at(x, y); return c.height[i];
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
      const k = y * this.size + x;
      this.changed.set(k, o); this.dirty.push(k);
    }
  }

  setBlock(x: number, y: number, v: boolean): void {
    if (!this.inBounds(x, y)) return;
    const [c, i] = this.at(x, y); c.block[i] = v ? 1 : 0; c.revision++;
  }

  /** Koszt wejścia na kafelek; 0 oznacza przeszkodę. */
  walkCost(x: number, y: number): number {
    if (!this.inBounds(x, y)) return 0;
    const [c, i] = this.at(x, y);
    if (c.block[i] || objectBlocks(c.obj[i])) return 0;
    return TERRAIN[c.terrain[i]].cost;
  }

  /** Ruch między sąsiednimi kafelkami: uskok większy niż 1 poziom jest nie do przejścia. */
  canStep(x0: number, y0: number, x1: number, y1: number): boolean {
    return this.walkCost(x1, y1) > 0 && Math.abs(this.height(x1, y1) - this.height(x0, y0)) <= 1;
  }
}
