// Proceduralne sprite'y: drzewa, złoża, jednostki w 8 kierunkach i budynek.
// To grafika zastępcza; docelowo zostaną podmienione na prerenderowane modele 3D o tych samych kotwicach.
import { mulberry32 } from '../sim/rng';
import { BuildingKind, UnitType } from '../sim/rules';
import { ART } from './iso';

export interface Sprite { img: HTMLCanvasElement; ax: number; ay: number; w: number; h: number; }

/** Barwy drużyn: niebieski, czerwony, zielony, żółty; piąta (fiolet) należy do Hordy. */
export const TEAM_COLORS = ['#2f63c0', '#c0392b', '#3d8f3a', '#d1a21e', '#6e4a96', '#7a6048', '#e6dcc4', '#1f9e94', '#5a4636', '#e0812a', '#c4418e', '#3fa9d9', '#93b52a', '#3b3b46'];
export const HORDE_COLOR = 4;
export const BEAST_COLOR = 5;
const TEAM_DARK = ['#1d3f80', '#7f241b', '#25591f', '#8a6a10', '#45305f', '#4d3c2c', '#8f8670', '#136660', '#382b20', '#8f501a', '#7d2459', '#1f6a8c', '#5c7417', '#1c1c24'];

/** Tablica, której elementy powstają przy pierwszym odczycie (barwy drużyn liczone tylko dla tych, które grają). */
export function lazyArray<T>(n: number, make: (i: number) => T): T[] {
  const arr: T[] = new Array(n);
  for (let i = 0; i < n; i++) {
    Object.defineProperty(arr, i, {
      configurable: true, enumerable: true,
      get() { const v = make(i); Object.defineProperty(arr, i, { value: v, configurable: true, enumerable: true, writable: true }); return v; },
    });
  }
  return arr;
}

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
    c.width = c.height = 0;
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

// ---------- drobne ozdoby terenu (nie wpływają na rozgrywkę) ----------

export type DecorKind = 'tuft' | 'dryTuft' | 'flowers' | 'pebbles' | 'mushrooms' | 'fern' | 'log' | 'reeds' | 'lily' | 'bones';

function tuft(seed: number, light: string, dark: string): Sprite {
  return make(18, 14, 9, 12, g => {
    const r = mulberry32(seed);
    for (let i = 0; i < 9; i++) {
      const x = 4 + r() * 10, h = 5 + r() * 6, lean = (r() - 0.5) * 5;
      g.strokeStyle = r() > 0.5 ? light : dark; g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(x, 12); g.quadraticCurveTo(x + lean * 0.3, 12 - h * 0.6, x + lean, 12 - h); g.stroke();
    }
  });
}

function flowers(seed: number): Sprite {
  return make(20, 14, 10, 11, g => {
    const r = mulberry32(seed);
    const col = ['#f2efe2', '#f0cf4a', '#b67ad0', '#e2685a'][Math.floor(r() * 4)];
    for (let i = 0; i < 6; i++) {
      const x = 3 + r() * 14, y = 5 + r() * 6;
      g.strokeStyle = '#4f7a2c'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 4); g.stroke();
      g.fillStyle = col; g.beginPath(); g.arc(x, y, 1.4, 0, 7); g.fill();
      g.fillStyle = '#f6e27a'; g.fillRect(x - 0.4, y - 0.4, 0.8, 0.8);
    }
  });
}

function pebbles(seed: number): Sprite {
  return make(18, 10, 9, 7, g => {
    const r = mulberry32(seed);
    for (let i = 0; i < 4; i++) {
      const x = 3 + r() * 12, y = 4 + r() * 4, w = 1.5 + r() * 2;
      ellipse(g, x + 0.8, y + 0.8, w, w * 0.6, 'rgba(20,14,6,0.25)');
      const gr = g.createLinearGradient(x - w, y - w, x + w, y + w);
      gr.addColorStop(0, '#c6bdae'); gr.addColorStop(1, '#7c7468');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, w, w * 0.65, 0, 0, 7); g.fill();
    }
  });
}

function mushrooms(seed: number): Sprite {
  return make(16, 12, 8, 10, g => {
    const r = mulberry32(seed);
    for (let i = 0; i < 3; i++) {
      const x = 3 + r() * 10, y = 9 - r() * 2, red = r() > 0.5;
      g.fillStyle = '#efe6d2'; g.fillRect(x - 0.6, y - 3, 1.2, 3);
      g.fillStyle = red ? '#c0392b' : '#a07850'; g.beginPath(); g.ellipse(x, y - 3, 2.2, 1.4, 0, Math.PI, 0); g.fill();
      if (red) { g.fillStyle = '#fff'; g.fillRect(x - 0.8, y - 4, 0.7, 0.7); }
    }
  });
}

function fern(seed: number): Sprite {
  return make(22, 14, 11, 12, g => {
    const r = mulberry32(seed);
    for (let i = 0; i < 6; i++) {
      const a = Math.PI + 0.3 + (i / 5) * (Math.PI - 0.6) + (r() - 0.5) * 0.2, len = 7 + r() * 3;
      g.strokeStyle = i % 2 ? '#3f6a2a' : '#5a8a36'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(11, 12); g.quadraticCurveTo(11 + Math.cos(a) * len * 0.5, 12 + Math.sin(a) * len * 0.9, 11 + Math.cos(a) * len, 12 + Math.sin(a) * len * 0.55); g.stroke();
    }
  });
}

function log(): Sprite {
  return make(26, 12, 13, 9, g => {
    ellipse(g, 14, 9.5, 11, 2.5, 'rgba(20,14,6,0.25)');
    g.save(); g.translate(13, 7); g.rotate(-0.35);
    g.fillStyle = '#6a4a2a'; g.fillRect(-10, -2.2, 20, 4.4);
    g.fillStyle = '#7e5a34'; g.fillRect(-10, -2.2, 20, 1.4);
    g.fillStyle = '#c4a070'; g.beginPath(); g.ellipse(10, 0, 1.4, 2.2, 0, 0, 7); g.fill();
    g.strokeStyle = '#8a6a40'; g.lineWidth = 0.5; g.beginPath(); g.ellipse(10, 0, 0.7, 1.2, 0, 0, 7); g.stroke();
    g.restore();
  });
}

function reeds(seed: number): Sprite {
  return make(16, 22, 8, 20, g => {
    const r = mulberry32(seed);
    for (let i = 0; i < 7; i++) {
      const x = 3 + r() * 10, h = 10 + r() * 8, lean = (r() - 0.5) * 3;
      g.strokeStyle = r() > 0.4 ? '#6f8a3c' : '#8a9a4a'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, 20); g.lineTo(x + lean, 20 - h); g.stroke();
      if (r() > 0.55) { g.fillStyle = '#6a4424'; g.fillRect(x + lean - 0.9, 20 - h - 1, 1.8, 4); }
    }
  });
}

function lily(seed: number): Sprite {
  return make(18, 10, 9, 6, g => {
    const r = mulberry32(seed);
    for (let i = 0; i < 3; i++) {
      const x = 3 + r() * 12, y = 3 + r() * 4;
      g.fillStyle = '#4f7f3a'; g.beginPath(); g.ellipse(x, y, 2.6, 1.4, 0, 0.3, Math.PI * 2 - 0.1); g.lineTo(x, y); g.fill();
      if (r() > 0.6) { g.fillStyle = '#f4e8f0'; g.beginPath(); g.arc(x + 0.5, y - 0.5, 0.9, 0, 7); g.fill(); }
    }
  });
}

