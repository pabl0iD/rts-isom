// Minimapa w kształcie rombu (jak w klasycznych RTS-ach). Próbkuje generator, więc nie wymusza
// wygenerowania wszystkich chunków nawet na mapie 2048×2048.
import { T } from '../sim/terrain';
import { Building, Unit } from '../sim/game';
import { World } from '../sim/world';
import { PALETTE } from './art';
import { TEAM_COLORS } from './sprites';
import { toTile } from './iso';
import { Vision } from '../sim/vision';
import { REALM_FROM } from '../sim/regions';

const MAX_SAMPLES = 256;

export class Minimap {
  private base = document.createElement('canvas');
  private g: CanvasRenderingContext2D;
  private n = 1;
  private step = 1;
  private world!: World;
  private wpx = 0; private hpx = 0;
  private fogCanvas = document.createElement('canvas');
  private fogRev = -1;
  private fogT = 0;
  /** Miejsce ostatniego alarmu: miga na minimapie. */
  ping: { x: number; y: number; t: number } | null = null;
  /** 0.70: miejsce napadu: mocniejszy punkt przez 6 s (obok zwykłego mrugnięcia „ping”). */
  alarm: { x: number; y: number; t: number } | null = null;

  private static rm: MediaQueryList | null = null;
  /** Ustawienie „ogranicz ruch”: alarm bez pulsowania. */
  static cichy() { return (Minimap.rm ??= matchMedia('(prefers-reduced-motion: reduce)')).matches; }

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
    // trakty między krainami (wielkie mapy)
    if (world.size >= REALM_FROM) {
      bg.strokeStyle = 'rgba(236,206,150,0.95)'; bg.lineWidth = 1.5; bg.lineJoin = 'round';
      for (const line of world.gen.realm.roads) {
        bg.beginPath();
        for (let i = 0; i < line.length; i += 2) { const x = line[i] / this.step, y = line[i + 1] / this.step; if (i) bg.lineTo(x, y); else bg.moveTo(x, y); }
        bg.stroke();
      }
    }
    this.fogCanvas.width = n; this.fogCanvas.height = n;
    this.fogRev = -1;
  }

  /** Mgła na minimapie: przeliczana najwyżej dwa razy na sekundę (próbkowanie co `step` kafelków). */
  private updateFog(v: Vision | null) {
    const now = performance.now();
    if (!v || (v.revision === this.fogRev) || now - this.fogT < 500) return;
    this.fogRev = v.revision; this.fogT = now;
    const n = this.n, g = this.fogCanvas.getContext('2d')!, img = g.createImageData(n, n), S = this.world.size;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = Math.floor((i + 0.5) * this.step), y = Math.floor((j + 0.5) * this.step);
      const st = v.state(y * S + x), o = (j * n + i) * 4;
      img.data[o] = 8; img.data[o + 1] = 9; img.data[o + 2] = 10;
      img.data[o + 3] = st === 2 ? 0 : st === 1 ? 120 : 255;
    }
    g.putImageData(img, 0, 0);
  }

  private resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = this.canvas.getBoundingClientRect();
    const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    this.wpx = r.width; this.hpx = r.height;
    return dpr;
  }

  /** 0.69: dodatkowa warstwa rysowana po minimapie (znaczniki wydarzeń, imiona): współrzędne w pikselach CSS. */
  drawLayer(f: (g: CanvasRenderingContext2D, toMini: (x: number, y: number) => [number, number], big: boolean) => void) {
    if (!this.world || !this.wpx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.g.save(); this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    try { f(this.g, (x, y) => this.tileToMini(x, y), this.wpx >= 250); } finally { this.g.restore(); }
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

  /** Chorągiewki właścicieli krain (Wielka Wojna). */
  flags: { x: number; y: number; c: string }[] = [];
  /** Korona: łańcuch ziem własnego rodu (linie między kotwicami, stolica, kotwice poza łańcuchem). */
  chain: { links: [number, number, number, number][]; cap: [number, number] | null; loose: [number, number][]; c: string } | null = null;
  /** Szlak pielgrzymki (od, do). */
  trail: [number, number, number, number] | null = null;
  /** Znaczniki misji (ustawia je klient przed rysowaniem). */
  /** 0.63: `ring`: obwódka w barwie właściciela (żupy), `r`: promień (bogata żupa większa, ruiny i jaskinie mniejsze). */
  marks: { x: number; y: number; c: string; star?: boolean; dot?: boolean; ring?: string; r?: number }[] = [];
  render(units: Unit[], corners: [number, number][], buildings: Building[], vision: Vision | null, color: (team: number) => number,
    seesUnit: (u: Unit) => boolean, seesBld: (b: Building) => boolean) {
    if (!this.world) return;
    const dpr = this.resize();
    const g = this.g, k = this.k, s = this.step;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const oy = (this.hpx - this.world.size * k) / 2;
    g.setTransform(dpr * k * s, dpr * k * s / 2, -dpr * k * s, dpr * k * s / 2, dpr * this.wpx / 2, dpr * oy);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.base, 0, 0);
    if (vision) { this.updateFog(vision); g.drawImage(this.fogCanvas, 0, 0); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const b of buildings) {
      if (!seesBld(b)) continue;
      const [mx, my] = this.tileToMini(b.x + b.size / 2, b.y + b.size / 2);
      g.fillStyle = TEAM_COLORS[color(b.team)];
      if (b.size === 1) { g.fillRect(mx - 1, my - 1, 2, 2); continue; }
      g.strokeStyle = 'rgba(10,6,2,0.9)'; g.lineWidth = 1;
      g.fillRect(mx - 3, my - 3, 6, 6); g.strokeRect(mx - 3, my - 3, 6, 6);
    }
    for (const u of units) {
      if (!seesUnit(u)) continue;
      const [mx, my] = this.tileToMini(u.x, u.y);
      g.fillStyle = TEAM_COLORS[color(u.team)];
      g.fillRect(mx - 1.5, my - 1.5, 3, 3);
    }
    // Korona: łańcuch ziem (złote linie od stolicy), kotwice poza łańcuchem przekreślone na szaro
    if (this.chain) {
      const ch = this.chain;
      g.save(); g.strokeStyle = 'rgba(20,12,4,.85)'; g.lineWidth = 3.2;
      for (const [x1, y1, x2, y2] of ch.links) { const [a, b] = this.tileToMini(x1, y1), [c, d] = this.tileToMini(x2, y2); g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
      g.strokeStyle = '#f2d46a'; g.lineWidth = 1.4;
      for (const [x1, y1, x2, y2] of ch.links) { const [a, b] = this.tileToMini(x1, y1), [c, d] = this.tileToMini(x2, y2); g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
      g.strokeStyle = '#9a9a9a'; g.lineWidth = 1.5;
      for (const [x, y] of ch.loose) { const [a, b] = this.tileToMini(x, y); g.beginPath(); g.moveTo(a - 4, b - 4); g.lineTo(a + 4, b + 4); g.moveTo(a + 4, b - 4); g.lineTo(a - 4, b + 4); g.stroke(); }
      if (ch.cap) {
        const [a, b] = this.tileToMini(ch.cap[0], ch.cap[1]);
        g.fillStyle = '#f2d46a'; g.strokeStyle = 'rgba(20,12,4,.95)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(a - 5, b + 2); g.lineTo(a - 5, b - 3); g.lineTo(a - 2.5, b - 0.5); g.lineTo(a, b - 4); g.lineTo(a + 2.5, b - 0.5); g.lineTo(a + 5, b - 3); g.lineTo(a + 5, b + 2); g.closePath(); g.fill(); g.stroke();
      }
      g.restore();
    }
    // szlak pielgrzymki: biała przerywana linia z gwiazdką celu
    if (this.trail) {
      const [x1, y1, x2, y2] = this.trail, [a, b] = this.tileToMini(x1, y1), [c, d] = this.tileToMini(x2, y2);
      g.save(); g.setLineDash([4, 3]); g.strokeStyle = 'rgba(20,12,4,.9)'; g.lineWidth = 3; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke();
      g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.stroke(); g.setLineDash([]);
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(c, d, 3.5, 0, Math.PI * 2); g.fill(); g.restore();
    }
    // Wielka Wojna: chorągiewka właściciela w środku krainy
    for (const f of this.flags) {
      const [mx, my] = this.tileToMini(f.x + 0.5, f.y + 0.5);
      g.strokeStyle = 'rgba(20,12,4,.95)'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(mx, my + 4); g.lineTo(mx, my - 6); g.stroke();
      g.fillStyle = f.c; g.beginPath(); g.moveTo(mx, my - 6); g.lineTo(mx + 7, my - 4); g.lineTo(mx, my - 1.5); g.closePath(); g.fill(); g.stroke();
    }
    // misje: złoża (romby w barwie właściciela) i cele łowów (niebieska gwiazdka)
    for (const m of this.marks) {
      const [mx, my] = this.tileToMini(m.x + 0.5, m.y + 0.5);
      g.fillStyle = m.c; g.strokeStyle = m.ring ?? 'rgba(10,6,2,.95)'; g.lineWidth = m.ring ? 2 : 1;
      g.beginPath();
      if (m.dot) { g.arc(mx, my, Math.max(0, m.r ?? 3), 0, Math.PI * 2); g.closePath(); g.fill(); g.stroke(); continue; }
      if (m.star) { for (let i = 0; i < 8; i++) { const r = i % 2 ? 2 : 5, a = i * Math.PI / 4 - Math.PI / 2; g.lineTo(mx + Math.cos(a) * r, my + Math.sin(a) * r); } }
      else { const r = m.r ?? 4; g.moveTo(mx, my - r); g.lineTo(mx + r, my); g.lineTo(mx, my + r); g.lineTo(mx - r, my); }
      g.closePath(); g.fill(); g.stroke();
    }
    if (this.alarm) {
      // 0.70: alarm (napad): 6 s, czerwony punkt z obwódką i dwa rozchodzące się okręgi (przy ograniczeniu ruchu stały okrąg)
      const age = (performance.now() - this.alarm.t) / 1000;
      if (age < 6) {
        const [mx, my] = this.tileToMini(this.alarm.x + 0.5, this.alarm.y + 0.5), a = age < 4 ? 1 : (6 - age) / 2;
        g.lineWidth = 2;
        if (Minimap.cichy()) { g.strokeStyle = `rgba(255,70,50,${a})`; g.beginPath(); g.arc(mx, my, 9, 0, Math.PI * 2); g.stroke(); }
        else for (const d of [0, 0.5]) {
          const f = (age + d) % 1;
          g.strokeStyle = `rgba(255,70,50,${a * (1 - f)})`; g.beginPath(); g.arc(mx, my, 5 + f * 14, 0, Math.PI * 2); g.stroke();
        }
        g.fillStyle = `rgba(255,60,40,${a})`; g.strokeStyle = `rgba(20,6,2,${a})`; g.lineWidth = 1.2;
        g.beginPath(); g.arc(mx, my, 3.5, 0, Math.PI * 2); g.fill(); g.stroke();
      } else this.alarm = null;
    }
    if (this.ping) {
      const age = (performance.now() - this.ping.t) / 1000;
      if (age < 4) {
        const [mx, my] = this.tileToMini(this.ping.x, this.ping.y);
        g.strokeStyle = `rgba(255,90,60,${1 - age / 4})`; g.lineWidth = 2;
        g.beginPath(); g.arc(mx, my, 4 + (Math.max(0, age) % 1) * 12, 0, Math.PI * 2); g.stroke();
      } else this.ping = null;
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
