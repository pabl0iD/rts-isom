// Budynki z kodu (0.54): zamki frakcji w trzech stopniach (gród, kamienny zamek, siedziba Korony),
// domy według epok, świątynie frakcji, koszary i stajnia. Układ jak w page.ts: podstawa na kafelkach 0..n
// w osiach x i z, y w górę, widz patrzy od strony +x +z. Czysta czerwień (0xff1a1a) to barwa drużyny (maska).
import * as THREE from 'three';

export type Fac = 'europa' | 'azja' | 'arabia' | 'natura' | 'krasnoludy' | 'wikingowie';

const flat = (color: number, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, flatShading: true });
const glow = (color: number, em: number) => { const m = flat(color, 0.4); m.emissive = new THREE.Color(em); return m; };
function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m;
}
function cyl(rt: number, rb: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg = 12): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y, z); return m;
}
function cone(r: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg = 12): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat); m.position.set(x, y, z); if (seg === 4) m.rotation.y = Math.PI / 4; return m;
}
function dome(r: number, mat: THREE.Material, x: number, y: number, z: number, sy = 1): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat); m.position.set(x, y, z); m.scale.y = sy; return m;
}
function blob(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), mat); m.scale.set(w, h, d); m.position.set(x, y, z); return m;
}
const RED = () => flat(0xff1a1a, 0.95);
/** Chorągiew drużyny na drzewcu (płachta zwrócona do widza). */
function banner(g: THREE.Group, x: number, y: number, z: number, h = 0.55, w = 0.26) {
  g.add(cyl(0.014, 0.014, h, flat(0x4a3420), x, y + h / 2, z, 6));
  const f = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.62), RED()); (f.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  f.position.set(x + w * 0.38, y + h - w * 0.32, z + w * 0.38); f.rotation.y = Math.PI / 4; g.add(f);
}
/** Dach dwuspadowy: kalenica wzdłuż osi x. */
function gable(g: THREE.Group, w: number, d: number, y: number, x: number, z: number, mat: THREE.Material, mat2: THREE.Material, pitch = 0.75) {
  const half = d / 2 / Math.cos(pitch) + 0.04;
  for (const sd of [-1, 1]) {
    const r = box(w, 0.06, half, sd > 0 ? mat : mat2, x, y + Math.sin(pitch) * half / 2, z + sd * Math.cos(pitch) * half / 2);
    r.rotation.x = sd * pitch; g.add(r);
  }
  // szczyty (trójkąty) z tej samej bryły co ściany
  const tri = new THREE.Shape(); tri.moveTo(-d / 2, 0); tri.lineTo(d / 2, 0); tri.lineTo(0, Math.tan(pitch) * d / 2); tri.closePath();
  for (const sx of [-1, 1]) { const t = new THREE.Mesh(new THREE.ShapeGeometry(tri), mat2); (t.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide; t.position.set(x + sx * w / 2 * 0.97, y, z); t.rotation.y = Math.PI / 2; g.add(t); }
}
/** Blanki na murze wzdłuż odcinka. */
function crenels(g: THREE.Group, x0: number, z0: number, x1: number, z1: number, y: number, mat: THREE.Material, step = 0.2, s = 0.09) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.floor(L / step));
  for (let i = 0; i <= n; i += 2) { const t = i / n; g.add(box(s, s, s, mat, x0 + (x1 - x0) * t, y + s / 2, z0 + (z1 - z0) * t)); }
}
/** Częstokół z zaostrzonych pali wzdłuż odcinka (z przerwą na bramę, gdy gap). */
function palisade(g: THREE.Group, x0: number, z0: number, x1: number, z1: number, h: number, mat: THREE.Material, gap?: [number, number]) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 0.13);
  for (let i = 0; i <= n; i++) {
    const t = i / n; if (gap && t > gap[0] && t < gap[1]) continue;
    const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, hh = h * (0.92 + ((i * 37) % 7) / 50);
    g.add(cyl(0.05, 0.055, hh, mat, x, hh / 2, z, 6)); g.add(cone(0.05, 0.12, mat, x, hh + 0.06, z, 6));
  }
}

interface Pal { wall: number; wallD: number; roof: number; roof2: number; wood: number; trim: number; ground: number; }
const PAL: Record<Fac, Pal> = {
  europa: { wall: 0xa8a294, wallD: 0x868073, roof: 0xff1a1a, roof2: 0xd01515, wood: 0x6e4a2c, trim: 0xc9a24a, ground: 0x8a7a5c },
  azja: { wall: 0xe0d6c0, wallD: 0x8f8a80, roof: 0x3b4350, roof2: 0x2c323c, wood: 0x6a3a30, trim: 0xd8b14a, ground: 0x8d8670 },
  arabia: { wall: 0xdcc396, wallD: 0xbfa475, roof: 0xf0e8d6, roof2: 0x1f9e94, wood: 0x7a5232, trim: 0xd8b14a, ground: 0xc8ae7c },
  natura: { wall: 0x6b4a2e, wallD: 0x4e3622, roof: 0x3f7a35, roof2: 0x5c9a3e, wood: 0x6b4a2e, trim: 0xd8c86a, ground: 0x6a7a44 },
  krasnoludy: { wall: 0x948e84, wallD: 0x6f6a62, roof: 0x5a5652, roof2: 0x4a4744, wood: 0x5a3b22, trim: 0xc9a24a, ground: 0x6e6a60 },
  wikingowie: { wall: 0x7a5232, wallD: 0x4e3420, roof: 0x5a4a3a, roof2: 0x4a3c2e, wood: 0x7a5232, trim: 0xb8b0a0, ground: 0x7a6e50 },
};