export function buildDecorSprites(): Record<DecorKind, Sprite[]> {
  return {
    tuft: [tuft(1, '#8fb04a', '#5a7a2c'), tuft(2, '#9ab84e', '#4f7028'), tuft(3, '#7fa040', '#5f8030')],
    dryTuft: [tuft(4, '#c8b86a', '#9a8a4a'), tuft(5, '#d2c278', '#a89850')],
    flowers: [flowers(6), flowers(7), flowers(8), flowers(9)],
    pebbles: [pebbles(10), pebbles(11)],
    mushrooms: [mushrooms(12), mushrooms(13)],
    fern: [fern(14), fern(15)],
    log: [log()],
    reeds: [reeds(16), reeds(17)],
    lily: [lily(18), lily(19)],
    bones: [bones(20), bones(21), bones(22)],
  };
}

export function buildObjectSprites(): ObjectSprites {
  return {
    1: [oak(11), oak(22), oak(33)],
    2: [pine(5), pine(6), pine(7)],
    3: [bush()],
    4: [rocks(3, false), rocks(4, false)],
    5: [rocks(8, true), rocks(9, true)],
    8: [deadTree(41), deadTree(42), deadTree(43)],
    9: [fish(51), fish(52), fish(53)],
  };
}

/** Ławica ryb: kręgi na wodzie, grzbiety ryb i jedna wyskakująca. */
function fish(seed: number): Sprite {
  return make(48, 34, 24, 24, g => {
    const r = mulberry32(seed);
    g.strokeStyle = 'rgba(230,245,250,0.55)'; g.lineWidth = 1;
    for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(24 + (r() - 0.5) * 10, 24 + (r() - 0.5) * 4, 6 + i * 5, 3 + i * 2.4, 0, 0, 7); g.stroke(); }
    for (let i = 0; i < 4; i++) {
      const x = 12 + r() * 24, y = 20 + r() * 8;
      g.fillStyle = 'rgba(40,60,70,0.75)'; g.beginPath(); g.ellipse(x, y, 4, 1.4, (r() - 0.5) * 0.8, 0, 7); g.fill();
      g.fillStyle = 'rgba(200,215,220,0.9)'; g.beginPath(); g.moveTo(x - 1, y - 1); g.lineTo(x + 1, y - 4); g.lineTo(x + 2, y - 0.5); g.closePath(); g.fill();
    }
    // ryba w skoku: srebrny łuk nad wodą
    const x = 20 + r() * 8;
    g.fillStyle = '#c8d4d8'; g.beginPath(); g.ellipse(x, 11, 5, 2, -0.6, 0, 7); g.fill();
    g.fillStyle = '#8aa0a8'; g.beginPath(); g.moveTo(x - 4, 14); g.lineTo(x - 7, 15); g.lineTo(x - 6, 12); g.closePath(); g.fill();
    g.fillStyle = 'rgba(230,245,250,0.7)'; g.fillRect(x + 4, 17, 1.5, 1.5); g.fillRect(x - 6, 19, 1.5, 1.5);
  });
}

/** Martwe drzewo z Nawii: szary, poskręcany pień i nagie gałęzie. */
function deadTree(seed: number): Sprite {
  return make(60, 84, 30, 76, g => {
    const r = mulberry32(seed);
    ellipse(g, 38, 76, 16, 5, 'rgba(20,14,10,0.3)');
    const branch = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
      const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
      g.strokeStyle = depth > 2 ? '#4a4248' : '#5e555a'; g.lineWidth = w;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.4) * len * 0.5, y + Math.sin(a + 0.4) * len * 0.5, x2, y2); g.stroke();
      if (depth >= 4 || len < 5) return;
      const k = 2 + (r() > 0.5 ? 1 : 0);
      for (let i = 0; i < k; i++) branch(x2, y2, a + (r() - 0.5) * 1.5, len * (0.55 + r() * 0.2), Math.max(0.8, w * 0.6), depth + 1);
    };
    branch(30, 77, -Math.PI / 2 + (r() - 0.5) * 0.25, 30, 5, 1);
    g.fillStyle = '#3a3338'; g.beginPath(); g.ellipse(30, 76, 5, 2, 0, 0, 7); g.fill();
  });
}

/** Kości i czaszka na martwej ziemi. */
function bones(seed: number): Sprite {
  return make(20, 12, 10, 9, g => {
    const r = mulberry32(seed);
    g.strokeStyle = '#d9d2c0'; g.lineWidth = 1.4;
    for (let i = 0; i < 2; i++) { const x = 3 + r() * 10, y = 5 + r() * 4, a = r() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 6, y + Math.sin(a) * 2.5); g.stroke(); }
    if (r() > 0.4) {
      const x = 6 + r() * 8, y = 6;
      g.fillStyle = '#e6dfcc'; g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill();
      g.fillStyle = '#2a2420'; g.fillRect(x - 1.4, y - 0.6, 1, 1); g.fillRect(x + 0.4, y - 0.6, 1, 1);
    }
  });
}

// ---------- jednostki ----------

const UNIT_LOOK = {
  peasant: { tunic: '#8c6a43', pants: '#5d4a33' },
  swordsman: { tunic: '#8d9096', pants: '#4a4a52' },
  crossbowman: { tunic: '#556f36', pants: '#4f4030' },
} as Record<UnitType, { tunic: string; pants: string }>;

/** Klatki jednostki w jednym kierunku: 0–3 marsz, 4 postój, 5–7 akcja (cios, napięcie łuku, rąbanie). */
export const UNIT_FRAMES = 8;

