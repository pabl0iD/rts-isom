// Punkt wejścia klienta: interfejs, sterowanie i pętla gry.
// Klient nie zmienia stanu gry bezpośrednio: wysyła komendy do Game (w kroku 3 pójdą przez sieć do serwera).
import { Command, Game, MODE_NAMES, Mode } from '../sim/game';
import { MAP_SIZES, MAP_TYPES, MapParams, MapType } from '../sim/mapgen';
import {
  BUILDINGS, BUILD_MENU, BuildingKind, Cost, OBJECT_RES, RES_LIST, RES_NAMES, UNITS, UnitType, costText,
} from '../sim/rules';
import { OBJECT_NAMES, TERRAIN } from '../sim/terrain';
import { HW, TH, toScreen } from './iso';
import { Minimap } from './minimap';
import { Ghost, MAX_ZOOM, MIN_ZOOM, Marker, RES_COLOR, Renderer, Selection } from './renderer';
import { LocalSession, NetSession, Session } from './session';
import { NetClient, defaultServerUrl } from './net';
import { TEAM_COLORS, buildBuildingSprites, buildDecorSprites, buildObjectSprites, buildUnitSprites } from './sprites';
import { TerrainGL } from './terrain';
import { loadSpritePack } from './pack';

{
  const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
  const canvas = $<HTMLCanvasElement>('view');
  const seedIn = $<HTMLInputElement>('seed'), sizeIn = $<HTMLSelectElement>('size'), typeIn = $<HTMLSelectElement>('type');
  const info = $('info'), loading = $('loading'), genStat = $('genStat');
  const resBar = $('res'), msgBox = $('msgs'), cmdBox = $('cmd');

  const ground = $<HTMLCanvasElement>('ground');
  let terrain: TerrainGL;
  try { terrain = new TerrainGL(ground); } catch (e) {
    loading.textContent = e instanceof Error ? e.message : 'Nie udało się uruchomić WebGL2.';
    throw e;
  }
  const renderer = new Renderer(canvas, terrain, buildObjectSprites(), buildUnitSprites(), buildBuildingSprites(), buildDecorSprites());
  // sprite'y z modeli 3D (jeśli build je osadził) zastępują grafikę rysowaną kodem
  loadSpritePack().then(p => { if (p) renderer.useSprites(p); }).catch(e => console.warn('Arkusze sprite\'ów:', e));
  const minimap = new Minimap($<HTMLCanvasElement>('mini'));

  let game: Session;
  const sel: Selection = { units: new Set<number>(), building: null };
  const markers: Marker[] = [];
  let hover: [number, number] | null = null;
  let mode: { k: 'normal' } | { k: 'place'; kind: BuildingKind } | { k: 'amove' } = { k: 'normal' };
  let clock = 0;

  // ---------- ustawienia generatora ----------
  for (const s of MAP_SIZES) sizeIn.add(new Option(s.label, String(s.size)));
  for (const t of MAP_TYPES) typeIn.add(new Option(t.label, t.type));
  const WORDS = ['gniezno', 'grodzisko', 'kurhan', 'bursztyn', 'trakt', 'wiec', 'jantar', 'sokol', 'topor', 'warownia', 'puszcza', 'brod'];
  const randomSeed = () => `${WORDS[Math.floor(Math.random() * WORDS.length)]}-${100 + Math.floor(Math.random() * 900)}`;
  let saved: Partial<MapParams> = {};
  try { saved = JSON.parse(localStorage.getItem('rts-iso-settings') || '{}'); } catch { /* brak pamięci przeglądarki */ }
  seedIn.value = saved.seed || 'gniezno-966';
  sizeIn.value = String(saved.size || 256);
  typeIn.value = saved.type || 'kontynent';

  function newGame() {
    const params: MapParams = { seed: seedIn.value.trim() || randomSeed(), size: Number(sizeIn.value), type: typeIn.value as MapType };
    seedIn.value = params.seed;
    try { localStorage.setItem('rts-iso-settings', JSON.stringify(params)); } catch { /* bez zapisu */ }
    loading.classList.add('on');
    $('end').classList.remove('on');
    setTimeout(() => {
      const t0 = performance.now();
      net.close(); hideLobby();
      game = new LocalSession(new Game(params));
      renderer.setGame(game);
      minimap.build(game.world);
      sel.units.clear(); sel.building = null; markers.length = 0; mode = { k: 'normal' };
      const [sx, sy] = game.spawn;
      const [cx, cy] = toScreen(sx + 2, sy + 2, game.world.height(sx, sy));
      renderer.cam = { x: cx, y: cy, zoom: 1 };
      genStat.textContent = `Świat ${params.size}×${params.size} gotowy w ${Math.round(performance.now() - t0)} ms.`;
      if (!game.hasEnemy) genStat.textContent += ' Na tej mapie nie znalazłem miejsca na obóz wroga: to gra bez przeciwnika.';
      loading.classList.remove('on');
      ($('genBox') as HTMLDetailsElement).open = false;
      cmdSig = '';
    }, 30);
  }

  $('gen').addEventListener('click', newGame);
  $('endBtn').addEventListener('click', () => { if (game.online) { $('end').classList.remove('on'); ($('genBox') as HTMLDetailsElement).open = true; } else newGame(); });
  $('rand').addEventListener('click', () => { seedIn.value = randomSeed(); newGame(); });
  seedIn.addEventListener('keydown', e => { if (e.key === 'Enter') newGame(); });

  // ---------- gra sieciowa ----------
  const nameIn = $<HTMLInputElement>('pname'), serverIn = $<HTMLInputElement>('server'), modeIn = $<HTMLSelectElement>('mode');
  const codeIn = $<HTMLInputElement>('code'), lobbyBox = $('lobby');
  let netPrefs: { name?: string; server?: string } = {};
  try { netPrefs = JSON.parse(localStorage.getItem('rts-iso-net') || '{}'); } catch { /* brak pamięci */ }
  nameIn.value = netPrefs.name || `Gracz${100 + Math.floor(Math.random() * 900)}`;
  serverIn.value = netPrefs.server && !location.protocol.startsWith('http') ? netPrefs.server : defaultServerUrl();
  let serverUrl = '';

  function hideLobby() { lobbyBox.hidden = true; }
  const net = new NetClient({
    lobby(l) {
      lobbyBox.hidden = false;
      $('lobbyCode').textContent = l.code;
      $('lobbyInfo').textContent = `${MODE_NAMES[l.mode]} · mapa ${l.params.size}×${l.params.size} · seed ${l.params.seed}`;
      const list = $('lobbyPlayers');
      list.replaceChildren(...l.players.map((p, i) => {
        const li = document.createElement('li');
        const dot = document.createElement('i'); dot.style.background = TEAM_COLORS[i];
        li.append(dot, p.name + (i === l.host ? ' (gospodarz)' : '') + (i === l.you ? ' – Ty' : ''));
        return li;
      }));
      const startBtn = $<HTMLButtonElement>('lobbyStart');
      startBtn.hidden = l.you !== l.host;
      startBtn.disabled = l.players.length < 2;
      $('lobbyHint').textContent = l.you === l.host
        ? (l.players.length < 2 ? 'Czekam na drugiego gracza. Podaj znajomym kod pokoju i adres tej strony.' : 'Możesz zaczynać.')
        : 'Czekam, aż gospodarz rozpocznie grę.';
    },
    start(st) {
      hideLobby();
      const s = new NetSession(st, c => net.command(c));
      game = s;
      renderer.setGame(s);
      minimap.build(s.world);
      sel.units.clear(); sel.building = null; markers.length = 0; mode = { k: 'normal' }; cmdSig = '';
      const [sx, sy] = s.spawn;
      const [cx, cy] = toScreen(sx + 2, sy + 2, s.world.height(sx, sy));
      renderer.cam = { x: cx, y: cy, zoom: 1 };
      $('end').classList.remove('on');
      ($('genBox') as HTMLDetailsElement).open = false;
    },
    snapshot(s) { if (game instanceof NetSession) game.apply(s); },
    error(text) {
      genStat.textContent = text;
      if (!lobbyBox.hidden) $('lobbyHint').textContent = text;
      else ($('genBox') as HTMLDetailsElement).open = true;
    },
    closed() {
      genStat.textContent = 'Połączenie z serwerem zostało przerwane.';
      hideLobby();
      if (game?.online) game.messages.push({ text: 'Rozłączono z serwerem. Wejdź do tego samego pokoju pod tym samym imieniem, by wrócić do gry.', kind: 'alert', t: game.time, team: game.me });
    },
  });

  function online(msg: Parameters<NetClient['send']>[0]) {
    const url = serverIn.value.trim();
    try { localStorage.setItem('rts-iso-net', JSON.stringify({ name: nameIn.value.trim(), server: url })); } catch { /* bez zapisu */ }
    if (!net.connected || url !== serverUrl) { serverUrl = url; net.connect(url); }
    genStat.textContent = 'Łączę z serwerem…';
    net.send(msg);
  }
  $('create').addEventListener('click', () => online({
    t: 'create', name: nameIn.value.trim() || 'Gracz', mode: modeIn.value as Mode,
    params: { seed: seedIn.value.trim() || randomSeed(), size: Number(sizeIn.value), type: typeIn.value as MapType },
  }));
  const join = () => online({ t: 'join', name: nameIn.value.trim() || 'Gracz', code: codeIn.value.trim().toUpperCase() });
  $('join').addEventListener('click', join);
  codeIn.addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
  $('lobbyStart').addEventListener('click', () => net.send({ t: 'start' }));
  $('lobbyLeave').addEventListener('click', () => { net.send({ t: 'leave' }); net.close(); hideLobby(); genStat.textContent = ''; });
  const tab = (local: boolean) => {
    $('paneLocal').hidden = !local; $('paneNet').hidden = local;
    $('tabLocal').classList.toggle('on', local); $('tabNet').classList.toggle('on', !local);
  };
  $('tabLocal').addEventListener('click', () => tab(true));
  $('tabNet').addEventListener('click', () => tab(false));
  // gra otwarta z serwera meczowego: od razu karta gry sieciowej
  if (location.protocol.startsWith('http') && !/claude(usercontent)?\.(ai|com)$/.test(location.hostname)) tab(false);

  const send = (c: Command) => game.send(c);
  const selUnits = () => game.units.filter(u => sel.units.has(u.id));
  const affordable = (c: Cost) => RES_LIST.every(r => (c[r] || 0) <= game.player.res[r]);

  // ---------- panel rozkazów ----------
  interface Btn { label: string; sub: string; poor?: boolean; active?: boolean; act: () => void; }
  let buttons: Btn[] = [];
  let cmdSig = '';
  let queueBar: HTMLElement | null = null;

  function panelModel(): { title: string; meta: string; btns: Btn[]; queue?: { names: string[]; bld: number } } | null {
    const P = game.player;
    const b = sel.building !== null ? game.building(sel.building) : undefined;
    if (b) {
      const def = BUILDINGS[b.kind];
      if (b.team !== game.me) return { title: `${def.name} (wróg)`, meta: `Wytrzymałość ${Math.ceil(b.hp)} / ${def.hp}`, btns: [] };
      if (!b.done) return { title: def.name, meta: `W budowie: ${Math.floor(b.progress * 100)}% · zaznacz chłopów i kliknij PPM na budowę, by pomogli`, btns: [] };
      const btns: Btn[] = (def.trains || []).map(t => ({
        label: UNITS[t].name, sub: costText(UNITS[t].cost), poor: !affordable(UNITS[t].cost),
        act: () => send({ t: 'train', bld: b.id, unit: t }),
      }));
      if (b.queue.length) btns.push({ label: 'Anuluj', sub: 'ostatnią w kolejce', act: () => send({ t: 'cancel', bld: b.id }) });
      const meta = `${def.info} · wytrzymałość ${Math.ceil(b.hp)} / ${def.hp}${def.trains ? ' · PPM na mapie: punkt zbiórki' : ''}`;
      return { title: def.name, meta, btns, queue: def.trains ? { names: b.queue.map(t => UNITS[t].name), bld: b.id } : undefined };
    }
    const us = selUnits();
    if (!us.length) return null;
    const counts = new Map<UnitType, number>();
    for (const u of us) counts.set(u.type, (counts.get(u.type) || 0) + 1);
    let title: string, meta: string;
    if (us.length === 1) {
      const u = us[0], d = UNITS[u.type];
      title = d.name;
      meta = `Zdrowie ${Math.ceil(u.hp)} / ${d.hp} · atak ${d.atk} · pancerz ${d.armor}${d.ranged ? ` · zasięg ${d.range}` : ''}`;
      if (u.carryN && u.carry) meta += ` · niesie ${u.carryN} ${RES_NAMES[u.carry].toLowerCase()}`;
    } else {
      title = `Oddział: ${us.length}`;
      meta = [...counts].map(([t, n]) => `${n} × ${UNITS[t].name}`).join(' · ');
    }
    const btns: Btn[] = [];
    if (counts.has('peasant')) {
      for (const k of BUILD_MENU) {
        const d = BUILDINGS[k];
        btns.push({
          label: d.name, sub: costText(d.cost), poor: !affordable(d.cost), active: mode.k === 'place' && mode.kind === k,
          act: () => { mode = { k: 'place', kind: k }; cmdSig = ''; },
        });
      }
      meta += ' · PPM na drzewo, złoże, krzew lub farmę: zbieranie';
    }
    const army = us.some(u => !UNITS[u.type].gatherer);
    if (army) btns.push({ label: 'Atak w marszu', sub: 'wskaż cel', active: mode.k === 'amove', act: () => { mode = { k: 'amove' }; cmdSig = ''; } });
    btns.push({ label: 'Stój', sub: 'przerwij rozkaz', act: () => send({ t: 'stop', ids: us.map(u => u.id) }) });
    void P;
    return { title, meta, btns };
  }

  function updatePanel() {
    const m = panelModel();
    if (!m) { cmdBox.classList.remove('on'); buttons = []; cmdSig = ''; return; }
    const sig = JSON.stringify([m.title, m.meta, m.btns.map(b => [b.label, b.sub, b.poor, b.active]), m.queue?.names]);
    if (sig !== cmdSig) {
      cmdSig = sig;
      buttons = m.btns;
      cmdBox.replaceChildren();
      const h = document.createElement('h2'); h.textContent = m.title;
      const meta = document.createElement('div'); meta.className = 'meta'; meta.textContent = m.meta;
      const row = document.createElement('div'); row.className = 'btns';
      const hotkeys = ['1', '2', '3', '4', '5', '6', '7'];
      m.btns.forEach((b, i) => {
        const el = document.createElement('button'); el.type = 'button';
        if (b.poor) el.classList.add('poor');
        if (b.active) el.classList.add('active');
        const top = document.createElement('span');
        const key = b.label === 'Stój' ? 'X' : b.label === 'Atak w marszu' ? 'Q' : hotkeys[i];
        const kbd = document.createElement('kbd'); kbd.textContent = key;
        top.append(kbd, b.label);
        const sub = document.createElement('small'); sub.textContent = b.sub;
        el.append(top, sub);
        el.addEventListener('click', () => { b.act(); updatePanel(); });
        row.append(el);
      });
      cmdBox.append(h, meta, row);
      queueBar = null;
      if (m.queue) {
        const q = document.createElement('div'); q.className = 'queue';
        if (m.queue.names.length) {
          const label = document.createElement('span'); label.textContent = `Szkoli: ${m.queue.names[0]}`;
          const bar = document.createElement('div'); bar.className = 'bar';
          queueBar = document.createElement('b'); bar.append(queueBar);
          const rest = document.createElement('span'); rest.textContent = m.queue.names.length > 1 ? `dalej: ${m.queue.names.slice(1).join(', ')}` : '';
          q.append(label, bar, rest);
        } else q.textContent = 'Kolejka pusta';
        cmdBox.append(q);
      }
      cmdBox.classList.add('on');
    }
    const b = sel.building !== null ? game.building(sel.building) : undefined;
    if (queueBar && b && b.queue.length) {
      queueBar.style.width = `${Math.min(100, (b.qt / UNITS[b.queue[0]].time) * 100)}%`;
      queueBar.style.background = b.stalled ? '#d6402e' : '';
    }
  }

  function updateResources() {
    const P = game.player;
    resBar.replaceChildren();
    RES_LIST.forEach((r, i) => {
      const s = document.createElement('span');
      const ic = document.createElement('i'); ic.style.background = RES_COLOR[i];
      s.append(ic, `${RES_NAMES[r]} `, Object.assign(document.createElement('b'), { textContent: String(Math.floor(P.res[r])) }));
      resBar.append(s);
    });
    const pop = document.createElement('span');
    pop.append('Ludność ', Object.assign(document.createElement('b'), { textContent: `${P.pop} / ${P.popCap}` }));
    resBar.append(pop);
    if (game.online) {
      const s = document.createElement('span');
      const ic = document.createElement('i'); ic.style.background = TEAM_COLORS[game.me]; ic.style.borderRadius = '50%';
      s.append(ic, `${game.names[game.me]} · ${MODE_NAMES[game.mode]}`);
      resBar.append(s);
    }
    const w = game.nextWaveIn;
    if (w !== null) {
      const s = document.createElement('span'); s.className = 'wave';
      s.textContent = `Fala wroga za ${Math.floor(w / 60)}:${String(Math.floor(w % 60)).padStart(2, '0')}`;
      resBar.append(s);
    }
  }

  function updateMessages() {
    const recent = game.messages.filter(m => game.time - m.t < 6).slice(-4);
    msgBox.replaceChildren(...recent.map(m => Object.assign(document.createElement('div'), { className: m.kind, textContent: m.text })));
  }

  // ---------- zaznaczanie i rozkazy ----------
  function clickSelect(px: number, py: number, add: boolean) {
    const [wx, wy] = renderer.screenToWorld(px, py);
    const u = renderer.pickUnit(wx, wy, game.units);
    if (u && u.team === game.me) {
      if (!add) sel.units.clear();
      sel.building = null;
      if (add && sel.units.has(u.id)) sel.units.delete(u.id); else sel.units.add(u.id);
      return;
    }
    const b = renderer.pickBuilding(wx, wy);
    sel.units.clear();
    sel.building = b ? b.id : null;
  }

  function boxSelect(x0: number, y0: number, x1: number, y1: number, add: boolean) {
    if (!add) sel.units.clear();
    sel.building = null;
    const [ax, ay] = renderer.screenToWorld(Math.min(x0, x1), Math.min(y0, y1));
    const [bx, by] = renderer.screenToWorld(Math.max(x0, x1), Math.max(y0, y1));
    for (const u of game.units) {
      if (u.team !== game.me) continue;
      const [sx, sy] = toScreen(u.x, u.y, u.z);
      if (sx >= ax && sx <= bx && sy - 14 >= ay && sy - 14 <= by) sel.units.add(u.id);
    }
  }

  function addMarker(x: number, y: number) {
    markers.push({ x, y, z: game.world.height(x, y), t: clock });
    if (markers.length > 8) markers.shift();
  }

  /** Rozkaz zależny od tego, co jest pod kursorem (PPM). */
  function contextOrder(px: number, py: number) {
    if (mode.k !== 'normal') { mode = { k: 'normal' }; cmdSig = ''; return; }
    const [wx, wy] = renderer.screenToWorld(px, py);
    const tile = renderer.pickTile(wx, wy);
    const b0 = sel.building !== null ? game.building(sel.building) : undefined;
    if (b0 && b0.team === game.me) {
      if (tile && BUILDINGS[b0.kind].trains) { send({ t: 'rally', bld: b0.id, x: tile[0], y: tile[1] }); addMarker(tile[0], tile[1]); }
      return;
    }
    const ids = selUnits().map(u => u.id);
    if (!ids.length) return;
    const eu = renderer.pickUnit(wx, wy, game.units.filter(u => u.team !== game.me));
    if (eu) { send({ t: 'attack', ids, unit: eu.id }); return; }
    const b = renderer.pickBuilding(wx, wy);
    if (b && b.team !== game.me) { send({ t: 'attack', ids, bld: b.id }); return; }
    if (b && !b.done) {
      send({ t: 'help', ids, bld: b.id });
      const others = selUnits().filter(u => !UNITS[u.type].gatherer).map(u => u.id);
      if (others.length && tile) send({ t: 'move', ids: others, x: tile[0], y: tile[1] });
      return;
    }
    if (!tile) return;
    if ((b && b.kind === 'farm') || OBJECT_RES[game.world.obj(tile[0], tile[1])]) {
      send({ t: 'gather', ids, x: tile[0], y: tile[1] });
      addMarker(tile[0], tile[1]);
      return;
    }
    send({ t: 'move', ids, x: tile[0], y: tile[1] });
    addMarker(tile[0], tile[1]);
  }

  function ghost(): Ghost | null {
    if (mode.k !== 'place' || !hover) return null;
    const n = BUILDINGS[mode.kind].size;
    const x = hover[0] - Math.floor((n - 1) / 2), y = hover[1] - Math.floor((n - 1) / 2);
    return { kind: mode.kind, x, y, ok: game.canPlace(mode.kind, x, y) && affordable(BUILDINGS[mode.kind].cost) };
  }

  /** LPM w trybie specjalnym: postaw budynek albo atakuj w marszu. Zwraca true, gdy kliknięcie zostało zużyte. */
  function modeClick(shift: boolean): boolean {
    if (mode.k === 'place') {
      const g = ghost();
      if (g) {
        send({ t: 'build', ids: selUnits().map(u => u.id), kind: g.kind, x: g.x, y: g.y });
        if (!shift) { mode = { k: 'normal' }; cmdSig = ''; }
      }
      return true;
    }
    if (mode.k === 'amove') {
      if (hover) { send({ t: 'amove', ids: selUnits().map(u => u.id), x: hover[0], y: hover[1] }); addMarker(hover[0], hover[1]); }
      mode = { k: 'normal' }; cmdSig = '';
      return true;
    }
    return false;
  }

  // ---------- kamera ----------
  function clampCam() {
    const c = renderer.cam, s = game.world.size;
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
    const us = selUnits();
    const b = sel.building !== null ? game.building(sel.building) : undefined;
    let x = 0, y = 0, z = 0;
    if (us.length) { for (const u of us) { x += u.x; y += u.y; z += u.z; } x /= us.length; y /= us.length; z /= us.length; }
    else if (b) { x = b.x + b.size / 2; y = b.y + b.size / 2; z = game.world.height(b.x, b.y); }
    else return;
    [renderer.cam.x, renderer.cam.y] = toScreen(x, y, z);
  }

  // ---------- wejście: mysz, dotyk ----------
  const mouse = { x: -1, y: -1, inside: false };
  let drag: { x0: number; y0: number; x1: number; y1: number; mode: 'select' | 'pan'; moved: boolean; t: number } | null = null;
  const touches = new Map<number, { x: number; y: number }>();
  let pinch = 0;

  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerenter', e => { mouse.inside = true; mouse.x = e.clientX; mouse.y = e.clientY; });
  canvas.addEventListener('pointerleave', () => { mouse.inside = false; hover = null; });

  canvas.addEventListener('pointerdown', e => {
    if (!game) return;
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); drag = null; }
      else drag = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, mode: 'pan', moved: false, t: performance.now() };
      return;
    }
    if (e.button === 2) { contextOrder(e.clientX, e.clientY); return; }
    if (e.button === 1) { e.preventDefault(); drag = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, mode: 'pan', moved: false, t: 0 }; return; }
    if (e.button === 0) {
      if (modeClick(e.shiftKey)) return;
      drag = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, mode: 'select', moved: false, t: 0 };
    }
  });

  canvas.addEventListener('pointermove', e => {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.inside = true;
    if (game) hover = renderer.pickTile(...renderer.screenToWorld(e.clientX, e.clientY));
    if (e.pointerType === 'touch') {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        const [a, b] = [...touches.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / pinch);
        pinch = d;
        return;
      }
    }
    if (!drag) return;
    const dx = e.clientX - drag.x1, dy = e.clientY - drag.y1;
    drag.x1 = e.clientX; drag.y1 = e.clientY;
    if (Math.hypot(drag.x1 - drag.x0, drag.y1 - drag.y0) > 6) drag.moved = true;
    if (drag.mode === 'pan') { renderer.cam.x -= dx / renderer.cam.zoom; renderer.cam.y -= dy / renderer.cam.zoom; clampCam(); }
  });

  canvas.addEventListener('pointerup', e => {
    if (e.pointerType === 'touch') {
      touches.delete(e.pointerId);
      if (touches.size < 2) pinch = 0;
      if (drag && !drag.moved && performance.now() - drag.t < 350) {
        hover = renderer.pickTile(...renderer.screenToWorld(e.clientX, e.clientY));
        if (!modeClick(false)) {
          // stuknięcie: w swoją jednostkę lub budynek zaznacza, gdzie indziej wydaje rozkaz
          const [wx, wy] = renderer.screenToWorld(e.clientX, e.clientY);
          const u = renderer.pickUnit(wx, wy, game.units.filter(v => v.team === game.me));
          const b = renderer.pickBuilding(wx, wy);
          if (u || (b && b.team === game.me && !(sel.units.size && !b.done))) clickSelect(e.clientX, e.clientY, false);
          else if (sel.units.size || sel.building !== null) contextOrder(e.clientX, e.clientY);
          else clickSelect(e.clientX, e.clientY, false);
        }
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
    if (game) zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)));
  }, { passive: false });

  const miniCanvas = $<HTMLCanvasElement>('mini');
  let miniDrag = false;
  const miniJump = (e: PointerEvent) => {
    const r = miniCanvas.getBoundingClientRect();
    const [tx, ty] = minimap.miniToTile(e.clientX - r.left, e.clientY - r.top);
    [renderer.cam.x, renderer.cam.y] = toScreen(tx, ty, 0);
    clampCam();
  };
  miniCanvas.addEventListener('pointerdown', e => { miniDrag = true; miniCanvas.setPointerCapture(e.pointerId); miniJump(e); });
  miniCanvas.addEventListener('pointermove', e => { if (miniDrag) miniJump(e); });
  miniCanvas.addEventListener('pointerup', () => { miniDrag = false; });

  const keys = new Set<string>();
  addEventListener('keydown', e => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || !game) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'a') {
      e.preventDefault();
      sel.building = null;
      for (const u of game.units) if (u.team === game.me && !UNITS[u.type].gatherer) sel.units.add(u.id);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    keys.add(k);
    if (/^[1-7]$/.test(k)) {
      const idx = Number(k) - 1;
      const numbered = buttons.filter(b => b.label !== 'Stój' && b.label !== 'Atak w marszu');
      numbered[idx]?.act(); updatePanel();
    }
    if (k === 'x') buttons.find(b => b.label === 'Stój')?.act();
    if (k === 'q') buttons.find(b => b.label === 'Atak w marszu')?.act();
    if (k === 'g') renderer.showGrid = !renderer.showGrid;
    if (k === 'e') renderer.effects = !renderer.effects;
    if (k === ' ') { e.preventDefault(); centerOnSelection(); }
    if (k === '+' || k === '=') zoomAt(renderer.cssW / 2, renderer.cssH / 2, 1.25);
    if (k === '-' || k === '_') zoomAt(renderer.cssW / 2, renderer.cssH / 2, 0.8);
    if (k === 'escape') { if (mode.k !== 'normal') mode = { k: 'normal' }; else { sel.units.clear(); sel.building = null; } cmdSig = ''; }
    if (k === 'backspace' && sel.building !== null) send({ t: 'cancel', bld: sel.building });
    if (k.startsWith('arrow')) e.preventDefault();
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  // ---------- pętla ----------
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; ground.width = W; ground.height = H; }
    renderer.dpr = dpr;
  }

  let last = performance.now(), fpsT = 0, fpsN = 0, fps = 0, uiT = 0;
  const fmt = (n: number) => n.toLocaleString('pl-PL');

  function updateInfo() {
    let tile = 'Najedź na mapę';
    const w = game.world;
    if (hover) {
      const [x, y] = hover;
      const o = w.obj(x, y);
      const n = game.resourceLeft(x, y);
      const left = OBJECT_RES[o] && n !== null ? ` (zostało ${n})` : '';
      tile = `Kafelek <b>${x}, ${y}</b> · ${TERRAIN[w.terrain(x, y)].name} · wysokość <b>${w.height(x, y).toFixed(1)}</b>${o ? ' · ' + OBJECT_NAMES[o] + left : ''}`;
    }
    info.innerHTML = `${tile}<br>Zoom <b>${Math.round(renderer.cam.zoom * 100)}%</b> · <b>${fps}</b> kl./s · chunki <b>${fmt(w.chunkCount)}</b> z <b>${fmt(w.chunksPerSide ** 2)}</b>`;
  }

  function frame(now: number) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now; clock += dt;
    resize();
    if (game) {
      const c = renderer.cam, sp = 900 * dt / c.zoom;
      let vx = 0, vy = 0;
      if (keys.has('a') || keys.has('arrowleft')) vx -= 1;
      if (keys.has('d') || keys.has('arrowright')) vx += 1;
      if (keys.has('w') || keys.has('arrowup')) vy -= 1;
      if (keys.has('s') || keys.has('arrowdown')) vy += 1;
      if (mouse.inside && mouse.x >= 0 && !drag && document.hasFocus() && matchMedia('(pointer:fine)').matches) {
        const m = 8;
        if (mouse.x < m) vx -= 1; else if (mouse.x > renderer.cssW - m) vx += 1;
        if (mouse.y < m) vy -= 1; else if (mouse.y > renderer.cssH - m) vy += 1;
      }
      if (vx || vy) { c.x += vx * sp; c.y += vy * sp; clampCam(); }

      game.update(dt);
      // zaznaczenie nie może wskazywać poległych
      for (const id of sel.units) if (!game.unit(id)) sel.units.delete(id);
      if (sel.building !== null && !game.building(sel.building)) sel.building = null;

      canvas.style.cursor = mode.k === 'amove' ? 'crosshair' : mode.k === 'place' ? 'copy' : 'default';
      renderer.render(clock, sel, hover, markers, ghost());
      if (drag && drag.mode === 'select' && drag.moved) renderer.drawBox(drag.x0, drag.y0, drag.x1, drag.y1);
      const corners: [number, number][] = [[0, 0], [renderer.cssW, 0], [renderer.cssW, renderer.cssH], [0, renderer.cssH]].map(([x, y]) => renderer.screenToWorld(x, y));
      minimap.render(game.units, corners, game.buildings);

      fpsN++; fpsT += dt;
      if (fpsT >= 0.5) { fps = Math.round(fpsN / fpsT); fpsN = 0; fpsT = 0; }
      uiT += dt;
      if (uiT > 0.2) {
        uiT = 0;
        updateInfo(); updateResources(); updateMessages(); updatePanel();
        if (game.outcome && !$('end').classList.contains('on')) {
          const win = game.outcome === 'win';
          $('endTitle').textContent = win ? 'Zwycięstwo!' : 'Porażka';
          const t = `${Math.floor(game.time / 60)} min ${Math.floor(game.time % 60)} s`;
          $('endText').textContent = game.online
            ? (win ? `Pokonałeś wszystkich rywali po ${t}.` : game.winnerName ? `Mecz wygrywa ${game.winnerName}.` : 'Twoje państwo upadło.')
            : (win ? `Obóz wroga zrównany z ziemią po ${t}.` : 'Twoja osada upadła. Spróbuj ponownie, może z innym seedem.');
          $('end').classList.add('on');
        }
      } else if (queueBar) updatePanel();
    }
    requestAnimationFrame(frame);
  }

  // uchwyt do testów automatycznych i konsoli
  (window as unknown as { rts: object }).rts = { get game() { return game; }, get local() { return game instanceof LocalSession ? game.game : null; }, renderer, sel, send: (c: Command) => send(c) };
  if (innerWidth < 1200) ($('help') as HTMLDetailsElement).open = false;
  newGame();
  requestAnimationFrame(frame);
}