/** Dach wieży w stylu frakcji (y: wierzch ściany, r: promień wieży). */
function towerRoof(g: THREE.Group, fac: Fac, x: number, y: number, z: number, r: number, P: Pal, tier: number) {
  const roof = flat(P.roof, 0.9), roof2 = flat(P.roof2, 0.9);
  if (fac === 'europa') { g.add(cone(r * 1.25, r * 2.4, roof, x, y + r * 1.2, z)); if (tier >= 2) g.add(blob(0.07, 0.07, 0.07, flat(P.trim, 0.3, 0.7), x, y + r * 2.5, z)); }
  else if (fac === 'azja') {
    // dwie kondygnacje dachu z wywiniętymi okapami
    for (let k = 0; k < 2; k++) { const rr = r * (1.55 - k * 0.45), yy = y + k * r * 0.75; g.add(cone(rr, r * 0.55, roof, x, yy + r * 0.27, z, 4)); g.add(box(rr * 1.45, 0.03, rr * 1.45, roof2, x, yy + 0.02, z)); }
    g.add(cyl(0.012, 0.012, r * 0.8, flat(P.trim, 0.3, 0.7), x, y + r * 1.75, z, 6));
  } else if (fac === 'arabia') { g.add(dome(r * 1.05, roof, x, y, z, 1.25)); g.add(cyl(r * 1.08, r * 1.08, 0.05, roof2, x, y + 0.02, z)); g.add(cone(0.03, 0.16, flat(P.trim, 0.3, 0.7), x, y + r * 1.4, z, 6)); }
  else if (fac === 'natura') { g.add(blob(r * 2.6, r * 1.8, r * 2.6, roof, x, y + r * 0.6, z)); g.add(blob(r * 1.7, r * 1.3, r * 1.7, roof2, x + r * 0.3, y + r * 1.3, z + r * 0.2)); }
  else if (fac === 'krasnoludy') { crenels(g, x - r, z + r, x + r, z + r, y, flat(P.wall), 0.12, 0.08); crenels(g, x + r, z - r, x + r, z + r, y, flat(P.wall), 0.12, 0.08); g.add(cyl(r * 0.45, r * 0.35, 0.12, flat(0x3a3734), x, y + 0.06, z)); g.add(cone(r * 0.35, 0.22, glow(0xffa030, 0xff6a00), x, y + 0.22, z, 6)); }
  else { g.add(cone(r * 1.3, r * 2.0, roof, x, y + r, z, 4)); }
}

/** Płachta w barwie drużyny zwisająca z lica budynku (+x albo +z), żeby siedzibę Korony było widać z daleka. */
function drape(g: THREE.Group, x: number, y: number, z: number, w: number, h: number, faceX: boolean) {
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), RED()); (p.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  p.position.set(x, y - h / 2, z); if (faceX) p.rotation.y = Math.PI / 2; g.add(p);
  const tip = new THREE.Shape(); tip.moveTo(-w / 2, 0); tip.lineTo(w / 2, 0); tip.lineTo(0, -w * 0.45); tip.closePath();
  const t = new THREE.Mesh(new THREE.ShapeGeometry(tip), RED()); (t.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  t.position.set(x, y - h, z); if (faceX) t.rotation.y = Math.PI / 2; g.add(t);
  const rod = box(faceX ? 0.03 : w + 0.08, 0.03, faceX ? w + 0.08 : 0.03, flat(0xc9a24a, 0.3, 0.7), x, y + 0.01, z); g.add(rod);
}

/** Wieża narożna: okrągła albo kwadratowa, w stylu frakcji. */
function tower(g: THREE.Group, fac: Fac, x: number, z: number, h: number, r: number, P: Pal, tier: number) {
  const wall = flat(P.wall), wallD = flat(P.wallD);
  if (fac === 'natura') {
    // drzewo-strażnica: pień z korzeniami i koroną
    g.add(cyl(r * 0.55, r * 0.8, h, wall, x, h / 2, z, 8));
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; const rt = box(0.06, 0.12, r * 0.9, wallD, x + Math.cos(a) * r * 0.7, 0.05, z + Math.sin(a) * r * 0.7); rt.rotation.y = -a; g.add(rt); }
  } else if (fac === 'krasnoludy' || fac === 'wikingowie' || fac === 'azja') {
    g.add(box(r * 1.8, h, r * 1.8, fac === 'azja' ? flat(P.wallD) : wall, x, h / 2, z));
    if (fac === 'krasnoludy') g.add(box(r * 2, 0.08, r * 2, wallD, x, h - 0.04, z));
    if (fac === 'azja') g.add(box(r * 1.6, h * 0.5, r * 1.6, flat(P.wall), x, h * 0.75, z));
    if (fac === 'wikingowie') for (let i = 0; i < 4; i++) g.add(box(r * 1.84, 0.02, r * 1.84, wallD, x, 0.15 + i * h / 4, z));
  } else {
    g.add(cyl(r, r * 1.08, h, wall, x, h / 2, z));
    g.add(cyl(r * 1.08, r * 1.08, 0.05, wallD, x, h - 0.03, z));
  }
  towerRoof(g, fac, x, h, z, r, P, tier);
}

/**
 * Zamek 3×3. tier 0: gród (Osada, Gród), tier 1: zamek (Księstwo, Królestwo), tier 2: siedziba Korony.
 * Każda frakcja ma własną bryłę, ale te same elementy: dwór lub donżon, brama od strony widza i chorągwie drużyny.
 */
