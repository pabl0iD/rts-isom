// Prerenderowane sprite'y: proste modele 3D renderowane kamerą izometryczną 2:1,
// z prawdziwym światłem i cieniem, tak jak robiło się grafikę do RTS-ów około 2000 r.
// Wynik ma ten sam format (Sprite: obraz + kotwica) co grafika malowana kodem, więc podmienia ją bez zmian w silniku.
import * as THREE from 'three';
import { mulberry32 } from '../../src/sim/rng';
import type { BuildingKind, UnitType } from '../../src/sim/rules';
import type { ObjectSprites, Sprite, UnitSprites } from '../../src/client/sprites';

export const ART = 2;
/** Piksele (przy zoomie 1) na jednostkę świata: kafelek 1×1 ma przekątną 64 px. */
export const PX = 64 / Math.SQRT2;
const ELEV = Math.PI / 6; // 30°: daje romby 2:1
const TEAM = [0x2f63c0, 0xc0392b, 0x3d8f3a, 0xd1a21e];

let renderer: THREE.WebGLRenderer;

function setupRenderer() {
  if (renderer) return;
  renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
}

/** Scena z oświetleniem jak w grze: ciepłe słońce z lewej góry, chłodne światło nieba, cień na przezroczystym gruncie. */
/** Sceny poprzednich ujęć: ich mapy cieni trzeba zwolnić, inaczej po kilkuset renderach WebGL traci kontekst. */
const oldScenes: THREE.Scene[] = [];

export function scene(shadowSize: number): THREE.Scene {
  for (const old of oldScenes.splice(0)) old.traverse(o => { const l = o as THREE.DirectionalLight; if (l.isDirectionalLight) l.shadow.dispose(); });
  const s = new THREE.Scene();
  oldScenes.push(s);
  s.add(new THREE.HemisphereLight(0xdfe8ff, 0x5a4630, 1.15));
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.6);
  sun.position.set(-3, 9, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const c = sun.shadow.camera as THREE.OrthographicCamera;
  c.left = -shadowSize; c.right = shadowSize; c.top = shadowSize; c.bottom = -shadowSize; c.near = 0.1; c.far = 40;
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0008;
  s.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.32 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  s.add(ground);
  return s;
}

/** Renderuje scenę do sprite'a w×h (px przy zoomie 1) tak, by punkt świata (ox, 0, oz) trafił w kotwicę (ax, ay). */
export function shoot(s: THREE.Scene, w: number, h: number, ax: number, ay: number, ox = 0, oz = 0): Sprite {
  setupRenderer();
  renderer.setSize(w * ART, h * ART, false);
  const k = PX;
  const cam = new THREE.OrthographicCamera(-ax / k, (w - ax) / k, ay / k, -(h - ay) / k, -50, 50);
  const d = 10;
  cam.position.set(ox + d * Math.cos(ELEV) / Math.SQRT2, d * Math.sin(ELEV), oz + d * Math.cos(ELEV) / Math.SQRT2);
  cam.lookAt(ox, 0, oz);
  s.traverse(o => { if ((o as THREE.Mesh).isMesh && !(((o as THREE.Mesh).material) instanceof THREE.ShadowMaterial)) { o.castShadow = true; o.receiveShadow = true; } });
  renderer.render(s, cam);
  const out = document.createElement('canvas');
  out.width = w * ART; out.height = h * ART;
  out.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
  return { img: out, ax, ay, w, h };
}

// ---------- materiały i tekstury ----------

