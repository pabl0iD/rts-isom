// Punkt wejścia klienta: generowanie świata, sterowanie, pętla gry.
import { MAP_SIZES, MAP_TYPES, MapParams, MapType } from '../sim/mapgen';
import { freeTilesAround } from '../sim/pathfinding';
import { OBJECT_NAMES, T, TERRAIN } from '../sim/terrain';
import { UNIT_TYPES, Unit, UnitType, createUnit, orderMove, updateUnits } from '../sim/units';
import { World } from '../sim/world';
import { buildTileArt } from './art';
import { HW, TH, toScreen } from './iso';
import { Minimap } from './minimap';
import { MAX_ZOOM, MIN_ZOOM, Marker, Renderer } from './renderer';
import { buildObjectSprites, buildTownHall, buildUnitSprites } from './sprites';

{
  const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
  const canvas = $<HTMLCanvasElement>('view');
  const seedIn = $<HTMLInputElement>('seed'), sizeIn = $<HTMLSelectElement>('size'), typeIn = $<HTMLSelectElement>('type');
  const info = $('info'), selBox = $('sel'), loading = $('loading'), genStat = $('genStat');

  const renderer = new Renderer(canvas, buildTileArt(), buildObjectSprites(), buildUnitSprites());
  const halls = [buildTownHall(0), buildTownHall(1)];
  const minimap = new Minimap($<HTMLCanvasElement>('mini'));

  let world: World;
  let units: Unit[] = [];
  const selected = new Set<number>();
  const markers: Marker[] = [];
  let hover: [number, number] | null = null;
  let time = 0;

  // ---------- ustawienia generatora ----------
  for (const s of MAP_SIZES) sizeIn.add(new Option(s.label, String(s.size)));
  for (const t of MAP_TYPES) typeIn.add(new Option(t.label, t.type));
  const WORDS = ['gniezno', 'grodzisko', 'kurhan', 'bursztyn', 'trakt', 'wiec', 'jantar', 'sokol', 'topor', 'warownia', 'puszcza', 'brod'];
  const randomSeed = () => `${WORDS[Math.floor(Math.random() * WORDS.length)]}-${100 + Math.floor(Math.random() * 900)}`;
  let saved: Partial<MapParams> = {};
  try { saved = JSON.parse(localStorage.getItem('rts-iso-settings') || '{}'); } catch { /* brak pamięci przeglądarki */ }
  seedIn.value = saved.seed || 'gniezno-966';
  sizeIn.value = String(saved.size || 512);
  typeIn.value = saved.type || 'kontynent';

  // ---------- nowa gra ----------
  function findSpawn(w: World): [number, number] {
    const c = Math.floor(w.size / 2);
    const good = (x: number, y: number, strict: boolean) => {
      const b0 = w.gen.base(x, y);
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const b = w.gen.base(x + dx, y + dy);
        if (b.height !== b0.height) return false;
        if (b.terrain === T.DEEP || b.terrain === T.SHALLOW || b.terrain === T.ROCK || b.terrain === T.SNOW || b.terrain === T.SAND) return false;
        if (strict && b.terrain === T.FOREST) return false;
      }
      return true;
    };
    for (const strict of [true, false]) {
      for (let r = 0; r < w.size / 2 - 8; r += 3) {
        const steps = Math.max(1, Math.floor(r / 3) * 8);
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const x = Math.round(c + Math.cos(a) * r), y = Math.round(c + Math.sin(a) * r);
          if (x > 8 && y > 8 && x < w.size - 8 && y < w.size - 8 && good(x, y, strict)) return [x, y];
        }
      }
    }
    return [c, c];
  }

  function spawnGroup(team: number, ax: number, ay: number, list: [UnitType, number][]) {
    const total = list.reduce((s, [, n]) => s + n, 0);
    const spots = freeTilesAround(world, ax, ay, total, 10);
    let i = 0;
    for (const [type, n] of list) for (let k = 0; k < n && i < spots.length; k++, i++) {
      const u = createUnit(world, type, team, spots[i][0], spots[i][1]);
      u.dir = team ? 6 : 2;
      units.push(u);
    }
  }

  function newGame() {
    const params: MapParams = { seed: seedIn.value.trim() || randomSeed(), size: Number(sizeIn.value), type: typeIn.value as MapType };
    seedIn.value = params.seed;
    try { localStorage.setItem('rts-iso-settings', JSON.stringify(params)); } catch { /* bez zapisu */ }
    loading.classList.add('on');
    setTimeout(() => {
      const t0 = performance.now();
      world = new World(params);
      renderer.setWorld(world);
      minimap.build(world);
      const [sx, sy] = findSpawn(world);
      for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) if (dx * dx + dy * dy <= 52) world.setObj(sx + dx, sy + dy, 0);
      const bx = sx - 1, by = sy - 1;
      for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) world.setBlock(bx + dx, by + dy, true);
      renderer.buildings = [{ x: bx, y: by, team: 0, sprite: halls[0] }];
      units = [];
      spawnGroup(0, sx + 3, sy + 3, [['swordsman', 5], ['archer', 3], ['peasant', 4]]);
      spawnGroup(1, sx + 12, sy - 4, [['swordsman', 3], ['archer', 2]]);
      renderer.units = units;
      selected.clear();
      markers.length = 0;
      const [cx, cy] = toScreen(sx + 2, sy + 2, world.height(sx, sy));
      renderer.cam = { x: cx, y: cy, zoom: 1 };
      const ms = performance.now() - t0;
      genStat.innerHTML = '';
      genStat.append(`Świat ${params.size}×${params.size} gotowy w `, Object.assign(document.createElement('b'), { textContent: `${Math.round(ms)} ms` }),
        '. Kafelki powstają dopiero, gdy na nie spojrzysz.');
      loading.classList.remove('on');
      updateSelection();
    }, 30);
  }

  $('gen').addEventListener('click', newGame);
  $('rand').addEventListener('click', () => { seedIn.value = randomSeed(); newGame(); });
  seedIn.addEventListener('keydown', e => { if (e.key === 'Enter') newGame(); });

  // ---------- zaznaczanie i rozkazy ----------
  function updateSelection() {
    const sel = units.filter(u => selected.has(u.id));
    if (!sel.length) { selBox.classList.remove('on'); return; }
    const counts = new Map<UnitType, number>();
    for (const u of sel) counts.set(u.type, (counts.get(u.type) || 0) + 1);
    selBox.textContent = [...counts].map(([t, n]) => `${n} × ${UNIT_TYPES[t].name}`).join(' · ') + ' · PPM: marsz';
    selBox.classList.add('on');
  }

  function issueMove(px: number, py: number) {
    const sel = units.filter(u => selected.has(u.id));
    if (!sel.length) return;
    const t = renderer.pickTile(...renderer.screenToWorld(px, py));
    if (!t) return;
    orderMove(world, sel, t[0], t[1]);
    markers.push({ x: t[0], y: t[1], z: world.height(t[0], t[1]), t: time });
    if (markers.length > 8) markers.shift();
  }

  function clickSelect(px: number, py: number, add: boolean) {
    const u = renderer.pickUnit(...renderer.screenToWorld(px, py), units.filter(u => u.team === 0));
    if (!add) selected.clear();
    if (u) { if (add && selected.has(u.id)) selected.delete(u.id); else selected.add(u.id); }
    updateSelection();
    return !!u;
  }

  function boxSelect(x0: number, y0: number, x1: number, y1: number, add: boolean) {
    if (!add) selected.clear();
    const [ax, ay] = renderer.screenToWorld(Math.min(x0, x1), Math.min(y0, y1));
    const [bx, by] = renderer.screenToWorld(Math.max(x0, x1), Math.max(y0, y1));
    for (const u of units) {
      if (u.team !== 0) continue;
      const [sx, sy] = toScreen(u.x, u.y, u.z);
      if (sx >= ax && sx <= bx && sy - 14 >= ay && sy - 14 <= by) selected.add(u.id);
    }
    updateSelection();
  }

  // ---------- kamera ----------
  function clampCam() {
    const c = renderer.cam, s = world.size;
    c.x = Math.max(-s * HW, Math.min(s * HW, c.x));
    c.y = Math.max(0, Math.min(s * TH, c.y));
  }

  function zoomAt(px: number, py: number, factor: number) {
    const [wx, wy] = renderer.screenToWorld(px, py);
    const c = renderer.cam;
    c.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, c.zoom * factor));
    c.x = wx - (px - renderer.cssW / 2) / c.zoom;
    c.y = wy - (py - renderer.cssH / 2) / c.zoom;
    clampCam();
  }

  function centerOnSelection() {
    const sel = units.filter(u => selected.has(u.id));
    if (!sel.length) return;
    let x = 0, y = 0, z = 0;
    for (const u of sel) { x += u.x; y += u.y; z += u.z; }
    const [sx, sy] = toScreen(x / sel.length, y / sel.length, z / sel.length);
    renderer.cam.x = sx; renderer.cam.y = sy;
  }

  // ---------- wejście: mysz, dotyk ----------
  let mouse = { x: -1, y: -1, inside: false };
  let drag: { x0: number; y0: number; x1: number; y1: number; mode: 'select' | 'pan'; moved: boolean; t: number } | null = null;
  const touches = new Map<number, { x: number; y: number }>();
  let pinch = 0;

  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerenter', () => { mouse.inside = true; });
  canvas.addEventListener('pointerleave', () => { mouse.inside = false; hover = null; });

  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        const [a, b] = [...touches.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y); drag = null;
      } else drag = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, mode: 'pan', moved: false, t: performance.now() };
      return;
    }
    if (e.button === 2) { issueMove(e.clientX, e.clientY); return; }
    if (e.button === 1) { e.preventDefault(); drag = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, mode: 'pan', moved: false, t: 0 }; return; }
    if (e.button === 0) drag = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, mode: 'select', moved: false, t: 0 };
  });

  canvas.addEventListener('pointermove', e => {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.inside = true;
    if (world) hover = renderer.pickTile(...renderer.screenToWorld(e.clientX, e.clientY));
    if (e.pointerType === 'touch') {
      const prev = touches.get(e.pointerId);
      if (!prev) return;
      if (touches.size === 2) {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const [a, b] = [...touches.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / pinch);
        pinch = d;
        return;
      }
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (!drag) return;
    const dx = e.clientX - drag.x1, dy = e.clientY - drag.y1;
    drag.x1 = e.clientX; drag.y1 = e.clientY;
    if (Math.hypot(drag.x1 - drag.x0, drag.y1 - drag.y0) > 6) drag.moved = true;
    if (drag.mode === 'pan') {
      renderer.cam.x -= dx / renderer.cam.zoom; renderer.cam.y -= dy / renderer.cam.zoom; clampCam();
    }
  });

  canvas.addEventListener('pointerup', e => {
    if (e.pointerType === 'touch') {
      touches.delete(e.pointerId);
      if (touches.size < 2) pinch = 0;
      if (drag && !drag.moved && performance.now() - drag.t < 350) {
        // stuknięcie: w jednostkę zaznacza ją, w teren wysyła tam zaznaczonych
        const hit = renderer.pickUnit(...renderer.screenToWorld(e.clientX, e.clientY), units.filter(u => u.team === 0));
        if (hit) { selected.clear(); selected.add(hit.id); updateSelection(); }
        else issueMove(e.clientX, e.clientY);
      }
      drag = null;
      return;
    }
    if (!drag) return;
    if (drag.mode === 'select') {
      if (drag.moved) boxSelect(drag.x0, drag.y0, drag.x1, drag.y1, e.shiftKey);
      else clickSelect(e.clientX, e.clientY, e.shiftKey);
    }
    drag = null;
  });

  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)));
  }, { passive: false });

  // minimapa
  const miniCanvas = $<HTMLCanvasElement>('mini');
  let miniDrag = false;
  const miniJump = (e: PointerEvent) => {
    const r = miniCanvas.getBoundingClientRect();
    const [tx, ty] = minimap.miniToTile(e.clientX - r.left, e.clientY - r.top);
    const [sx, sy] = toScreen(tx, ty, 0);
    renderer.cam.x = sx; renderer.cam.y = sy; clampCam();
  };
  miniCanvas.addEventListener('pointerdown', e => { miniDrag = true; miniCanvas.setPointerCapture(e.pointerId); miniJump(e); });
  miniCanvas.addEventListener('pointermove', e => { if (miniDrag) miniJump(e); });
  miniCanvas.addEventListener('pointerup', () => { miniDrag = false; });

  // klawiatura
  const keys = new Set<string>();
  addEventListener('keydown', e => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'SELECT') return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'a') {
      e.preventDefault();
      for (const u of units) if (u.team === 0) selected.add(u.id);
      updateSelection(); return;
    }
    keys.add(k);
    if (k === 'g') renderer.showGrid = !renderer.showGrid;
    if (k === ' ') { e.preventDefault(); centerOnSelection(); }
    if (k === '+' || k === '=') zoomAt(renderer.cssW / 2, renderer.cssH / 2, 1.25);
    if (k === '-' || k === '_') zoomAt(renderer.cssW / 2, renderer.cssH / 2, 0.8);
    if (k === 'escape') { selected.clear(); updateSelection(); }
    if (k.startsWith('arrow')) e.preventDefault();
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  // ---------- pętla ----------
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    renderer.dpr = dpr;
  }

  let last = performance.now(), fpsT = 0, fpsN = 0, fps = 0, infoT = 0;
  const fmt = (n: number) => n.toLocaleString('pl-PL');

  function updateInfo() {
    const z = renderer.cam.zoom;
    let tile = 'Najedź na mapę';
    if (hover && world) {
      const [x, y] = hover;
      const o = world.obj(x, y);
      tile = `Kafelek <b>${x}, ${y}</b> · ${TERRAIN[world.terrain(x, y)].name} · poziom <b>${world.height(x, y)}</b>${o ? ' · ' + OBJECT_NAMES[o] : ''}`;
    }
    const all = world.chunksPerSide ** 2;
    info.innerHTML = `${tile}<br>Zoom <b>${Math.round(z * 100)}%</b> · ${renderer.stats.mode} · <b>${fps}</b> kl./s<br>`
      + `Chunki: <b>${fmt(world.chunkCount)}</b> z <b>${fmt(all)}</b> wygenerowanych · obiekty w kadrze: <b>${fmt(renderer.stats.entities)}</b>`;
  }

  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now; time += dt;
    resize();
    if (world) {
      const c = renderer.cam, sp = 900 * dt / c.zoom;
      let vx = 0, vy = 0;
      if (keys.has('a') || keys.has('arrowleft')) vx -= 1;
      if (keys.has('d') || keys.has('arrowright')) vx += 1;
      if (keys.has('w') || keys.has('arrowup')) vy -= 1;
      if (keys.has('s') || keys.has('arrowdown')) vy += 1;
      if (mouse.inside && !drag && matchMedia('(pointer:fine)').matches) {
        const m = 8;
        if (mouse.x < m) vx -= 1; else if (mouse.x > renderer.cssW - m) vx += 1;
        if (mouse.y < m) vy -= 1; else if (mouse.y > renderer.cssH - m) vy += 1;
      }
      if (vx || vy) { c.x += vx * sp; c.y += vy * sp; clampCam(); }

      updateUnits(world, units, dt);
      renderer.render(time, selected, hover, markers);
      if (drag && drag.mode === 'select' && drag.moved) renderer.drawBox(drag.x0, drag.y0, drag.x1, drag.y1);
      const corners: [number, number][] = [[0, 0], [renderer.cssW, 0], [renderer.cssW, renderer.cssH], [0, renderer.cssH]].map(([x, y]) => renderer.screenToWorld(x, y));
      minimap.render(units, corners);

      fpsN++; fpsT += dt;
      if (fpsT >= 0.5) { fps = Math.round(fpsN / fpsT); fpsN = 0; fpsT = 0; }
      infoT += dt;
      if (infoT > 0.2) { infoT = 0; updateInfo(); }
    }
    requestAnimationFrame(frame);
  }

  if (innerWidth < 1200) ($('help') as HTMLDetailsElement).open = false;
  if (matchMedia('(max-width:600px)').matches) ($('genBox') as HTMLDetailsElement).open = false;
  newGame();
  requestAnimationFrame(frame);
}