export function makeCastle(fac: Fac, tier: number): THREE.Group {
  const g = new THREE.Group(), P = PAL[fac], c = 1.5;
  const wall = flat(P.wall), wallD = flat(P.wallD), wood = flat(P.wood), woodD = flat(0x4a3220), trim = flat(P.trim, 0.3, 0.7);
  g.add(box(2.92, 0.06, 2.92, flat(P.ground, 1), c, 0.03, c));
  // ---- obwód: częstokół (gród) albo mur z wieżami ----
  const lo = 0.16, hi = 2.84;
  if (tier === 0 || fac === 'wikingowie' || fac === 'natura') {
    const mat = fac === 'natura' ? flat(0x5a4028) : woodD, h = tier === 0 ? 0.5 : 0.62;
    if (fac === 'wikingowie' && tier > 0) for (const [x0, z0, x1, z1] of [[lo, lo, hi, lo], [lo, lo, lo, hi], [hi, lo, hi, hi], [lo, hi, hi, hi]]) g.add(box(Math.abs(x1 - x0) + 0.12, 0.18, Math.abs(z1 - z0) + 0.12, flat(0x8d877c), (x0 + x1) / 2, 0.09, (z0 + z1) / 2));
    palisade(g, lo, lo, hi, lo, h, mat); palisade(g, lo, lo, lo, hi, h, mat);
    palisade(g, hi, lo, hi, hi, h, mat, [0.36, 0.64]); palisade(g, lo, hi, hi, hi, h, mat, [0.36, 0.64]);
    if (fac === 'natura') for (const [x, z] of [[lo, hi], [hi, lo], [hi, hi], [lo, lo]]) g.add(blob(0.42, 0.34, 0.42, flat(P.roof2, 0.95), x, h + 0.05, z)); // żywopłot z liści na narożach
    if (fac === 'wikingowie') for (let i = 0; i < 4; i++) { const sh = cyl(0.11, 0.11, 0.03, i % 2 ? RED() : flat(0xd8cfb8), lo + 0.45 + i * 0.32, h * 0.55, hi + 0.04, 10); sh.rotation.x = Math.PI / 2; g.add(sh); }
    // wieżyczka bramy z bali
    for (const [x, z] of [[hi, c - 0.42], [hi, c + 0.42], [c - 0.42, hi], [c + 0.42, hi]]) { g.add(box(0.16, h + 0.35, 0.16, woodD, x, (h + 0.35) / 2, z)); }
    if (tier > 0) for (const [x, z] of [[lo, lo], [hi, lo], [lo, hi], [hi, hi]].slice(0, tier === 2 ? 4 : 2)) tower(g, fac, x, z, 1.05 + tier * 0.2, 0.2, P, tier);
  } else {
    const h = tier === 2 ? 0.72 : 0.6, t = 0.16;
    g.add(box(hi - lo, h, t, wall, c, h / 2, lo)); g.add(box(t, h, hi - lo, wall, lo, h / 2, c));
    for (const [x0, z0, x1, z1] of [[lo, lo, hi, lo], [lo, lo, lo, hi]]) crenels(g, x0, z0, x1, z1, h, wall);
    // przód: mur z bramą (dwa odcinki i łuk)
    for (const s of [-1, 1]) {
      g.add(box(t, h, 0.95, wall, hi, h / 2, c + s * 0.95)); g.add(box(0.95, h, t, wall, c + s * 0.95, h / 2, hi));
      crenels(g, hi, c + s * 0.5, hi, c + s * 1.4, h, wall); crenels(g, c + s * 0.5, hi, c + s * 1.4, hi, h, wall);
    }
    g.add(box(t + 0.04, 0.18, 0.5, wallD, hi, h - 0.09, c)); g.add(box(0.5, 0.18, t + 0.04, wallD, c, h - 0.09, hi));
    if (fac === 'arabia') for (const [x0, z0, x1, z1] of [[lo, lo, hi, lo], [lo, lo, lo, hi]]) { const L = Math.hypot(x1 - x0, z1 - z0); for (let i = 1; i < 8; i++) { const tt = i / 8; g.add(cone(0.06, 0.12, wall, x0 + (x1 - x0) * tt, h + 0.06, z0 + (z1 - z0) * tt, 4)); } void L; }
    const corners: [number, number][] = tier === 2 ? [[lo, lo], [hi, lo], [lo, hi], [hi, hi]] : [[lo, lo], [hi, lo], [lo, hi]];
    for (const [x, z] of corners) tower(g, fac, x, z, h + (fac === 'arabia' ? 0.75 : 0.5) + tier * 0.15, fac === 'arabia' ? 0.13 : fac === 'krasnoludy' ? 0.24 : 0.2, P, tier);
    // wrota
    g.add(box(0.03, h * 0.6, 0.34, woodD, hi + 0.085, h * 0.3, c)); g.add(box(0.34, h * 0.6, 0.03, woodD, c, h * 0.3, hi + 0.085));
  }
  // ---- siedziba w środku ----
  const k = tier === 0 ? 0.9 : tier === 1 ? 1.1 : 1.25, kh = tier === 0 ? 0.7 : tier === 1 ? 1.15 : 1.5, kx = c - 0.15, kz = c - 0.15;
  if (fac === 'europa') {
    if (tier === 0) { g.add(box(k * 1.2, kh, k, wood, kx, kh / 2, kz)); for (let i = 0; i < 5; i++) g.add(box(k * 1.22, 0.02, k + 0.02, woodD, kx, 0.12 + i * 0.13, kz)); gable(g, k * 1.3, k, kh, kx, kz, flat(P.roof, 0.9), flat(P.roof2, 0.9)); }
    else {
      g.add(box(k, kh, k, wall, kx, kh / 2, kz)); crenels(g, kx - k / 2, kz + k / 2, kx + k / 2, kz + k / 2, kh, wall, 0.15); crenels(g, kx + k / 2, kz - k / 2, kx + k / 2, kz + k / 2, kh, wall, 0.15);
      tower(g, fac, kx - k / 2 + 0.05, kz - k / 2 + 0.05, kh + 0.55 + tier * 0.25, 0.22, P, tier);
      g.add(cone(k * 0.42, 0.6, flat(P.roof, 0.9), kx + 0.15, kh + 0.3, kz + 0.15, 4));
    }
  } else if (fac === 'azja') {
    const floors = tier + 1;
    g.add(box(k * 1.1, 0.12, k * 1.1, wallD, kx, 0.06, kz));
    for (let f = 0; f < floors; f++) {
      const s = k * (1 - f * 0.18), y = 0.12 + f * 0.5;
      g.add(box(s * 0.82, 0.38, s * 0.82, flat(P.wall), kx, y + 0.19, kz));
      for (const [px, pz] of [[1, 1], [1, -1], [-1, 1]]) g.add(box(0.05, 0.38, 0.05, flat(P.wood), kx + px * s * 0.42, y + 0.19, kz + pz * s * 0.42));
      g.add(cone(s * 0.95, 0.24, flat(P.roof, 0.9), kx, y + 0.5, kz, 4)); g.add(box(s * 1.36, 0.03, s * 1.36, flat(P.roof2), kx, y + 0.39, kz));
    }
    g.add(cyl(0.015, 0.015, 0.4, trim, kx, 0.12 + floors * 0.5 + 0.3, kz, 6));
  } else if (fac === 'arabia') {
    const s = k * 0.95, hh = kh * 0.8;
    g.add(box(s, hh, s, wall, kx, hh / 2, kz));
    for (const sd of [[1, 0], [0, 1]]) for (let i = -1; i <= 1; i++) g.add(box(sd[0] ? 0.03 : 0.12, 0.22, sd[0] ? 0.12 : 0.03, flat(0x3a2a1a), kx + (sd[0] ? s / 2 + 0.01 : i * 0.28), hh * 0.55, kz + (sd[1] ? s / 2 + 0.01 : i * 0.28)));
    g.add(cyl(s * 0.36, s * 0.38, 0.12, wallD, kx, hh + 0.06, kz));
    g.add(dome(s * 0.37, flat(P.roof2, 0.6), kx, hh + 0.12, kz, 1.2)); g.add(cone(0.035, 0.2, trim, kx, hh + 0.12 + s * 0.45, kz, 6));
    if (tier > 0) { g.add(cyl(0.06, 0.07, kh + 0.9, wall, kx + s / 2 + 0.15, (kh + 0.9) / 2, kz - s / 2), cyl(0.09, 0.09, 0.06, wallD, kx + s / 2 + 0.15, kh + 0.55, kz - s / 2)); g.add(dome(0.08, flat(P.roof2, 0.6), kx + s / 2 + 0.15, kh + 0.9, kz - s / 2, 1.3)); }
  } else if (fac === 'natura') {
    // dom w pradawnym drzewie: gruby pień z drzwiami i ogromna korona
    const r = 0.32 + tier * 0.08, th = 0.9 + tier * 0.45;
    g.add(cyl(r * 0.8, r * 1.15, th, wall, kx, th / 2, kz, 10));
    for (let i = 0; i < 5; i++) { const a = i * 1.25; const rt = box(0.09, 0.14, r * 1.3, wallD, kx + Math.cos(a) * r, 0.07, kz + Math.sin(a) * r); rt.rotation.y = -a; g.add(rt); }
    g.add(box(0.2, 0.32, 0.03, flat(0x2a1a0e), kx + 0.12, 0.2, kz + r * 0.98));
    g.add(blob(0.12, 0.12, 0.03, glow(0xf6e08a, 0xb08a20), kx - 0.1, th * 0.6, kz + r * 0.85));
    const cr = 1.0 + tier * 0.3;
    g.add(blob(cr * 1.3, cr * 0.75, cr * 1.3, flat(P.roof, 0.95), kx, th + cr * 0.2, kz));
    g.add(blob(cr * 0.9, cr * 0.6, cr * 0.9, flat(P.roof2, 0.95), kx + 0.25, th + cr * 0.5, kz + 0.2));
    g.add(blob(cr * 0.7, cr * 0.5, cr * 0.7, flat(P.roof2, 0.95), kx - 0.3, th + cr * 0.45, kz - 0.25));
    if (tier >= 2) for (const [x, z] of [[0.4, 0.4], [-0.45, 0.2], [0.1, -0.5]]) g.add(blob(0.09, 0.09, 0.09, glow(0xffe680, 0xc0a020), kx + x, th + 0.15, kz + z));
  } else if (fac === 'krasnoludy') {
    // brama w zboczu: stopniowana kamienna góra z wielkimi wrotami i złotym obramieniem
    const steps = 2 + tier;
    for (let s = 0; s < steps; s++) { const w = k * (1.25 - s * 0.22), h = 0.36; g.add(box(w, h, w, s % 2 ? wallD : wall, kx, h / 2 + s * h, kz)); }
    const top = steps * 0.36;
    g.add(box(0.5, 0.56, 0.05, flat(0x2e2a26), kx + 0.05, 0.28, kz + k * 0.625 + 0.01));
    g.add(box(0.6, 0.06, 0.07, trim, kx + 0.05, 0.6, kz + k * 0.625 + 0.02)); for (const s of [-1, 1]) g.add(box(0.06, 0.58, 0.07, trim, kx + 0.05 + s * 0.29, 0.29, kz + k * 0.625 + 0.02));
    g.add(cyl(0.14, 0.1, 0.1, flat(0x3a3734), kx, top + 0.05, kz)); g.add(cone(0.12, 0.26, glow(0xffa030, 0xff6a00), kx, top + 0.23, kz, 6));
  } else {
    // wikingowie: długi dom z wygiętym dachem i smoczymi łbami na szczytach
    const L = k * 1.55, D = k * 0.75, hh = 0.42 + tier * 0.08;
    g.add(box(L, hh, D, wood, kx, hh / 2, kz)); for (let i = 0; i < 4; i++) g.add(box(L + 0.02, 0.02, D + 0.02, woodD, kx, 0.08 + i * hh / 4, kz));
    gable(g, L + 0.15, D + 0.2, hh, kx, kz, flat(tier >= 1 ? 0x5d7a3a : P.roof, 0.95), flat(tier >= 1 ? 0x4c6630 : P.roof2, 0.95), 0.95);
    const ridge = hh + Math.tan(0.95) * (D + 0.2) / 2;
    for (const s of [-1, 1]) { const nk = box(0.05, 0.3, 0.05, woodD, kx + s * (L / 2 + 0.06), ridge + 0.08, kz); nk.rotation.z = -s * 0.5; g.add(nk); g.add(blob(0.1, 0.07, 0.06, woodD, kx + s * (L / 2 + 0.16), ridge + 0.2, kz)); }
    g.add(box(0.22, 0.3, 0.03, flat(0x2e1d10), kx + 0.1, 0.15, kz + D / 2 + 0.01));
    if (tier === 2) for (let i = 0; i < 3; i++) { const sh = cyl(0.1, 0.1, 0.03, i === 1 ? trim : RED(), kx - 0.35 + i * 0.35, hh * 0.6, kz + D / 2 + 0.03, 10); sh.rotation.x = Math.PI / 2; g.add(sh); }
  }
  // ---- chorągwie drużyny: na siedzibie i (od zamku) przy bramie; Korona: złote zwieńczenia ----
  const keepTop = fac === 'natura' ? 0.9 + tier * 0.45 + (1 + tier * 0.3) * 0.9 : fac === 'krasnoludy' ? (2 + tier) * 0.36 + 0.3 : fac === 'azja' ? 0.12 + (tier + 1) * 0.5 + 0.2 : fac === 'europa' && tier > 0 ? kh : kh + 0.35;
  banner(g, kx + 0.05, keepTop, kz - 0.05, 0.6 + tier * 0.15, 0.28 + tier * 0.04);
  if (tier >= 1) { banner(g, hi + 0.02, 0.5, c - 0.5, 0.75); banner(g, c - 0.5, 0.5, hi + 0.02, 0.75); }
  if (tier >= 2) {
    // płachty drużyny na licach siedziby: wyraźny skok między zamkiem a siedzibą Korony
    const off: Partial<Record<Fac, [number, number, number]>> = {
      europa: [k / 2 + 0.012, kh - 0.12, 0.3], azja: [k * 0.41 + 0.012, 0.95, 0.24], arabia: [k * 0.475 + 0.012, kh * 0.78, 0.26],
      krasnoludy: [k * 0.405 + 0.012, 1.08, 0.2], wikingowie: [k * 0.375 + 0.012, 0.5, 0.2],
    };
    const o = off[fac];
    if (o) {
      for (const s of [-1, 1]) {
        if (fac !== 'wikingowie') drape(g, kx + o[0], o[1], kz + s * o[2], 0.18, o[1] * 0.55, true);
        drape(g, kx + s * o[2], o[1], kz + (fac === 'wikingowie' ? k * 0.375 + 0.012 : o[0]), 0.18, o[1] * 0.55, false);
      }
    } else for (const [x, z] of [[0.55, 0.2], [-0.2, 0.55]]) banner(g, kx + x, 1.6, kz + z, 0.9, 0.34);
    // korona nad bramą i złote tarcze
    const cr = new THREE.Group(); cr.position.set(hi + 0.04, 0.95, c + 0.02);
    cr.add(cyl(0.12, 0.11, 0.07, trim, 0, 0, 0, 10)); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; cr.add(cone(0.025, 0.08, trim, Math.cos(a) * 0.1, 0.07, Math.sin(a) * 0.1, 4)); }
    g.add(cr); banner(g, lo + 0.1, 0.9, hi - 0.1, 0.7); banner(g, hi - 0.1, 0.9, lo + 0.1, 0.7);
  }
  return g;
}