function drawUnit(g: CanvasRenderingContext2D, type: UnitType, team: number, dir: number, frame: number, act = -1) {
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
  let lh = hand(L, swing * 0.6), rh = hand(R, -swing * 0.6);
  // kierunek broni trzymanej w prawej dłoni; w klatkach akcji ręka wykonuje zamach
  let wv: [number, number] = [fx * 4, -11];
  if (act >= 0 && type !== 'crossbowman') {
    rh = [cx + R[0] * 5 + fx * (act * 3 - 1), 29.5 + R[1] * 3 + [-9, -3, 1][act]];
    wv = act === 0 ? [-fx * 3, -12] : act === 1 ? [fx * 9, -8] : [fx * 11, 3 + fy * 4];
  }
  if (act >= 0 && type === 'crossbowman') {
    lh = [cx + fx * 7 + L[0] * 1.5, 27.5 + fy * 2.5];
    rh = act < 2 ? [cx + fx * (act ? -1 : 1.5), 27.5 + fy] : [cx + fx * 4, 28.5 + fy * 2];
  }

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
      g.beginPath(); g.moveTo(rh[0], rh[1]); g.lineTo(rh[0] + wv[0], rh[1] + wv[1]); g.stroke();
      g.strokeStyle = '#9a8a5a'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(rh[0] - 2.2, rh[1] - 1); g.lineTo(rh[0] + 2.2, rh[1] - 1); g.stroke();
    } });
  } else if (type === 'crossbowman') {
    items.push({ y: L[1], draw: () => {
      g.strokeStyle = '#6b4a24'; g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(lh[0] + fx * 2, lh[1] - 10); g.quadraticCurveTo(lh[0] + fx * 6 + L[0] * 2, lh[1], lh[0] + fx * 2, lh[1] + 8); g.stroke();
      g.strokeStyle = 'rgba(240,230,200,0.85)'; g.lineWidth = 0.5;
      g.beginPath(); g.moveTo(lh[0] + fx * 2, lh[1] - 10);
      if (act === 0 || act === 1) g.lineTo(rh[0], rh[1]);
      g.lineTo(lh[0] + fx * 2, lh[1] + 8); g.stroke();
      if (act === 0 || act === 1) {
        g.strokeStyle = '#e8e0cc'; g.lineWidth = 0.9;
        g.beginPath(); g.moveTo(rh[0], rh[1]); g.lineTo(lh[0] + fx * 6, lh[1] + fy * 1.5); g.stroke();
      }
    } });
    items.push({ y: -fy * 0.9, draw: () => {
      g.save(); g.translate(cx - fx * 4 + 2, 25); g.rotate(0.35);
      g.fillStyle = '#6a4a2a'; g.fillRect(-2, -6, 4, 11);
      g.fillStyle = '#e8e0cc'; g.fillRect(-1.6, -9, 1, 3); g.fillRect(0.4, -9, 1, 3);
      g.restore();
    } });
  } else {
    items.push({ y: R[1], draw: () => {
      const tx = rh[0] + wv[0] * 0.85, ty = rh[1] + wv[1] * 0.85;
      g.strokeStyle = '#7a5a34'; g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(rh[0] - wv[0] * 0.15, rh[1] - wv[1] * 0.15); g.lineTo(tx, ty); g.stroke();
      g.fillStyle = '#a7a9ad';
      g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + 4, ty - 2); g.lineTo(tx + 4, ty + 3); g.closePath(); g.fill();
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
  } else if (type === 'crossbowman') {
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

/** unitSprites[type][team][dir * UNIT_FRAMES + klatka]. */
export type UnitSprites = Record<UnitType, Sprite[][]>;

/** Zastępcza grafika rysowana kodem: trzy wzory, reszta jednostek je pożycza (arkusze z modeli mają wszystkie). */
const UNIT_ALIAS: Partial<Record<UnitType, UnitType>> = {
  horseman: 'swordsman', knight: 'swordsman', ninja: 'swordsman', king: 'swordsman', sorcerer: 'crossbowman',
  skeleton: 'peasant', skwarrior: 'swordsman', skrogue: 'crossbowman', skmage: 'crossbowman', skgiant: 'swordsman',
  treant: 'swordsman', cow: 'peasant', pig: 'peasant', sheep: 'peasant', wolf: 'peasant', bear: 'swordsman', golem: 'swordsman',
  axeman: 'swordsman', hwarrior: 'swordsman', hmage: 'crossbowman', hhunter: 'crossbowman',
  woj: 'swordsman', kniaz: 'swordsman', beduin: 'crossbowman', szejk: 'swordsman', mnich: 'peasant', karawana: 'peasant', smok: 'swordsman',
  snowwolf: 'peasant', renifer: 'peasant', golembl: 'swordsman', lisciec: 'swordsman', grambuar: 'swordsman', eenhedver: 'swordsman',
  spearman: 'swordsman', archer: 'crossbowman', horsearcher: 'crossbowman', kaplan: 'peasant', taran: 'swordsman', katapulta: 'swordsman', trebusz: 'swordsman',
};

export function buildUnitSprites(): UnitSprites {
  const out = {} as UnitSprites;
  for (const type of ['peasant', 'swordsman', 'crossbowman'] as UnitType[]) {
    // barwy drużyn rysowane dopiero przy pierwszym użyciu (zwykle 3–5 z 10)
    out[type] = lazyArray(TEAM_COLORS.length, team => {
      const arr: Sprite[] = [];
      for (let dir = 0; dir < 8; dir++) {
        for (let f = 0; f < UNIT_FRAMES; f++) {
          arr.push(make(36, 48, 18, 42, g => drawUnit(g, type, team, dir, f >= 4 ? -1 : f, f >= 5 ? f - 5 : -1), 0.75));
        }
      }
      return arr;
    });
  }
  for (const [t, base] of Object.entries(UNIT_ALIAS)) out[t as UnitType] = out[base];
  return out;
}

// ---------- budynki ----------

/**
 * 0.62: szyld z otwartą księgą (Biblioteka) namalowany na kopii sprite'a: środek (x, y) w jednostkach logicznych,
 * `slope`: nachylenie ściany (0,5 lewa, −0,5 prawa), `k`: skala.
 */
export function bookPlaque(sp: Sprite, x: number, y: number, slope: number, k: number) {
  const g = sp.img.getContext('2d')!, a = sp.img.width / sp.w;
  g.save();
  g.setTransform(a, a * slope, 0, a, a * x, a * y);
  g.scale(k, k);
  g.lineJoin = 'round'; g.lineCap = 'round';
  // tabliczka
  g.fillStyle = '#efe0b4'; g.strokeStyle = '#5a3c1a'; g.lineWidth = 1.4;
  g.beginPath(); g.rect(-11, -8, 22, 16); g.fill(); g.stroke();
  // otwarta księga: dwie karty i grzbiet
  g.fillStyle = '#fffaf0'; g.strokeStyle = '#7a2a1e'; g.lineWidth = 1.1;
  g.beginPath(); g.moveTo(0, -3.5); g.quadraticCurveTo(-4, -6, -8, -4.5); g.lineTo(-8, 4.5); g.quadraticCurveTo(-4, 3, 0, 5.5); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(0, -3.5); g.quadraticCurveTo(4, -6, 8, -4.5); g.lineTo(8, 4.5); g.quadraticCurveTo(4, 3, 0, 5.5); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = 'rgba(90,60,30,0.6)'; g.lineWidth = 0.6;
  for (const yy of [-1.5, 0.8, 3]) { g.beginPath(); g.moveTo(-6.5, yy - 0.8); g.lineTo(-1.5, yy); g.moveTo(1.5, yy); g.lineTo(6.5, yy - 0.8); g.stroke(); }
  g.restore();
}

/**
 * 0.62: Biblioteka zastępczo z modelu klasztoru (do 0.63): kopia z księgą na szyldzie wieży i złotą kulą zamiast krzyża.
 * Współrzędne dla arkusza klasztoru 216×303 (kotwica 108, 199); przy innym rozmiarze tylko szyld nad kotwicą.
 */
export function libraryFromMonastery(src: Sprite): Sprite {
  const c = document.createElement('canvas'); c.width = src.img.width; c.height = src.img.height;
  const g = c.getContext('2d')!; g.drawImage(src.img, 0, 0);
  const sp: Sprite = { ...src, img: c }, a = c.width / src.w;
  if (src.w === 216 && src.h === 303 && src.ax === 108 && src.ay === 199) {
    g.clearRect(74 * a, 96 * a, 24 * a, 27 * a);
    const gr = g.createRadialGradient(85 * a, 120 * a, 0.5 * a, 86 * a, 121 * a, 4.5 * a); gr.addColorStop(0, '#fff3b0'); gr.addColorStop(1, '#b8860b');
    g.fillStyle = gr; g.beginPath(); g.arc(86 * a, 121.5 * a, 4 * a, 0, Math.PI * 2); g.fill();
    bookPlaque(sp, 104, 196, -0.5, 0.9);
  } else bookPlaque(sp, src.ax - src.w * 0.12, src.ay - src.h * 0.08, 0.5, 1);
  return sp;
}

type Pt = [number, number];

interface HouseStyle {
  wallH: number; roofH: number;
  wallL: string; wallR: string; lines: 'brick' | 'timber' | 'plank' | 'none';
  roofL: string; roofR: string; roofBack: string; roofLines: string;
  door: number; windows: number; flag: boolean; overhang: number;
}

/** Budynek na podstawie n×n: ściany, dach czterospadowy, drzwi, okna i chorągiew drużyny. */
function house(n: number, team: number, st: HouseStyle, extra?: (g: CanvasRenderingContext2D, ox: number, oy: number) => void): Sprite {
  const W = n * 64 + 24, top = st.wallH + st.roofH + 44;
  const H = top + n * 32 + 8;
  return make(W, H, W / 2, top, g => {
    const ox = W / 2, oy = top;
    const P = (x: number, y: number, z = 0): Pt => [ox + x, oy + y - z];
    const up = (p: Pt, z: number): Pt => [p[0], p[1] - z];
    const poly = (pts: Pt[], fill: string | CanvasGradient, stroke?: string) => {
      g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const q of pts.slice(1)) g.lineTo(q[0], q[1]); g.closePath();
      g.fillStyle = fill; g.fill(); if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); }
    };
    const lerp = (a: Pt, b: Pt, f: number): Pt => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    const c = n * 16, hw = n * 32 - 12, hh = hw / 2;
    poly([P(0, 0), P(n * 32, c), P(0, n * 32), P(-n * 32, c)], 'rgba(110,86,58,0.5)');
    ellipse(g, ox + hw * 0.35, oy + c + hh * 0.8, hw * 0.85, hh * 0.5, 'rgba(20,14,6,0.22)');
    extra?.(g, ox, oy);
    const r = P(hw, c), b = P(0, c + hh), l = P(-hw, c);
    const Hw = st.wallH;
    poly([l, b, up(b, Hw), up(l, Hw)], st.wallL);
    poly([b, r, up(r, Hw), up(b, Hw)], st.wallR);
    g.lineWidth = 0.8;
    if (st.lines === 'brick') {
      g.strokeStyle = 'rgba(60,48,34,0.35)';
      for (let z = 7; z < Hw; z += 7) { g.beginPath(); g.moveTo(l[0], l[1] - z); g.lineTo(b[0], b[1] - z); g.lineTo(r[0], r[1] - z); g.stroke(); }
      const cols = n * 2;
      for (let k = 0; k < cols; k++) for (let z = 0; z < Hw - 1; z += 7) {
        const f = (k + ((z / 7) % 2) * 0.5) / cols;
        for (const [a, e] of [[l, b], [b, r]] as [Pt, Pt][]) {
          const p = lerp(a, e, f); g.beginPath(); g.moveTo(p[0], p[1] - z); g.lineTo(p[0], p[1] - Math.min(Hw, z + 7)); g.stroke();
        }
      }
    } else if (st.lines === 'timber') {
      g.strokeStyle = '#5a3e24'; g.lineWidth = 1.6;
      for (const [a, e] of [[l, b], [b, r]] as [Pt, Pt][]) {
        g.beginPath(); g.moveTo(a[0], a[1] - Hw * 0.5); g.lineTo(e[0], e[1] - Hw * 0.5); g.stroke();
        for (let f = 0; f <= 1.001; f += 1 / (n * 2)) { const p = lerp(a, e, f); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0], p[1] - Hw); g.stroke(); }
        for (let f = 0; f < 0.99; f += 1 / (n * 2)) {
          const p = lerp(a, e, f), q = lerp(a, e, f + 1 / (n * 2));
          g.beginPath(); g.moveTo(p[0], p[1] - Hw * 0.5); g.lineTo(q[0], q[1] - Hw); g.stroke();
        }
      }
    } else {
      g.strokeStyle = 'rgba(40,26,12,0.45)';
      for (const [a, e] of [[l, b], [b, r]] as [Pt, Pt][]) for (let f = 0.06; f < 1; f += 0.07) {
        const p = lerp(a, e, f); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0], p[1] - Hw); g.stroke();
      }
    }
    // drzwi na lewej (oświetlonej) ścianie
    const d = lerp(l, b, 0.55), dw = Math.min(8, 3 + n * 2), dh = Math.min(Hw - 6, st.door);
    g.fillStyle = '#3a2716';
    g.beginPath(); g.moveTo(d[0] - dw, d[1] + dw * 0.5); g.lineTo(d[0] - dw, d[1] + dw * 0.5 - dh);
    g.quadraticCurveTo(d[0], d[1] - dh - 5, d[0] + dw, d[1] - dw * 0.5 - dh); g.lineTo(d[0] + dw, d[1] - dw * 0.5); g.closePath(); g.fill();
    g.fillStyle = '#2c2014';
    for (let k = 0; k < st.windows; k++) {
      const f = (k + 0.5) / st.windows;
      const p = lerp(b, r, f); g.fillRect(p[0] - 2, p[1] - Hw * 0.62 - 3, 4, 6);
    }
    // dach
    const o = st.overhang, RH = st.roofH;
    const rt = up(P(0, c - hh - o), Hw), rr = up(P(hw + o * 2, c), Hw), rb = up(P(0, c + hh + o), Hw), rl = up(P(-hw - o * 2, c), Hw);
    const apex = up(P(0, c), Hw + RH);
    poly([rt, rr, apex], st.roofBack); poly([rt, rl, apex], st.roofBack);
    const lg = g.createLinearGradient(rl[0], rl[1], rb[0], rb[1]);
    lg.addColorStop(0, st.roofL); lg.addColorStop(1, st.roofR);
    poly([rl, rb, apex], lg, 'rgba(40,20,10,0.5)');
    poly([rb, rr, apex], st.roofR, 'rgba(40,20,10,0.5)');
    g.strokeStyle = st.roofLines; g.lineWidth = 0.8;
    for (let k = 1; k < 6; k++) {
      const f = k / 6;
      for (const [a, e] of [[rl, rb], [rr, rb]] as [Pt, Pt][]) {
        const p = lerp(a, apex, f), q = lerp(e, apex, f);
        g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
      }
    }
    if (st.flag) {
      const pole = 22 + n * 3;
      g.strokeStyle = '#4a3420'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(apex[0], apex[1]); g.lineTo(apex[0], apex[1] - pole); g.stroke();
      g.fillStyle = TEAM_COLORS[team];
      const fy = apex[1] - pole, fw = 10 + n * 4;
      g.beginPath(); g.moveTo(apex[0], fy); g.quadraticCurveTo(apex[0] + fw * 0.55, fy - 1, apex[0] + fw, fy + 4);
      g.lineTo(apex[0] + fw * 0.82, fy + 8); g.quadraticCurveTo(apex[0] + fw * 0.45, fy + 9, apex[0], fy + 11); g.closePath(); g.fill();
      g.fillStyle = '#f2e3b0'; g.beginPath(); g.arc(apex[0] + fw * 0.4, fy + 5, 1.8, 0, 7); g.fill();
    } else {
      // mały proporzec drużyny przy drzwiach
      g.strokeStyle = '#4a3420'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(d[0] - dw - 4, d[1] + 4); g.lineTo(d[0] - dw - 4, d[1] - 24); g.stroke();
      g.fillStyle = TEAM_COLORS[team];
      g.beginPath(); g.moveTo(d[0] - dw - 4, d[1] - 24); g.lineTo(d[0] - dw + 6, d[1] - 21); g.lineTo(d[0] - dw - 4, d[1] - 17); g.closePath(); g.fill();
    }
  });
}

