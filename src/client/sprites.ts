// Proceduralne sprite'y: drzewa, złoża, jednostki w 8 kierunkach i budynek.
// To grafika zastępcza; docelowo zostaną podmienione na prerenderowane modele 3D o tych samych kotwicach.
import { mulberry32 } from '../sim/rng';
import { UnitType } from '../sim/units';
import { ART } from './iso';

export interface Sprite { img: HTMLCanvasElement; ax: number; ay: number; w: number; h: number; }

export const TEAM_COLORS = ['#2f63c0', '#c0392b'];
const TEAM_DARK = ['#1d3f80', '#7f241b'];

function make(w: number, h: number, ax: number, ay: number, draw: (g: CanvasRenderingContext2D) => void, outline = 0): Sprite {
  const c = document.createElement('canvas');
  c.width = w * ART; c.height = h * ART;
  const g = c.getContext('2d')!;
  g.scale(ART, ART);
  g.lineCap = 'round'; g.lineJoin = 'round';
  draw(g);
  if (outline > 0) {
    // ciemny kontur dla czytelności małych postaci
    const o = document.createElement('canvas');
    o.width = c.width; o.height = c.height;
    const og = o.getContext('2d')!;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) og.drawImage(c, dx * ART * 0.6, dy * ART * 0.6);
    og.globalCompositeOperation = 'source-in';
    og.fillStyle = `rgba(24,16,8,${outline})`;
    og.fillRect(0, 0, o.width, o.height);
    og.globalCompositeOperation = 'source-over';
    og.drawImage(c, 0, 0);
    return { img: o, ax, ay, w, h };
  }
  return { img: c, ax, ay, w, h };
}

function ellipse(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string) {
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fillStyle = fill; g.fill();
}

function blob(g: CanvasRenderingContext2D, x: number, y: number, r: number, inner: string, outer: string) {
  const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer);
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
}

function oak(seed: number): Sprite {
  return make(68, 86, 34, 76, g => {
    const r = mulberry32(seed);
    ellipse(g, 44, 76, 22, 7, 'rgba(20,14,6,0.28)');
    g.fillStyle = '#5a3f24';
    g.beginPath(); g.moveTo(30, 77); g.lineTo(38, 77); g.lineTo(36, 50); g.lineTo(32, 50); g.closePath(); g.fill();
    g.fillStyle = '#7a5631'; g.fillRect(32, 52, 2, 22);
    const cx = 34, cy = 38;
    for (let i = 0; i < 14; i++) {
      const a = r() * Math.PI * 2, d = r() * 14;
      blob(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8 + 4, 9 + r() * 5, '#4c6b28', '#2c4418');
    }
    for (let i = 0; i < 10; i++) {
      const a = r() * Math.PI * 2, d = r() * 11;
      blob(g, cx - 4 + Math.cos(a) * d, cy - 4 + Math.sin(a) * d * 0.8, 6 + r() * 4, '#7d9e3c', '#4a6a26');
    }
    for (let i = 0; i < 7; i++) {
      const a = r() * Math.PI * 2, d = r() * 8;
      blob(g, cx - 8 + Math.cos(a) * d, cy - 9 + Math.sin(a) * d * 0.7, 3 + r() * 2.5, '#b2c862', '#7d9e3c');
    }
  });
}

function pine(seed: number): Sprite {
  return make(52, 92, 26, 82, g => {
    const r = mulberry32(seed);
    ellipse(g, 34, 82, 16, 5.5, 'rgba(20,14,6,0.28)');
    g.fillStyle = '#4e3520'; g.fillRect(24, 62, 5, 21);
    const tiers = 5;
    for (let i = 0; i < tiers; i++) {
      const top = 8 + i * 11 + r() * 2, w = 8 + i * 4.2, bottom = top + 20;
      g.beginPath(); g.moveTo(26, top); g.lineTo(26 + w, bottom); g.lineTo(26 - w, bottom); g.closePath();
      g.fillStyle = '#25402a'; g.fill();
      g.beginPath(); g.moveTo(26, top); g.lineTo(26 - w, bottom); g.lineTo(26 - w * 0.1, bottom - 2); g.closePath();
      g.fillStyle = '#3f6440'; g.fill();
      g.strokeStyle = 'rgba(160,200,120,0.35)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(26 - 1, top + 3); g.lineTo(26 - w * 0.7, bottom - 2); g.stroke();
    }
  });
}