/** Dom 2×2: tier 0 chałupa pod strzechą, tier 2 dom murowany z piętrem i dachówką (tier 1 to model KayKit). */
export function makeHouse(tier: number): THREE.Group {
  const g = new THREE.Group(), c = 1;
  if (tier === 0) {
    const log = flat(0x80573a), logD = flat(0x5a3b22), straw = flat(0xcfae62, 1), strawD = flat(0xa98a44, 1);
    g.add(box(1.25, 0.46, 0.95, log, c, 0.23, c)); for (let i = 0; i < 4; i++) g.add(box(1.27, 0.022, 0.97, logD, c, 0.06 + i * 0.12, c));
    g.add(box(0.24, 0.32, 0.03, flat(0x2e1d10), c + 0.2, 0.16, c + 0.49));
    gable(g, 1.45, 1.05, 0.46, c, c, straw, strawD, 0.85);
    g.add(box(0.12, 0.3, 0.12, flat(0x8d877c), c - 0.4, 0.95, c - 0.15));
    for (let i = 0; i < 3; i++) g.add(box(0.45, 0.08, 0.08, flat(0x9a7048), c + 0.55, 0.05 + i * 0.08, c + 0.62));
    // barwa drużyny: płachta na płocie
    g.add(box(0.03, 0.3, 0.03, logD, c - 0.62, 0.15, c + 0.66)); g.add(box(0.22, 0.14, 0.02, RED(), c - 0.5, 0.22, c + 0.66));
    return g;
  }
  if (tier === 1) {
    // dom z bali na kamiennej podmurówce, gontowy dach w barwie drużyny, ganek i stos drewna
    const log = flat(0x8a5f3a), logD = flat(0x5a3b22), stone = flat(0x8d877c), sh = flat(0xff1a1a, 0.9), shD = flat(0xd01515, 0.9);
    g.add(box(1.32, 0.12, 1.02, stone, c, 0.06, c));
    g.add(box(1.28, 0.5, 0.98, log, c, 0.37, c)); for (let i = 0; i < 4; i++) g.add(box(1.3, 0.022, 1.0, logD, c, 0.18 + i * 0.12, c));
    g.add(box(0.24, 0.34, 0.03, flat(0x2e1d10), c + 0.25, 0.29, c + 0.5));
    g.add(box(0.16, 0.14, 0.03, glow(0xf6d68a, 0x6a4a10), c - 0.3, 0.42, c + 0.5));
    gable(g, 1.5, 1.15, 0.62, c, c, sh, shD, 0.78);
    g.add(box(0.13, 0.42, 0.13, stone, c - 0.42, 1.05, c - 0.2));
    for (const x of [0.06, 0.44]) g.add(box(0.04, 0.3, 0.04, logD, c + x, 0.27, c + 0.7));
    const pr = box(0.52, 0.03, 0.26, shD, c + 0.25, 0.44, c + 0.62); pr.rotation.x = 0.25; g.add(pr);
    for (let i = 0; i < 3; i++) g.add(box(0.08, 0.08, 0.36, flat(0x9a7048), c + 0.72, 0.05 + i * 0.08, c - 0.1 + (i % 2) * 0.02));
    return g;
  }
  const wall = flat(0xe4dccb), beam = flat(0x5a3b22), stone = flat(0x8d877c), tile = flat(0xff1a1a, 0.9), tileD = flat(0xd01515, 0.9);
  g.add(box(1.35, 0.42, 1.05, stone, c, 0.21, c));
  g.add(box(1.4, 0.48, 1.1, wall, c, 0.66, c));
  for (const x of [-0.69, 0, 0.69]) g.add(box(0.05, 0.48, 1.12, beam, c + x, 0.66, c));
  for (const z of [-0.54, 0.54]) { const d = box(1.42, 0.05, 0.05, beam, c, 0.66, c + z); d.rotation.z = 0.32; g.add(d); }
  g.add(box(0.26, 0.34, 0.03, flat(0x2e1d10), c + 0.25, 0.17, c + 0.53));
  for (const x of [-0.35, 0.35]) g.add(box(0.16, 0.16, 0.03, glow(0xf6d68a, 0x6a4a10), c + x, 0.68, c + 0.56));
  gable(g, 1.6, 1.2, 0.9, c, c, tile, tileD, 0.8);
  g.add(box(0.14, 0.4, 0.14, stone, c + 0.45, 1.35, c - 0.2));
  return g;
}