/** Nagrobki wokół budowli Nawii. */
function tombs(g: CanvasRenderingContext2D, ox: number, oy: number, n: number, seed: number) {
  const r = mulberry32(seed);
  for (let i = 0; i < 4 + n * 2; i++) {
    const a = r() * Math.PI * 2, d = n * 30 + 6 + r() * 10, x = ox + Math.cos(a) * d, y = oy + n * 16 + Math.sin(a) * d * 0.5;
    g.fillStyle = 'rgba(15,10,10,0.3)'; g.beginPath(); g.ellipse(x + 2, y, 5, 2, 0, 0, 7); g.fill();
    g.fillStyle = r() > 0.5 ? '#8d8890' : '#6f6a74';
    if (r() > 0.5) { g.fillRect(x - 3, y - 10, 6, 10); g.beginPath(); g.arc(x, y - 10, 3, Math.PI, 0); g.fill(); }
    else { g.fillRect(x - 0.9, y - 12, 1.8, 12); g.fillRect(x - 4, y - 9, 8, 1.8); }
  }
}

/**
 * Umocnienia z kamienia: baszta (smukła wieża z blankami i stożkowym hełmem), warownia (gród z blankami i wieżą
 * bramną), forteca (mury z czterema basztami narożnymi i wysokim donżonem). Chorągwie w barwach drużyny.
 */