const std = (color: number, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function noiseFill(g: CanvasRenderingContext2D, w: number, h: number, base: [number, number, number], amp: number, seed: number) {
  const r = mulberry32(seed), img = g.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const n = (r() - 0.5) * amp;
    img.data[i * 4] = base[0] + n; img.data[i * 4 + 1] = base[1] + n; img.data[i * 4 + 2] = base[2] + n * 0.8; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

const TEX = {
  stone: () => canvasTex(256, 128, g => {
    noiseFill(g, 256, 128, [176, 164, 140], 26, 1);
    g.strokeStyle = 'rgba(70,58,44,0.55)'; g.lineWidth = 2;
    for (let y = 0; y < 128; y += 16) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke();
      for (let x = (y / 16) % 2 ? 0 : 16; x < 256; x += 32) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 16); g.stroke(); }
    }
  }),
  plaster: () => canvasTex(256, 128, g => {
    noiseFill(g, 256, 128, [226, 210, 172], 14, 2);
    g.strokeStyle = '#5a3c22'; g.lineWidth = 9;
    g.strokeRect(4, 4, 248, 120);
    for (let x = 0; x <= 256; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); }
    g.beginPath(); g.moveTo(0, 64); g.lineTo(256, 64); g.stroke();
    for (let x = 0; x < 256; x += 64) { g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 64, 0); g.stroke(); }
  }),
  planks: () => canvasTex(256, 128, g => {
    noiseFill(g, 256, 128, [138, 100, 60], 24, 3);
    g.strokeStyle = 'rgba(40,26,12,0.6)'; g.lineWidth = 2;
    for (let x = 0; x < 256; x += 14) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); }
  }),
  roofTiles: (base: [number, number, number]) => canvasTex(128, 128, g => {
    noiseFill(g, 128, 128, base, 22, 4);
    g.strokeStyle = 'rgba(40,16,8,0.45)'; g.lineWidth = 2;
    for (let y = 0; y < 128; y += 10) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); }
    for (let y = 0; y < 128; y += 10) for (let x = (y / 10) % 2 ? 0 : 6; x < 128; x += 12) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 10); g.stroke(); }
  }),
  thatch: () => canvasTex(128, 128, g => {
    noiseFill(g, 128, 128, [200, 166, 90], 30, 5);
    const r = mulberry32(9);
    for (let i = 0; i < 900; i++) {
      g.strokeStyle = r() > 0.5 ? 'rgba(120,90,40,0.5)' : 'rgba(240,210,140,0.45)';
      const x = r() * 128, y = r() * 128; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 2, y + 6 + r() * 6); g.stroke();
    }
  }),
  field: () => canvasTex(256, 256, g => {
    noiseFill(g, 256, 256, [120, 88, 54], 26, 6);
    for (let x = 6; x < 256; x += 22) {
      g.fillStyle = '#5c4026'; g.fillRect(x, 0, 6, 256);
      g.fillStyle = '#d2b452'; for (let y = 2; y < 256; y += 5) g.fillRect(x + 8 + (y % 3), y, 3, 3);
    }
  }),
};

function box(w: number, h: number, d: number, mat: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

/** Zniekształcona kula: liście, krzaki, kamienie. */
function lump(r: number, detail: number, jitter: number, seed: number, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.IcosahedronGeometry(r, detail);
  const pos = geo.attributes.position, rnd = mulberry32(seed), seen = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    let k = seen.get(key);
    if (k === undefined) { k = 1 + (rnd() - 0.5) * jitter; seen.set(key, k); }
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

// ---------- drzewa, krzewy, złoża ----------

function oak(seed: number): Sprite {
  const s = scene(3), r = mulberry32(seed);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 0.75, 8), std(0x5a3f24));
  trunk.position.y = 0.37; s.add(trunk);
  const greens = [0x3f6224, 0x4f7a2c, 0x5e8a34, 0x6f9a3c];
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2, d = r() * 0.32, y = 0.85 + r() * 0.45;
    const m = lump(0.2 + r() * 0.12, 1, 0.35, seed * 31 + i, std(greens[Math.floor(r() * greens.length)], 0.95));
    m.position.set(Math.cos(a) * d, y, Math.sin(a) * d);
    s.add(m);
  }
  return shoot(s, 68, 86, 34, 76);
}

function pine(seed: number): Sprite {
  const s = scene(3), r = mulberry32(seed);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.6, 7), std(0x4e3520));
  trunk.position.y = 0.3; s.add(trunk);
  for (let i = 0; i < 5; i++) {
    const rad = 0.42 - i * 0.07, h = 0.48 - i * 0.04;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 9), std(i % 2 ? 0x2f5032 : 0x355a36, 0.95));
    cone.position.y = 0.45 + i * 0.27; cone.rotation.y = r() * 3;
    s.add(cone);
  }
  return shoot(s, 52, 92, 26, 82);
}

function bush(): Sprite {
  const s = scene(2);
  for (const [x, z, rr, c] of [[-0.12, 0.05, 0.17, 0x5e8a34], [0.1, -0.02, 0.19, 0x6f9a3c], [0, 0.1, 0.15, 0x7fa848]] as const) {
    const m = lump(rr, 1, 0.3, Math.round(x * 100), std(c, 0.95)); m.position.set(x, rr * 0.8, z); s.add(m);
  }
  const red = std(0xb8323a, 0.5);
  const r = mulberry32(5);
  for (let i = 0; i < 10; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), red); b.position.set((r() - 0.5) * 0.4, 0.12 + r() * 0.2, (r() - 0.5) * 0.3 + 0.08); s.add(b); }
  return shoot(s, 34, 26, 17, 20);
}