/** Świątynia 2×2 według frakcji (Europejczycy zostają przy gontynie). */
export function makeTemple(fac: Fac): THREE.Group {
  const g = new THREE.Group(), c = 1, P = PAL[fac], trim = flat(P.trim, 0.3, 0.7);
  g.add(box(1.9, 0.06, 1.9, flat(P.ground, 1), c, 0.03, c));
  if (fac === 'azja') {
    g.add(box(1.2, 0.14, 1.2, flat(0x8f8a80), c, 0.07, c));
    for (let f = 0; f < 3; f++) { const s = 0.85 - f * 0.18, y = 0.14 + f * 0.42; g.add(box(s * 0.8, 0.3, s * 0.8, flat(P.wall), c, y + 0.15, c)); g.add(cone(s * 0.92, 0.22, flat(P.roof, 0.9), c, y + 0.4, c, 4)); g.add(box(s * 1.3, 0.03, s * 1.3, flat(P.roof2), c, y + 0.3, c)); }
    g.add(cyl(0.012, 0.012, 0.45, trim, c, 1.6, c, 6));
    // brama torii przed świątynią
    const tor = flat(0x6a3a30);
    for (const s of [-1, 1]) g.add(cyl(0.035, 0.035, 0.62, tor, c + 0.75, 0.31, c + 0.15 + s * 0.3, 8));
    g.add(box(0.07, 0.06, 0.82, flat(0x2c323c), c + 0.75, 0.66, c + 0.15)); g.add(box(0.05, 0.04, 0.68, tor, c + 0.75, 0.55, c + 0.15));
    banner(g, c - 0.7, 0.05, c + 0.7, 0.75);
  } else if (fac === 'arabia') {
    g.add(box(1.2, 0.6, 1.2, flat(P.wall), c, 0.3, c));
    for (const [x, z] of [[0.61, 0], [0, 0.61]]) g.add(box(x ? 0.03 : 0.3, 0.42, x ? 0.3 : 0.03, flat(0x3a2a1a), c + x, 0.24, c + z));
    g.add(cyl(0.42, 0.44, 0.1, flat(P.wallD), c, 0.65, c)); g.add(dome(0.42, flat(P.roof2, 0.6), c, 0.7, c, 1.25)); g.add(cone(0.03, 0.2, trim, c, 1.3, c, 6));
    g.add(cyl(0.07, 0.08, 1.4, flat(P.wall), c - 0.68, 0.7, c - 0.68)); g.add(cyl(0.1, 0.1, 0.05, flat(P.wallD), c - 0.68, 1.15, c - 0.68)); g.add(dome(0.085, flat(P.roof2, 0.6), c - 0.68, 1.4, c - 0.68, 1.3));
    banner(g, c + 0.72, 0.05, c + 0.72, 0.7);
  } else if (fac === 'natura') {
    // kamienny krąg: wysokie głazy z nadprożami, ołtarz ze światłem w środku i dwie młode brzozy
    const st = flat(0x9a988a), stD = flat(0x7a786c);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2, h = 0.62 + (i % 2) * 0.12; const m = box(0.16, h, 0.11, i % 3 ? st : stD, c + Math.cos(a) * 0.72, h / 2, c + Math.sin(a) * 0.72); m.rotation.y = -a; g.add(m); }
    for (const a of [0.2 + Math.PI / 8 * 1, 0.2 + Math.PI / 8 * 9]) { const l = box(0.12, 0.08, 0.5, stD, c + Math.cos(a) * 0.72, 0.78, c + Math.sin(a) * 0.72); l.rotation.y = -a; g.add(l); }
    g.add(box(0.36, 0.2, 0.26, flat(0x77736c), c, 0.1, c)); g.add(blob(0.16, 0.16, 0.16, glow(0xffe680, 0xc0a020), c, 0.3, c));
    for (const [x, z] of [[-0.75, 0.6], [0.7, -0.7]]) { g.add(cyl(0.025, 0.035, 0.6, flat(0xe8e4d8), c + x, 0.3, c + z, 6)); g.add(blob(0.3, 0.36, 0.3, flat(P.roof2, 0.95), c + x, 0.72, c + z)); }
    banner(g, c - 0.75, 0.05, c + 0.65, 0.7);
  } else if (fac === 'krasnoludy') {
    // kamienna kaplica przodków z runami i ogniem przed wrotami
    g.add(box(1.3, 0.75, 1.1, flat(P.wall), c, 0.375, c)); g.add(box(1.4, 0.08, 1.2, flat(P.wallD), c, 0.79, c));
    g.add(box(1.0, 0.3, 0.8, flat(P.wall), c, 0.98, c)); g.add(cone(0.55, 0.35, flat(P.roof), c, 1.3, c, 4));
    g.add(box(0.36, 0.5, 0.04, flat(0x2e2a26), c + 0.1, 0.25, c + 0.56)); g.add(box(0.44, 0.05, 0.06, trim, c + 0.1, 0.52, c + 0.57));
    for (const [x, z] of [[0.75, 0.55], [-0.6, 0.72]]) { const st = box(0.14, 0.5, 0.1, flat(0x6f6b66), c + x, 0.25, c + z); g.add(st); g.add(box(0.06, 0.18, 0.01, glow(0x8fd8ff, 0x2a7aff), c + x, 0.3, c + z + 0.055)); }
    g.add(cyl(0.12, 0.09, 0.1, flat(0x3a3734), c + 0.75, 0.05, c - 0.3)); g.add(cone(0.1, 0.22, glow(0xffa030, 0xff6a00), c + 0.75, 0.21, c - 0.3, 6));
    banner(g, c - 0.72, 0.05, c - 0.5, 0.75);
  } else {
    // wikingowie: drewniany hof z piętrowym dachem i smoczymi łbami
    const wood = flat(P.wood), woodD = flat(0x4e3420), roof = flat(0x4a3c2e, 0.95), roof2 = flat(0x3a2e22, 0.95);
    g.add(box(1.0, 0.45, 0.85, wood, c, 0.225, c)); for (let i = 0; i < 3; i++) g.add(box(1.02, 0.02, 0.87, woodD, c, 0.08 + i * 0.14, c));
    g.add(cone(0.85, 0.42, roof, c, 0.66, c, 4)); g.add(box(0.5, 0.26, 0.45, wood, c, 0.98, c)); g.add(cone(0.48, 0.42, roof2, c, 1.32, c, 4));
    for (const [x, z] of [[0.62, 0.55], [-0.62, 0.55], [0.62, -0.55]]) { const nk = box(0.04, 0.22, 0.04, woodD, c + x, 0.62, c + z); g.add(nk); g.add(blob(0.08, 0.06, 0.05, woodD, c + x * 1.08, 0.75, c + z * 1.08)); }
    g.add(box(0.2, 0.3, 0.03, flat(0x2e1d10), c + 0.15, 0.15, c + 0.43));
    banner(g, c + 0.75, 0.05, c + 0.72, 0.72);
  }
  return g;
}