function fortSprite(n: number, team: number, kind: 'baszta' | 'warownia' | 'forteca'): Sprite {
  const W = n * 64 + 40, top = kind === 'baszta' ? 150 : kind === 'warownia' ? 130 : 160, H = top + n * 32 + 10;
  return make(W, H, W / 2, top, g => {
    const ox = W / 2, oy = top;
    const P = (x: number, y: number, z = 0): [number, number] => [ox + (x - y) * 32, oy + (x + y) * 16 - z];
    const stoneL = '#b9ad96', stoneR = '#8c806c', stoneT = '#cfc4ae', dark = 'rgba(50,40,30,0.35)';
    const col = TEAM_COLORS[team], colD = TEAM_DARK[team];
    /** Graniastosłup na rzucie prostokąta (x0..x1, y0..y1 w kafelkach) i wysokości h (px), z blankami. */
    const block = (x0: number, y0: number, x1: number, y1: number, h: number, merlons = true, z0 = 0) => {
      const a = P(x0, y1, z0), b = P(x1, y1, z0), c = P(x1, y0, z0), d = P(x0, y0, z0);
      g.fillStyle = stoneL; g.beginPath(); g.moveTo(...d); g.lineTo(...a); g.lineTo(a[0], a[1] - h); g.lineTo(d[0], d[1] - h); g.closePath(); g.fill();
      g.fillStyle = stoneL; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(b[0], b[1] - h); g.lineTo(a[0], a[1] - h); g.closePath(); g.fill();
      g.fillStyle = stoneR; g.beginPath(); g.moveTo(...b); g.lineTo(...c); g.lineTo(c[0], c[1] - h); g.lineTo(b[0], b[1] - h); g.closePath(); g.fill();
      // fugi
      g.strokeStyle = dark; g.lineWidth = 0.7;
      for (let z = 7; z < h; z += 7) { g.beginPath(); g.moveTo(d[0], d[1] - z); g.lineTo(a[0], a[1] - z); g.lineTo(b[0], b[1] - z); g.lineTo(c[0], c[1] - z); g.stroke(); }
      g.fillStyle = stoneT; g.beginPath(); g.moveTo(a[0], a[1] - h); g.lineTo(b[0], b[1] - h); g.lineTo(c[0], c[1] - h); g.lineTo(d[0], d[1] - h); g.closePath(); g.fill();
      if (merlons) {
        const edges: [[number, number], [number, number]][] = [[d, a], [a, b], [b, c]];
        for (const [p, q] of edges) {
          const L = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.max(2, Math.round(L / 9));
          for (let i = 0; i < k; i += 2) {
            const f0 = i / k, f1 = (i + 1) / k;
            const x0b = p[0] + (q[0] - p[0]) * f0, y0b = p[1] + (q[1] - p[1]) * f0, x1b = p[0] + (q[0] - p[0]) * f1, y1b = p[1] + (q[1] - p[1]) * f1;
            g.fillStyle = q === b || p === b ? stoneR : stoneL;
            g.beginPath(); g.moveTo(x0b, y0b - h); g.lineTo(x1b, y1b - h); g.lineTo(x1b, y1b - h - 6); g.lineTo(x0b, y0b - h - 6); g.closePath(); g.fill();
          }
        }
      }
      return { a, b, c, d };
    };
    const slit = (p: [number, number], z: number) => { g.fillStyle = '#2a2118'; g.fillRect(p[0] - 1.2, p[1] - z - 7, 2.4, 7); };
    const banner = (p: [number, number], z: number, s = 1) => {
      g.strokeStyle = '#4a3420'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(p[0], p[1] - z); g.lineTo(p[0], p[1] - z - 22 * s); g.stroke();
      g.fillStyle = col; g.beginPath(); g.moveTo(p[0], p[1] - z - 22 * s); g.lineTo(p[0] + 14 * s, p[1] - z - 18 * s); g.lineTo(p[0], p[1] - z - 13 * s); g.closePath(); g.fill();
    };
    const cone = (cx: number, cy: number, r: number, z: number, h: number) => {
      const [x, y] = P(cx, cy, z);
      g.fillStyle = colD; g.beginPath(); g.moveTo(x - r, y); g.lineTo(x, y - h); g.lineTo(x + r, y); g.quadraticCurveTo(x, y + r * 0.5, x - r, y); g.fill();
      g.fillStyle = col; g.beginPath(); g.moveTo(x - r, y); g.lineTo(x, y - h); g.lineTo(x - r * 0.1, y + r * 0.45); g.quadraticCurveTo(x - r * 0.6, y + r * 0.35, x - r, y); g.fill();
    };
    // cień
    g.fillStyle = 'rgba(20,14,6,0.25)'; g.beginPath(); g.ellipse(ox + n * 8, oy + n * 16 + n * 10, n * 34, n * 15, 0, 0, Math.PI * 2); g.fill();
    if (kind === 'baszta') {
      const t = block(0.35, 0.35, 1.65, 1.65, 86);
      slit(P(1.0, 1.65), 40); slit(P(1.65, 1.0), 40); slit(P(1.0, 1.65), 66);
      g.fillStyle = '#3a2716'; const dd = P(0.6, 1.65); g.fillRect(dd[0] - 5, dd[1] - 16, 10, 16);
      cone(1.0, 1.0, 30, 92, 40);
      void t; banner(P(1.0, 1.0, 0), 132, 1);
    } else if (kind === 'warownia') {
      // mur obwodowy z blankami i dziedziniec, z tyłu wieża bramna
      block(0.15, 0.15, 2.85, 0.65, 34);
      block(0.15, 0.65, 0.65, 2.85, 34);
      block(2.35, 0.65, 2.85, 2.85, 34);
      block(0.6, 0.6, 1.8, 1.8, 74);
      cone(1.2, 1.2, 26, 80, 30);
      block(0.15, 2.35, 2.85, 2.85, 34);
      const gate = P(1.5, 2.85); g.fillStyle = '#3a2716'; g.beginPath(); g.moveTo(gate[0] - 10, gate[1] + 2); g.lineTo(gate[0] - 10, gate[1] - 16); g.quadraticCurveTo(gate[0], gate[1] - 26, gate[0] + 10, gate[1] - 20); g.lineTo(gate[0] + 10, gate[1] - 4); g.closePath(); g.fill();
      slit(P(0.6, 2.85), 22); slit(P(2.4, 2.85), 22); slit(P(2.85, 1.5), 22);
      banner(P(1.2, 1.2), 110, 1.1); banner(P(2.6, 2.6), 40, 0.8);
    } else {
      // forteca: tylne baszty, donżon, mury, przednie baszty
      const tower = (x: number, y: number, h: number) => { block(x - 0.5, y - 0.5, x + 0.5, y + 0.5, h); cone(x, y, 22, h + 6, 28); };
      tower(0.55, 0.55, 64); tower(3.45, 0.55, 64);
      block(0.9, 0.2, 3.1, 0.7, 40); block(0.2, 0.9, 0.7, 3.1, 40); block(3.3, 0.9, 3.8, 3.1, 40);
      block(1.3, 1.3, 2.7, 2.7, 100);
      cone(2.0, 2.0, 32, 106, 44);
      banner(P(2.0, 2.0), 150, 1.3);
      tower(0.55, 3.45, 64);
      block(0.9, 3.3, 3.1, 3.8, 40);
      const gate = P(2.0, 3.8); g.fillStyle = '#3a2716'; g.beginPath(); g.moveTo(gate[0] - 12, gate[1] + 2); g.lineTo(gate[0] - 12, gate[1] - 20); g.quadraticCurveTo(gate[0], gate[1] - 32, gate[0] + 12, gate[1] - 26); g.lineTo(gate[0] + 12, gate[1] - 4); g.closePath(); g.fill();
      tower(3.45, 3.45, 64);
      slit(P(1.4, 3.8), 26); slit(P(2.6, 3.8), 26); slit(P(3.8, 2.0), 26);
      banner(P(0.55, 3.45), 100, 0.9); banner(P(3.45, 3.45), 100, 0.9);
    }
  });
}