function rocks(seed: number, gold: boolean): Sprite {
  const s = scene(2), r = mulberry32(seed);
  const mat = std(gold ? 0x8a7350 : 0x9a948a, 0.9);
  for (let i = 0; i < 5; i++) {
    const m = lump(0.12 + r() * 0.1, 0, 0.45, seed * 7 + i, mat);
    m.position.set((r() - 0.5) * 0.55, 0.06, (r() - 0.5) * 0.45);
    m.scale.y = 0.75; s.add(m);
  }
  if (gold) {
    const nug = new THREE.MeshStandardMaterial({ color: 0xf2cf4e, roughness: 0.25, metalness: 0.9, emissive: 0x3a2a00 });
    for (let i = 0; i < 14; i++) { const n = lump(0.035, 0, 0.5, i, nug); n.position.set((r() - 0.5) * 0.5, 0.12 + r() * 0.1, (r() - 0.5) * 0.4); s.add(n); }
  }
  return shoot(s, 60, 44, 30, 32);
}

export function renderObjects(): ObjectSprites {
  return { 1: [oak(11), oak(22), oak(33)], 2: [pine(5), pine(6), pine(7)], 3: [bush()], 4: [rocks(3, false), rocks(4, false)], 5: [rocks(8, true), rocks(9, true)] };
}

// ---------- budynki ----------

interface HouseSpec { n: number; wallH: number; roofH: number; walls: THREE.Texture; roof: THREE.Texture; flag: boolean; }

function houseModel(s: THREE.Scene, spec: HouseSpec, team: number) {
  const { n } = spec, inset = 0.22, W = n - inset * 2;
  const wallMat = new THREE.MeshStandardMaterial({ map: spec.walls, roughness: 0.9 });
  spec.walls.wrapS = spec.walls.wrapT = THREE.RepeatWrapping;
  spec.walls.repeat.set(n / 2, spec.wallH / 1.1);
  const walls = box(W, spec.wallH, W, wallMat, n / 2, spec.wallH / 2, n / 2);
  s.add(walls);
  // dach czterospadowy: ostrosłup o podstawie kwadratu z okapem
  const roofMat = new THREE.MeshStandardMaterial({ map: spec.roof, roughness: 0.85, flatShading: true });
  spec.roof.wrapS = spec.roof.wrapT = THREE.RepeatWrapping; spec.roof.repeat.set(n, n);
  const roof = new THREE.Mesh(new THREE.ConeGeometry((W / 2 + 0.16) * Math.SQRT2, spec.roofH, 4, 1), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.set(n / 2, spec.wallH + spec.roofH / 2, n / 2);
  s.add(roof);
  // drzwi i okna na ścianach widocznych z kamery (+X i +Z)
  const dark = std(0x2c1f12, 1);
  s.add(box(0.36, Math.min(0.62, spec.wallH * 0.62), 0.04, dark, n / 2, Math.min(0.31, spec.wallH * 0.31), n / 2 + W / 2 + 0.01));
  for (let i = 0; i < n; i++) s.add(box(0.04, 0.2, 0.16, dark, n / 2 + W / 2 + 0.01, spec.wallH * 0.62, inset + (i + 0.5) * (W / n)));
  if (spec.flag) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.9, 6), std(0x4a3420));
    pole.position.set(n / 2, spec.wallH + spec.roofH + 0.4, n / 2); s.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.24, 8, 2), new THREE.MeshStandardMaterial({ color: TEAM[team], side: THREE.DoubleSide, roughness: 0.8 }));
    const p = flag.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9) * 0.03);
    flag.geometry.computeVertexNormals();
    flag.position.set(n / 2 + 0.15, spec.wallH + spec.roofH + 0.72, n / 2 - 0.15); flag.rotation.y = -Math.PI / 4;
    s.add(flag);
  } else {
    const banner = box(0.03, 0.34, 0.2, std(TEAM[team], 0.8), n / 2 + W / 2 + 0.02, spec.wallH * 0.55, n / 2 - 0.35);
    s.add(banner);
  }
}