/** Koszary 3×3: długi budynek z bali, plac ćwiczeń z kukłami, stojak z bronią i chorągiew. */
export function makeKoszary(): THREE.Group {
  const g = new THREE.Group(), wood = flat(0x7a5232), woodD = flat(0x4e3420), stone = flat(0x8d877c), roof = flat(0x5e4a38, 0.95), roof2 = flat(0x4c3c2c, 0.95), metal = flat(0xb0b4ba, 0.4, 0.6);
  g.add(box(2.92, 0.06, 2.92, flat(0x8a7a5c, 1), 1.5, 0.03, 1.5));
  g.add(box(2.6, 0.05, 1.3, flat(0x9c8a64, 1), 1.5, 0.065, 2.2));
  // długi budynek z tyłu: kamienna podmurówka, bale, dach dwuspadowy
  g.add(box(2.4, 0.18, 1.0, stone, 1.4, 0.09, 0.85));
  g.add(box(2.3, 0.5, 0.9, wood, 1.4, 0.43, 0.85)); for (let i = 0; i < 4; i++) g.add(box(2.32, 0.02, 0.92, woodD, 1.4, 0.24 + i * 0.12, 0.85));
  gable(g, 2.5, 1.1, 0.68, 1.4, 0.85, roof, roof2, 0.7);
  for (const x of [0.75, 1.4, 2.05]) g.add(box(0.22, 0.32, 0.03, flat(0x2e1d10), x, 0.34, 1.31));
  g.add(box(0.12, 0.35, 0.12, stone, 2.3, 1.2, 0.7));
  // tarcze drużyny na ścianie
  for (const x of [1.08, 1.72]) { const sh = cyl(0.11, 0.11, 0.03, RED(), x, 0.48, 1.32, 10); sh.rotation.x = Math.PI / 2; g.add(sh); g.add(blob(0.04, 0.04, 0.02, metal, x, 0.48, 1.345)); }
  // kukły do ćwiczeń i stojak z włóczniami
  for (const [x, z] of [[0.75, 2.1], [1.35, 2.35]]) {
    g.add(cyl(0.025, 0.025, 0.55, woodD, x, 0.3, z, 6)); g.add(box(0.36, 0.04, 0.04, woodD, x, 0.45, z));
    g.add(blob(0.18, 0.28, 0.14, flat(0xc9a45a, 1), x, 0.4, z)); g.add(blob(0.11, 0.11, 0.11, flat(0xc9a45a, 1), x, 0.62, z));
  }
  g.add(box(0.06, 0.5, 0.06, woodD, 2.1, 0.25, 2.0), box(0.06, 0.5, 0.06, woodD, 2.6, 0.25, 2.0), box(0.56, 0.05, 0.06, woodD, 2.35, 0.42, 2.0));
  for (let i = 0; i < 4; i++) { const sp = cyl(0.012, 0.012, 0.75, woodD, 2.17 + i * 0.12, 0.4, 2.05, 5); sp.rotation.x = -0.15; g.add(sp); g.add(cone(0.025, 0.08, metal, 2.17 + i * 0.12, 0.79, 2.0, 4)); }
  // tarcza strzelnicza
  const tg = cyl(0.18, 0.18, 0.04, flat(0xe0d6c0), 2.35, 0.32, 2.65, 14); tg.rotation.x = Math.PI / 2 - 0.25; g.add(tg);
  const tc = cyl(0.07, 0.07, 0.045, RED(), 2.35, 0.32, 2.66, 12); tc.rotation.x = Math.PI / 2 - 0.25; g.add(tc);
  // płot wokół placu
  for (let i = 0; i < 9; i++) g.add(box(0.05, 0.26, 0.05, woodD, 0.2 + i * 0.33, 0.13, 2.88));
  g.add(box(2.7, 0.04, 0.04, wood, 1.5, 0.2, 2.88));
  banner(g, 2.75, 0.05, 1.45, 1.0, 0.34);
  return g;
}