/** Nekropolia: ciemna kamienna świątynia z dwiema iglicami i zielonym blaskiem. */
function necropolis(team: number): Sprite {
  const n = 4;
  const s = house(n, team, {
    wallH: 42, roofH: 74, wallL: '#5f5a66', wallR: '#423e49', lines: 'brick',
    roofL: '#3b3150', roofR: '#261f36', roofBack: '#1d1829', roofLines: 'rgba(170,140,220,0.3)', door: 28, windows: 4, flag: false, overhang: 6,
  }, (g, ox, oy) => tombs(g, ox, oy, n, 9));
  // kontekst płótna ma już skalę ART (z make), rysujemy w tych samych współrzędnych co house()
  const g = s.img.getContext('2d')!;
  g.save();
  const ox = s.ax, oy = s.ay, c = n * 16, hw = n * 32 - 12;
  // dwie iglice na przednich narożnikach, wyższe niż dach
  for (const [x, y] of [[ox - hw + 8, oy + c + 2], [ox + hw - 8, oy + c + 2]]) {
    const top = y - 128;
    const tw = g.createLinearGradient(x - 9, 0, x + 9, 0);
    tw.addColorStop(0, '#6a6472'); tw.addColorStop(0.5, '#4d4855'); tw.addColorStop(1, '#2f2b35');
    g.fillStyle = tw; g.fillRect(x - 9, top + 26, 18, y - top - 26);
    g.strokeStyle = 'rgba(20,16,24,0.5)'; g.lineWidth = 0.8;
    for (let z = top + 34; z < y; z += 8) { g.beginPath(); g.moveTo(x - 9, z); g.lineTo(x + 9, z); g.stroke(); }
    g.fillStyle = '#2a2236'; g.beginPath(); g.moveTo(x - 12, top + 28); g.lineTo(x, top - 14); g.lineTo(x + 12, top + 28); g.closePath(); g.fill();
    g.fillStyle = '#3d3150'; g.beginPath(); g.moveTo(x - 12, top + 28); g.lineTo(x, top - 14); g.lineTo(x, top + 28); g.closePath(); g.fill();
    // zielone okno-oko i blask
    const glow = g.createRadialGradient(x, top + 44, 0, x, top + 44, 13);
    glow.addColorStop(0, 'rgba(170,255,150,0.95)'); glow.addColorStop(1, 'rgba(80,200,90,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(x, top + 44, 13, 0, 7); g.fill();
    g.fillStyle = '#d8ffd0'; g.fillRect(x - 1.5, top + 40, 3, 8);
  }
  // zielona poświata z wrót
  const d: [number, number] = [ox - hw + hw * 0.55, oy + c + (hw / 2) * 0.55];
  const gl = g.createRadialGradient(d[0], d[1] - 12, 0, d[0], d[1] - 12, 22);
  gl.addColorStop(0, 'rgba(140,255,130,0.55)'); gl.addColorStop(1, 'rgba(80,200,90,0)');
  g.fillStyle = gl; g.beginPath(); g.arc(d[0], d[1] - 12, 22, 0, 7); g.fill();
  g.restore();
  return s;
}

function farm(team: number): Sprite {
  const n = 3, W = n * 64 + 24, top = 30;
  return make(W, top + n * 32 + 8, W / 2, top, g => {
    const ox = W / 2, oy = top;
    const P = (x: number, y: number): Pt => [ox + (x - y) * 32, oy + (x + y) * 16];
    g.beginPath(); const q = [P(0.15, 0.15), P(2.85, 0.15), P(2.85, 2.85), P(0.15, 2.85)];
    g.moveTo(...q[0]); for (const p of q.slice(1)) g.lineTo(...p); g.closePath();
    g.fillStyle = '#7a5836'; g.fill();
    // bruzdy z dojrzałym zbożem
    for (let i = 0; i < 9; i++) {
      const t = 0.3 + i * 0.29;
      const a = P(t, 0.25), b = P(t, 2.75);
      g.strokeStyle = '#5e4128'; g.lineWidth = 3; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
      g.strokeStyle = i % 2 ? '#d2b452' : '#c4a444'; g.lineWidth = 1.6;
      for (let k = 0; k < 14; k++) {
        const f = 0.04 + k * 0.07, p: Pt = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
        g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0] + 0.6, p[1] - 5); g.stroke();
      }
    }
    // płot
    g.strokeStyle = '#6b4a2a'; g.lineWidth = 1.4;
    const corners = [P(0.05, 0.05), P(2.95, 0.05), P(2.95, 2.95), P(0.05, 2.95)];
    for (let k = 0; k < 4; k++) {
      const a = corners[k], b = corners[(k + 1) % 4];
      g.beginPath(); g.moveTo(a[0], a[1] - 4); g.lineTo(b[0], b[1] - 4); g.stroke();
      for (let f = 0; f <= 1.001; f += 1 / 6) { const p: Pt = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0], p[1] - 6); g.stroke(); }
    }
    // strach na wróble w barwach drużyny
    const s = P(2.2, 0.8);
    g.strokeStyle = '#5a3e24'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(s[0], s[1]); g.lineTo(s[0], s[1] - 18); g.moveTo(s[0] - 6, s[1] - 13); g.lineTo(s[0] + 6, s[1] - 13); g.stroke();
    g.fillStyle = TEAM_COLORS[team]; g.fillRect(s[0] - 3, s[1] - 14, 6, 7);
    g.fillStyle = '#cfae5e'; g.beginPath(); g.arc(s[0], s[1] - 18, 2.6, 0, 7); g.fill();
  });
}

const STONE = { wallL: '#b9ab90', wallR: '#8a7c66' };
const RED_ROOF = { roofL: '#b4613f', roofR: '#7a3b27', roofBack: '#6e3322', roofLines: 'rgba(60,24,12,0.35)' };