function bush(): Sprite {
  return make(34, 26, 17, 20, g => {
    ellipse(g, 20, 20, 13, 4.5, 'rgba(20,14,6,0.25)');
    blob(g, 11, 14, 7, '#6f8f34', '#3d5a20'); blob(g, 21, 13, 8, '#7a9a3c', '#3d5a20'); blob(g, 16, 9, 7, '#8fae48', '#4a6a26');
    g.fillStyle = '#b8323a';
    for (const [x, y] of [[10, 12], [15, 8], [20, 11], [24, 15], [13, 16], [18, 14]]) { g.beginPath(); g.arc(x, y, 1.3, 0, 7); g.fill(); }
  });
}

function rocks(seed: number, gold: boolean): Sprite {
  return make(60, 44, 30, 32, g => {
    const r = mulberry32(seed);
    ellipse(g, 34, 32, 24, 8, 'rgba(20,14,6,0.3)');
    const stones = [[18, 26, 10], [36, 25, 12], [27, 18, 11], [44, 30, 7], [14, 31, 6]];
    for (const [x, y, s] of stones) {
      const w = s * (0.9 + r() * 0.3), h = s * (0.75 + r() * 0.2);
      const gr = g.createLinearGradient(x - w, y - h, x + w, y + h);
      gr.addColorStop(0, gold ? '#b8a27a' : '#c4beb2'); gr.addColorStop(0.55, gold ? '#8a7350' : '#8d877c'); gr.addColorStop(1, gold ? '#5c4a30' : '#5f5a52');
      g.beginPath();
      g.moveTo(x - w, y + h * 0.4); g.lineTo(x - w * 0.6, y - h * 0.6); g.lineTo(x + w * 0.1, y - h);
      g.lineTo(x + w * 0.8, y - h * 0.4); g.lineTo(x + w, y + h * 0.5); g.lineTo(x, y + h * 0.8); g.closePath();
      g.fillStyle = gr; g.fill();
      g.strokeStyle = 'rgba(30,24,16,0.45)'; g.lineWidth = 0.8; g.stroke();
      if (gold) {
        for (let k = 0; k < 4; k++) {
          const gx = x + (r() - 0.5) * w * 1.2, gy = y + (r() - 0.6) * h;
          g.fillStyle = '#f2cf4e'; g.beginPath(); g.arc(gx, gy, 1.2 + r() * 1.3, 0, 7); g.fill();
          g.fillStyle = '#fff6c4'; g.beginPath(); g.arc(gx - 0.4, gy - 0.4, 0.5, 0, 7); g.fill();
        }
      }
    }
  });
}

export interface ObjectSprites { [obj: number]: Sprite[]; }

export function buildObjectSprites(): ObjectSprites {
  return {
    1: [oak(11), oak(22), oak(33)],
    2: [pine(5), pine(6), pine(7)],
    3: [bush()],
    4: [rocks(3, false), rocks(4, false)],
    5: [rocks(8, true), rocks(9, true)],
  };
}

// ---------- jednostki ----------

const UNIT_LOOK: Record<UnitType, { tunic: string; pants: string }> = {
  peasant: { tunic: '#8c6a43', pants: '#5d4a33' },
  swordsman: { tunic: '#8d9096', pants: '#4a4a52' },
  archer: { tunic: '#556f36', pants: '#4f4030' },
};