function buildingSprite(kind: BuildingKind, team: number): Sprite {
  const n = kind === 'house' || kind === 'storehouse' ? 2 : 3;
  const s = scene(4);
  if (kind === 'farm') {
    const field = new THREE.Mesh(new THREE.PlaneGeometry(n - 0.2, n - 0.2), new THREE.MeshStandardMaterial({ map: TEX.field(), roughness: 1 }));
    field.rotation.x = -Math.PI / 2; field.position.set(n / 2, 0.01, n / 2); s.add(field);
    const wheat = std(0xd8b850, 0.9), r = mulberry32(3);
    for (let i = 0; i < 160; i++) { const st = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.16, 4), wheat); st.position.set(0.2 + r() * (n - 0.4), 0.08, 0.2 + r() * (n - 0.4)); s.add(st); }
    const post = std(0x6b4a2a);
    for (let i = 0; i <= 6; i++) for (const [x, z] of [[i * n / 6, 0.03], [i * n / 6, n - 0.03], [0.03, i * n / 6], [n - 0.03, i * n / 6]]) s.add(box(0.04, 0.16, 0.04, post, x, 0.08, z));
    const sc = box(0.1, 0.14, 0.06, std(TEAM[team]), n * 0.7, 0.3, n * 0.3); s.add(sc);
    s.add(box(0.02, 0.4, 0.02, post, n * 0.7, 0.2, n * 0.3));
  } else if (kind === 'townhall') houseModel(s, { n, wallH: 1.07, roofH: 1.12, walls: TEX.stone(), roof: TEX.roofTiles([176, 92, 60]), flag: true }, team);
  else if (kind === 'barracks') {
    houseModel(s, { n, wallH: 0.82, roofH: 0.78, walls: TEX.stone(), roof: TEX.roofTiles([130, 100, 72]), flag: true }, team);
    const wood = std(0x6b4a2a), steel = std(0xc8ccd2, 0.4, 0.8);
    for (let i = 0; i < 4; i++) { s.add(box(0.03, 0.6, 0.03, wood, n + 0.1, 0.3, 0.6 + i * 0.12)); s.add(box(0.05, 0.1, 0.02, steel, n + 0.1, 0.64, 0.6 + i * 0.12)); }
  } else if (kind === 'house') houseModel(s, { n, wallH: 0.62, roofH: 0.78, walls: TEX.plaster(), roof: TEX.thatch(), flag: false }, team);
  else {
    houseModel(s, { n, wallH: 0.66, roofH: 0.56, walls: TEX.planks(), roof: TEX.roofTiles([96, 80, 64]), flag: false }, team);
    const barrel = std(0x7a5530);
    for (const [x, z] of [[0.4, n + 0.15], [0.62, n + 0.2], [n + 0.18, 0.5]]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.2, 10), barrel); b.position.set(x, 0.1, z); s.add(b); }
  }
  // te same wymiary i kotwica co grafika malowana kodem (kotwica = górny wierzchołek podstawy)
  const wallH = kind === 'townhall' ? 42 : kind === 'barracks' ? 32 : kind === 'house' ? 24 : kind === 'storehouse' ? 26 : 0;
  const roofH = kind === 'townhall' ? 44 : kind === 'barracks' ? 30 : kind === 'house' ? 30 : kind === 'storehouse' ? 22 : 0;
  const W = n * 64 + 24, top = kind === 'farm' ? 30 : wallH + roofH + 44;
  return shoot(s, W, top + n * 32 + 8, W / 2, top, 0, 0);
}

export function renderBuildings(): Record<BuildingKind, Sprite[]> {
  const kinds: BuildingKind[] = ['townhall', 'house', 'storehouse', 'farm', 'barracks'];
  const out = {} as Record<BuildingKind, Sprite[]>;
  for (const k of kinds) out[k] = [0, 1, 2, 3].map(t => buildingSprite(k, t));
  return out;
}

// ---------- jednostki ----------

const SKIN = 0xe0b48a;