export function buildBuildingSprites(): Record<BuildingKind, Sprite[]> {
  const make2 = (f: (team: number) => Sprite) => lazyArray(TEAM_COLORS.length, i => f(i));
  return {
    townhall: make2(t => house(3, t, { wallH: 42, roofH: 44, ...STONE, lines: 'brick', ...RED_ROOF, door: 18, windows: 3, flag: true, overhang: 8 })),
    house: make2(t => house(2, t, {
      wallH: 24, roofH: 30, wallL: '#e0cfa6', wallR: '#b7a47c', lines: 'timber',
      roofL: '#d2b062', roofR: '#9c7d3a', roofBack: '#8a6c30', roofLines: 'rgba(90,64,20,0.45)', door: 14, windows: 2, flag: false, overhang: 7,
    })),
    storehouse: make2(t => house(2, t, {
      wallH: 26, roofH: 22, wallL: '#93703f', wallR: '#6e522e', lines: 'plank',
      roofL: '#6f5a46', roofR: '#4c3d30', roofBack: '#3f3328', roofLines: 'rgba(20,14,8,0.45)', door: 18, windows: 0, flag: false, overhang: 6,
    }, (g, ox, oy) => {
      // beczki i skrzynie przed magazynem
      for (const [x, y] of [[-40, 62], [-30, 70], [34, 70]]) {
        g.fillStyle = '#7a5530'; g.fillRect(ox + x - 4, oy + y - 9, 8, 9);
        g.strokeStyle = '#3e2a16'; g.lineWidth = 1; g.strokeRect(ox + x - 4, oy + y - 9, 8, 9);
      }
    })),
    barracks: make2(t => house(3, t, {
      wallH: 32, roofH: 30, ...STONE, lines: 'brick',
      roofL: '#8c6a4a', roofR: '#5e4430', roofBack: '#4e3826', roofLines: 'rgba(30,20,10,0.4)', door: 20, windows: 3, flag: true, overhang: 8,
    }, (g, ox, oy) => {
      // stojak z włóczniami
      g.strokeStyle = '#6b4a2a'; g.lineWidth = 1.3;
      for (let k = 0; k < 4; k++) { const x = ox - 70 + k * 6, y = oy + 66 + k * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 2, y - 24); g.stroke(); g.fillStyle = '#c8ccd2'; g.beginPath(); g.moveTo(x + 2, y - 24); g.lineTo(x + 0.5, y - 29); g.lineTo(x + 3.5, y - 29); g.closePath(); g.fill(); }
    })),
    stable: make2(t => house(3, t, {
      wallH: 26, roofH: 30, wallL: '#a07a48', wallR: '#77582f', lines: 'plank',
      roofL: '#b98d4c', roofR: '#86622e', roofBack: '#6e4f24', roofLines: 'rgba(60,40,14,0.4)', door: 22, windows: 0, flag: true, overhang: 8,
    })),
    farm: make2(farm),
    forge: make2(t => house(2, t, {
      wallH: 18, roofH: 16, wallL: '#8d8a84', wallR: '#6c6a65', lines: 'brick',
      roofL: '#5a5450', roofR: '#433e3a', roofBack: '#38332f', roofLines: 'rgba(20,16,12,0.4)', door: 14, windows: 0, flag: false, overhang: 4,
    })),
    pen: make2(farm),
    market: make2(t => house(3, t, {
      wallH: 20, roofH: 26, wallL: '#d9c38f', wallR: '#a8915f', lines: 'timber',
      roofL: '#c9483a', roofR: '#8e2f25', roofBack: '#76261e', roofLines: 'rgba(255,240,220,0.35)', door: 24, windows: 1, flag: true, overhang: 10,
    })),
    dwor: make2(t => house(3, t, {
      wallH: 26, roofH: 40, wallL: '#8a6038', wallR: '#64452a', lines: 'plank',
      roofL: '#c9a75a', roofR: '#94773a', roofBack: '#7a6230', roofLines: 'rgba(80,60,20,0.45)', door: 18, windows: 0, flag: true, overhang: 10,
    })),
    gontyna: make2(t => house(2, t, {
      wallH: 22, roofH: 34, wallL: '#7a5634', wallR: '#5a3e24', lines: 'plank',
      roofL: '#6f5a3a', roofR: '#4e3f28', roofBack: '#3f3320', roofLines: 'rgba(30,20,10,0.4)', door: 12, windows: 0, flag: false, overhang: 6,
    })),
    wieza: make2(t => house(2, t, {
      wallH: 46, roofH: 40, ...STONE, lines: 'brick',
      roofL: '#5a4a8a', roofR: '#3a2f62', roofBack: '#2e2550', roofLines: 'rgba(20,10,40,0.4)', door: 12, windows: 2, flag: true, overhang: 5,
    })),
    swiatynia: make2(t => house(2, t, {
      wallH: 22, roofH: 34, wallL: '#7a5634', wallR: '#5a3e24', lines: 'plank',
      roofL: '#6f5a3a', roofR: '#4e3f28', roofBack: '#3f3320', roofLines: 'rgba(30,20,10,0.4)', door: 12, windows: 0, flag: false, overhang: 6,
    })),
    chata: make2(t => house(2, t, {
      wallH: 18, roofH: 28, wallL: '#9a7246', wallR: '#73532f', lines: 'plank',
      roofL: '#d6b665', roofR: '#a3843f', roofBack: '#8a6e32', roofLines: 'rgba(90,64,20,0.45)', door: 12, windows: 0, flag: false, overhang: 7,
    })),
    namiot: make2(t => house(2, t, {
      wallH: 8, roofH: 30, wallL: '#e2d3b0', wallR: '#bcae8c', lines: 'none',
      roofL: '#e9dcbb', roofR: '#c4b38e', roofBack: '#a99876', roofLines: 'rgba(120,90,50,0.35)', door: 10, windows: 0, flag: false, overhang: 2,
    })),
    namiot_szejka: make2(t => house(3, t, {
      wallH: 10, roofH: 40, wallL: '#f0e2c0', wallR: '#c9b892', lines: 'none',
      roofL: '#efe0bd', roofR: '#c7b48e', roofBack: '#ab9a78', roofLines: 'rgba(31,158,148,0.5)', door: 16, windows: 0, flag: true, overhang: 3,
    })),
    studnia: make2(t => house(2, t, {
      wallH: 10, roofH: 14, wallL: '#c9b99a', wallR: '#a39376', lines: 'brick',
      roofL: '#7a5634', roofR: '#5a3e24', roofBack: '#4a3220', roofLines: 'rgba(30,20,10,0.4)', door: 0, windows: 0, flag: false, overhang: 2,
    })),
    klasztor: make2(t => house(3, t, {
      wallH: 40, roofH: 34, ...STONE, lines: 'brick', ...RED_ROOF, door: 16, windows: 2, flag: false, overhang: 6,
    })),
    // 0.62: Biblioteka (zastępczo: jasny gmach pod łupkowym dachem z księgą na szyldzie, z chorągwią drużyny; własny model w 0.63)
    biblioteka: make2(t => {
      const sp = house(3, t, {
        wallH: 40, roofH: 34, wallL: '#ece4cf', wallR: '#c6baa0', lines: 'brick',
        roofL: '#6d7f98', roofR: '#4a5a72', roofBack: '#3c4a5e', roofLines: 'rgba(20,28,40,0.45)', door: 16, windows: 3, flag: true, overhang: 6,
      });
      // szyld na lewej (oświetlonej) ścianie, między narożnikiem a drzwiami: ściana opada w prawo (nachylenie 0,5)
      bookPlaque(sp, 46, 150, 0.5, 1);
      return sp;
    }),
    // mur i brama: zastępcze sprite'y; renderer rysuje je przez WallSprites (łączenia z sąsiadami)
    wall: make2(() => WALLS_FALLBACK().post),
    gate: make2(t => WALLS_FALLBACK().gate[0][t]),
    nekropolia: make2(necropolis),
    baszta: make2(t => fortSprite(2, t, 'baszta')),
    warownia: make2(t => fortSprite(3, t, 'warownia')),
    forteca: make2(t => fortSprite(4, t, 'forteca')),
    // przystań: drewniana szopa na łodzie z sieciami, beczkami i żurawiem
    przystan: make2(t => house(3, t, {
      wallH: 22, roofH: 28, wallL: '#8a6a42', wallR: '#64492a', lines: 'plank',
      roofL: '#6f5a46', roofR: '#4c3d30', roofBack: '#3f3328', roofLines: 'rgba(20,14,8,0.45)', door: 20, windows: 0, flag: true, overhang: 8,
    }, (g, ox, oy) => {
      // pomost z desek, beczki i rozwieszona sieć
      g.fillStyle = '#7a5836'; g.strokeStyle = '#4e3620'; g.lineWidth = 1;
      for (let k = 0; k < 6; k++) { const x = ox + 40 + k * 7, y = oy + 70 + k * 3.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 26, y - 13); g.lineTo(x + 32, y - 10); g.lineTo(x + 6, y + 3); g.closePath(); g.fill(); g.stroke(); }
      for (const [x, y] of [[-46, 66], [-36, 72]]) { g.fillStyle = '#6a4a28'; g.fillRect(ox + x - 5, oy + y - 10, 10, 10); g.fillStyle = '#3a2816'; g.fillRect(ox + x - 5, oy + y - 7, 10, 1.5); }
      g.strokeStyle = 'rgba(80,70,50,0.8)'; g.lineWidth = 0.6;
      for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(ox - 76 + i * 4, oy + 40); g.lineTo(ox - 74 + i * 4, oy + 58); g.stroke(); }
      for (let j = 0; j < 4; j++) { g.beginPath(); g.moveTo(ox - 77, oy + 42 + j * 4.5); g.lineTo(ox - 53, oy + 43 + j * 4.5); g.stroke(); }
    })),
    krypta: make2(t => house(2, t, {
      wallH: 14, roofH: 16, wallL: '#7d7880', wallR: '#5a5660', lines: 'brick',
      roofL: '#56664a', roofR: '#3c4a33', roofBack: '#2e3a28', roofLines: 'rgba(20,30,16,0.45)', door: 12, windows: 0, flag: false, overhang: 3,
    }, (g, ox, oy) => tombs(g, ox, oy, 2, 7))),
    // warsztat oblężniczy (zastępczy): drewniana szopa z belkami
    warsztat: make2(t => house(3, t, {
      wallH: 26, roofH: 26, wallL: '#93703f', wallR: '#6e522e', lines: 'plank',
      roofL: '#8c6a4a', roofR: '#5e4430', roofBack: '#4e3826', roofLines: 'rgba(30,20,10,0.4)', door: 24, windows: 0, flag: true, overhang: 6,
    })),
    // akademia wojenna (zastępcza, gdy brak modelu): kamienny gmach z czerwonym dachem
    akademia: make2(t => house(3, t, {
      wallH: 30, roofH: 24, wallL: '#a8a294', wallR: '#868073', lines: 'brick',
      roofL: '#a83a2e', roofR: '#7a2a22', roofBack: '#5e201a', roofLines: 'rgba(40,10,8,0.4)', door: 22, windows: 2, flag: true, overhang: 4,
    })),
  };
}

