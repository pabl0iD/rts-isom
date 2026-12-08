// Minimapa w kształcie rombu (jak w klasycznych RTS-ach). Próbkuje generator, więc nie wymusza
// wygenerowania wszystkich chunków nawet na mapie 2048×2048.
import { T } from '../sim/terrain';
import { Building, Unit } from '../sim/game';
import { World } from '../sim/world';
import { PALETTE } from './art';
import { TEAM_COLORS } from './sprites';
import { toTile } from './iso';

const MAX_SAMPLES = 256;

export class Minimap {
  private base = document.createElement('canvas');
  private g: CanvasRenderingContext2D;
  private n = 1;
  private step = 1;
  private world!: World;
  private wpx = 0; private hpx = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d')!;
  }

  build(world: World) {
    this.world = world;
    this.n = Math.min(MAX_SAMPLES, world.size);
    this.step = world.size / this.n;
    const n = this.n;
    this.base.width = n; this.base.height = n;
    const bg = this.base.getContext('2d')!;
    const img = bg.createImageData(n, n);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = Math.floor((i + 0.5) * this.step), y = Math.floor((j + 0.5) * this.step);
        const b = world.gen.base(x, y);
        let c = PALETTE[b.terrain].base;
        if (b.terrain === T.FOREST) c = [52, 78, 34];
        const k = 0.86 + b.height * 0.07;
        const o = (j * n + i) * 4;
        img.data[o] = c[0] * k; img.data[o + 1] = c[1] * k; img.data[o + 2] = c[2] * k; img.data[o + 3] = 255;
      }
    }
    bg.putImageData(img, 0, 0);
  }

  private resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = this.canvas.getBoundingClientRect();
    const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    this.wpx = r.width; this.hpx = r.height;
    return dpr;
  }

  /** Skala: współrzędne kafelka → piksele minimapy (CSS). */
  private get k() { return Math.min(this.wpx / 2, this.hpx) / this.world.size; }

  tileToMini(x: number, y: number): [number, number] {
    const k = this.k;
    return [this.wpx / 2 + (x - y) * k, (this.hpx - this.world.size * k) / 2 + (x + y) * k / 2];
  }

  miniToTile(mx: number, my: number): [number, number] {
    const k = this.k;
    const a = (mx - this.wpx / 2) / k, b = (my - (this.hpx - this.world.size * k) / 2) / (k / 2);
    return [(a + b) / 2, (b - a) / 2];
  }

  render(units: Unit[], corners: [number, number][], buildings: Building[] = []) {
    if (!this.world) return;
    const dpr = this.resize();
    const g = this.g, k = this.k, s = this.step;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const oy = (this.hpx - this.world.size * k) / 2;
    g.setTransform(dpr * k * s, dpr * k * s / 2, -dpr * k * s, dpr * k * s / 2, dpr * this.wpx / 2, dpr * oy);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.base, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const b of buildings) {
      const [mx, my] = this.tileToMini(b.x + b.size / 2, b.y + b.size / 2);
      g.fillStyle = TEAM_COLORS[b.team];
      g.strokeStyle = 'rgba(10,6,2,0.9)'; g.lineWidth = 1;
      g.fillRect(mx - 3, my - 3, 6, 6); g.strokeRect(mx - 3, my - 3, 6, 6);
    }
    for (const u of units) {
      const [mx, my] = this.tileToMini(u.x, u.y);
      g.fillStyle = TEAM_COLORS[u.team];
      g.fillRect(mx - 1.5, my - 1.5, 3, 3);
    }
    g.strokeStyle = 'rgba(255,240,200,0.95)'; g.lineWidth = 1.2;
    g.beginPath();
    corners.forEach(([wx, wy], i) => {
      const [tx, ty] = toTile(wx, wy);
      const [mx, my] = this.tileToMini(tx, ty);
      if (i) g.lineTo(mx, my); else g.moveTo(mx, my);
    });
    g.closePath(); g.stroke();
  }
}