function drawUnit(g: CanvasRenderingContext2D, type: UnitType, team: number, dir: number, frame: number) {
  const a = dir * Math.PI / 4;
  const fx = Math.cos(a), fy = Math.sin(a);
  const L = [fy, -fx], R = [-fy, fx];
  const cx = 18, feet = 42;
  const swing = frame < 0 ? 0 : Math.sin(frame / 4 * Math.PI * 2) * 2.4;
  const look = UNIT_LOOK[type];
  const team1 = TEAM_COLORS[team], team2 = TEAM_DARK[team];
  ellipse(g, cx + 1, feet, 8.5, 3.2, 'rgba(15,10,5,0.32)');

  // nogi
  for (const side of [1, -1]) {
    const s = swing * side;
    const hx = cx + L[0] * 2.2 * side, hy = 33 + L[1] * 1 * side;
    const fxp = hx + fx * s, fyp = feet - 1 + L[1] * 1.2 * side + fy * s * 0.5;
    g.strokeStyle = look.pants; g.lineWidth = 3.2;
    g.beginPath(); g.moveTo(hx, hy); g.lineTo(fxp, fyp); g.stroke();
    g.fillStyle = '#2e2218'; g.beginPath(); g.arc(fxp + fx * 0.8, fyp, 1.7, 0, 7); g.fill();
  }

  const hand = (v: number[], sw: number): [number, number] => [cx + v[0] * 6.2 - fx * sw, 29.5 + v[1] * 3 + fy * sw * 0.4];
  const lh = hand(L, swing * 0.6), rh = hand(R, -swing * 0.6);

  // przedmioty: to, co jest "za" postacią (y < 0), rysujemy przed tułowiem
  const items: { y: number; draw: () => void }[] = [];
  if (type === 'swordsman') {
    items.push({ y: L[1], draw: () => {
      g.save(); g.translate(lh[0] + fx * 1.5, lh[1]);
      g.beginPath(); g.moveTo(-4.5, -5); g.lineTo(4.5, -5); g.lineTo(4, 2); g.quadraticCurveTo(0, 7.5, -4, 2); g.closePath();
      g.fillStyle = team1; g.fill(); g.strokeStyle = '#d8d2c4'; g.lineWidth = 1.1; g.stroke();
      g.fillStyle = '#f0e6c8'; g.fillRect(-0.6, -4, 1.2, 8); g.fillRect(-3.5, -1.5, 7, 1.2);
      g.restore();
    } });
    items.push({ y: R[1], draw: () => {
      g.strokeStyle = '#5b4630'; g.lineWidth = 2; g.beginPath(); g.moveTo(rh[0], rh[1]); g.lineTo(rh[0] + fx * 1.5, rh[1] + 1.5); g.stroke();
      g.strokeStyle = '#dfe3e8'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(rh[0], rh[1]); g.lineTo(rh[0] + fx * 4, rh[1] - 11); g.stroke();
      g.strokeStyle = '#9a8a5a'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(rh[0] - 2.2, rh[1] - 1); g.lineTo(rh[0] + 2.2, rh[1] - 1); g.stroke();
    } });
  } else if (type === 'archer') {
    items.push({ y: L[1], draw: () => {
      g.strokeStyle = '#6b4a24'; g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(lh[0] + fx * 2, lh[1] - 10); g.quadraticCurveTo(lh[0] + fx * 6 + L[0] * 2, lh[1], lh[0] + fx * 2, lh[1] + 8); g.stroke();
      g.strokeStyle = 'rgba(240,230,200,0.8)'; g.lineWidth = 0.5;
      g.beginPath(); g.moveTo(lh[0] + fx * 2, lh[1] - 10); g.lineTo(lh[0] + fx * 2, lh[1] + 8); g.stroke();
    } });
    items.push({ y: -fy * 0.9, draw: () => {
      g.save(); g.translate(cx - fx * 4 + 2, 25); g.rotate(0.35);
      g.fillStyle = '#6a4a2a'; g.fillRect(-2, -6, 4, 11);
      g.fillStyle = '#e8e0cc'; g.fillRect(-1.6, -9, 1, 3); g.fillRect(0.4, -9, 1, 3);
      g.restore();
    } });
  } else {
    items.push({ y: R[1], draw: () => {
      g.strokeStyle = '#7a5a34'; g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(rh[0], rh[1] + 2); g.lineTo(rh[0] + fx * 3, rh[1] - 10); g.stroke();
      g.fillStyle = '#a7a9ad';
      g.beginPath(); g.moveTo(rh[0] + fx * 3, rh[1] - 10); g.lineTo(rh[0] + fx * 3 + 4, rh[1] - 12); g.lineTo(rh[0] + fx * 3 + 4, rh[1] - 7); g.closePath(); g.fill();
    } });
  }
  items.sort((p, q) => p.y - q.y);
  for (const it of items) if (it.y < 0) it.draw();

  // ramiona i tułów
  g.strokeStyle = look.tunic; g.lineWidth = 2.6;
  for (const h of [lh, rh]) { g.beginPath(); g.moveTo(cx + (h[0] - cx) * 0.4, 24.5); g.lineTo(h[0], h[1]); g.stroke(); }
  for (const h of [lh, rh]) { g.fillStyle = '#e2b58a'; g.beginPath(); g.arc(h[0], h[1], 1.4, 0, 7); g.fill(); }
  const body = g.createLinearGradient(cx - 6, 0, cx + 6, 0);
  body.addColorStop(0, look.tunic); body.addColorStop(1, shade(look.tunic, -0.3));
  g.fillStyle = body;
  g.beginPath(); g.moveTo(cx - 5.5, 23); g.lineTo(cx + 5.5, 23); g.lineTo(cx + 6.5, 35); g.lineTo(cx - 6.5, 35); g.closePath(); g.fill();
  if (type === 'swordsman') {
    g.fillStyle = team1; g.fillRect(cx - 3, 23.5, 6, 11.5);
    g.fillStyle = '#f0e2b0'; g.fillRect(cx - 0.6, 26, 1.2, 5); g.fillRect(cx - 2, 27.5, 4, 1.1);
  } else {
    g.fillStyle = team2; g.fillRect(cx - 6, 30, 12, 2);
    g.fillStyle = team1; g.fillRect(cx - 5.5, 23, 11, 2.2);
  }

  // głowa
  const hx = cx + fx * 0.6, hy = 18.5;
  g.fillStyle = '#e2b58a'; g.beginPath(); g.arc(hx, hy, 4.4, 0, 7); g.fill();
  const facing = fy > -0.4;
  if (type === 'swordsman') {
    g.fillStyle = '#9aa0a8';
    g.beginPath(); g.arc(hx, hy - 0.5, 4.8, Math.PI, 0); g.lineTo(hx + 4.8, hy + 1); g.lineTo(hx - 4.8, hy + 1); g.closePath(); g.fill();
    g.fillStyle = '#c8ccd2'; g.beginPath(); g.arc(hx - 1.5, hy - 3, 1.4, 0, 7); g.fill();
    if (facing) { g.fillStyle = '#6d727a'; g.fillRect(hx + fx * 1.6 - 0.6, hy - 1, 1.2, 3.5); }
    else { g.fillStyle = '#7d828a'; g.beginPath(); g.arc(hx, hy, 4.6, 0, 7); g.fill(); }
  } else if (type === 'archer') {
    g.fillStyle = team1;
    g.beginPath(); g.arc(hx, hy - 0.5, 5.2, Math.PI * 0.95, Math.PI * 2.05); g.lineTo(hx + 4.5, hy + 4); g.lineTo(hx - 4.5, hy + 4); g.closePath(); g.fill();
    if (!facing) { g.beginPath(); g.arc(hx, hy, 5, 0, 7); g.fill(); }
    else { g.fillStyle = '#e2b58a'; g.beginPath(); g.arc(hx + fx * 1.2, hy + 0.8, 3, 0, 7); g.fill(); }
  } else {
    g.fillStyle = '#5a3c22'; if (!facing) { g.beginPath(); g.arc(hx, hy, 4.4, 0, 7); g.fill(); }
    g.fillStyle = '#cfae5e'; g.beginPath(); g.ellipse(hx, hy - 3, 7.5, 2.4, 0, 0, 7); g.fill();
    g.fillStyle = '#b8954a'; g.beginPath(); g.ellipse(hx, hy - 4.2, 3.8, 2.6, 0, Math.PI, 0); g.fill();
  }
  if (facing) {
    g.fillStyle = '#2a1c12';
    const ex = hx + fx * 1.8, spread = 1.6 * (1 - Math.abs(fx) * 0.55);
    g.fillRect(ex - spread - 0.5, hy + 0.3, 1, 1.1); g.fillRect(ex + spread - 0.5, hy + 0.3, 1, 1.1);
  }
  for (const it of items) if (it.y >= 0) it.draw();
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * (1 + k))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/** unitSprites[type][team][dir * 5 + klatka]; klatka 0-3 to marsz, 4 to postój. */
export type UnitSprites = Record<UnitType, Sprite[][]>;