// ---------- mury ----------

/** Mur składany z części: słup na środku kafelka i ramiona do sąsiednich odcinków (8 kierunków). */
export interface WallSprites { post: Sprite; arms: Sprite[]; gate: Sprite[][]; }
/** Kierunki ramion muru w kolejności indeksów: przesunięcie kafelka (dx, dy). */
export const WALL_DIRS: [number, number][] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

let wallsCache: WallSprites | null = null;
/** Mur narysowany kodem: kamienne graniastosłupy z blankami. */
export function WALLS_FALLBACK(): WallSprites {
  if (wallsCache) return wallsCache;
  const W = 96, H = 96, AX = 48, AY = 64;
  const P = (x: number, y: number, h: number): [number, number] => [AX + (x - y) * 32, AY + (x + y) * 16 - h];
  const stone = { top: '#c9bfa8', left: '#a89c84', right: '#7d725f' };
  /** Graniastosłup o podstawie czworokąta (kafelki, środek kafelka = 0,0) i wysokości h (px). */
  const prism = (g: CanvasRenderingContext2D, q: [number, number][], h: number, c = stone) => {
    for (let i = 0; i < 4; i++) {
      const a = q[i], b = q[(i + 1) % 4];
      // ściana widoczna, gdy jej normalna patrzy w stronę widza (+x +y)
      const nx = b[1] - a[1], ny = a[0] - b[0];
      if (nx + ny <= 0) continue;
      g.fillStyle = nx > ny ? c.right : c.left;
      g.beginPath();
      g.moveTo(...P(a[0], a[1], 0)); g.lineTo(...P(b[0], b[1], 0)); g.lineTo(...P(b[0], b[1], h)); g.lineTo(...P(a[0], a[1], h));
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(40,30,20,0.35)'; g.lineWidth = 0.7; g.stroke();
    }
    g.fillStyle = c.top;
    g.beginPath(); q.forEach((p, i) => (i ? g.lineTo : g.moveTo).call(g, ...P(p[0], p[1], h))); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(40,30,20,0.35)'; g.stroke();
  };
  const quad = (x0: number, y0: number, x1: number, y1: number, t: number): [number, number][] => {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L * t, ny = dx / L * t;
    return [[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]];
  };
  const post = make(W, H, AX, AY, g => {
    prism(g, [[-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]], 30);
    for (const [x, y] of [[-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]] as [number, number][]) prism(g, quad(x * 0.8, y * 0.8, x * 0.8 + 0.001, y * 0.8, 0.07).map(([a, b]) => [a - 0.035, b]) as [number, number][], 36);
  });
  const arms = WALL_DIRS.map(([dx, dy]) => make(W, H, AX, AY, g => {
    prism(g, quad(0, 0, dx * 0.5, dy * 0.5, 0.13), 24);
    for (let k = 1; k <= 2; k++) { const f = k / 3 * 0.5; prism(g, quad(dx * f - dx * 0.04, dy * f - dy * 0.04, dx * f + dx * 0.04, dy * f + dy * 0.04, 0.13), 29); }
  }));
  const gate = [[1, 0], [0, 1]].map(([dx, dy]) => lazyArray(TEAM_COLORS.length, ci => make(W, H, AX, AY, g => { const col = TEAM_COLORS[ci];
    const tx = -dy, ty = dx;
    prism(g, quad(-dx * 0.5, -dy * 0.5, -dx * 0.22, -dy * 0.22, 0.17), 34);
    prism(g, quad(dx * 0.22, dy * 0.22, dx * 0.5, dy * 0.5, 0.17), 34);
    prism(g, quad(-dx * 0.22, -dy * 0.22, dx * 0.22, dy * 0.22, 0.17).map(([a, b]) => [a, b]) as [number, number][], 34, { top: '#c9bfa8', left: '#6a4a2a', right: '#56391f' });
    const [fx, fy] = P(tx * 0.18, ty * 0.18, 40);
    g.strokeStyle = '#4a3420'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(fx, fy + 6); g.lineTo(fx, fy - 10); g.stroke();
    g.fillStyle = col; g.fillRect(fx, fy - 10, 9, 6);
  })));
  wallsCache = { post, arms, gate };
  return wallsCache;
}