/** Postać złożona z prostych brył; pose: faza kroku (−1..1) albo zamach przy pracy. */
function figure(type: UnitType, team: number, step: number, idle: boolean): THREE.Group {
  const g = new THREE.Group();
  const tc = TEAM[team];
  const tunic = type === 'peasant' ? 0x8c6a43 : type === 'swordsman' ? 0x8d9096 : 0x556f36;
  const pants = type === 'swordsman' ? 0x4a4a52 : 0x5d4a33;
  const legGeo = new THREE.CylinderGeometry(0.035, 0.03, 0.3, 6);
  legGeo.translate(0, -0.15, 0);
  const swing = idle ? 0 : step * 0.5;
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(legGeo, std(pants));
    leg.position.set(side * 0.055, 0.32, 0); leg.rotation.x = swing * side; g.add(leg);
    const boot = box(0.06, 0.04, 0.1, std(0x2e2218), 0, -0.29, 0.02); leg.add(boot);
  }
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.32, 8), std(tunic, type === 'swordsman' ? 0.5 : 0.9, type === 'swordsman' ? 0.5 : 0));
  body.position.y = 0.48; g.add(body);
  if (type === 'swordsman') { const tab = box(0.13, 0.27, 0.03, std(tc), 0, 0.47, 0.115); g.add(tab); const cross = box(0.025, 0.12, 0.01, std(0xf0e2b0), 0, 0.5, 0.132); g.add(cross); }
  else { const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.035, 8), std(tc)); belt.position.y = 0.4; g.add(belt); }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), std(SKIN, 0.7));
  head.position.y = 0.72; g.add(head);
  if (type === 'swordsman') {
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.083, 12, 8, 0, Math.PI * 2, 0, Math.PI / 1.9), std(0xa0a6ae, 0.35, 0.85));
    helm.position.y = 0.73; g.add(helm);
    g.add(box(0.015, 0.07, 0.02, std(0x80868e, 0.4, 0.8), 0, 0.7, 0.08));
  } else if (type === 'crossbowman') {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 8, Math.PI * 0.15, Math.PI * 1.7), std(tc));
    hood.position.y = 0.73; hood.rotation.y = Math.PI; g.add(hood);
  } else {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.015, 14), std(0xcfae5e)); brim.position.y = 0.77; g.add(brim);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.07, 10), std(0xb8954a)); crown.position.y = 0.81; g.add(crown);
  }
  // ramiona
  const armGeo = new THREE.CylinderGeometry(0.03, 0.028, 0.26, 6); armGeo.translate(0, -0.13, 0);
  const arms: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(armGeo, std(tunic));
    arm.position.set(side * 0.14, 0.62, 0); arm.rotation.x = -swing * side * 0.8 - (type === 'swordsman' && side === -1 ? 0.6 : 0);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), std(SKIN)); hand.position.y = -0.27; arm.add(hand);
    g.add(arm); arms.push(arm);
  }
  const [left, right] = arms;
  if (type === 'swordsman') {
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 14), std(tc, 0.6));
    shield.rotation.z = Math.PI / 2; shield.position.set(-0.04, -0.17, 0.05); left.add(shield);
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), std(0xd8d2c4, 0.3, 0.8)); boss.position.set(-0.06, -0.17, 0.05); left.add(boss);
    const blade = box(0.02, 0.34, 0.05, std(0xdfe3e8, 0.25, 0.9), 0, -0.27, 0.18); blade.rotation.x = Math.PI / 2.4; right.add(blade);
  } else if (type === 'crossbowman') {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.012, 6, 16, Math.PI * 0.9), std(0x6b4a24));
    bow.rotation.set(0, Math.PI / 2, Math.PI / 2 + 0.15); bow.position.set(0, -0.26, 0.04); left.add(bow);
    const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.26, 8), std(0x6a4a2a)); quiver.position.set(0.06, 0.55, -0.13); quiver.rotation.x = 0.3; g.add(quiver);
  } else {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 5), std(0x7a5a34)); handle.position.set(0, -0.27, 0.1); handle.rotation.x = Math.PI / 2.3; right.add(handle);
    const headAxe = box(0.02, 0.09, 0.07, std(0xa7a9ad, 0.35, 0.8), 0, -0.3, 0.26); right.add(headAxe);
  }
  return g;
}

/** Kierunek ekranowy 0..7 (0 = w prawo, 2 = w dół) → obrót postaci wokół osi pionowej. */
export function yawForDir(dir: number): number {
  const a = dir * Math.PI / 4;
  const vx = (Math.cos(a) + 2 * Math.sin(a)) / 2, vy = (2 * Math.sin(a) - Math.cos(a)) / 2; // kafelki: x → +X, y → +Z
  return Math.atan2(vx, vy);
}

export function renderUnits(teams = [0, 1, 2, 3]): UnitSprites {
  const out = {} as UnitSprites;
  for (const type of ['peasant', 'swordsman', 'archer'] as UnitType[]) {
    out[type] = [0, 1, 2, 3].map(team => {
      const arr: Sprite[] = [];
      for (let dir = 0; dir < 8; dir++) for (let f = 0; f < 8; f++) {
        if (!teams.includes(team)) { arr.push(arr[0] ?? { img: document.createElement('canvas'), ax: 18, ay: 42, w: 36, h: 48 }); continue; }
        const s = scene(1.5);
        const fig = figure(type, team, Math.sin((f / 4) * Math.PI * 2), f >= 4);
        fig.rotation.y = yawForDir(dir);
        s.add(fig);
        arr.push(shoot(s, 36, 48, 18, 42));
      }
      return arr;
    });
  }
  return out;
}