export function buildUnitSprites(): UnitSprites {
  const out = {} as UnitSprites;
  for (const type of ['peasant', 'swordsman', 'archer'] as UnitType[]) {
    out[type] = [0, 1].map(team => {
      const arr: Sprite[] = [];
      for (let dir = 0; dir < 8; dir++) {
        for (let f = 0; f < 5; f++) arr.push(make(36, 48, 18, 42, g => drawUnit(g, type, team, dir, f === 4 ? -1 : f), 0.75));
      }
      return arr;
    });
  }
  return out;
}

// ---------- budynek: ratusz 3×3 ----------

export function buildTownHall(team: number): Sprite {
  // kotwica = górny wierzchołek podstawy 3×3 (romb 192×96)
  return make(212, 200, 106, 96, g => {
    const ox = 106, oy = 96;
    const P = (x: number, y: number, z = 0): [number, number] => [ox + x, oy + y - z];
    const poly = (pts: [number, number][], fill: string | CanvasGradient, stroke?: string) => {
      g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) g.lineTo(p[0], p[1]); g.closePath();
      g.fillStyle = fill; g.fill(); if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); }
    };
    // plac z ubitej ziemi
    poly([P(0, 0), P(96, 48), P(0, 96), P(-96, 48)], 'rgba(120,94,62,0.55)');
    const H = 42;
    const r = P(80, 48), b = P(0, 88), l = P(-80, 48);
    const up = (p: [number, number], z: number): [number, number] => [p[0], p[1] - z];
    ellipse(g, ox + 30, oy + 80, 70, 16, 'rgba(20,14,6,0.25)');
    // ściany
    poly([l, b, up(b, H), up(l, H)], '#b9ab90');
    poly([b, r, up(r, H), up(b, H)], '#8a7c66');
    g.strokeStyle = 'rgba(60,48,34,0.35)'; g.lineWidth = 0.8;
    for (let z = 7; z < H; z += 7) {
      g.beginPath(); g.moveTo(l[0], l[1] - z); g.lineTo(b[0], b[1] - z); g.lineTo(r[0], r[1] - z); g.stroke();
    }
    for (let k = 0; k < 6; k++) {
      for (let z = 0; z < H; z += 7) {
        const f = (k + ((z / 7) % 2) * 0.5) / 6;
        const lx = l[0] + (b[0] - l[0]) * f, ly = l[1] + (b[1] - l[1]) * f - z;
        g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx, ly - 7); g.stroke();
        const rx = b[0] + (r[0] - b[0]) * f, ry = b[1] + (r[1] - b[1]) * f - z;
        g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx, ry - 7); g.stroke();
      }
    }
    // brama i okna
    const door = (f: number, w: number, h: number) => {
      const dx = l[0] + (b[0] - l[0]) * f, dy = l[1] + (b[1] - l[1]) * f;
      g.fillStyle = '#3a2716';
      g.beginPath(); g.moveTo(dx - w, dy + w * 0.5); g.lineTo(dx - w, dy + w * 0.5 - h); g.quadraticCurveTo(dx, dy - h - 6, dx + w, dy - w * 0.5 - h); g.lineTo(dx + w, dy - w * 0.5); g.closePath(); g.fill();
    };
    door(0.55, 7, 18);
    g.fillStyle = '#2c2014';
    for (const f of [0.2, 0.85]) { const x = l[0] + (b[0] - l[0]) * f, y = l[1] + (b[1] - l[1]) * f - 28; g.fillRect(x - 2, y - 4, 4, 7); }
    for (const f of [0.25, 0.55, 0.85]) { const x = b[0] + (r[0] - b[0]) * f, y = b[1] + (r[1] - b[1]) * f - 26; g.fillRect(x - 2, y - 4, 4, 7); }
    // dach czterospadowy
    const o = 8, RH = 44;
    const rt = up(P(0, 8 - o), H), rr = up(P(80 + o * 2, 48), H), rb = up(P(0, 88 + o), H), rl = up(P(-80 - o * 2, 48), H);
    const apex = up(P(0, 48), H + RH);
    poly([rt, rr, apex], '#6e3322'); poly([rt, rl, apex], '#7c3a27');
    const lg = g.createLinearGradient(rl[0], rl[1], rb[0], rb[1]);
    lg.addColorStop(0, '#b4613f'); lg.addColorStop(1, '#9a4f33');
    poly([rl, rb, apex], lg, 'rgba(60,24,12,0.6)');
    poly([rb, rr, apex], '#7a3b27', 'rgba(60,24,12,0.6)');
    g.strokeStyle = 'rgba(60,24,12,0.35)'; g.lineWidth = 0.8;
    for (let k = 1; k < 6; k++) {
      const f = k / 6;
      g.beginPath(); g.moveTo(rl[0] + (apex[0] - rl[0]) * f, rl[1] + (apex[1] - rl[1]) * f); g.lineTo(rb[0] + (apex[0] - rb[0]) * f, rb[1] + (apex[1] - rb[1]) * f); g.stroke();
      g.beginPath(); g.moveTo(rr[0] + (apex[0] - rr[0]) * f, rr[1] + (apex[1] - rr[1]) * f); g.lineTo(rb[0] + (apex[0] - rb[0]) * f, rb[1] + (apex[1] - rb[1]) * f); g.stroke();
    }
    // maszt z chorągwią
    g.strokeStyle = '#4a3420'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(apex[0], apex[1]); g.lineTo(apex[0], apex[1] - 30); g.stroke();
    g.fillStyle = TEAM_COLORS[team];
    g.beginPath(); g.moveTo(apex[0], apex[1] - 30); g.quadraticCurveTo(apex[0] + 12, apex[1] - 31, apex[0] + 22, apex[1] - 26);
    g.lineTo(apex[0] + 18, apex[1] - 22); g.quadraticCurveTo(apex[0] + 10, apex[1] - 21, apex[0], apex[1] - 19); g.closePath(); g.fill();
    g.fillStyle = '#f2e3b0'; g.beginPath(); g.arc(apex[0] + 9, apex[1] - 25, 2, 0, 7); g.fill();
  });
}