/** Stajnia 3×3: otwarte boksy pod daszkiem, koń przy żłobie, siano i wybieg z płotem. */
export function makeStajnia(horse?: () => THREE.Object3D): THREE.Group {
  const g = new THREE.Group(), wood = flat(0x8a5f36), woodD = flat(0x5a3b22), roof = flat(0x6f5a46, 0.95), roof2 = flat(0x5a4838, 0.95), straw = flat(0xd6b864, 1), strawD = flat(0xb8984a, 1);
  g.add(box(2.92, 0.06, 2.92, flat(0x8a7a5c, 1), 1.5, 0.03, 1.5));
  g.add(box(1.6, 0.04, 1.2, flat(0xa08a58, 1), 2.1, 0.06, 2.15));
  // budynek z boksami: tylna ściana, przegrody, dach na słupach
  g.add(box(2.6, 0.75, 0.1, wood, 1.4, 0.375, 0.3)); g.add(box(0.1, 0.75, 1.0, wood, 0.15, 0.375, 0.8));
  for (let i = 0; i < 4; i++) g.add(box(0.06, 0.42, 0.75, woodD, 0.55 + i * 0.6, 0.21, 0.72));
  for (let i = 0; i < 5; i++) g.add(box(0.08, 0.78, 0.08, woodD, 0.2 + i * 0.6, 0.39, 1.25));
  gable(g, 2.75, 1.25, 0.78, 1.4, 0.75, roof, roof2, 0.55);
  // drzwi boksów (dolne połówki) i siano w środku
  for (let i = 0; i < 4; i++) { g.add(box(0.5, 0.3, 0.04, wood, 0.85 + i * 0.6 - 0.3 + 0.03, 0.17, 1.24)); g.add(blob(0.36, 0.14, 0.3, straw, 0.85 + i * 0.6 - 0.3, 0.08, 0.7)); }
  // koń przy żłobie na wybiegu
  if (horse) { const h = horse(); h.position.set(1.85, 0.06, 2.0); h.rotation.y = Math.PI / 2 + 0.5; h.scale.setScalar(0.8); g.add(h); }
  g.add(box(0.5, 0.14, 0.18, woodD, 2.45, 0.14, 2.55)); g.add(box(0.44, 0.03, 0.12, flat(0x4a7a9a, 0.3), 2.45, 0.21, 2.55));
  // bele siana
  for (const [x, z, r] of [[0.45, 2.3, 0.2], [0.75, 2.45, -0.3], [0.55, 2.62, 0.5]] as [number, number, number][]) { const b = cyl(0.13, 0.13, 0.22, r > 0 ? straw : strawD, x, 0.14, z, 10); b.rotation.z = Math.PI / 2; b.rotation.y = r; g.add(b); }
  // płot wybiegu
  for (let i = 0; i < 6; i++) { g.add(box(0.05, 0.3, 0.05, woodD, 1.3 + i * 0.3, 0.15, 2.85)); g.add(box(0.05, 0.3, 0.05, woodD, 2.85, 0.15, 1.5 + i * 0.27)); }
  g.add(box(1.6, 0.04, 0.04, wood, 2.07, 0.24, 2.85), box(1.6, 0.04, 0.04, wood, 2.07, 0.13, 2.85));
  g.add(box(0.04, 0.04, 1.4, wood, 2.85, 0.24, 2.17), box(0.04, 0.04, 1.4, wood, 2.85, 0.13, 2.17));
  // derki drużyny na płocie i chorągiew
  g.add(box(0.26, 0.18, 0.02, RED(), 1.6, 0.18, 2.87)); g.add(box(0.02, 0.18, 0.26, RED(), 2.87, 0.18, 1.8));
  banner(g, 0.2, 0.78, 1.3, 0.6, 0.3);
  return g;
}
