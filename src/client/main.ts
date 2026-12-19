declare const __VERSION__: string;
// Punkt wejścia klienta: interfejs (górna i dolna listwa jak w Tzarze), sterowanie i pętla gry.
// Klient nie zmienia stanu gry bezpośrednio: wysyła komendy do sesji (lokalnej albo przez sieć do serwera).
import { Command, FACE, FORMS, FORM_INFO, Formation, Game, GameMessage, GameOptions, Unit, MODE_INFO, MODE_NAMES, Mode, Pace, ReplayData, SaveData, loadGame, maxSides, playerColor, replayGame, techPaceFor, wallLine, withNawia } from '../sim/game';
import { DIFFICULTY_INFO, DIFFICULTY_LIST, DIFFICULTY_NAMES, Difficulty } from '../sim/skirmish';
import { NATIONS, REP_HOSTILE, repStatus } from '../sim/nations';
import { EVENT_NAMES } from '../sim/director';
import { STORIES, fillText } from '../sim/stories';
import { MAP_SIZES, MAP_TYPES, MapParams, MapType } from '../sim/mapgen';
import { EPOCHS, ERA_TECHS, Need, PATHS, PATH_LIST, PATH_MAX, UNITY_TIME, UNI_KEYS, bldCount, pathCap, techHome } from '../sim/dev';
import { NO_WORK } from '../sim/steward';
import { CAMPAIGN, POINT_INCOME, POINT_NAMES } from '../sim/missions';
import { CRUSADE_COST, OWN_PILG_COST, RUMOUR_COST } from '../sim/legends';
import { REALM_FROM, kindLabel } from '../sim/regions';
import { chronExport, chronSorted, chronText } from '../sim/chronicle';
import { COUNTERS } from '../sim/counters';
import { ADULT, FAITHS, FAITH_LIST, FaithId, TRAITS } from '../sim/dynasty';
import { CODEX, CODEX_CATS, CodexCat } from './codex';
import { PATRONS, PATRON_CD, PatronId, patronsOf } from '../sim/patrons';
import { DESTS, MAP_COST, PlacesView, SCHOLARS_COST, SCHOLARS_TIME, SITE_INFO, SITE_NAMES, TOURNEY_COST, TOURNEY_EVERY } from '../sim/places';
import {
  ARTIFACTS, BUILDINGS, BUILD_MENU, BuildingKind, Cost, DAY_LENGTH, FACTIONS, FACTION_LIST, FactionId, HERO_MAX_LEVEL, HERO_SLOTS, HERO_XP, ITEMS, MARKET_ITEMS, TOWER_ITEMS, RUNES, RUNE_LIST, RUNE_RADIUS, TOWER_SPELLS, HERO_CHOICE, HERO_CHOICE_LEVEL,
  BASE_PRICE, OBJECT_RES, RANKS, RES_GENITIVE, RES_LIST, RES_NAMES, Res, SPELLS, SpellId, TECHS, TECH_LIST, TechId, TRADE_LOT, TRADE_RES,
  UNITS, UnitType, VOLLEY_CD, VOLLEY_TIME, volleyable, canTrain, costText, daylight, modArmor, modAtk, modHp, repairCostOf, tradeQuote, unitCost,
  RARE_GENITIVE, Rare, TechCost, booksText, isRare, TROPHIES, TROPHY_LIST, TROPHY_SHORT, TrophyId,
} from '../sim/rules';
import { WEATHER_INFO, WEATHER_NAMES } from '../sim/weather';
import { SEASON_INFO, SEASON_NAMES } from '../sim/seasons';
import { SaveMeta, autoSlot, deleteSave, isAuto, listSaves, newestAuto, readSave, storageInfo, writeSave } from './saves';
import { checkReplay, checkSave, loadErrorText } from '../sim/migrate';
import { KLUCZ as NEWS_KEY, coNowego } from './nowosci';
import { epochOf } from '../sim/dev';
import { OBJECT_NAMES, T, TERRAIN, isSea } from '../sim/terrain';
import { DEFAULT_OPTIONS, MatchOptions } from '../net/protocol';
import { HH, HW, TH, toScreen } from './iso';
import { Minimap } from './minimap';
import { Ghost, Look, MAX_ZOOM, MIN_ZOOM, Marker, RES_COLOR, Renderer, Selection } from './renderer';
import { LocalSession, NetSession, ReplaySession, Session, isWall } from './session';
import { LobbyState, NetClient, defaultServerUrl, staticHost } from './net';
import { SESJE_TECH_PACE } from '../sim/korona-rules';
import { KoronaAccount, dur, lands as landsPl, koronaApi, koronaChip, loadAccount, renderKorona, renderMe, saveAccount } from './korona';
import { holdText } from '../sim/war';
import type { KoronaInfo, KoronaMe } from '../net/protocol';
import { hostLink, joinLink } from './p2p';
import { TEAM_COLORS, UNIT_FRAMES, buildBuildingSprites, buildDecorSprites, buildObjectSprites, buildUnitSprites } from './sprites';
import { TerrainGL } from './terrain';
import { CardData, drawCard, imageOf, initPoczet, loadPoczet, rarityOf, removeFromPoczet, saveToPoczet, shareCard } from './herocard';
import { personName, veteranName } from '../sim/names';
import { loadSpriteGroup, loadSpritePack, portraitSprite } from './pack';
import { PREGEN_FROM, pregenWorld } from './pregen';
import { CHUNK, type World } from '../sim/world';
import { GameAudio } from './audio';
import { Alarmy } from './alarmy';
import { Chwile } from './chwile';
import { AlbumUI, Pamiatka, makePamiatka } from './album';
import { DOC_ICON, SVG_BADAN, TECH_ICON } from './ikony';
import { miejsceKonca } from '../sim/latopis';
import { Wydarzenia } from './znaczniki';

{
  const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  /** Teksty lekcji wspólne dla myszy i dotyku: na telefonie bez „PPM”. */
  const inputText = (t: string) => matchMedia('(pointer:coarse)').matches ? t.replace(/\(PPM albo stuknięcie drzewa\)/g, '(stuknij drzewo)').replace(/PPM albo stuknięcie/g, 'stuknięcie') : t;
  /** Znaczek stanu świata na pasku: ikona, nazwa (na węższych ekranach ukryta, zostaje w podpowiedzi) i czas. */
  const chip = (title: string, icon: string, word: string, tail: string) => el('span', { className: 'day', title }, `${icon} `, el('span', { className: 'w', textContent: `${word} ` }), tail);
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'style') e.setAttribute('style', String(v)); else (e as unknown as Record<string, unknown>)[k] = v;
    }
    e.append(...kids);
    return e;
  };
  const canvas = $<HTMLCanvasElement>('view');
  const seedIn = $<HTMLInputElement>('seed'), sizeIn = $<HTMLSelectElement>('size'), typeIn = $<HTMLSelectElement>('type');
  const loading = $('loading'), genStat = $('genStat');
  /** Napis i pasek wczytywania (frac: 0..1, brak: pasek „czeka”, sam się przesuwa). */
  function setLoad(text: string, frac?: number) {
    $('loadText').textContent = text;
    $('lbar').classList.toggle('wait', frac === undefined);
    $('loadBar').style.width = frac === undefined ? '' : `${Math.round(frac * 100)}%`;
  }
  const resBar = $('res'), msgBox = $('msgs'), cmdBox = $('cmds'), selBox = $('sel'), tip = $('tip');
  resBar.addEventListener('pointerdown', e => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-act=pop]')) { popOpen = !popOpen; bookOpen = false; updatePopBox(); updateBookBox(); }
    else if (t.closest('[data-act=rare]')) { bookOpen = !bookOpen; popOpen = false; updatePopBox(); updateBookBox(); }
  });
  $('popBox').addEventListener('click', () => { popOpen = false; updatePopBox(); });
  resBar.addEventListener('keydown', e => {
    const t = e.target as HTMLElement;
    if (e.key !== 'Enter') return;
    if (t.closest('[data-act=pop]')) { popOpen = !popOpen; updatePopBox(); } else if (t.closest('[data-act=rare]')) { bookOpen = !bookOpen; updateBookBox(); }
  });
  const menu = $('menu'), lobbyBox = $('lobby'), helpBox = $('help'), endBox = $('end');
  const cardBox = $('card'), kronikaBox = $('kronika'), devBox = $('devBox'), econBox = $('econBox'), armyBox = $('armyBox');
  /** Kronika: opowieści ludów; karty decyzji odłożone na później (lud:krok). */
  const chron: GameMessage[] = [];
  let seenMsgs = new WeakSet<GameMessage>();
  const cardLater = new Set<string>();
  /** Kiedy pokazano ostatnią kartę zadania (najwyżej jedna na 45 s, nie zaraz po starcie). */
  let lastCardAt = -1e9;

  const ground = $<HTMLCanvasElement>('ground');
  let terrain: TerrainGL;
  try { terrain = new TerrainGL(ground); } catch (e) {
    setLoad(e instanceof Error ? e.message : 'Nie udało się uruchomić WebGL2.');
    throw e;
  }
  performance.mark('k:terrain');
  const renderer = new Renderer(canvas, terrain, buildObjectSprites(), buildUnitSprites(), buildBuildingSprites(), buildDecorSprites());
  performance.mark('k:renderer');
  // sprite'y z modeli 3D (jeśli build je osadził) zastępują grafikę rysowaną kodem; pasek postępu na ekranie startowym
  setLoad('Wczytuję grafikę', 0.02);
  const packReady = loadSpritePack((f, label) => setLoad(label, f * 0.9))
    .then(p => { performance.mark('k:pack'); if (p) { renderer.useSprites(p); cmdSig = ''; selSig = ''; } })
    .catch(e => console.warn('Arkusze sprite\'ów:', e));
  const minimap = new Minimap($<HTMLCanvasElement>('mini'));
  /** 0.69: znaczniki wydarzeń (minimapa, mapa, lista „Wydarzenia”) i imiona graczy nad stolicami. */
  const wyd = new Wydarzenia((x, y) => { centerAt(x + 0.5, y + 0.5, game.world.height(Math.floor(x), Math.floor(y))); minimap.ping = { x, y, t: performance.now() }; });
  document.querySelector('.mini')!.append(wyd.btn); wyd.badgeOn($('mapBtn'));
  const audio = new GameAudio();
  // 0.70: wizualne alarmy (winieta, strzałka do zagrożenia poza kadrem, punkt na minimapie)
  const alarmy = new Alarmy({
    naEkranie: (x, y) => renderer.worldToScreen(...toScreen(x, y, game.world.height(Math.floor(x), Math.floor(y)))),
    // dół kadru nad paskiem komunikatów (strzałka nie zasłania „Jesteśmy atakowani!”)
    kadr: () => ({ l: 0, t: document.querySelector<HTMLElement>('.topbar')!.offsetHeight, r: renderer.cssW, b: Math.min(renderer.cssH - $('bar').offsetHeight, msgBox.childElementCount ? msgBox.getBoundingClientRect().top - 6 : 1e9) }),
    skocz: (x, y) => { centerAt(x, y, game.world.height(Math.floor(x), Math.floor(y))); minimap.alarm = { x: Math.floor(x), y: Math.floor(y), t: performance.now() }; },
  });

  let game: Session;
  const sel: Selection = { units: new Set<number>(), building: null };
  const markers: Marker[] = [];
  let hover: [number, number] | null = null;
  type UiMode = { k: 'normal' } | { k: 'place'; kind: BuildingKind } | { k: 'amove' } | { k: 'patrol' } | { k: 'guard' } | { k: 'capture' } | { k: 'wall'; start: [number, number] | null } | { k: 'cast'; id: number; spell: SpellId; ids?: number[] } | { k: 'pray'; at?: [number, number] };
  let mode: UiMode = { k: 'normal' };
  let clock = 0;
  let lastAlert: [number, number] | null = null;
  const groups = new Map<number, number[]>();
  let lastGroupKey = { k: -1, t: 0 };
  let grpSig = '';

  /** Oddziały: zapis zaznaczenia pod numerem (Ctrl+cyfra albo „+” na pasku). */
  function saveGroup(n: number) {
    if (!sel.units.size) { groups.delete(n); grpSig = ''; return; }
    groups.set(n, [...sel.units]);
    game.note(`Oddział ${n}: ${sel.units.size} jednostek`, 'info');
    grpSig = '';
  }
  /** Przywołanie oddziału; drugi raz w krótkim czasie pokazuje go na mapie. */
  function recallGroup(n: number) {
    const ids = (groups.get(n) ?? []).filter(id => game.unit(id));
    if (!ids.length) return;
    const now = performance.now();
    sel.units = new Set(ids); sel.building = null; selectionChanged();
    if (lastGroupKey.k === n && now - lastGroupKey.t < 450) centerOnSelection();
    lastGroupKey = { k: n, t: now };
  }
  /** Zaznacza wszystkie moje jednostki spełniające warunek (na całej mapie). */
  function selectWhere(f: (u: Unit) => boolean) {
    sel.units.clear(); sel.building = null;
    for (const u of game.units) if (u.team === game.me && f(u)) sel.units.add(u.id);
    selectionChanged();
  }
  const isArmy = (u: Unit) => { const d = UNITS[u.type]; return !d.gatherer && !d.animal && !d.civil && u.type !== 'king'; };
  const unitClass = (t: UnitType) => { const d = UNITS[t]; return d.hero ? 'Bohater' : d.mounted ? 'Konnica' : d.ranged ? 'Strzelcy' : d.gatherer ? 'Chłopi' : 'Piechota'; };

  /** Pasek oddziałów nad minimapą: przyciski 1–9, „+” zapisuje zaznaczenie, „Wojsko” zaznacza całą armię. */
  function renderGroups() {
    const box = $('grp');
    if (!game || game.outcome) { box.replaceChildren(); return; }
    const alive = [...groups].map(([n, ids]) => [n, ids.filter(id => game.unit(id)).length] as [number, number]).filter(([, c]) => c > 0).sort((a, b) => a[0] - b[0]);
    const army = game.units.filter(u => u.team === game.me && isArmy(u)).length;
    const pat = game.dev.dyn?.pat;
    const sig = JSON.stringify([alive, sel.units.size, army, pat ? [pat.id, Math.max(0, pat.ready), mode.k === 'pray'] : 0]);
    if (sig === grpSig) return;
    grpSig = sig;
    const kids: Node[] = [];
    if (army) {
      const b = el('button', { type: 'button', title: 'Zaznacz całe wojsko (Ctrl+A)', textContent: `Wojsko ${army}` });
      b.addEventListener('click', () => selectWhere(isArmy));
      kids.push(b);
    }
    // moc patrona pod ręką w każdym miejscu mapy (wcześniej tylko w świątyni)
    if (pat) {
      const d = PATRONS[pat.id], short = d.power.split(' ')[0];
      const b = el('button', { type: 'button', className: 'pat' + (pat.ready > 0 ? ' wait' : ''), title: `${d.power}: ${d.info} (klawisz B)`, textContent: mode.k === 'pray' ? '✕ Anuluj' : pat.ready > 0 ? `${short} ${mmss(pat.ready)}` : `⚡ ${short}` });
      b.addEventListener('click', usePatron);
      kids.push(b);
    }
    for (const [n, c] of alive) {
      const b = el('button', { type: 'button', className: 'num', title: `Oddział ${n} (${c}): stuknij, by zaznaczyć, drugi raz pokazuje go na mapie. Przytrzymaj albo PPM: zapisz tu bieżące zaznaczenie. Klawisze: ${n}, Ctrl+${n}`, textContent: `${n}·${c}` });
      b.addEventListener('click', () => recallGroup(n));
      b.addEventListener('contextmenu', e => { e.preventDefault(); saveGroup(n); });
      kids.push(b);
    }
    if (sel.units.size) {
      const free = [1, 2, 3, 4, 5, 6, 7, 8, 9].find(n => !alive.some(([m]) => m === n));
      if (free) {
        const b = el('button', { type: 'button', className: 'num', title: `Zapisz zaznaczenie jako oddział ${free} (Ctrl+${free})`, textContent: `+${free}` });
        b.addEventListener('click', () => saveGroup(free));
        kids.push(b);
      }
    }
    box.replaceChildren(...kids);
  }
  let endShown = false;
  /** 0.67: kadry wielkich chwil i ostatnia pamiątka (latopis końca gry albo wieczoru). */
  const chwile = new Chwile();
  let lastPamiatka: Pamiatka | null = null;
  /** Najnowszy wpis kroniki, po którym szukamy końca wieczoru Wielkiej Wojny w grze sieciowej. */
  let netEveSeen = 0;

  const modal = (box: HTMLElement, on: boolean) => {
    // menu zawsze otwiera się na stronie głównej
    if (on && box.id === 'menu' && box.classList.contains('hidden')) $('menuFrame').dataset.page = 'main';
    box.classList.toggle('hidden', !on);
  };
  const isOpen = (box: HTMLElement) => !box.classList.contains('hidden');

  // ---------- ustawienia: frakcja, tryb, mapa ----------
  for (const s of MAP_SIZES) sizeIn.add(new Option(s.label, String(s.size)));
  for (const t of MAP_TYPES) typeIn.add(new Option(t.label, t.type));
  const WORDS = ['gniezno', 'grodzisko', 'kurhan', 'bursztyn', 'trakt', 'wiec', 'jantar', 'sokol', 'topor', 'warownia', 'puszcza', 'brod'];
  const randomSeed = () => `${WORDS[Math.floor(Math.random() * WORDS.length)]}-${100 + Math.floor(Math.random() * 900)}`;
  interface Prefs extends Partial<MapParams> { faction?: FactionId; localMode?: Mode; netMode?: Mode; opts?: MatchOptions; gfx?: Gfx; dmg?: boolean; }
  /** Jakość grafiki: auto (obniża się sama, gdy telefon nie nadąża), pełna, oszczędna (1× rozdzielczość, 30 klatek). */
  type Gfx = 'auto' | 'pelna' | 'oszczedna';
  let prefs: Prefs = {};
  try { prefs = JSON.parse(localStorage.getItem('rts-iso-settings') || '{}'); } catch { /* brak pamięci przeglądarki */ }
  // 0.66: czy ktoś już tu grał (do okna „Co nowego”: nowemu graczowi go nie pokazujemy); sprawdzamy przed pierwszym zapisem ustawień
  const returning = (() => { try { return ['rts-iso-settings', 'rts-iso-net', 'rts-iso-audio', 'korona-konta', 'korona.poczet', 'korona-live', 'korona.treeCats'].some(k => localStorage.getItem(k) !== null) || Object.keys(localStorage).some(k => /kampania|samouczek|camp/i.test(k)); } catch { return false; } })();
  seedIn.value = prefs.seed || 'gniezno-966';
  sizeIn.value = String(prefs.size || 256);
  typeIn.value = prefs.type || 'kontynent';
  let faction: FactionId = FACTION_LIST.includes(prefs.faction!) ? prefs.faction! : 'europa';
  // w menu tylko Podbój i Najazd Hord (Obrona i Bitwa zostały w silniku dla starych zapisów)
  const MENU_MODES: Mode[] = ['podboj', 'najazd'];
  let localMode: Mode = MENU_MODES.includes(prefs.localMode!) ? prefs.localMode! : 'podboj';
  let netMode: Mode = MENU_MODES.includes(prefs.netMode!) ? prefs.netMode! : 'podboj';
  const opts: MatchOptions = { ...DEFAULT_OPTIONS, ...prefs.opts };
  let gfx: Gfx = (['auto', 'pelna', 'oszczedna'] as Gfx[]).includes(prefs.gfx!) ? prefs.gfx! : 'auto';
  renderer.showDamage = prefs.dmg !== false;
  /** Auto: grafika obniżona po pomiarze (do końca wizyty). */
  let gfxLow = false;
  /** Bieżąca gra to tło menu ze startu (nie zapisujemy jej, dopóki gracz w nią nie wejdzie). */
  let preview = false;
  const lowPower = () => gfx === 'oszczedna' || (gfx === 'auto' && gfxLow);
  let netTab = false;
  /** Zakładka Korony (trwały świat na serwerze); widoczna, gdy serwer ją prowadzi. */
  let koronaTab = false;
  const savePrefs = () => {
    try {
      localStorage.setItem('rts-iso-settings', JSON.stringify({
        seed: seedIn.value, size: Number(sizeIn.value), type: typeIn.value, faction, localMode, netMode, opts, gfx, dmg: renderer.showDamage,
      }));
    } catch { /* bez zapisu */ }
  };

  function cardButtons<T extends string>(box: HTMLElement, items: { id: T; title: string; text: string }[], current: T, pick: (id: T) => void, disabled = false) {
    box.replaceChildren(...items.map(it => {
      const b = el('button', { type: 'button', className: it.id === current ? 'on' : '', disabled }, el('b', { textContent: it.title }), el('small', { textContent: it.text }));
      b.addEventListener('click', () => pick(it.id));
      return b;
    }));
  }

  function renderMenu() {
    cardButtons($('factions'), FACTION_LIST.map(f => ({ id: f, title: FACTIONS[f].name, text: FACTIONS[f].bonus })), faction, f => { faction = f; savePrefs(); renderMenu(); if (net.connected && !lobbyBox.classList.contains('hidden')) net.send({ t: 'faction', faction: f }); });
    const modes: Mode[] = MENU_MODES;
    const cur = netTab ? netMode : localMode;
    cardButtons($('modes'), modes.map(m => ({ id: m, title: MODE_NAMES[m], text: MODE_INFO[m] })), cur, m => { if (netTab) netMode = m; else localMode = m; savePrefs(); renderMenu(); });
    const match = cur === 'podboj' || cur === 'bitwa';
    $('optRegicide').classList.toggle('hidden', !match);
    $('optBots').classList.toggle('hidden', netTab || !match);
    $('optDiff').classList.toggle('hidden', netTab || !match);
    // ilu przeciwników zmieści mapa (128: 3, 256: 5, większe: 7)
    const botMax = maxSides(Number(sizeIn.value) || 128) - 1;
    for (const o of $<HTMLSelectElement>('bots').options) o.disabled = Number(o.value) > botMax;
    $<HTMLSelectElement>('bots').value = String(Math.min(botMax, Math.max(1, opts.bots)));
    cardButtons($('diffs'), DIFFICULTY_LIST.map(d => ({ id: d, title: DIFFICULTY_NAMES[d], text: DIFFICULTY_INFO[d] })), opts.difficulty, d => { opts.difficulty = d; savePrefs(); renderMenu(); });
    $('optWaves').classList.toggle('hidden', cur !== 'najazd');
    $<HTMLInputElement>('fog').checked = opts.fog;
    $<HTMLInputElement>('regicide').checked = opts.regicide;
    $<HTMLInputElement>('waves').value = String(opts.waves);
    $<HTMLInputElement>('beasts').checked = opts.beasts;
    $<HTMLInputElement>('nations').checked = opts.nations !== false;
    $<HTMLInputElement>('events').checked = opts.events !== false;
    $<HTMLSelectElement>('pace').value = opts.pace ?? 'spokojne';
    $<HTMLSelectElement>('gfx').value = gfx;
    $<HTMLInputElement>('dmgNums').checked = renderer.showDamage;
    $<HTMLInputElement>('nameTags').checked = wyd.names;
    $('optPace').classList.toggle('hidden', cur === 'bitwa');
    $('optEvents').classList.toggle('hidden', !netTab && cur === 'bitwa');
    $('optNations').classList.toggle('hidden', !netTab && cur === 'bitwa');
    $('optMissions').classList.toggle('hidden', cur === 'bitwa');
    $<HTMLInputElement>('missions').checked = opts.missions !== false;
    $<HTMLInputElement>('nawia').checked = opts.nawia !== false;
    $('optNawia').classList.toggle('hidden', cur !== 'podboj');
    $<HTMLInputElement>('war').checked = !!opts.war;
    $<HTMLInputElement>('seasons').checked = opts.seasons !== false;
    $('optSeasons').classList.toggle('hidden', cur === 'bitwa');
    $('optWar').classList.toggle('hidden', cur !== 'podboj');
    $('eveningBtn').classList.toggle('hidden', !game?.dev.wr || !eveningMine());
    renderCampaign();
    void refreshSaves();
    $('paneLocal').hidden = netTab || koronaTab; $('paneNet').hidden = !netTab || koronaTab; $('paneKorona').hidden = !koronaTab;
    $('menuSetup').hidden = koronaTab; $('menuSummary').classList.toggle('hidden', koronaTab);
    $('tabLocal').classList.toggle('on', !netTab && !koronaTab); $('tabNet').classList.toggle('on', netTab && !koronaTab); $('tabKorona').classList.toggle('on', koronaTab);
    if (koronaTab) renderKoronaPane();
    $('gen').textContent = `Graj: ${MODE_NAMES[localMode].toLowerCase()}`;
    $('factionInfo').textContent = FACTIONS[faction].bonus;
    $('modeInfo').textContent = MODE_INFO[cur];
    // samouczek widoczny na każdej karcie (gra z serwera otwiera się na karcie sieciowej, a nowy gracz go nie widział)
    $('campNav').classList.remove('hidden');
    // podsumowanie ustawień na stronie głównej (szczegóły na podstronach)
    const type = MAP_TYPES.find(t => t.type === typeIn.value)?.label ?? typeIn.value;
    const on = [opts.fog && 'mgła', match && opts.regicide && 'królobójstwo', opts.beasts && 'bestie', opts.nations !== false && 'ludy', opts.events !== false && 'wydarzenia', opts.missions !== false && 'misje', cur === 'podboj' && opts.nawia !== false && 'Nawia', cur === 'podboj' && opts.war && 'Wielka Wojna', cur !== 'bitwa' && opts.seasons !== false && 'pory roku'].filter(Boolean).join(', ');
    const foes = cur === 'najazd' ? `fal: <b>${opts.waves}</b>` : netTab ? '' : `przeciwników: <b>${Math.min(botMax, Math.max(1, opts.bots))}</b> (${DIFFICULTY_NAMES[opts.difficulty].toLowerCase()})`;
    const firstTime = progress('korona-nauka') === 0 && campDone() === 0;
    // „Pierwszy raz?”: kliknięcie prowadzi do samouczka, nie do ustawień
    $('menuSummary').dataset.go = firstTime ? 'camp' : 'opts';
    $('menuSummary').title = firstTime ? 'Otwórz samouczek' : 'Zmień ustawienia gry';
    $('menuSummary').innerHTML = (firstTime ? '<b>Pierwszy raz? Stuknij tutaj:</b> krótkie lekcje samouczka.<br>' : '') + `Mapa: <b>${type} ${sizeIn.value}×${sizeIn.value}</b> · ziarno <b>${seedIn.value}</b>${foes ? ' · ' + foes : ''} · najazdy: <b>${opts.pace ?? 'spokojne'}</b><br>${on || 'bez dodatków'} · grafika: ${gfx}`;
  }
  // podstrony menu: ustawienia, mapa, kampania, zapisy
  $('menu').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-go]');
    if (!b) return;
    $('menuFrame').dataset.page = b.dataset.go!;
    $('menuFrame').scrollTop = 0;
    renderMenu();
  });
  for (const id of ['seed', 'size', 'type']) $(id).addEventListener('change', () => { savePrefs(); renderMenu(); });
  $<HTMLInputElement>('fog').addEventListener('change', e => { opts.fog = (e.target as HTMLInputElement).checked; savePrefs(); });
  $<HTMLInputElement>('regicide').addEventListener('change', e => { opts.regicide = (e.target as HTMLInputElement).checked; savePrefs(); });
  $<HTMLInputElement>('beasts').addEventListener('change', e => { opts.beasts = (e.target as HTMLInputElement).checked; savePrefs(); });
  $<HTMLInputElement>('nations').addEventListener('change', e => { opts.nations = (e.target as HTMLInputElement).checked; savePrefs(); });
  $<HTMLInputElement>('events').addEventListener('change', e => { opts.events = (e.target as HTMLInputElement).checked; savePrefs(); });
  $<HTMLInputElement>('missions').addEventListener('change', e => { opts.missions = (e.target as HTMLInputElement).checked; savePrefs(); });
  $<HTMLInputElement>('nawia').addEventListener('change', e => { opts.nawia = (e.target as HTMLInputElement).checked; savePrefs(); renderMenu(); });
  $<HTMLInputElement>('seasons').addEventListener('change', e => { opts.seasons = (e.target as HTMLInputElement).checked; savePrefs(); renderMenu(); });
  $<HTMLInputElement>('war').addEventListener('change', e => {
    opts.war = (e.target as HTMLInputElement).checked;
    // Wielka Wojna potrzebuje krain: mapa co najmniej 512×512
    if (opts.war && Number(sizeIn.value) < REALM_FROM) { sizeIn.value = String(REALM_FROM); flashTip('Wielka Wojna: mapa ustawiona na 512×512 (krainy są od tego rozmiaru)'); }
    savePrefs(); renderMenu();
  });
  $<HTMLSelectElement>('pace').addEventListener('change', e => { opts.pace = (e.target as HTMLSelectElement).value as Pace; savePrefs(); });
  $<HTMLInputElement>('dmgNums').addEventListener('change', e => { renderer.showDamage = (e.target as HTMLInputElement).checked; savePrefs(); });
  $<HTMLInputElement>('nameTags').addEventListener('change', e => wyd.setNames((e.target as HTMLInputElement).checked));
  $<HTMLSelectElement>('gfx').addEventListener('change', e => { gfx = (e.target as HTMLSelectElement).value as Gfx; gfxLow = false; perf.n = 0; perf.sum = 0; savePrefs(); });
  $<HTMLSelectElement>('bots').addEventListener('change', e => { opts.bots = Number((e.target as HTMLSelectElement).value) || 1; savePrefs(); });
  $<HTMLInputElement>('waves').addEventListener('change', e => { opts.waves = Math.max(3, Math.min(30, Number((e.target as HTMLInputElement).value) || 12)); savePrefs(); });
  $('tabLocal').addEventListener('click', () => { netTab = false; koronaTab = false; renderMenu(); });
  $('tabNet').addEventListener('click', () => { netTab = true; koronaTab = false; renderMenu(); });
  $('tabKorona').addEventListener('click', () => { koronaTab = true; renderMenu(); void fetchKorona(); });

  const params = (): MapParams => ({ seed: seedIn.value.trim() || randomSeed(), size: Number(sizeIn.value), type: typeIn.value as MapType });

  let exportNext = false, netPaused = false;
  /** Zapis do kontynuacji przez sieć: wysyłany gospodarzowi pokoju zaraz po jego utworzeniu. */
  let pendingLoad: SaveData | null = null;
  /** Stroje nacji obecnych w grze: wczytywane w tle po starcie (do tego czasu wygląd podstawowy). */
  const looksLoaded = new Set<string>();
  let looksQueue = Promise.resolve();
  function ensureLooks(s: Session) {
    const need = new Set<string>(s.factions.filter(f => f && f !== 'europa'));
    renderer.dropLooks(need);
    for (const f of [...looksLoaded]) if (!need.has(f)) looksLoaded.delete(f);
    for (const f of need) {
      if (looksLoaded.has(f)) continue;
      looksLoaded.add(f);
      looksQueue = looksQueue.then(() => packReady).then(() => loadSpriteGroup(f)).then(u => { if (game === s || (s.factions as string[]).includes(f)) { renderer.addLooks(u); cmdSig = ''; selSig = ''; } })
        .catch(e => { console.warn('Stroje nacji', f, e); looksLoaded.delete(f); });
    }
  }

  function startSession(s: Session, keepMenu = false) {
    game = s;
    preview = false;
    ensureLooks(s);
    endShown = false;
    renderer.setGame(s);
    minimap.build(s.world);
    audio.reset();
    sel.units.clear(); sel.building = null; markers.length = 0; mode = { k: 'normal' }; groups.clear(); chat.length = 0;
    lastAlert = null; alarmy.reset(); minimap.alarm = null;
    const [sx, sy] = s.spawn;
    centerAt(sx + 2, sy + 2, s.world.height(sx, sy));
    renderer.cam.zoom = 1;
    centerAt(sx + 2, sy + 2, s.world.height(sx, sy));
    if (!keepMenu) modal(menu, false);
    modal(endBox, false); modal(lobbyBox, false);
    cmdSig = ''; selSig = '';
    $('chatBtn').classList.toggle('hidden', !s.online); $('chatFab').classList.toggle('hidden', !s.online);
    chatUnread = 0; renderUnread(); if (isOpen(chatBox)) closeChat();
    const inKorona = !!(s instanceof NetSession && s.opts.korona);
    // 0.64: Korona w sesjach: panel Korony, a zapis, eksport i pauza jak w zwykłej grze sieciowej (bez powtórki)
    const kses = !!(s instanceof NetSession && s.opts.kses);
    if (!kses && koronaInfo?.ses) koronaInfo = null;
    $('pauseBtn').classList.toggle('hidden', !s.online || inKorona); $('pauseNote').classList.add('hidden'); netPaused = false; $('pauseBtn').textContent = 'Pauza';
    $('koronaBtn').classList.toggle('hidden', !inKorona && !kses);
    if (kses) $('koronaBtn').textContent = 'Korona';
    for (const id of ['saveBtn', 'exportBtn']) $(id).classList.toggle('hidden', inKorona);
    $('replayBtn').classList.toggle('hidden', inKorona || kses);
    $('diploBtn').classList.toggle('hidden', !s.nations.length && (!s.online || (s.mode !== 'podboj' && s.mode !== 'bitwa')));
    $('kronikaBtn').classList.remove('hidden');
    $('devBtn').classList.toggle('hidden', s.mode === 'bitwa');
    chron.length = 0; seenMsgs = new WeakSet(); cardLater.clear(); modal(cardBox, false); modal(kronikaBox, false);
    // pierwsza karta zadania najwcześniej po chwili (zaraz po wejściu gracz musi się rozejrzeć; karty czekają w Kronice)
    lastCardAt = performance.now();
    showWatchBar(s);
    // 0.67: kadry wielkich chwil i trasa wypraw (nie w powtórce i nie u widza)
    netEveSeen = s.chronicle.reduce((m, e) => Math.max(m, e.id), 0);
    if (watching(s)) { chwile.off = true; chwile.key = ''; } else chwile.begin(`${s.world.params.seed}|${s.mode}|${s.names[s.me] ?? s.me}|${s.online ? 'n' : 'l'}`, s.time, s.chronicle);
    lastPamiatka = null; $('endLat').hidden = true; $('endLatRow').hidden = true;
  }

  // ---------- powtórka i widz ----------
  const watching = (s: Session | null = game) => s instanceof ReplaySession || (s instanceof NetSession && s.watch);
  function showWatchBar(s: Session) {
    const bar = $('watchBar'), rp = s instanceof ReplaySession;
    bar.classList.toggle('hidden', !watching(s));
    document.body.classList.toggle('watching', watching(s));
    if (!watching(s)) return;
    $('wbTitle').textContent = rp ? 'Powtórka' : 'Widz';
    for (const id of ['wbPlay', 'wbSpeeds', 'wbFogL']) $(id).hidden = !rp;
    const sel = $<HTMLSelectElement>('wbTeam');
    const teams = s.names.map((n, t) => [n, t] as const).filter(([, t]) => rp ? (s as ReplaySession).game.contender(t) : t < (s as NetSession).sides);
    sel.replaceChildren(...teams.map(([n, t]) => el('option', { value: String(t), textContent: n })));
    sel.value = String(s.me);
    updateWatchBar();
  }
  function updateWatchBar() {
    const s = game;
    if (!(s instanceof ReplaySession)) { if (watching(s)) $('wbTime').textContent = fmtClock(s.time); return; }
    $('wbPlay').textContent = s.paused || s.done ? '▶' : '⏸';
    $('wbTime').textContent = `${fmtClock(s.time)} / ${fmtClock(s.replay.time)}${s.done ? ' · koniec' : ''}`;
    for (const b of $('wbSpeeds').querySelectorAll<HTMLButtonElement>('button')) b.classList.toggle('on', Number(b.dataset.s) === s.speed);
  }
  const fmtClock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  $('wbPlay').addEventListener('click', () => { if (game instanceof ReplaySession) { game.paused = !game.paused; updateWatchBar(); } });
  for (const b of $('wbSpeeds').querySelectorAll<HTMLButtonElement>('button')) b.addEventListener('click', () => { if (game instanceof ReplaySession) { game.speed = Number(b.dataset.s); updateWatchBar(); } });
  $('wbFog').addEventListener('change', () => { if (game instanceof ReplaySession) game.fullView = !$<HTMLInputElement>('wbFog').checked; });
  $<HTMLSelectElement>('wbTeam').addEventListener('change', () => {
    const t = Number($<HTMLSelectElement>('wbTeam').value);
    if (game instanceof ReplaySession) {
      game.me = t; sel.units.clear(); sel.building = null;
      const [x, y] = game.spawn; centerAt(x + 2, y + 2, game.world.height(x, y));
    } else if (game instanceof NetSession && game.watch) net.send({ t: 'watch', team: t });
  });
  $('wbExit').addEventListener('click', () => { if (watching()) { if (game instanceof NetSession) { net.send({ t: 'leave' }); net.close(); } newGame(true); modal(menu, true); } });
  function downloadJson(d: unknown, name: string) {
    const blob = new Blob([JSON.stringify(d)], { type: 'application/json' });
    const a = el('a', { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function downloadReplay() {
    if (game instanceof NetSession) { net.send({ t: 'replay' }); flashTip('Pobieram powtórkę gry sieciowej…'); return; }
    const r = game instanceof ReplaySession ? game.replay : local()?.toReplay();
    if (!r) return;
    downloadJson(r, `powtorka-${game.world.params.seed}-${Math.floor(r.time / 60)}min.korona`);
  }
  async function openReplay(r: ReplayData) {
    net.close();
    const p = 'save' in r.base ? r.base.save.params : r.base.params;
    let world: World | undefined;
    if (p.size >= PREGEN_FROM) {
      setLoad('Wznoszę świat…', 0); loading.classList.add('on');
      try { world = await pregenWorld(p, f => setLoad(`Wznoszę świat… ${Math.round(f * 100)}%`, f * 0.9)); } finally { loading.classList.remove('on'); }
    }
    const g = replayGame(r, world);
    seedIn.value = p.seed;
    startSession(new ReplaySession(g, r));
    game.note(`Powtórka: ${r.names.filter((_, t) => g.contender(t)).join(', ')} · ${fmtClock(r.time)}. Tempo i widok na pasku u góry.`, 'info');
  }

  /** Nowa gra; boot: tło menu przy starcie (mała mapa 128×128, żeby menu było gotowe szybko). */
  function newGame(keepMenu = false, boot = false) {
    const p = boot ? { ...params(), size: 128 } : params();
    if (!boot) { seedIn.value = p.seed; savePrefs(); }
    if (boot) setLoad('Wznoszę świat…', 0.95); else setLoad('Wznoszę świat…');
    loading.classList.add('on');
    // dwie klatki: najpierw przeglądarka pokaże napis „Wznoszę świat…”, potem liczymy mapę
    // (wielkie mapy: teren najpierw w wątkach w tle, z paskiem postępu)
    const t0 = performance.now();
    const match = localMode === 'podboj' || localMode === 'bitwa';
    const gopts: GameOptions = {
      mode: localMode, players: 1, factions: [faction], fog: opts.fog, waves: opts.waves, beasts: opts.beasts, nations: opts.nations !== false, events: opts.events !== false, pace: opts.pace ?? 'spokojne', missions: opts.missions !== false,
      regicide: match && opts.regicide, bots: match ? Math.max(1, opts.bots) : 0, difficulty: opts.difficulty, nawia: !boot && opts.nawia !== false,
      war: !boot && localMode === 'podboj' && !!opts.war && p.size >= REALM_FROM,
      seasons: !boot && opts.seasons !== false,
    };
    // Nawia zmienia teren, więc parametry świata liczymy przed nim (wątki generujące dostają te same)
    const wp = withNawia(p, gopts);
    const worldP = wp.size >= PREGEN_FROM ? pregenWorld(wp, f => setLoad(`Wznoszę świat… ${Math.round(f * 100)}%`, f * 0.85)) : Promise.resolve(undefined);
    void worldP.then(world => requestAnimationFrame(() => requestAnimationFrame(() => {
      if (world) setLoad('Rozstawiam osady…', 0.9);
      net.close();
      startSession(new LocalSession(new Game(p, gopts, undefined, world)), keepMenu);
      performance.mark('k:world');
      if (!boot) genStat.textContent = `Świat ${p.size}×${p.size} gotowy w ${Math.round(performance.now() - t0)} ms.`;
      if (localMode === 'obrona' && !game.hasEnemy) genStat.textContent += ' Na tej mapie nie znalazłem miejsca na obóz wroga: to gra bez przeciwnika.';
      loading.classList.remove('on');
      if (boot) { preview = true; finishBoot(); }
      else clearLive();
    })));
  }

  $('gen').addEventListener('click', () => newGame());

  // ---------- kampania ----------
  /** Ile scenariuszy kampanii jest ukończonych (pamięć przeglądarki). */
  // samouczek i kampania to osobne listy z osobnym postępem (scenariusze samouczka dopisane na końcu CAMPAIGN)
  const MAIN = CAMPAIGN.map((m, i) => (m.tutorial ? -1 : i)).filter(i => i >= 0), TUT = CAMPAIGN.map((m, i) => (m.tutorial ? i : -1)).filter(i => i >= 0);
  const progress = (key: string): number => { try { return Math.max(0, Number(localStorage.getItem(key)) || 0); } catch { return 0; } };
  const campDone = () => progress('korona-kampania');
  const campWon = (n: number) => {
    const tut = !!CAMPAIGN[n].tutorial, list = tut ? TUT : MAIN, key = tut ? 'korona-nauka' : 'korona-kampania', pos = list.indexOf(n);
    try { if (pos + 1 > progress(key)) localStorage.setItem(key, String(pos + 1)); } catch { /* bez zapisu */ }
  };
  /** Następny scenariusz z tej samej listy (samouczek albo kampania). */
  const campNextOf = (n: number) => { const list = CAMPAIGN[n].tutorial ? TUT : MAIN; return list[list.indexOf(n) + 1] ?? -1; };
  function renderCampaign() {
    const box = $('campCards');
    const card = (i: number, pos: number, done: number, tut: boolean) => {
      const m = CAMPAIGN[i], locked = pos > done;
      const b = el('button', { type: 'button', className: pos < done ? 'won' : '', disabled: locked },
        el('b', { textContent: `${tut ? 'Lekcja ' : ''}${pos + 1}. ${m.title}${pos < done ? ' ✓' : locked ? ' 🔒' : ''}` }),
        el('small', { textContent: locked ? (tut ? 'Ukończ poprzednią lekcję.' : 'Ukończ poprzedni scenariusz.') : m.intro.split('. ')[0] + '.' }));
      b.addEventListener('click', () => startCampaign(i));
      return b;
    };
    const nauka = progress('korona-nauka'), kamp = campDone();
    box.replaceChildren(
      el('h4', { textContent: 'Samouczek: pięć krótkich lekcji' }), ...TUT.map((i, pos) => card(i, pos, nauka, true)),
      el('h4', { textContent: 'Kampania' }), ...MAIN.map((i, pos) => card(i, pos, kamp, false)));
  }
  function startCampaign(i: number) {
    const m = CAMPAIGN[i];
    clearLive();
    setLoad('Wznoszę świat…');
    loading.classList.add('on');
    requestAnimationFrame(() => requestAnimationFrame(() => {
      net.close();
      const tut = !!m.tutorial;
      startSession(new LocalSession(new Game({ seed: m.seed, size: m.size, type: m.type }, {
        mode: 'podboj', players: 1, factions: [faction], fog: true, beasts: !tut, nations: !tut, events: !tut, pace: 'spokojne',
        bots: m.bots, difficulty: m.difficulty, campaign: i,
      })));
      loading.classList.remove('on');
      showCampCard(i, false);
    }));
  }
  /** Karta z opowieścią na początku i na końcu scenariusza. */
  function showCampCard(i: number, end: boolean) {
    const m = CAMPAIGN[i];
    const tut = !!m.tutorial, pos = (tut ? TUT : MAIN).indexOf(i) + 1;
    $('campTitle').textContent = end ? `${m.title}: ${tut ? 'lekcja zaliczona!' : 'zwycięstwo!'}` : `${tut ? 'Lekcja' : 'Scenariusz'} ${pos}: ${m.title}`;
    $('campText').textContent = end ? m.outro : inputText(m.intro);
    $('campGoals').replaceChildren(...(end ? [] : m.goals.map(g => el('li', { textContent: g.text }))));
    const next = campNextOf(i);
    $('campNext').classList.toggle('hidden', !end || next < 0);
    $('campNext').onclick = () => { modal($('campBox'), false); startCampaign(next); };
    modal($('campBox'), true);
  }
  $('campOk').addEventListener('click', () => modal($('campBox'), false));

  // ---------- krucjata: wybór celu ----------
  function openCrusade() {
    const lg = game.dev.lg;
    if (!lg) return;
    const opts: [string, string, number][] = [
      ...lg.targets.map(t => [`Przeciw: ${t.name}`, 'Burz jego budowle i rozbijaj wojsko (zamek liczy się potrójnie)', t.team] as [string, string, number]),
      ['Przeciw potworom', 'Ubij potwora (smok, Grambuar, Liściec…) albo osiem bestii', -2],
      ...(lg.najazd ? [['Przeciw Hordzie', 'Rozbij czterdziestu wrogów z Hordy', -3] as [string, string, number]] : []),
      ...(lg.nawia ? [['Wyprawa na Nawię', `Rozbij piętnaście upiorów albo zburz nekropolię; nagroda: 500 złota i artefakt. Kto wyrusza w tym samym czasie, ma z tobą rozejm (po 45 s)${lg.nawiaWith.length ? ` · wyrusza już: ${lg.nawiaWith.join(', ')}` : ''}`, -4] as [string, string, number]] : []),
    ];
    $('crusadeList').replaceChildren(...opts.map(([name, info, target]) => {
      const b = el('button', { type: 'button' }, el('b', { textContent: name }), el('small', { textContent: info }));
      b.addEventListener('click', () => { send({ t: 'crusade', target }); audio.play('horn', 0.8); modal($('crusadeBox'), false); });
      return b;
    }));
    modal($('crusadeBox'), true);
  }
  $('crusadeClose').addEventListener('click', () => modal($('crusadeBox'), false));
  // ---------- pielgrzymka: wybór celu ----------
  let pilgPreview: [number, number, number, number, number] | null = null;
  function openPilgrimage() {
    const pg = game.dev.lg?.pilg;
    if (!pg) return;
    const myFaith = game.dev.dyn?.faith;
    $('pilgList').replaceChildren(...pg.dests.map(d => {
      const who = d.kind === 't' ? '' : d.owner === game.me ? ' · twoje' : d.ownerName ? ` · trzyma: ${d.ownerName}` : d.owner === -1 ? ' · niczyje' : ' · właściciel nieznany';
      const faith = d.faith ? ` · ${d.faith === myFaith ? 'twoja wiara' : d.faith === 'dawni' ? 'wiara Dawnych' : 'wiara Chrztu'}` : '';
      const b = el('button', { type: 'button' }, el('b', { textContent: d.name }),
        el('small', { textContent: `${d.d} pól drogi${who}${faith} · ${d.kind === 's' ? 'moc patrona 4 min wcześniej i czyny Wiary' : 'gospodarz może przyjąć: obu rodom +100 złota i moc 2 min wcześniej, przysięga sojuszu na 30 min'}${d.paid ? ' · łaska już udzielona (raz na 2 godziny)' : ''}` }),
        ...(d.risk?.length ? [el('small', { textContent: `⚠ szlak przy osadach: ${d.risk.join(', ')}`, style: 'color:#ffb070' })] : []));
      if (d.paid) { b.disabled = true; b.style.opacity = '0.5'; }
      else b.addEventListener('click', () => { send({ t: 'pilgrim', kind: d.kind, dest: d.id }); audio.play('order', 0.6); modal($('pilgBox'), false); });
      // pokaż na mapie: kamera na cel, szlak na minimapie
      const show = el('button', { type: 'button', className: 'pshow', textContent: 'Pokaż na mapie' });
      show.addEventListener('click', () => { modal($('pilgBox'), false); centerAt(d.x + 0.5, d.y + 0.5, game.world.height(d.x, d.y)); pilgPreview = d.from ? [d.from[0], d.from[1], d.x, d.y, performance.now()] : null; });
      return el('div', { className: 'pdest' }, b, show);
    }));
    modal($('pilgBox'), true);
  }
  $('pilgClose').addEventListener('click', () => modal($('pilgBox'), false));
  $('rand').addEventListener('click', () => { seedIn.value = randomSeed(); });
  seedIn.addEventListener('keydown', e => { if (e.key === 'Enter' && !netTab) newGame(); });
  $('menuBtn').addEventListener('click', () => { renderMenu(); modal(menu, !isOpen(menu)); });
  // ---------- kodeks (pomoc): kategorie, wyszukiwarka, hasła do rozwinięcia ----------
  let codexCat: CodexCat | '' = 'start';
  const fold = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
  function renderCodex(open?: string) {
    const q = fold($<HTMLInputElement>('codexQ').value.trim());
    $('codexCats').replaceChildren(...[['', 'Wszystko'] as [CodexCat | '', string], ...CODEX_CATS].map(([c, name]) => {
      const b = el('button', { type: 'button', className: !q && c === codexCat ? 'on' : '', textContent: name });
      b.addEventListener('click', () => { codexCat = c; $<HTMLInputElement>('codexQ').value = ''; renderCodex(); });
      return b;
    }));
    const list = CODEX.filter(e => q ? fold(e.t + ' ' + e.d).includes(q) : !codexCat || e.c === codexCat);
    const kids: HTMLElement[] = [];
    let last = '';
    for (const e of list) {
      if ((q || !codexCat) && e.c !== last) { last = e.c; kids.push(el('h3', { textContent: CODEX_CATS.find(c => c[0] === e.c)![1] })); }
      const p = el('p'); p.innerHTML = e.d.charAt(0).toUpperCase() + e.d.slice(1) + (/[.!?)]$/.test(e.d) ? '' : '.');
      const d = el('details', {}, el('summary', { textContent: e.t }), p);
      if (open === e.t || (q && list.length <= 3)) d.open = true;
      kids.push(d);
    }
    $('codexList').replaceChildren(...(kids.length ? kids : [el('div', { className: 'none', textContent: 'Nic nie znaleziono. Spróbuj innego słowa.' })]));
  }
  /** Otwórz kodeks (opcjonalnie na haśle). */
  function openCodex(entry?: string) {
    const e = entry ? CODEX.find(x => x.t === entry) : undefined;
    if (e) codexCat = e.c;
    $<HTMLInputElement>('codexQ').value = '';
    renderCodex(e?.t);
    modal(helpBox, true);
    if (e) setTimeout(() => [...$('codexList').querySelectorAll('summary')].find(s => s.textContent === e.t)?.scrollIntoView({ block: 'center' }), 30);
  }
  $('codexQ').addEventListener('input', () => renderCodex());
  $('helpBtn').addEventListener('click', () => openCodex());
  $('helpClose').addEventListener('click', () => modal(helpBox, false));
  $('menuHelp').addEventListener('click', () => openCodex());
  $('kfirstHelp').addEventListener('click', () => openCodex('Korona: ziemie, stolica i łańcuch'));
  $('lKCodex').addEventListener('click', () => openCodex('Korona w sesjach'));
  $('lKLesson').addEventListener('click', () => {
    if (!confirm('Lekcja Korony to gra z komputerem: wyjdziesz z pokoju. Wrócisz do niego tym samym kodem.')) return;
    net.send({ t: 'leave' }); net.close(); modal(lobbyBox, false);
    const i = CAMPAIGN.findIndex(m => m.korona); if (i >= 0) startCampaign(i);
  });
  $('kfirstLesson').addEventListener('click', () => { const i = CAMPAIGN.findIndex(m => m.korona); if (i >= 0) { modal(menu, false); startCampaign(i); } });
  $('endBtn').addEventListener('click', () => { modal(endBox, false); renderMenu(); modal(menu, true); });
  $('endWatch').addEventListener('click', () => modal(endBox, false));
  $('endChron').addEventListener('click', () => { modal(endBox, false); openKronika(); });
  $('endGoOn').addEventListener('click', () => { send({ t: 'continue' }); modal(endBox, false); });
  for (const m of [menu, helpBox]) m.addEventListener('pointerdown', e => { if (e.target === m && game) modal(m, false); });

  // dźwięk: przyciski i odblokowanie po pierwszym geście
  const sfxBtn = $('sfxBtn'), musicBtn = $('musicBtn');
  const audioUi = () => {
    sfxBtn.classList.toggle('off', !audio.sfxOn); musicBtn.classList.toggle('off', !audio.musicOn);
    $('menuSfx').textContent = `Dźwięk: ${audio.sfxOn ? 'tak' : 'nie'}`; $('menuMusic').textContent = `Muzyka: ${audio.musicOn ? 'tak' : 'nie'}`;
  };
  const toggleSfx = () => { audio.unlock(); audio.setSfx(!audio.sfxOn); audioUi(); };
  const toggleMusic = () => { audio.unlock(); audio.setMusic(!audio.musicOn); audioUi(); };
  sfxBtn.addEventListener('click', toggleSfx);
  musicBtn.addEventListener('click', toggleMusic);
  // telefon w poziomie: przycisków dźwięku nie ma na pasku, są w menu
  $('menuSfx').addEventListener('click', toggleSfx);
  $('menuMusic').addEventListener('click', toggleMusic);
  audioUi();
  addEventListener('pointerdown', () => audio.unlock(), { capture: true });
  addEventListener('keydown', () => audio.unlock(), { capture: true });

  // ---------- gra sieciowa ----------
  const nameIn = $<HTMLInputElement>('pname'), serverIn = $<HTMLInputElement>('server'), codeIn = $<HTMLInputElement>('code');
  let netPrefs: { name?: string; server?: string } = {};
  try { netPrefs = JSON.parse(localStorage.getItem('rts-iso-net') || '{}'); } catch { /* brak pamięci */ }
  nameIn.value = netPrefs.name || `Gracz${100 + Math.floor(Math.random() * 900)}`;
  // link z ?serwer= ma pierwszeństwo; na hostingu statycznym pamiętamy ostatnio wpisany adres
  const linkServer = new URLSearchParams(location.search).has('serwer');
  serverIn.value = !linkServer && netPrefs.server && staticHost() ? netPrefs.server : defaultServerUrl();
  serverIn.placeholder = 'wss://twoj-serwer.pl/ws';
  let serverUrl = '';
  // sposób połączenia: przez przeglądarkę (WebRTC, gospodarz liczy mecz) albo przez serwer gry
  const viaSel = $<HTMLSelectElement>('via');
  const invite = new URLSearchParams(location.search).get('dolacz');
  viaSel.value = (!staticHost() || linkServer) && !invite ? 'server' : 'p2p';
  let viaNow: 'p2p' | 'server' = 'p2p';
  const renderVia = () => {
    const p2p = viaSel.value === 'p2p';
    $('serverBox').hidden = p2p;
    $('viaInfo').textContent = p2p
      ? 'Gospodarz zakłada pokój i prowadzi mecz w swojej przeglądarce; koledzy wpisują kod albo otwierają link z zaproszeniem. Nikt nic nie instaluje. Gospodarz nie powinien zamykać karty ani wygaszać ekranu.'
      : 'Mecz prowadzi serwer gry (npm start, graj-z-kolega.bat albo VPS).';
  };
  viaSel.addEventListener('change', renderVia);
  renderVia();
  if (invite) { codeIn.value = invite.toUpperCase().slice(0, 4); }
  const lobbyChat = $('lobbyChat');
  /** Wiersz czatu: `gt` to czas gry (s), `local` to wpis tylko u mnie (np. niewysłana wiadomość). */
  interface ChatLine { from: string; text: string; team: number; allies: boolean; t: number; gt: number; local?: 'fail' }
  const chat: ChatLine[] = [];

  function inviteLink(code: string) {
    const u = new URL(location.href);
    u.search = ''; u.hash = '';
    u.searchParams.set('dolacz', code);
    const peer = new URLSearchParams(location.search).get('peer');
    if (peer) u.searchParams.set('peer', peer);
    return u.toString();
  }
  let startConfirm = false, lobbyHumans = 0, lobbyLoaded = false, lobbyKses = false;
  /** Poczekalnia: kontynuacja z zapisu (informacja dla wszystkich, wybór zapisu dla gospodarza). */
  function renderLobbyLoad(l: LobbyState, isHost: boolean) {
    const box = $('lobbyLoad');
    const kids: Node[] = [];
    if (l.load) {
      const seats = l.load.names.map(n => `${n}${l.players.some(p => p.name === n) ? ' ✓' : ''}`).join(', ');
      kids.push(el('p', { className: 'sub', style: 'grid-column:1/-1;margin:0', textContent: l.load.kor
        ? `Kontynuacja Korony w sesjach: wieczór ${l.load.kor.evening}, ${Math.floor(l.load.time / 60)} min gry. Członkowie rodów: ${seats}. Nieobecnych prowadzi namiestnik, póki nie dołączą.`
        : `Kontynuacja zapisu: ${MODE_NAMES[l.load.mode]}, ${Math.floor(l.load.time / 60)} min gry. Miejsca: ${seats}. Gracze wracają na miejsca po imieniu; puste miejsce prowadzi namiestnik, póki właściciel nie dołączy.` }));
      if (isHost) {
        const b = el('button', { type: 'button', textContent: 'Nowa gra zamiast zapisu' });
        b.addEventListener('click', () => net.send({ t: 'unload' }));
        kids.push(b);
      }
    } else if (isHost) {
      const sel = el('select', { id: 'lobbySaveSel' }) as HTMLSelectElement;
      const btn = el('button', { type: 'button', textContent: 'Kontynuuj z zapisu' });
      void listSaves().then(list => {
        const ok = list.filter(m => m.slot.startsWith('net') || m.slot.startsWith('kor-'));
        sel.replaceChildren(...ok.map(m => el('option', { value: m.slot, textContent: `${m.title.replace(/^Przez sieć · /, '')} · ${Math.floor(m.time / 60)} min · ${new Date(m.when).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' })}` })));
        box.classList.toggle('hidden', !ok.length);
      }).catch(() => box.classList.add('hidden'));
      btn.addEventListener('click', async () => { const d = await readSave(sel.value).catch(() => null); if (d) net.sendSave(d); });
      kids.push(btn, sel);
    }
    box.replaceChildren(...kids);
    box.classList.toggle('hidden', !kids.length);
  }
  /** 0.64: Korona w sesjach w poczekalni: liczba rodów, tabela rodów (władcy, obecni, wolne do objęcia), ostrzeżenia, pierwsze kroki. */
  /** Odległość edycyjna (krótkie imiona). */
  function editDist(a: string, b: string): number {
    const d = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      let prev = d[0]; d[0] = i;
      for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
    }
    return d[b.length];
  }
  function renderLobbyKor(l: LobbyState, host: boolean) {
    const k = l.kor;
    $('lKses').classList.toggle('hidden', !k);
    // przełączniki zwykłych trybów są w Koronie stałe (mgła, bestie, ludy, wydarzenia, Nawia, pory roku, Wielka Wojna)
    ($('lobbyHost').querySelector('.checks') as HTMLElement).classList.toggle('hidden', !!k);
    if (!k) return;
    const hs = $<HTMLSelectElement>('lHouses');
    hs.value = String(k.houses); hs.disabled = !host;
    $('lHousesL').classList.toggle('hidden', !!l.load);
    hs.onchange = () => net.send({ t: 'setup', mode: 'podboj', opts: { ...l.opts, kses: { houses: Number(hs.value) } } });
    const me = l.players[l.you]?.name ?? '';
    // członek rodu z zapisu (wraca po imieniu); w nowym sezonie każdy ma ród (własny albo kolegi)
    const member = !!l.load && k.rows.some(r => r.lord === me || r.co?.some(c => c.name === me && !c.pick));
    const max = k.max ?? 4;
    const rows = k.rows.map(r => {
      const sw = el('i'); sw.style.background = TEAM_COLORS[playerColor(r.team)];
      const lords = r.lord ? `${r.lord}${l.load ? (r.present ? ' ✓' : ' · poza grą') : ''}` : r.pick ? `obejmuje: ${r.pick}` : 'komputer';
      const co = (r.co ?? []).map(c => `${c.name}${l.load ? (c.present ? ' ✓' : ' · poza grą') : ''}`);
      const who = [lords, ...co].join(', ') + (l.load && r.lord && !r.present && !(r.co ?? []).some(c => c.present) ? ' (namiestnik)' : '');
      const info = el('span', {}, el('b', { textContent: r.name }), ' ', el('small', { textContent: `${FACTIONS[r.faction]?.name ?? r.faction} · ${who}${l.load ? ` · ${landsPl(r.lands)}${r.glory ? ` · chwała ${r.glory}` : ''}${r.alive ? '' : ' · pokonany'}` : ''}` }));
      const kids: Node[] = [sw, info, el('span')];
      const mineCo = !!r.co?.some(c => c.name === me && c.pick);
      const size = (r.lord || r.pick ? 1 : 0) + (r.co?.length ?? 0);
      // „Dołącz do rodu”: ród z kimś w pokoju (w nowym sezonie: ród innego gracza), nie pełny; „Obejmij”: wolny ród (z zapisu)
      const someone = l.load ? r.present || !!r.pick || (r.co ?? []).some(c => c.present) : !!r.lord;
      const canJoin = !k.over && someone && r.lord !== me && r.pick !== me && size < max && (l.load ? !member : true);
      const btn = (text: string, title: string, house: number, join: boolean) => {
        const b = el('button', { type: 'button', textContent: text, title });
        b.addEventListener('click', () => net.send({ t: 'kpick', house, join }));
        return b;
      };
      if (mineCo && (!l.load || !member)) kids.push(btn('Cofnij', 'Rezygnujesz z dołączenia do tego rodu', -1, false));
      else if (l.load && !member && !k.over && (r.free || r.pick === me)) kids.push(btn(r.pick === me ? 'Cofnij' : 'Obejmij', 'Obejmujesz ród prowadzony dotąd przez komputer: 10 minut rozejmu ze wszystkimi, a w ruinie zapas w skarbcu', r.pick === me ? -1 : r.team, false));
      else if (canJoin && !mineCo) kids.push(btn('Dołącz do rodu', `Wspólne rządy: to samo wojsko, budowle i skarbiec co ${r.lord || r.pick}; skarbiec i dyplomację prowadzi starszy rodu (do ${max} władców)`, r.team, true));
      else kids.push(el('span'));
      return el('div', { className: 'krow' + (r.free && l.load ? ' free' : '') + (r.lord === me || r.co?.some(c => c.name === me) || r.pick === me ? ' mine' : '') }, ...kids);
    });
    const notes: Node[] = [];
    if (k.over) notes.push(el('p', { className: 'warn', textContent: `Sezon zakończony (${k.over}). Nowy sezon zaczniecie na nowej mapie: „Nowa gra zamiast zapisu” i karta „Korona w sesjach”.` }));
    if (k.newer) notes.push(el('p', { className: 'warn', textContent: `${k.newer.name} ma nowszy zapis tego sezonu (wieczór ${k.newer.evening || '?'}, ${dur(k.newer.time)} gry). Niech on założy pokój.` }));
    const odd = l.players.filter(p => p.ver && p.ver !== __VERSION__);
    if (odd.length) notes.push(el('p', { className: 'warn', textContent: `Inna wersja gry: ${odd.map(p => `${p.name} (${p.ver})`).join(', ')}; ty masz ${__VERSION__}. Odświeżcie stronę, żeby wszyscy mieli tę samą.` }));
    if (!l.load && k.houses === 8 && host && matchMedia('(pointer: coarse)').matches) notes.push(el('p', { className: 'warn', textContent: '8 rodów to sporo pracy dla telefonu gospodarza: świat liczy się u ciebie. Lepiej 6 rodów albo gospodarz na komputerze.' }));
    if (!l.load && k.houses === 4) notes.push(el('p', { className: 'sub', textContent: '4 rody: szybki sezon (45% ziem przy trzech rywalach bywa w zasięgu już w drugim wieczorze).' }));
    if (l.load && !member && !k.over) {
      // literówka w imieniu = nowa osoba: podpowiedź, jeśli imię jest bliskie nieobecnemu członkowi
      const norm = (x: string) => x.trim().toLowerCase();
      const near = k.rows.find(r => r.lord && !r.present && (norm(r.lord) === norm(me) || editDist(norm(r.lord), norm(me)) <= 1));
      if (near) notes.push(el('p', { className: 'warn', textContent: `Czy jesteś ${near.lord}? Imię to klucz do rodu: wyjdź z pokoju i dołącz jeszcze raz dokładnie jako „${near.lord}”, żeby wrócić do ${near.name}.` }));
      notes.push(el('p', { className: 'sub', textContent: 'Jesteś tu nowy: obejmij wolny ród („Obejmij”) albo rządź razem z kolegą („Dołącz do rodu”, gdy ktoś z jego rodu jest w pokoju). Bez wyboru dostaniesz najsłabszy wolny ród.' }));
    }
    if (!l.load) notes.push(el('p', { className: 'sub', textContent: 'Każdy dostaje własny ród, chyba że wybierze „Dołącz do rodu” kolegi (wspólne wojsko, budowle i skarbiec). Zapamiętajcie swoje imiona: na kolejnych wieczorach wracacie na ród po dokładnie tym samym imieniu.' }));
    $('lobbyKor').replaceChildren(el('div', { className: 'krows' }, ...rows), ...notes);
    $('lKsesInfo').textContent = l.load
      ? `Wieczór ${k.evening} · sezon ${dur(k.played)} z ${dur(k.length)} gry. Członkowie wracają na swoje rody po imieniu.`
      : `Mapa 512, ${k.houses} ${k.houses === 4 ? 'rody' : 'rodów'} (bez ludzi prowadzi je komputer). Sezon: do ${Math.round(k.length / 3600)} h gry (6–7 wieczorów), chyba że ktoś wcześniej zdobędzie koronę. Rada: gospodarz na Wi-Fi i najlepiej z komputera — świat liczy się w jego przeglądarce.`;
  }
  function renderLobby(l: LobbyState) {
    // pokój i nasze imię w nim: do automatycznego powrotu po zerwaniu łącza
    lastJoin = { via: viaNow, code: l.code, name: l.players[l.you]?.name ?? nameIn.value.trim(), faction, url: serverUrl };
    if (reconnect) return; // w trakcie powrotu do gry poczekalnia nie wyskakuje
    modal(menu, false); modal(lobbyBox, true);
    const isHost = l.you === l.host;
    if (pendingLoad && isHost && !l.load) { net.sendSave(pendingLoad); pendingLoad = null; }
    renderLobbyLoad(l, isHost);
    lobbyLoaded = !!l.load;
    lobbyKses = !!l.opts.kses;
    lobbyHumans = l.players.length;
    $('lobbyCode').textContent = l.code;
    $('lobbyInfo').textContent = l.kor
      ? `${l.load ? 'Kontynuacja · ' : ''}Korona w sesjach · ${l.kor.houses} ${l.kor.houses === 4 ? 'rody' : 'rodów'} · mapa 512×512 · wieczór ${l.kor.evening}${l.load ? ` · sezon ${dur(l.kor.played)} z ${dur(l.kor.length)}` : ''} · ziarno ${l.params.seed}`
      : `${l.load ? 'Kontynuacja · ' : ''}${MODE_NAMES[l.mode]} · mapa ${l.params.size}×${l.params.size} · ziarno ${l.params.seed}`;
    // przy kontynuacji tryb, ustawienia i frakcje pochodzą z zapisu
    $('lobbyHost').classList.toggle('hidden', !!l.load);
    $('lobbyPlayers').replaceChildren(...l.players.map((p, i) => {
      const dot = el('i'); dot.style.background = TEAM_COLORS[playerColor(i)];
      const house = l.kor?.rows.find(r => r.lord === p.name || r.pick === p.name || r.co?.some(c => c.name === p.name));
      if (house) dot.style.background = TEAM_COLORS[playerColor(house.team)];
      const name = el('span', { textContent: p.name + (i === l.host ? ' (gospodarz)' : '') + (i === l.you ? ' – Ty' : '') + (p.connected ? '' : ' · rozłączony') + (house ? ` · ${house.name}` : l.kor && l.load ? ' · wybierz ród' : '') });
      if (i === l.you && !l.load) {
        const s = el('select', { title: 'Twoja frakcja' });
        for (const f of FACTION_LIST) s.add(new Option(FACTIONS[f].name, f, false, f === p.faction));
        s.addEventListener('change', () => { faction = s.value as FactionId; savePrefs(); net.send({ t: 'faction', faction }); });
        return el('li', {}, dot, name, s);
      }
      // Korona w sesjach: kto wraca na swój ród, a kto jest nowy w sezonie (frakcja i tak pochodzi z rodu)
      const back = !!l.kor?.rows.some(r => r.lord === p.name || r.co?.some(c => c.name === p.name && !c.pick));
      return el('li', {}, dot, name, el('small', { textContent: l.load ? (l.kor ? (back ? 'wraca na ród' : 'nowy w sezonie') : 'z zapisu') : FACTIONS[p.faction].name, style: 'color:var(--muted)' }));
    }));
    const host = l.you === l.host;
    const setup = (patch: Partial<{ mode: Mode; opts: MatchOptions; params: MapParams }>) => net.send({ t: 'setup', mode: patch.mode ?? l.mode, opts: patch.opts ?? l.opts, ...(patch.params ? { params: patch.params } : {}) });
    // 0.64: trzecia karta „Korona w sesjach” (pseudo-tryb: Podbój z opts.kses na mapie 512)
    const kses = !!l.opts.kses;
    const noKses = (o: MatchOptions): MatchOptions => { const { kses: _k, ...rest } = o; return rest; };
    cardButtons<Mode | 'kses'>($('lobbyModes'), [...MENU_MODES.map(m => ({ id: m as Mode | 'kses', title: MODE_NAMES[m], text: MODE_INFO[m] })), { id: 'kses', title: 'Korona w sesjach', text: 'Świat na wiele wieczorów: rody, ziemie, korona za 45% ziem. Zapis u każdego, gospodarzem może być każdy.' }],
      kses ? 'kses' : l.mode, m => m === 'kses'
        // nowy sezon na losowym ziarnie: zapis to „kor-<ziarno>”, a domyślne ziarno menu (gniezno-966) jest u wszystkich
        // takie samo — dwa sezony (np. z różnymi znajomymi) nadpisywałyby sobie zapis i myliły ostrzeżenie o nowszym zapisie
        ? setup({ mode: 'podboj', opts: { ...l.opts, kses: { houses: l.opts.kses?.houses ?? 6 }, war: true }, params: { ...l.params, seed: kses ? l.params.seed : randomSeed(), size: 512, type: 'kontynent' } })
        : setup({ mode: m, opts: noKses(l.opts) }), !host);
    renderLobbyKor(l, host);
    const lf = $<HTMLInputElement>('lFog'), lr = $<HTMLInputElement>('lRegicide'), lw = $<HTMLInputElement>('lWaves'), lb = $<HTMLInputElement>('lBeasts');
    lf.checked = l.opts.fog; lr.checked = l.opts.regicide; lw.value = String(l.opts.waves); lb.checked = l.opts.beasts !== false;
    lf.disabled = lr.disabled = lw.disabled = lb.disabled = !host;
    lb.onchange = () => setup({ opts: { ...l.opts, beasts: lb.checked } });
    const ln = $<HTMLInputElement>('lNations');
    ln.checked = l.opts.nations !== false; ln.disabled = !host;
    ln.onchange = () => setup({ opts: { ...l.opts, nations: ln.checked } });
    const lp = $<HTMLSelectElement>('lPace');
    lp.value = l.opts.pace ?? 'spokojne'; lp.disabled = !host;
    lp.onchange = () => setup({ opts: { ...l.opts, pace: lp.value as Pace } });
    const le = $<HTMLInputElement>('lEvents');
    le.checked = l.opts.events !== false; le.disabled = !host;
    le.onchange = () => setup({ opts: { ...l.opts, events: le.checked } });
    const lnw = $<HTMLInputElement>('lNawia');
    lnw.checked = l.opts.nawia !== false; lnw.disabled = !host;
    lnw.onchange = () => setup({ opts: { ...l.opts, nawia: lnw.checked } });
    $('lNawiaL').classList.toggle('hidden', l.mode !== 'podboj');
    const lwar = $<HTMLInputElement>('lWar');
    lwar.checked = !!l.opts.war; lwar.disabled = !host;
    lwar.onchange = () => setup({ opts: { ...l.opts, war: lwar.checked }, ...(lwar.checked && l.params.size < REALM_FROM ? { params: { ...l.params, size: REALM_FROM } } : {}) });
    $('lWarL').classList.toggle('hidden', l.mode !== 'podboj');
    const lse = $<HTMLInputElement>('lSeasons');
    lse.checked = l.opts.seasons !== false; lse.disabled = !host;
    lse.onchange = () => setup({ opts: { ...l.opts, seasons: lse.checked } });
    const lbots = $<HTMLSelectElement>('lBots'), ldiff = $<HTMLSelectElement>('lDiff');
    if (!ldiff.options.length) for (const d of DIFFICULTY_LIST) ldiff.add(new Option(DIFFICULTY_NAMES[d], d));
    lbots.value = String(l.opts.bots ?? 0); ldiff.value = l.opts.difficulty ?? 'sredni';
    lbots.disabled = ldiff.disabled = !host;
    lbots.onchange = () => setup({ opts: { ...l.opts, bots: Number(lbots.value) } });
    ldiff.onchange = () => setup({ opts: { ...l.opts, difficulty: ldiff.value as Difficulty } });
    $('lBotsL').classList.toggle('hidden', l.mode === 'najazd');
    $('lDiffL').classList.toggle('hidden', l.mode === 'najazd' || !l.opts.bots);
    lf.onchange = () => setup({ opts: { ...l.opts, fog: lf.checked } });
    lr.onchange = () => setup({ opts: { ...l.opts, regicide: lr.checked } });
    lw.onchange = () => setup({ opts: { ...l.opts, waves: Number(lw.value) || 12 } });
    $('lRegicideL').classList.toggle('hidden', l.mode === 'najazd');
    $('lWavesL').classList.toggle('hidden', l.mode !== 'najazd');
    const min = l.load || l.mode === 'najazd' || l.opts.bots ? 1 : 2;
    const startBtn = $<HTMLButtonElement>('lobbyStart');
    startBtn.hidden = !host;
    startBtn.disabled = l.players.length < min;
    const p2p = viaNow === 'p2p';
    $('lobbyInviteBox').classList.toggle('hidden', !p2p);
    $<HTMLInputElement>('lobbyLink').value = inviteLink(l.code);
    // 0.65: do Korony w sesjach można wejść w trakcie wieczoru
    $('lobbyInviteSub').textContent = l.opts.kses
      ? 'Link działa też w trakcie wieczoru: spóźniony obejmie ród komputera albo dołączy do rodu kolegi.'
      : 'Wyślij link koledze, zanim zaczniesz: po starcie nikt już nie dołączy.';
    // sam w pokoju przez przeglądarkę: start dopiero po potwierdzeniu, bo potem nikt już nie dołączy
    const humans = l.players.length;
    startBtn.textContent = l.load ? 'Wznów grę' : p2p && humans < 2 && startConfirm ? 'Zacznij bez kolegi' : 'Rozpocznij grę';
    if (humans >= 2) startConfirm = false;
    $('lobbyHint').textContent = l.kor && l.load
      ? (host ? 'Możesz wznowić wieczór teraz albo poczekać na resztę. Nieobecnymi rodami kieruje namiestnik; spóźnieni dołączą tym samym kodem i imieniem.' : 'Czekam, aż gospodarz wznowi wieczór.')
      : l.load
      ? (host ? 'Możesz wznowić grę teraz albo poczekać na kolegę. Jeśli wznowisz bez niego, jego osadą zarządza namiestnik, a kolega dołączy później tym samym kodem i imieniem.' : 'Czekam, aż gospodarz wznowi grę.')
      : host
      ? (l.players.length < min ? (p2p ? 'Czekam na drugiego gracza. Wyślij mu link z zaproszeniem albo kod pokoju. Mecz liczy się w Twojej przeglądarce: nie zamykaj tej karty i nie wygaszaj ekranu.' : 'Czekam na drugiego gracza. Podaj znajomym kod pokoju i adres tej strony.') : 'Możesz zaczynać.')
      : 'Czekam, aż gospodarz rozpocznie grę.';
  }

  const net = new NetClient({
    lobby: renderLobby,
    start(st) {
      const back = !!reconnect;
      stopReconnect();
      // po powrocie połączenia historia czatu tej partii zostaje
      const keepChat = back ? chat.slice() : [], keepUnread = back ? chatUnread : 0;
      startSession(new NetSession(st, c => { if (!st.watch) net.command(c); }));
      if (back) { chat.push(...keepChat); chatUnread = keepUnread; renderUnread(); }
      lastSnapAt = performance.now();
      if (back) game.note('Połączono ponownie: wracasz do swojej osady', 'info');
      if (koronaWelcome) { game.note(koronaWelcome, 'info'); koronaWelcome = ''; }
    },
    snapshot(s) { if (game instanceof NetSession) { game.apply(s); lastSnapAt = performance.now(); } },
    pong(ts) { const rtt = performance.now() - ts; netRtt = netRtt < 0 ? rtt : netRtt * 0.7 + rtt * 0.3; },
    presence(players) { netPresence = players; },
    kwelcome(m) {
      if (m.ses) {
        // Korona w sesjach: bez konta serwera; powitanie i list od namiestnika
        koronaWelcome = m.text;
        // spóźniony gracz właśnie objął ród albo dołączył: okno wyboru rodu znika, a list „Witaj w rodzie” jest na wierzchu
        if (m.title) modal($('koronaBox'), false);
        if (m.report?.length) showReport(m.title ?? 'List od namiestnika', m.report);
        return;
      }
      const url = lastJoin?.url ?? koronaWs();
      const old = loadAccount(url);
      const acc: KoronaAccount = { name: m.name, key: m.key ?? (old && old.name.toLowerCase() === m.name.toLowerCase() ? old.key : $<HTMLInputElement>('kkey').value.trim()), season: koronaInfo?.season, house: m.house };
      saveAccount(url, acc);
      koronaWelcome = m.text;
      if (m.report?.length) showReport('List od namiestnika', m.report);
      if (lastJoin) lastJoin.name = m.name;
    },
    kme(me) { koronaMe = me; koronaUi(); },
    kinfo(info) {
      if (info.ses) {
        const was = koronaInfo?.ses?.over, first = !koronaInfo?.ses;
        koronaInfo = info;
        // 0.65: spóźniony gracz trafia do trwającego wieczoru jako widz: od razu okno Korony z wyborem rodu
        if (first && game instanceof NetSession && game.watch && game.opts.kses && !info.ses.over) modal($('koronaBox'), true);
        if (info.ses.over && !was && game instanceof NetSession) showReport('Koniec sezonu Korony', [`${info.ses.over.winner}: ${info.ses.over.why}.`, ...info.houses.slice().sort((a, b) => b.lands - a.lands).map((h, i) => `${i + 1}. ${h.name}: ${landsPl(h.lands)}${h.elder ? ` · ${h.elder}` : ' · komputer'}`), ...info.seasonTop.slice(0, 5).map(r => `Chwała: ${r.name} ${r.glory}`)]);
        koronaUi();
        return;
      }
      koronaInfo = info;
      const acc = loadAccount(lastJoin?.url ?? koronaWs());
      if (acc && acc.season === undefined && info.state === 'trwa') saveAccount(lastJoin?.url ?? koronaWs(), { ...acc, season: info.season });
      koronaUi();
    },
    replay(r) { downloadJson(r, `powtorka-${r.base && 'params' in r.base ? r.base.params.seed : 'gra'}-${Math.floor(r.time / 60)}min.korona`); },
    chat(m) { onChat(m); },
    saved(d, auto) {
      if (d.korona) { korSaved(d, auto); return; }
      const title = netSaveTitle(d);
      // autozapis w jednym miejscu, ręczne w trzech (nadpisujemy najstarszy)
      void (async () => {
        let slot = 'net-auto';
        if (!auto) {
          const have = await listSaves().catch(() => []);
          const slots = ['net-1', 'net-2', 'net-3'];
          slot = slots.find(sl => !have.some(m => m.slot === sl)) ?? slots.map(sl => have.find(m => m.slot === sl)!).sort((x, y) => x.when - y.when)[0].slot;
        }
        await writeSave(slot, title, d);
        void refreshSaves();
      })().catch(e => console.warn('Zapis sieciowy', e));
      if (!auto) flashTip('Gra sieciowa zapisana w tej przeglądarce (Menu: lista zapisów; „Kontynuuj grę sieciową”).');
      if (exportNext) { exportNext = false; downloadSave(d); }
    },
    paused(on, by) {
      netPaused = on;
      const note = $('pauseNote');
      note.textContent = `Pauza: wstrzymał${by ? ` ${by}` : 'a gra'}. Kliknij „Wznów” na górnym pasku.`;
      note.classList.toggle('hidden', !on);
      $('pauseBtn').textContent = on ? 'Wznów' : 'Pauza';
    },
    error(text) {
      // Korona: inne urządzenie przejęło konto albo sezon się skończył — bez ponownego łączenia
      // (inaczej dwa urządzenia wyrzucałyby się nawzajem w kółko)
      if (lastJoin?.korona && /innego urządzenia|Koniec sezonu|przerwa między sezonami/.test(text)) {
        stopReconnect(); lastJoin = null; net.close();
        if (game?.online) game.note(text, 'alert');
        genStat.textContent = text; koronaTab = true; renderMenu(); modal(menu, true); void fetchKorona();
        return;
      }
      if (reconnect) { reconnectNote(text); return; }
      genStat.textContent = text;
      if (isOpen(lobbyBox)) $('lobbyHint').textContent = text;
      else { renderMenu(); modal(menu, true); }
    },
    closed() {
      genStat.textContent = viaNow === 'p2p' ? 'Połączenie z gospodarzem zostało przerwane.' : 'Połączenie z serwerem zostało przerwane.';
      modal(lobbyBox, false);
      // w trakcie gry: wracamy sami (ten sam pokój i imię)
      if (game?.online && !game.outcome && lastJoin) startReconnect();
      else if (game?.online && !reconnect) game.note('Rozłączono. Wejdź do tego samego pokoju pod tym samym imieniem, by wrócić do gry.', 'alert');
    },
  });

  // ---------- łącze: opóźnienie, obecność kolegi, samodzielny powrót po zerwaniu ----------
  let lastJoin: { via: 'p2p' | 'server'; code: string; name: string; faction: FactionId; url: string; korona?: boolean } | null = null;
  let lastSnapAt = 0, netRtt = -1;
  let netPresence: { name: string; on: boolean; ago: number }[] = [];
  let reconnect: { tries: number; timer: number } | null = null;
  const RECONNECT_DELAYS = [1, 2, 3, 5, 8, 10];
  const RECONNECT_MAX = 20;
  function reconnectNote(text: string) {
    const n = $('netNote');
    n.textContent = text;
    n.classList.remove('hidden');
  }
  function stopReconnect() {
    if (reconnect) clearTimeout(reconnect.timer);
    reconnect = null;
    $('netNote').classList.add('hidden');
  }
  function startReconnect() {
    if (reconnect || !lastJoin) return;
    reconnect = { tries: 0, timer: 0 };
    attemptReconnect();
  }
  function attemptReconnect() {
    if (!reconnect || !lastJoin) return;
    const j = lastJoin, k = ++reconnect.tries;
    if (k > RECONNECT_MAX) {
      stopReconnect();
      game?.note(game instanceof NetSession && game.opts.kses
        ? 'Nie udało się wrócić do gry (gospodarz zamknął kartę?). Korona zapisuje się u ciebie co 2 minuty: Menu → Przez sieć → „Kontynuuj Koronę” — gospodarzem możesz być ty.'
        : 'Nie udało się wrócić do gry. Gra sieciowa zapisuje się u ciebie co 2 minuty: Menu → Kontynuuj grę sieciową.', 'alert');
      return;
    }
    reconnectNote(`Połączenie przerwane. Łączę ponownie… (próba ${k} z ${RECONNECT_MAX}; stuknij, by przestać)`);
    net.close();
    if (j.via === 'p2p') net.connectWith(joinLink(j.code));
    else net.connect(j.url);
    if (j.korona) net.send({ t: 'kenter', name: j.name, key: loadAccount(j.url)?.key });
    else net.send({ t: 'join', name: j.name, code: j.code, faction: j.faction });
    reconnect.timer = window.setTimeout(attemptReconnect, RECONNECT_DELAYS[Math.min(k - 1, RECONNECT_DELAYS.length - 1)] * 1000 + 4000);
  }
  $('netNote').addEventListener('click', () => { stopReconnect(); game?.note('Przerwano łączenie. Wrócisz, wchodząc do tego samego pokoju pod tym samym imieniem.', 'warn'); });
  // sygnał życia co 2 s i strażnik: gdy migawki ustały na dłużej (a gra nie stoi), łączymy się od nowa
  setInterval(() => {
    if (net.connected && (game?.online || isOpen(lobbyBox))) net.send({ t: 'ping', ts: performance.now() });
    if (game?.online && !game.outcome && !netPaused && !reconnect && lastJoin && lastSnapAt && performance.now() - lastSnapAt > 9000 && !document.hidden) startReconnect();
  }, 2000);
  /** Stan łącza na górnym pasku: kolor, opóźnienie i kolega. */
  function netStatus(): { cls: string; text: string; tip: string } | null {
    if (!game?.online) return null;
    const gap = performance.now() - lastSnapAt;
    const others = netPresence.filter(p => p.name !== lastJoin?.name);
    const away = others.filter(p => !p.on);
    const cls = reconnect || gap > 4000 ? 'bad' : netRtt > 350 || gap > 1500 ? 'slow' : 'ok';
    const text = reconnect ? 'łączę…' : gap > 4000 ? 'przerwa' : netRtt >= 0 ? `${Math.round(netRtt)} ms` : 'sieć';
    const tip = [`Opóźnienie łącza: ${netRtt >= 0 ? Math.round(netRtt) + ' ms' : 'mierzę…'}`, ...others.map(p => `${p.name}: ${p.on ? (p.ago > 5 ? `cisza od ${p.ago} s` : 'w grze') : 'rozłączony (osadą zarządza namiestnik)'}`)].join('\n');
    return { cls: away.length ? 'slow' : cls, text: away.length ? `${text} · ${away.map(p => p.name).join(', ')} poza grą` : text, tip };
  }

  function online(msg: Parameters<NetClient['send']>[0]) {
    if (viaSel.value === 'p2p') {
      try { localStorage.setItem('rts-iso-net', JSON.stringify({ ...netPrefs, name: nameIn.value.trim() })); } catch { /* bez zapisu */ }
      if (msg.t === 'join' && !/^[A-Z]{4}$/.test(msg.code)) { genStat.textContent = 'Wpisz czteroliterowy kod pokoju od gospodarza.'; codeIn.focus(); return; }
      viaNow = 'p2p'; serverUrl = '';
      net.connectWith(msg.t === 'create' ? hostLink(() => { genStat.textContent = 'Pokój gotowy.'; }) : joinLink(msg.t === 'join' ? msg.code : ''));
      genStat.textContent = msg.t === 'create' ? 'Rezerwuję kod pokoju u pośrednika…' : 'Łączę z gospodarzem…';
      lobbyChat.replaceChildren();
      net.send(msg);
      return;
    }
    viaNow = 'server';
    const url = serverIn.value.trim();
    if (!url) { genStat.textContent = 'Wpisz adres serwera gry (wss://…/ws). Stronę na GitHub Pages da się podłączyć do serwera na VPS.'; serverIn.focus(); return; }
    if (location.protocol === 'https:' && url.startsWith('ws://') && !/^ws:\/\/(localhost|127\.)/.test(url)) {
      genStat.textContent = 'Strona otwarta przez https może łączyć się tylko z serwerem wss:// (z certyfikatem, np. przez Caddy).';
      return;
    }
    try { localStorage.setItem('rts-iso-net', JSON.stringify({ name: nameIn.value.trim(), server: url })); } catch { /* bez zapisu */ }
    if (!net.connected || url !== serverUrl || viaNow !== 'server') { serverUrl = url; net.connect(url); }
    genStat.textContent = 'Łączę z serwerem…';
    lobbyChat.replaceChildren();
    net.send(msg);
  }
  // ---------- Korona: trwały świat na serwerze ----------
  let koronaInfo: KoronaInfo | null = null, koronaWelcome = '', koronaPick = -1, koronaMe: KoronaMe | null = null;
  /** Serwer Korony: ten, z którego otwarto grę, albo wpisany w „Przez sieć” (strona na GitHub Pages). */
  const koronaWs = () => serverIn.value.trim() || defaultServerUrl();
  const inKoronaNow = () => !!(game instanceof NetSession && game.opts.korona && !game.outcome);
  /** Korona w sesjach: wieczór kończy tylko gospodarz (inni nie widzą przycisku). */
  function eveningMine() { return !(game instanceof NetSession && game.opts.kses) || (!!koronaInfo?.ses && koronaInfo.ses.host === lastJoin?.name); }
  async function fetchKorona() {
    const api = koronaApi(koronaWs());
    if (!api) return;
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
      const r = await fetch(api, { signal: ctl.signal, cache: 'no-store' });
      clearTimeout(t);
      const info = await r.json() as KoronaInfo;
      if (!info.on) return;
      koronaInfo = info;
      $('tabKorona').classList.remove('hidden');
      if (koronaTab && isOpen(menu)) renderKoronaPane();
      koronaUi();
    } catch { /* serwer bez Korony albo niedostępny: zakładki nie pokazujemy */ }
  }
  let kfirstSet = false;
  function renderKoronaPane() {
    const acc = loadAccount(koronaWs());
    const nm = $<HTMLInputElement>('kname');
    if (!nm.value) nm.value = acc?.name ?? nameIn.value.trim();
    const mine = acc && koronaInfo && acc.season === koronaInfo.season && acc.name.toLowerCase() === nm.value.trim().toLowerCase() ? acc.house ?? -1 : -1;
    if (!kfirstSet) { kfirstSet = true; ($('kfirst') as HTMLDetailsElement).open = !acc; }
    renderKorona($('koronaInfo'), koronaInfo, { mine, pick: koronaPick, me: acc?.name, colors: TEAM_COLORS, onPick: t => { koronaPick = koronaPick === t ? -1 : t; renderKoronaPane(); } });
    const btn = $<HTMLButtonElement>('kenter');
    btn.disabled = inKoronaNow() || koronaInfo?.state === 'przerwa';
    btn.textContent = inKoronaNow() ? 'Jesteś w świecie' : koronaInfo?.state === 'przerwa' ? 'Przerwa' : mine >= 0 ? 'Wróć do świata' : koronaPick >= 0 ? `Wejdź: ${koronaInfo?.houses[koronaPick]?.name ?? ''}` : 'Wejdź do świata';
    const key = $<HTMLInputElement>('kkey');
    if (document.activeElement !== key) key.value = acc?.key ?? '';
  }
  function koronaUi() {
    if (koronaInfo) $('koronaBtn').textContent = koronaChip(koronaInfo);
    if (koronaInfo?.ses) $('eveningBtn').classList.toggle('hidden', !game?.dev.wr || !eveningMine());
    if (isOpen($('koronaBox'))) {
      const acc = loadAccount(lastJoin?.url ?? koronaWs());
      const late = koronaInfo?.ses && game instanceof NetSession && game.watch && game.opts.kses;
      renderKorona($('koronaBoxInfo'), koronaInfo, { mine: game instanceof NetSession && !game.watch ? game.me : -1, pick: -1, me: late ? lastJoin?.name : acc?.name, colors: TEAM_COLORS, onPick: null,
        onEvening: koronaInfo?.ses && game?.dev.wr && eveningMine() && !late ? () => { modal($('koronaBox'), false); $('eveningBtn').click(); } : undefined,
        // 0.65: spóźniony gracz (widz) obejmuje ród komputera albo dołącza do rodu kolegi w trakcie wieczoru
        onLate: late ? (t, join) => net.send({ t: 'kpick', house: t, join }) : undefined });
      renderMe($('koronaMe'), inKoronaNow() ? koronaMe : null, {
        invite: () => net.send({ t: 'khouse', newInvite: true }),
        kick: name => { if (confirm(`Wyrzucić ${name} z rodu? Stary kod zaproszenia przestanie działać.`)) net.send({ t: 'khouse', kick: name }); },
        copy: code => void navigator.clipboard?.writeText(code).then(() => flashTip('Kod zaproszenia skopiowany'), () => {}),
      });
    }
    if (koronaTab && isOpen(menu)) renderKoronaPane();
  }
  $('koronaBtn').addEventListener('click', () => { modal($('koronaBox'), true); koronaUi(); });
  $('koronaClose').addEventListener('click', () => modal($('koronaBox'), false));
  $('kname').addEventListener('input', () => renderKoronaPane());
  $('kkeyCopy').addEventListener('click', () => { const v = $<HTMLInputElement>('kkey').value; if (v) void navigator.clipboard?.writeText(v).then(() => flashTip('Klucz konta skopiowany. Wklej go w Koronie na drugim urządzeniu (to samo imię).'), () => {}); });
  $('kenter').addEventListener('click', () => {
    const url = koronaWs();
    const name = $<HTMLInputElement>('kname').value.replace(/\s+/g, ' ').trim();
    if (name.length < 2) { genStat.textContent = 'Wpisz imię w Koronie (2–20 znaków).'; return; }
    if (location.protocol === 'https:' && url.startsWith('ws://') && !/^ws:\/\/(localhost|127\.)/.test(url)) { genStat.textContent = 'Strona otwarta przez https łączy się tylko z serwerem wss://.'; return; }
    const acc = loadAccount(url), typed = $<HTMLInputElement>('kkey').value.trim();
    const key = acc && acc.name.toLowerCase() === name.toLowerCase() ? acc.key : typed || undefined;
    // klucz wklejony z innego urządzenia: zapamiętujemy go od razu
    if (typed && (!acc || acc.key !== typed)) saveAccount(url, { name, key: typed });
    const member = acc && koronaInfo && acc.season === koronaInfo.season && acc.name.toLowerCase() === name.toLowerCase();
    viaNow = 'server';
    if (!net.connected || url !== serverUrl) { serverUrl = url; net.connect(url); }
    lastJoin = { via: 'server', code: 'KORONA', name, faction, url, korona: true };
    genStat.textContent = 'Wchodzę do świata Korony…';
    const invite = $<HTMLInputElement>('kinvite').value.trim().toUpperCase() || undefined;
    net.send({ t: 'kenter', name, key, house: !member && koronaPick >= 0 ? koronaPick : undefined, invite: member ? undefined : invite });
  });
  setInterval(() => { if (isOpen(menu) && koronaTab && !inKoronaNow()) void fetchKorona(); }, 15000);
  void fetchKorona();

  $('create').addEventListener('click', () => { savePrefs(); const { kses: _k, ...o } = opts as MatchOptions; online({ t: 'create', name: nameIn.value.trim() || 'Gracz', mode: netMode, params: params(), opts: o, faction, ver: __VERSION__ }); });
  // 0.64: najnowszy zapis Korony w sesjach jedzie z dołączeniem (gospodarz zobaczy, że ktoś ma nowszy)
  let korHave: { seed: string; time: number; evening?: number } | undefined;
  const refreshHave = () => void newestKor().then(m => { korHave = m ? { seed: korSeed(m.slot), time: m.time, evening: Number(m.title.match(/wieczór (\d+)/)?.[1]) || undefined } : undefined; });
  refreshHave();
  const join = () => { refreshHave(); online({ t: 'join', name: nameIn.value.trim() || 'Gracz', code: codeIn.value.trim().toUpperCase(), faction, ver: __VERSION__, have: korHave }); };
  $('join').addEventListener('click', join);
  codeIn.addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
  $('lobbyStart').addEventListener('click', () => {
    if (viaNow === 'p2p' && lobbyHumans < 2 && !startConfirm && !lobbyLoaded) {
      startConfirm = true;
      $('lobbyStart').textContent = 'Zacznij bez kolegi';
      $('lobbyHint').textContent = lobbyKses
        ? 'Nikt jeszcze nie dołączył. Kolega może wejść tym samym linkiem także w trakcie wieczoru i objąć ród komputera. Kliknij jeszcze raz, by zacząć.'
        : 'Nikt jeszcze nie dołączył. Po starcie kolega już nie wejdzie do tej gry. Wyślij mu link („Zaproś kolegę”) i poczekaj, aż pojawi się na liście, albo kliknij jeszcze raz, by grać z komputerem.';
      return;
    }
    startConfirm = false;
    net.send({ t: 'start' });
  });
  $('lobbyLeave').addEventListener('click', () => { net.send({ t: 'leave' }); net.close(); modal(lobbyBox, false); renderMenu(); modal(menu, true); genStat.textContent = ''; });
  $('lobbyChatForm').addEventListener('submit', e => {
    e.preventDefault();
    const inp = $<HTMLInputElement>('lobbyChatIn');
    if (!inp.value.trim()) return;
    // bez połączenia wiadomość nie znika: wpis w poczekalni, tekst zostaje w polu
    if (!net.connected) { lobbyChat.append(el('div', { className: 'fail', textContent: `(nie wysłano — brak połączenia) ${inp.value}` })); lobbyChat.scrollTop = lobbyChat.scrollHeight; return; }
    net.send({ t: 'chat', text: inp.value, allies: false });
    inp.value = '';
  });
  // gra otwarta z serwera meczowego albo z linku z zaproszeniem: od razu karta gry sieciowej
  if (!staticHost() || linkServer || invite) netTab = true;
  if (invite) genStat.textContent = `Zaproszenie do pokoju ${codeIn.value}: wpisz swoje imię i kliknij „Dołącz”.`;
  $('lobbyInvite').addEventListener('click', async () => {
    const link = inviteLink($('lobbyCode').textContent ?? '');
    try {
      if (navigator.share) await navigator.share({ title: 'Korona: zaproszenie do gry', text: `Zagraj ze mną w Koronę! Kod pokoju: ${$('lobbyCode').textContent}`, url: link });
      else { await navigator.clipboard.writeText(link); $('lobbyInvite').textContent = 'Skopiowano!'; setTimeout(() => { $('lobbyInvite').textContent = 'Zaproś kolegę'; }, 1500); }
    } catch (err) {
      // anulowane udostępnianie to nie błąd; gdy nic nie działa, link jest w polu obok do skopiowania
      if ((err as Error)?.name !== 'AbortError') { const f = $<HTMLInputElement>('lobbyLink'); f.focus(); f.select(); }
    }
  });
  $<HTMLInputElement>('lobbyLink').addEventListener('focus', e => (e.target as HTMLInputElement).select());

  // ---------- czat w grze ----------
  // 0.69: historia partii (ok. 50 ostatnich), licznik nowych wiadomości, gotowe zwroty, pole nad klawiaturą telefonu
  const chatBox = $('chatbox'), chatIn = $<HTMLInputElement>('chatIn'), chatAllies = $('chatAllies'), chatLog = $('chatlog'), chatHist = $('chatHist');
  const CHAT_KEEP = 50, CHAT_BUBBLE_MS = 30000;
  const QUICK_PHRASES = ['Atakuję!', 'Pomocy!', 'Wycofaj się', 'Uwaga, wróg!', 'Gotowe', 'Dzięki'];
  let chatToAllies = false, chatUnread = 0;
  function pushChat(line: ChatLine) {
    chat.push(line); if (chat.length > CHAT_KEEP) chat.splice(0, chat.length - CHAT_KEEP);
    if (isOpen(chatBox)) renderChatHist();
  }
  function renderUnread() {
    const n = chatUnread ? String(Math.min(chatUnread, 99)) : '';
    $('chatBtnN').textContent = n; $('chatFabN').textContent = n;
    const label = chatUnread ? `Czat: ${chatUnread} ${chatUnread === 1 ? 'nowa wiadomość' : chatUnread % 10 >= 2 && chatUnread % 10 <= 4 && (chatUnread % 100 < 12 || chatUnread % 100 > 14) ? 'nowe wiadomości' : 'nowych wiadomości'}` : 'Czat';
    $('chatFab').setAttribute('aria-label', label); $('chatFab').title = label;
  }
  /** Kolor imienia w czacie: ciemne barwy rodów (np. niebieski #2f63c0) rozjaśnione, by były czytelne na ciemnym tle. */
  const readable = (hex: string) => {
    const n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum >= 0.5) return hex;
    const k = Math.min(0.55, (0.5 - lum) * 1.6), m = (v: number) => Math.round(v + (255 - v) * k);
    return `rgb(${m(r)},${m(g)},${m(b)})`;
  };
  const chatColor = (c: ChatLine) => c.team >= 0 ? readable(TEAM_COLORS[playerColor(c.team)]) : '#e8c86a';
  function chatLine(c: ChatLine, withTime: boolean) {
    const d = el('div', { className: c.local ?? (c.team < 0 ? 'sys' : c.allies ? 'ally' : '') });
    if (withTime) d.append(el('time', { textContent: mmss(Math.max(0, Math.floor(c.gt))) }));
    if (c.local) d.append(`(nie wysłano — brak połączenia) ${c.allies ? '[sojusz] ' : ''}${c.text}`);
    else d.append(el('b', { textContent: `${c.allies ? '[sojusz] ' : ''}${c.from}: `, style: `color:${chatColor(c)}` }), c.text);
    return d;
  }
  function renderChatHist() {
    chatHist.replaceChildren(...(chat.length ? chat.map(c => chatLine(c, true)) : [el('div', { className: 'empty', textContent: 'Jeszcze nikt nic nie napisał w tej partii.' })]));
    chatHist.scrollTop = chatHist.scrollHeight;
  }
  /** Pole czatu zawsze nad ekranową klawiaturą telefonu (visualViewport); bez niego zostaje zwykłe położenie z CSS. */
  function placeChat() {
    const vv = window.visualViewport;
    if (!vv || !isOpen(chatBox)) { chatBox.style.bottom = ''; chatBox.style.removeProperty('--vvh'); return; }
    const kb = Math.round(window.innerHeight - vv.height - vv.offsetTop);
    chatBox.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
    chatBox.style.bottom = kb > 60 ? `${kb + 6}px` : '';
    if (kb > 60) chatHist.scrollTop = chatHist.scrollHeight;
  }
  window.visualViewport?.addEventListener('resize', placeChat);
  window.visualViewport?.addEventListener('scroll', placeChat);
  const openChat = (focus = true) => {
    if (!game?.online) return;
    modal(chatBox, true); chatUnread = 0; renderUnread(); renderChatHist(); placeChat();
    if (focus) chatIn.focus();
  };
  const closeChat = () => { modal(chatBox, false); chatIn.blur(); placeChat(); };
  $('chatBtn').addEventListener('click', () => (isOpen(chatBox) ? closeChat() : openChat()));
  // ikona na telefonie: historia bez wysuwania klawiatury (pole stuknie się samo, gdy ktoś chce pisać)
  $('chatFab').addEventListener('click', () => (isOpen(chatBox) ? closeChat() : openChat(false)));
  $('chatClose').addEventListener('click', () => closeChat());
  chatAllies.addEventListener('click', () => { chatToAllies = !chatToAllies; chatAllies.textContent = chatToAllies ? 'Do sojuszników' : 'Do wszystkich'; });
  /** Czy wiadomość ma szansę dojść: łącze otwarte, nie trwa ponowne łączenie, migawki płyną (poza pauzą i końcem gry). */
  const chatLinkOk = () => net.connected && !reconnect && !(lastSnapAt && !netPaused && !game?.outcome && performance.now() - lastSnapAt > 6000);
  /** Wysyła tekst; bez połączenia wpis „nie wysłano” w historii i false (tekst zostaje w polu). */
  function sendChat(text: string): boolean {
    text = text.trim().slice(0, 200);
    if (!text) return true;
    if (!chatLinkOk()) {
      pushChat({ from: lastJoin?.name ?? '', text, team: game?.online ? game.me : 0, allies: chatToAllies, t: performance.now(), gt: game?.online ? game.time : 0, local: 'fail' });
      if (!isOpen(chatBox)) openChat();
      return false;
    }
    net.send({ t: 'chat', text, allies: chatToAllies });
    return true;
  }
  QUICK_PHRASES.forEach((q, i) => {
    const b = el('button', { type: 'button', textContent: q, title: `${q} — wysyła od razu (Alt+${i + 1})` });
    b.addEventListener('click', () => { if (sendChat(q)) closeChat(); });
    $('chatQuick').append(b);
  });
  chatBox.addEventListener('submit', e => {
    e.preventDefault();
    if (!sendChat(chatIn.value)) { chatIn.focus(); return; }
    chatIn.value = '';
    closeChat();
  });
  chatIn.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); closeChat(); }
    // gotowe zwroty z klawiatury: Alt+1…6
    else if (e.altKey && !e.ctrlKey && /^Digit[1-6]$/.test(e.code)) { e.preventDefault(); const q = QUICK_PHRASES[+e.code.slice(5) - 1]; if (sendChat(q)) closeChat(); }
    e.stopPropagation();
  });
  function onChat(m: { from: string; text: string; team: number; allies: boolean }) {
    pushChat({ from: m.from, text: m.text, team: m.team, allies: m.allies, t: performance.now(), gt: game?.online ? game.time : 0 });
    // licznik nowych: tylko w trakcie gry, przy zamkniętym czacie i nie dla własnych wiadomości
    if (game?.online && lobbyBox.classList.contains('hidden') && chatBox.classList.contains('hidden') && m.from !== lastJoin?.name) { chatUnread++; renderUnread(); }
    if (!lobbyBox.classList.contains('hidden')) {
      lobbyChat.append(el('div', {}, el('b', { textContent: `${m.from}: `, style: `color:${readable(TEAM_COLORS[playerColor(m.team)])}` }), m.text));
      lobbyChat.scrollTop = lobbyChat.scrollHeight;
    }
    renderChat();
    audio.play('select', 0.5);
  }
  function renderChat() {
    const now = performance.now();
    const lines = chat.filter(c => !c.local && now - c.t < CHAT_BUBBLE_MS).slice(-6);
    chatLog.replaceChildren(...lines.map(c => chatLine(c, false)));
  }

  /** Szyk dla marszu oddziału (null: bez szyku, jak dotąd). */
  let formation: Formation | null = null;
  /** Krótka podpowiedź na pasku komunikatów (tylko u mnie). */
  const flashTip = (text: string) => { game.note(text, 'warn'); };
  const send = (c: Command) => {
    if ((c.t === 'move' || c.t === 'amove') && formation && c.ids.length >= 2) c = { ...c, form: formation };
    game.send(c);
  };
  const selUnits = () => game.units.filter(u => sel.units.has(u.id));
  /** Czy stać gracza (0.62: także na księgi z `TechCost`). */
  const affordable = (c: TechCost) => RES_LIST.every(r => (c[r] || 0) <= game.player.res[r]) && (!c.ksiegi || c.ksiegi <= (game.player.rare?.ksiegi ?? 0)) && (!c.sol || c.sol <= (game.player.rare?.sol ?? 0));
  /** 0.63: sól gracza w całych workach (lokalnie bywa ułamkowa). */
  const saltNow = () => Math.floor(game.player.rare?.sol ?? 0);
  /** 0.63: liczba soli z odmianą („1 sól”, „5 soli”). */
  const saltText = (n: number) => `${n} ${n === 1 ? 'sól' : 'soli'}`;
  const SALT_COLOR = '#f4f1e8';
  const myColor = () => game.color(game.me);
  /** Koszt budynku dla gracza (0.62: odbudowa Biblioteki za pół ceny, jak `Game.buildCost`). */
  const bldCost = (k: BuildingKind): Cost => {
    const c = BUILDINGS[k].cost;
    return k === 'biblioteka' && (game.player.libs ?? 0) > 0 ? Object.fromEntries(Object.entries(c).map(([r, v]) => [r, Math.ceil(v! / 2)])) : c;
  };

  // ---------- ikony ----------
  /** Portret jednostki albo budynku narysowany ze sprite'a gry. */
  /** 0.63: prostokąt nieprzezroczystych pikseli obrazu [x, y, w, h] (w pikselach obrazu), zapamiętany. */
  const boxCache = new WeakMap<object, [number, number, number, number] | null>();
  function opaqueBox(img: HTMLCanvasElement | HTMLImageElement): [number, number, number, number] | null {
    if (boxCache.has(img)) return boxCache.get(img)!;
    let out: [number, number, number, number] | null = null;
    try {
      const W = img.width, H = img.height, c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, W, H).data;
      let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 >= x0) out = [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
    } catch { out = null; }
    boxCache.set(img, out);
    return out;
  }
  function icon(kind: 'unit' | 'bld', id: string, w = 34, h = 34, color = myColor()): HTMLCanvasElement {
    const c = el('canvas'); c.width = w * 2; c.height = h * 2;
    const g = c.getContext('2d')!;
    if (kind === 'unit') {
      const set = game ? renderer.unitSet(id, game.me) : renderer.unitSprites[id as UnitType] ?? renderer.unitSprites.swordsman;
      const sp = (set[color] ?? set[0])[2 * UNIT_FRAMES + 4];
      if (UNITS[id as UnitType]?.siegeOnly) {
        // 0.63: trebusz (wysoka machina w dużej klatce): cała sylwetka przycięta do nieprzezroczystych pikseli
        const bb = opaqueBox(sp.img as HTMLCanvasElement | HTMLImageElement);
        if (bb) {
          const k = Math.min((w * 2 * 0.94) / bb[2], (h * 2 * 0.94) / bb[3]), dw = bb[2] * k, dh = bb[3] * k;
          g.drawImage(sp.img, bb[0], bb[1], bb[2], bb[3], (c.width - dw) / 2, c.height - dh - 1, dw, dh);
          return c;
        }
      }
      // kadr: górna część postaci (popiersie), wyśrodkowana
      const k = Math.min((w * 2) / (sp.w * 0.8), (h * 2) / (sp.h * 0.75));
      g.drawImage(sp.img, c.width / 2 - sp.ax * k, c.height - (sp.ay - sp.h * 0.08) * k * 0.98, sp.w * k, sp.h * k);
    } else {
      const sp = isWall(id as BuildingKind) ? renderer.walls.post : renderer.bldSprites[id as BuildingKind][color] ?? renderer.bldSprites[id as BuildingKind][0];
      const k = Math.min((w * 2) / sp.w, (h * 2) / sp.h) * 1.05;
      g.drawImage(sp.img, (c.width - sp.w * k) / 2, (c.height - sp.h * k) / 2, sp.w * k, sp.h * k);
    }
    return c;
  }
  // ---------- 0.61: imiona, karta bohatera i Poczet ----------
  const LAND: Record<number, string> = { [T.GRASS]: '#6f9a4a', [T.MEADOW]: '#86a856', [T.FOREST]: '#3f6a34', [T.SAND]: '#c9b27a', [T.DRY]: '#b59a5a', [T.DIRT]: '#8a7050', [T.ROCK]: '#7c7a74', [T.SNOW]: '#dfe6ea', [T.SHALLOW]: '#5a8aa0', [T.FORD]: '#6a8a80' };
  /** Imię bohatera albo weterana (Elita i wyżej): z ziarna mapy i numeru jednostki, tak samo jak w symulacji. */
  const unitName = (u: Unit): string | null => {
    const f = game.factions[u.team] ?? 'europa', s = game.world.gen.seedNum;
    return UNITS[u.type].hero ? personName(s, u.id, f) : u.rank >= 2 ? veteranName(s, u.id, f, u.type) : null;
  };
  /** Przydomek bohatera z czynów. */
  const heroEpithet = (lvl: number, kl: number, bk: number) => bk >= 3 ? 'Pogromca Bestii' : bk >= 1 ? 'Łowca Potworów' : kl >= 60 ? 'Krwawy' : kl >= 25 ? 'Mężny' : lvl >= 8 ? 'Wielki' : lvl >= 5 ? 'Doświadczony' : 'Młody';
  function portraitOf(type: UnitType, team: number): HTMLCanvasElement | null {
    const big = portraitSprite(type, TEAM_COLORS[game.color(team)]);
    if (big) return cropAlpha(big);
    const set = renderer.unitSet(type, game.me), sp = (set[game.color(team)] ?? set[0])?.[2 * UNIT_FRAMES + 4];
    if (!sp) return null;
    const c = document.createElement('canvas'); c.width = sp.w; c.height = sp.h; c.getContext('2d')!.drawImage(sp.img, 0, 0, sp.w, sp.h);
    return cropAlpha(c);
  }
  /** Przycina płótno do nieprzezroczystej zawartości (postać bez pustego marginesu klatki). */
  function cropAlpha(c: HTMLCanvasElement): HTMLCanvasElement {
    const g = c.getContext('2d')!, d = g.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return c;
    const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
    o.getContext('2d')!.drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
    return o;
  }
  function cardOf(u: Unit, dead = false): CardData {
    const d = UNITS[u.type], hi = game.hero?.id === u.id ? game.hero : null, lg = game instanceof LocalSession ? game.game : null;
    const fac = game.factions[u.team] ?? 'europa', mo = u.team === game.me ? game.dev.mo : undefined;
    const atk = lg ? lg.atkOf(u) : mo ? Math.round(modAtk(u.type, fac, mo) * RANKS[u.rank].mul) : d.atk;
    const arm = lg ? lg.armorOf(u) : mo ? modArmor(u.type, fac, mo) + RANKS[u.rank].armor : d.armor;
    const kl = hi?.kl ?? u.kl ?? u.xp, bk = hi?.bk ?? u.bk ?? 0, bt = hi?.bt ?? u.bt;
    const items = (hi?.items ?? u.items ?? []), artifact = items.some(it => !ITEMS[it].cost);
    const full = unitName(u) ?? d.name, first = full.split(' ')[0];
    const seals: string[] = [];
    if (bk >= 1) seals.push('Pogromca bestii');
    if (artifact) seals.push('Artefakt');
    if (u.lvl >= 5) seals.push(`Poziom ${u.lvl >= 10 ? 10 : u.lvl >= 8 ? 8 : 5}`);
    if (kl >= 25) seals.push(`${kl >= 100 ? 100 : kl >= 50 ? 50 : 25} zabitych`);
    if (!d.hero && u.rank >= 2) seals.push(RANKS[u.rank].name);
    const land = LAND[game.world.terrain(Math.floor(u.x), Math.floor(u.y))] ?? '#6f8a4a';
    return {
      key: `${game.world.params.seed}|${u.id}`, name: d.hero ? first : first, epithet: d.hero ? heroEpithet(u.lvl, kl, bk) : full.slice(first.length + 1),
      role: `${d.name} · ${FACTIONS[fac].name}`, lvl: u.lvl, rank: u.lvl ? undefined : RANKS[u.rank].name,
      atk, hp: Math.ceil(u.maxHp || d.hp), armor: arm, mana: hi?.maxMana,
      spells: d.hero ? [...d.hero.map(s => ({ name: SPELLS[s].name })), ...(hi?.learn ? [{ name: SPELLS[hi.learn].name, extra: true }] : [])] : [],
      items: items.map(it => ({ name: ITEMS[it].name, color: ITEMS[it].color })),
      kills: kl, beasts: bk, service: bt !== undefined ? Math.max(0, Math.round((game.time - bt) / 60)) : 0, dead,
      seals, rarity: rarityOf(u.lvl, bk, artifact, dead, !!d.hero), seed: game.world.params.seed, ver: __VERSION__,
      team: TEAM_COLORS[game.color(u.team)] ?? '#c9a04a', land, season: game.season?.kind,
    };
  }
  let cardShown: { d: CardData; c: HTMLCanvasElement; p: HTMLCanvasElement | null } | null = null;
  async function openCard(d: CardData, portrait: CanvasImageSource | null, saved: boolean) {
    try { await Promise.all([document.fonts.load('700 40px Cinzel'), document.fonts.load('500 30px "Alegreya Sans"'), document.fonts.load('italic 30px "Alegreya Sans"')]); } catch { /* bez czcionek */ }
    const c = drawCard(d, portrait);
    cardShown = { d, c, p: portrait instanceof HTMLCanvasElement ? portrait : null };
    const box = $('heroCardImg'); box.className = `hc ${d.rarity}`; box.replaceChildren(c);
    $('hcSave').hidden = saved; $('hcDel').hidden = !saved;
    modal($('heroCardBox'), true);
  }
  /** Ostatnia znana karta mojego bohatera: gdy polegnie, trafia do Pocztu jako żałobna. */
  let heroLive: { d: CardData; p: HTMLCanvasElement | null; id: number; t: number; seed: string } | null = null, heroCardAt = 0;
  function trackHeroCard() {
    if (!game || watching()) return;
    // nowa gra albo wczytany zapis: poprzedni bohater nie „ginie”
    if (heroLive && (heroLive.seed !== game.world.params.seed || game.time + 1 < heroLive.t)) heroLive = null;
    const h = game.hero, u = h ? game.unit(h.id) : null;
    if (u) { heroLive = { d: cardOf(u), p: heroLive?.id === u.id ? heroLive.p : portraitOf(u.type, u.team), id: u.id, t: game.time, seed: game.world.params.seed }; return; }
    if (heroLive && !h) {
      const d: CardData = { ...heroLive.d, dead: true, rarity: 'zaloba' };
      if (saveToPoczet(d, heroLive.p)) flashTip(`${d.name} poległ. Jego karta trafiła do Pocztu bohaterów (Kronika → Poczet)`);
      heroLive = null;
    }
  }
  /** Koniec gry: żyjący bohater trafia do Pocztu (z kartą z chwili zwycięstwa albo porażki). */
  function keepHeroCard(dead: boolean) { if (heroLive) { saveToPoczet({ ...heroLive.d, dead }, heroLive.p); heroLive = null; } }
  async function renderPoczet() {
    const list = loadPoczet(), box = $('poczetList');
    box.replaceChildren();
    if (!list.length) { box.append(el('p', { className: 'sub', textContent: 'Poczet jest pusty. Bohaterowie trafiają tu, gdy polegną albo gdy gra się skończy; kartę żyjącego bohatera albo weterana zachowasz też przyciskiem „Zachowaj w Poczcie”.' })); return; }
    for (const s of list) {
      const img = await imageOf(s.img), c = drawCard(s.d, img);
      const t = el('button', { type: 'button', className: `pc ${s.d.rarity}`, title: `${s.d.name} ${s.d.epithet}` });
      const th = document.createElement('canvas'); th.width = 216; th.height = 270; th.getContext('2d')!.drawImage(c, 0, 0, 216, 270);
      t.append(th); t.addEventListener('click', () => { void openCard(s.d, img, true); });
      box.append(t);
    }
  }

  const SVG: Record<string, string> = {
    stop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
    szyk: '<path d="M4 7h3M10.5 7h3M17 7h3M4 12h3M10.5 12h3M17 12h3M7 17h3M14 17h3"/>',
    patrol: '<path d="M5 8h12l-3-3M19 16H7l3 3"/>',
    amove: '<path d="M4 4l10 10M4 4h4M4 4v4M20 4L10 14M20 4h-4M20 4v4M7 17l-3 3M17 17l3 3"/>',
    cancel: '<path d="M6 6l12 12M18 6L6 18"/>',
    more: '<path d="M5 6h9M5 12h9M5 18h9M17 8l4 4-4 4"/>',
    pogloska: '<path d="M4 6h16v9H10l-4 4v-4H4z"/><path d="M9 10h6"/>',
    krucjata: '<path d="M12 3v18M7 8h10"/><path d="M6 21h12"/>',
    patron: '<path d="M12 3l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8z"/>',
    piorun: '<path d="M13 2L5 13h6l-2 9 9-12h-6z"/>',
    back: '<path d="M10 8l-4 4 4 4M6 12h13M19 6v12"/>',
    wall: '<path d="M3 8h18v10H3zM3 13h18M8 8v5M14 8v5M11 13v5M17 13v5M3 8V5h3v3M10.5 8V5h3v3M18 8V5h3v3"/>',
    gate: '<path d="M4 20V7l8-3 8 3v13M9 20v-6a3 3 0 016 0v6"/>',
    army: '<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z"/>',
    tech: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3M7.5 15h9"/>',
    buy: '<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>',
    sell: '<path d="M12 20V8M7 13l5-5 5 5M5 4h14"/>',
    item: '<path d="M12 3l6 6-6 12-6-12zM6 9h12M9.5 9L12 21l2.5-12"/>',
    okrzyk: '<path d="M4 10v4h3l6 4V6L7 10zM16 9c1.5 1.5 1.5 4.5 0 6M19 6c3 3 3 9 0 12"/>',
    wir: '<path d="M12 12m-2 0a2 2 0 104 0 2 2 0 10-4 0M12 4a8 8 0 018 8M20 12a8 8 0 01-8 8M12 20a8 8 0 01-8-8M4 12a8 8 0 018-8"/>',
    szarza: '<path d="M3 12h12M11 7l5 5-5 5M17 6l4 6-4 6"/>',
    tarcza: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/>',
    grom: '<path d="M13 2L5 13h6l-2 9 9-12h-6z"/>',
    kamien: '<path d="M6 20l-2-6 3-7 6-3 6 4 1 7-4 5z"/><path d="M8 12l4 2 4-3"/>',
    golem: '<path d="M8 4h8v5H8zM6 10h12v6H6zM8 16v5M16 16v5M4 11v5M20 11v5"/>',
    sidla: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    deszcz: '<path d="M5 3l3 6M10 3l3 6M15 3l3 6M7 12l3 6M12 12l3 6M17 12l3 6"/>',
    kula: '<path d="M12 21a6 6 0 01-6-6c0-4 6-12 6-12s6 8 6 12a6 6 0 01-6 6zM12 18a2.5 2.5 0 01-2.5-2.5c0-1.7 2.5-5 2.5-5s2.5 3.3 2.5 5A2.5 2.5 0 0112 18z"/>',
    leczenie: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
    burza: '<path d="M12 2v20M4 7l16 10M20 7L4 17M9 3l3 3 3-3M9 21l3-3 3 3"/>',
    salwa: '<path d="M4 20l9-9M8 20l9-9M12 20l9-9M13 11h4v4M17 11h4v4M9 11h4v4"/>',
    celny: '<path d="M12 12m-7 0a7 7 0 1014 0 7 7 0 10-14 0M12 12m-2.5 0a2.5 2.5 0 105 0 2.5 2.5 0 10-5 0M12 2v5M12 17v5M2 12h5M17 12h5"/>',
    naprawa: '<path d="M14.5 5.5a4 4 0 00-5 5L4 16l4 4 5.5-5.5a4 4 0 005-5l-2.5 2.5-2.5-.5-.5-2.5z"/>',
    flaga: '<path d="M6 21V4M6 4h11l-2.5 4L17 12H6"/>',
    wilki: '<path d="M4 20l3-9-3-6 5 3h6l5-3-3 6 3 9-8-4z"/>',
    pila: '<path d="M3 8h14l4 4-4 0H3z"/><path d="M4 12l1.2 3 1.2-3 1.2 3 1.2-3 1.2 3 1.2-3 1.2 3 1.2-3 1.2 3 1.2-3"/>',
    kilof: '<path d="M3 9c5-5 13-5 18 0M12 5.5V21"/>',
    klos: '<path d="M12 21V7M12 8c-2-1-3-3-3-5 2 1 3 3 3 5zM12 8c2-1 3-3 3-5-2 1-3 3-3 5zM12 13c-2-1-3.5-3-3.5-5 2 1 3.5 3 3.5 5zM12 13c2-1 3.5-3 3.5-5-2 1-3.5 3-3.5 5zM12 18c-2-1-3.5-3-3.5-5 2 1 3.5 3 3.5 5zM12 18c2-1 3.5-3 3.5-5-2 1-3.5 3-3.5 5z"/>',
    podkowa: '<path d="M6.5 20V11a5.5 5.5 0 0111 0v9M4.5 20h4M15.5 20h4M9 13v1M15 13v1M9.5 8.5l.5.5M14.5 8.5l-.5.5"/>',
    kowadlo: '<path d="M3 7h13c0 2.5 2 4 5 4h-5v3l3 5H7l3-5v-3H8C5 11 3 9.5 3 7z"/>',
    korona: '<path d="M4 18L3 8l5 4 4-7 4 7 5-4-1 10z"/><path d="M4 21h16"/>',
    cyrkiel: '<path d="M12 3v3M12 6l-6 15M12 6l6 15M7.5 16.5h9"/><circle cx="12" cy="6" r="1.2"/>',
    ksiega: '<path d="M3 5c3-1.2 6-1 9 1 3-2 6-2.2 9-1v14c-3-1.2-6-1-9 1-3-2-6-2.2-9-1zM12 6v14"/>',
    kolo: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 4v6M12 14v6M4 12h6M14 12h6"/>',
    kolczuga: '<path d="M7 3h10l3 5-3 2v11H7V10L4 8z"/><path d="M9 9h6M9 12.5h6M9 16h6M10.5 7v12M13.5 7v12"/>',
    kopia: '<path d="M3 21L17 7M14 4l6-1-1 6zM6 14l4 4"/>',
    serce: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 9c0 6-8 11-8 11z"/>',
    klodka: '<rect x="5" y="11" width="14" height="10" rx="1.5"/><path d="M8 11V8a4 4 0 018 0v3"/>',
    // 0.62: ikony nowych badań, Biblioteki i wyborów albo–albo
    luk: '<path d="M7 3c7 3 7 15 0 18M7 3v18M3 12h15M15 9l3 3-3 3"/>',
    pika: '<path d="M3 21L15 9M15 9l2-6 4 4-6 2zM7 14l3 3"/>',
    kusza: '<path d="M4 9c4-4 12-4 16 0M12 5v16M4 9l8 5 8-5M10 18h4"/>',
    woz: '<path d="M3 7h15v7H3zM18 10h3M3 10.5h15"/><circle cx="7" cy="17.5" r="2.5"/><circle cx="14.5" cy="17.5" r="2.5"/>',
    ryba: '<path d="M3 12c4-6 11-6 15 0-4 6-11 6-15 0zM18 12l3-3v6zM7.5 11v.5M11 9.5c1 1.5 1 3.5 0 5"/>',
    statek: '<path d="M3 15h18l-3 5H6zM12 3v12M12 4l6 8h-6M12 6l-5 7h5"/>',
    zebatka: '<circle cx="12" cy="12" r="2.5"/><circle cx="12" cy="12" r="6"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    tygiel: '<path d="M6 9h12l-2 11H8zM4.5 9h15M9 3.5c0 1.5 1.5 1.5 1.5 3.5M13.5 3.5c0 1.5 1.5 1.5 1.5 3.5M9.5 14h5"/>',
    pioro: '<path d="M20 3C12 4 7 10 5 19M20 3c-1 6-5 10-11 11M5 19l-1.5 2.5M10 13l-2.5-2.5"/>',
    zwoj: '<path d="M8 4h10a2 2 0 010 4h-2v10a2 2 0 01-2 2H6a2 2 0 010-4h2zM8 16V4M11 9h3M11 12h3M6 20h8"/>',
    astrolabium: '<circle cx="12" cy="13" r="7"/><circle cx="12" cy="13" r="2.5"/><path d="M12 3v3M10 3h4M5 13h14M7 8l10 10"/>',
    uczelnia: '<path d="M3 9l9-5 9 5zM5 9v9M9.5 9v9M14.5 9v9M19 9v9M3 20.5h18"/>',
    droga: '<path d="M9 3L5 21M15 3l4 18M12 4v3M12 10v3M12 16v4"/>',
    pawez: '<path d="M6 3h12v14l-6 4-6-4zM12 3v18M6 10h12"/>',
    skrzydlo: '<path d="M4 21C6 11 12 4 20 3c-1.5 3-3 5-6 6 2 0 3 0 4-1-2 3-4 5-7 5 1 .5 2 .8 3 .8C11 17 8 19 4 21z"/>',
    strzemie: '<path d="M12 3v4M8.5 7h7M8.5 7C5 11 5 18 12 18s7-7 3.5-11M7 20.5h10"/>',
    grot: '<path d="M12 2l5 9-5 3-5-3zM12 14v8M9 19h6"/>',
    baszta: '<path d="M6 21V8h12v13M6 8V4h2.5v2h2V4h3v2h2V4H18v4M10 21v-4a2 2 0 014 0v4"/>',
    widly: '<path d="M12 21V11M7 3v3.5a5 5 0 0010 0V3M12 3v8"/>',
    balista: '<path d="M3 20c3-12 13-14 18-6"/><circle cx="20" cy="14" r="1.6"/><path d="M3 20h6M6 20v-3"/>',
    ludzie: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-4 2.7-6 6-6s6 2 6 6M16 5a3 3 0 010 6M17.5 14c2 .8 3.5 2.8 3.5 6"/>',
    wybor: '<path d="M12 21v-7L6 7M12 14l6-7M3.5 8L6 7l.4-2.6M20.5 8L18 7l-.4-2.6"/>',
    // runda 12: osobne ikony tam, gdzie w jednym budynku powtarzały się (Biblioteka, Akademia, Zamek, Stajnia, Magazyn, Przystań)
    skryba: '<circle cx="9" cy="7" r="3"/><path d="M3 20c0-4 2.7-6.5 6-6.5 1.6 0 3 .5 4 1.5M18 13v7M14.5 16.5h7"/>',
    wyjscie: '<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/>',
    ranga: '<path d="M5 9l7-5 7 5M5 14l7-5 7 5M5 19l7-5 7 5"/>',
    herb: '<path d="M5 4h14v7c0 5-3.5 8-7 10-3.5-2-7-5-7-10zM12 4v17M5 10h14"/>',
    helm: '<path d="M5 20v-8a7 7 0 0114 0v8zM5 14h14M12 14v6M9 10.5h6"/>',
    szyb: '<path d="M5 21L9 4h6l4 17M7 13h10M9 4l6 9M15 4l-6 9"/>',
    mlyn: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 4v6M12 14v6M4 12h6M14 12h6"/>',
    kasztel: '<path d="M3 15h18l-3 5H6zM6 15V9h3v2h2V9h2v2h2V9h3v6M12 9V3l5 2-5 2"/>',
    // 0.63: sól, trofea i ikony 52 nowych badań
    sol: '<path d="M3 20l3.5-7 3 1.5L12 9l3 4 2-1.5L21 20z"/><path d="M12 9V6M10 6.5l2-3 2 3M7.5 13.5L6 11M16.5 12.5L18 10"/>',
    trofeum: '<path d="M7 4h10v5a5 5 0 01-10 0zM7 6H4c0 3 1.5 4.5 3.5 4.8M17 6h3c0 3-1.5 4.5-3.5 4.8M12 14v3M8 21h8M9 17h6v4H9z"/>',
    mapa: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>',
    luska: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M7 10c1.5 1.5 3.5 1.5 5 0 1.5 1.5 3.5 1.5 5 0M8 14.5c1.3 1.3 2.7 1.3 4 0 1.3 1.3 2.7 1.3 4 0"/>',
    kostur: '<path d="M7 21l8.5-14"/><path d="M15.5 7c-2-1-2.5-3.5-1-5 1.5-1 4-.5 4.5 1.5.4 1.6-.7 3-2 3.2M5 17l3 1.5"/>',
    kolumny: '<path d="M3 10l9-6 9 6zM5 20h14M3 22h18M6 10v10M10 10v10M14 10v10M18 10v10"/>',
    insygnia: '<circle cx="12" cy="14" r="6"/><path d="M6 14h12M12 8V3M10 4.5h4"/>',
    pyrlik: '<path d="M5 20L15 10M19 20L9 10M12.5 7.5l4-4 3 3-4 4zM11.5 7.5l-4-4-3 3 4 4z"/>',
    kolo_w: '<circle cx="12" cy="10" r="7"/><path d="M12 3v14M5 10h14M7 5l10 10M17 5L7 15M3 21c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0"/>',
    pola: '<path d="M3 20L8 5h8l5 15zM9.7 5L7.5 20M14.3 5l2.2 15M5.5 12.5h13"/>',
    kij: '<path d="M10 21V8a4 4 0 018 0c0 2-1.5 3-3 3M5 21h10"/>',
    choragiew: '<path d="M6 21V3M6 4h12v8l-3-2-3 2-3-2-3 2"/>',
    drzewo: '<path d="M12 21v-7M12 15l-3-3M12 17l3-3M12 3a6 6 0 00-6 6c0 3 2.5 5 6 5s6-2 6-5a6 6 0 00-6-6z"/>',
    oko: '<path d="M2 12c3-5 7-7 10-7s7 2 10 7c-3 5-7 7-10 7s-7-2-10-7z"/><circle cx="12" cy="12" r="3"/>',
    kon: '<path d="M8 21v-5c0-2-2.5-3-2.5-6.5C5.5 5.5 8.5 3 12 3l3-1 .5 2.5L19.5 9 18 11l-3-1-1.5 3v8"/><path d="M11.5 6.5v.5"/>',
    sakwa: '<path d="M9 3h6l-1.5 3.5h-3zM10.5 6.5C6 8.5 4 12.5 4 15.5A5.5 5.5 0 009.5 21h5a5.5 5.5 0 005.5-5.5c0-3-2-7-6.5-9M9 14h6"/>',
    dom: '<path d="M3.5 11L12 4l8.5 7M6 9.5V20h12V9.5M10 20v-5h4v5"/>',
    moneta: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/><path d="M12 9.5v5"/>',
    waga: '<path d="M12 3v17M8 20h8M5 6h14M5 6l-3 7h6zM19 6l-3 7h6z"/>',
    list: '<path d="M3 6h18v12H3zM3 6l9 7 9-7"/><circle cx="12" cy="15" r="1.8"/>',
    szlak: '<path d="M4 21c4-3 0-6 4-9s6-3 8-5"/><path d="M17 2.5l3 2v3.5l-3 2-3-2V4.5z"/>',
    ognisko: '<path d="M12 3c2 3 4 4.5 4 7.5a4 4 0 01-8 0C8 8 10 7 12 3z"/><path d="M4 21l16-4M20 21L4 17"/>',
    posag: '<path d="M8 21V9h8v12M8 9l1-5h6l1 5M10.2 12v.5M13.8 12v.5M10 16h4M6 21h12"/>',
    katedra: '<path d="M3 21v-8l3-3 3 3v8M15 21v-8l3-3 3 3v8M9 21V10l3-7 3 7v11M2 21h20M12 15v6"/>',
    aureola: '<ellipse cx="12" cy="4.5" rx="5" ry="1.8"/><circle cx="12" cy="11" r="3.2"/><path d="M5.5 21c0-4 2.9-6.5 6.5-6.5s6.5 2.5 6.5 6.5"/>',
    studnia: '<path d="M6 21v-8h12v8M4 13h16M7 13V6M17 13V6M5 6l7-3 7 3M12 6v4M10.5 10h3"/>',
    zaklecia: '<path d="M5 3h12a2 2 0 012 2v16H7a2 2 0 01-2-2zM5 19a2 2 0 012-2h12"/><path d="M12 6l1 2.2 2.4.3-1.8 1.6.5 2.4-2.1-1.2-2.1 1.2.5-2.4-1.8-1.6 2.4-.3z"/>',
    chmura: '<path d="M7 11a4 4 0 01-.5-8A5 5 0 0116 4.5a3.5 3.5 0 011 6.5z"/><path d="M12.5 11L9.5 16h4l-2 5"/>',
    pieczec: '<circle cx="12" cy="9.5" r="6"/><path d="M9 14.5L7 21l5-2 5 2-2-6.5M12 6.5v6M9 9.5h6"/>',
    laweta: '<path d="M3 12.5h12l5-6"/><circle cx="8" cy="16.5" r="4"/><path d="M8 12.5v8M4 16.5h8"/>',
    trebusz: '<path d="M3 21h18M7 21l5-10 5 10M12 11L4.5 4.5M12 11l5 4M15.5 15h4v3.5h-4M4.5 4.5L3.5 9"/>',
    plomien: '<path d="M12 2.5c3 4 6 6.5 6 11a6 6 0 01-12 0c0-3 1.5-4.5 3-6 0 2 1 3 2 3 0-3-1-5 1-8z"/>',
    beczka: '<path d="M7 6c0-1 2.2-2 5-2s5 1 5 2v12c0 1-2.2 2-5 2s-5-1-5-2zM7 10c1 .8 3 1.2 5 1.2s4-.4 5-1.2M7 14c1 .8 3 1.2 5 1.2s4-.4 5-1.2M14.5 4.2c.8-1.8 2.8-2.2 4-1"/>',
    kompas: '<circle cx="12" cy="12" r="9"/><path d="M12 5.5l2.5 6.5-2.5 6.5-2.5-6.5zM9.5 12h5"/>',
    bastion: '<path d="M12 3l9 6.5-3.4 10.5H6.4L3 9.5z"/><path d="M12 8l4.3 3.1-1.6 5H9.3l-1.6-5z"/>',
    taktyka: '<path d="M3 5h18v14H3z"/><path d="M6 15.5l4-4 3 2.5 5-5.5M15 8.5h3v3"/>',
    harfa: '<path d="M6 21V4c6 0 12 5 12 13H6M9.5 8v9M13 10v7M16 13.5V17"/>',
    namiot: '<path d="M3 20L12 5l9 15zM9.5 20l2.5-5 2.5 5M12 5V2l3 1.2-3 1.2"/>',
    medal: '<path d="M8 2.5l4 6 4-6M12 9a6 6 0 110 12 6 6 0 010-12zM12 12.3l1 2 2.2.3-1.6 1.5.4 2.2-2-1.1-2 1.1.4-2.2-1.6-1.5 2.2-.3z"/>',
    rog: '<path d="M3 7c5 0 11 2.5 14.5 9l3-2C17 7.5 10 4.5 3 4.5zM17.5 16l1.5 4.5M7 5.2v2.4"/>',
    alembik: '<circle cx="9" cy="15" r="5"/><path d="M9 10V5h4l7 5.5M19.5 10v4M6.5 15h5"/>',
    planeta: '<circle cx="12" cy="12" r="4.5"/><path d="M3.2 15.8c-1-1.8 2.6-4.9 8-6.9s10.3-1.9 11.3-.1"/><path d="M20.8 8.2c.6 1.1-.8 2.9-3.4 4.6"/>',
    kodeks: '<path d="M5 3h11l3 3v15H5zM8 8h8M8 11h8M8 14h4"/><circle cx="15.5" cy="17" r="2"/>',
    czaszka: '<path d="M12 3a7 7 0 00-7 7c0 2.5 1.3 4.2 3 5.2V19h8v-3.8c1.7-1 3-2.7 3-5.2a7 7 0 00-7-7zM10.5 19v2.5M13.5 19v2.5"/><circle cx="9.5" cy="10.5" r="1.5"/><circle cx="14.5" cy="10.5" r="1.5"/>',
    sowa: '<path d="M6 3.5l2.5 3h7l2.5-3V14a6 6 0 01-12 0z"/><circle cx="9.5" cy="10" r="1.9"/><circle cx="14.5" cy="10" r="1.9"/><path d="M11.3 13.5l.7 1.2.7-1.2"/>',
    runa: '<path d="M7 21l-2.5-9L8 3h8l3.5 9-2.5 9z"/><path d="M12 6.5v11M12 10l3-2.5M12 13.5l-3-2.5"/>',
    prasa: '<path d="M4 3h16M7 3v4h10V3M12 7v4M6 11h12v3H6zM4 21h16M6 14v7M18 14v7"/>',
  };
  Object.assign(SVG, SVG_BADAN);
  /** 0.63: ikony trofeów (karty w zakładce Wiedza, węzły drzewa, „Czego brakuje”). */
  const TROPHY_ICON: Record<TrophyId, string> = { mapy: 'mapa', kamien: 'kamien', luska: 'luska', kostur: 'kostur' };
  /** Ikona badania (0.68: każde badanie ma własną, ikony w ikony.ts; stopień linii pokazuje cyfra rzymska w rogu). */
  const techIcon = (t: TechId) => svgIcon(TECH_ICON[t] ?? 'tech');
  /** Runda 12: stopień w linii badań (cyfra rzymska w rogu ikony): Ostrza I–IV, zbroje I–IV, piły, narzędzia, musztra, mury, gwardia. */
  const TECH_TIER: Partial<Record<TechId, number>> = {
    ostrza1: 1, kuta_stal: 2, ostrza2: 3, stal_tyglowa: 4, pancerz1: 1, kolczuga: 2, pancerz2: 3, zbroja_got: 4,
    pila: 1, pila2: 2, narzedzia: 1, narzedzia2: 2, musztra: 1, musztra2: 2, murarstwo: 1, mury2: 2, gwardia: 1, gwardia_krol: 2,
    // 0.63: piąty stopień zbroi (smocza łuska), trzeci murów (Olbrzymów), runy i mapy
    zbroje_smocze: 5, mury_olbrz: 3, runy: 1, runy2: 2, kartografia: 1, kartografia2: 2,
  };
  const tierMark = (t?: TechId) => { const n = t ? TECH_TIER[t] : undefined; return n ? [el('span', { className: 'tier', textContent: ['I', 'II', 'III', 'IV', 'V'][n - 1] })] : []; };
  /** Łańcuch badań do odblokowania: „Kolczugi (Kuźnia) ← Łuska ✓”. */
  const chainText = (t: TechId) => {
    const out: string[] = [];
    for (let x: TechId | undefined = t; x; x = TECHS[x].req) {
      const T = TECHS[x], at = (Object.keys(BUILDINGS) as BuildingKind[]).filter(k => BUILDINGS[k].research?.includes(x!)).map(k => BUILDINGS[k].name);
      out.push(`${T.short && T.short !== T.name ? `${T.name} [${T.short}]` : T.name}${x === t && at.length ? ` (${at.slice(0, 1).join('')})` : ''}${game.player.techs.includes(x) ? ' ✓' : ''}`);
    }
    return out.join(' ← ');
  };
  /** 0.68: wymaganie soli z symulacji kończy się „: Pokaż w zakładce Wiedza”. Zostawiamy to tylko tam, gdzie stuknięcie
   *  naprawdę otwiera Wiedzę; w samej zakładce Wiedza, w opisach (nie do kliknięcia) i przy wierszu, który pokazuje żupę na mapie: bez. */
  const bezWiedzy = (text: string) => text.replace(': Pokaż w zakładce Wiedza', '');
  const svgIcon = (name: string, color?: string) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.innerHTML = SVG[name];
    if (color) { s.style.color = color; s.style.stroke = color; }
    return s;
  };

  // ---------- siatka rozkazów ----------
  const GRID_KEYS = ['q', 'w', 'e', 'r', 'a', 's', 'd', 'f', 'z', 'x', 'c', 'v'];
  /** Strona menu budowy chłopa (0: domy, gospodarka, wojsko, Biblioteka; 1: wieża magów, zamek, mury, brama…). */
  let buildPage = 0;
  /** Kolejność menu budowy w kliencie (runda 12: Biblioteka, klucz do ksiąg i epok, na stronie 1 zamiast Wieży magów). */
  const MENU: BuildingKind[] = (() => { const m: BuildingKind[] = BUILD_MENU.filter(k => k !== 'biblioteka'); m.splice(Math.min(9, m.length), 0, 'biblioteka'); return m; })();
  let stewardOff = -1e9;
  interface Btn {
    label: string; tip: string; cost?: TechCost; icon: () => Element; poor?: boolean; /** zablokowane (epoka, badanie), a nie brak surowców: kłódka */ locked?: boolean; active?: boolean; act: () => void;
    /** 0.62: zbadane (zostaje na polu, przyciemnione „✓”) */ done?: boolean; /** badanie (opis: „Czego brakuje”, „Drzewo ↗”) */ tech?: TechId; /** wymagania (epoki i krzyżowe) */ needs?: Need[]; /** opcje wyboru albo–albo */ choice?: TechId[];
  }
  let grid: (Btn | null)[] = [];
  let cmdSig = '';

  /** Z kim jednostka wygrywa i z kim przegrywa przy równym budżecie (z narzędzia balansu). */
  /** 0.63: dopisek machin (trebusz, katapulta): zasięg od–do, cel tylko budowle, rozprysk na sąsiednie budynki. */
  function siegeNote(t: UnitType): string {
    const d = UNITS[t];
    if (!d.minRange && !d.siegeOnly) return '';
    return ` · strzela z ${String(d.minRange ?? 0).replace('.', ',')}–${String(d.range).replace('.', ',')} kafelków (bliżej nie trafi)${d.siegeOnly ? '; tylko w mury i budynki, 40% obrażeń spada na sąsiednie wrogie budynki; wolny i bezbronny wobec wojska: osłaniaj go' : ''}`;
  }
  function counterText(t: UnitType): string {
    const c = COUNTERS[t];
    if (!c) return '';
    const n = (l: UnitType[]) => l.map(x => UNITS[x].name.toLowerCase()).join(', ');
    return `${c.strong.length ? ` · mocny przeciw: ${n(c.strong)}` : ''}${c.weak.length ? ` · słaby przeciw: ${n(c.weak)}` : ''}`;
  }
  /** Świątynia: przycisk krucjaty (przeciw rywalowi, potworom albo Hordzie). */
  function crusadeCell(b: Game["buildings"][number], cells: (Btn | null)[]) {
      if (b.kind === 'swiatynia' && b.team === game.me && b.done && game.dev.lg) {
        const lg = game.dev.lg;
        cells[10] = {
          label: lg.crusade ? `Krucjata ${Math.floor(lg.crusade.left / 60)}:${String(lg.crusade.left % 60).padStart(2, '0')}` : 'Krucjata',
          tip: lg.crusade ? `Trwa krucjata przeciw: ${lg.crusade.what} (${lg.crusade.score}/${lg.crusade.need})` : `Ogłoś krucjatę: ochotnicy i +20% ataku przez 5 minut; za zwycięstwo 500 złota i czyny Wiary${lg.canCrusade ? ` · ${lg.canCrusade}` : ''}`,
          cost: CRUSADE_COST, poor: !!lg.canCrusade || !affordable(CRUSADE_COST), active: !!lg.crusade,
          icon: () => svgIcon('krucjata', '#ffd36a'),
          act: () => { if (lg.canCrusade) { flashTip(`Krucjata: ${lg.canCrusade}`); return; } openCrusade(); },
        };
        const pg = lg.pilg;
        if (pg) cells[11] = {
          label: pg.out ? `Pielgrzymi (${pg.out})` : 'Pielgrzymka',
          tip: `Pielgrzymka do miejsca mocy (moc patrona 4 minuty wcześniej) albo do świątyni sojusznika (obu rodom +100 złota i moc wcześniej, za to sojusz zaprzysiężony na 30 minut). Musi dojść co najmniej trzech z pięciu: daj eskortę${pg.why ? ` · ${pg.why}` : ''}`,
          cost: OWN_PILG_COST, poor: !!pg.why || !pg.dests.length || !affordable(OWN_PILG_COST), active: pg.out > 0,
          icon: () => svgIcon('patron', '#ffffff'),
          act: () => { if (pg.why) { flashTip(`Pielgrzymka: ${pg.why}`); return; } if (!pg.dests.length) { flashTip('Pielgrzymka: brak dość dalekich miejsc mocy i świątyń sojuszników'); return; } openPilgrimage(); },
        };
      }
  }

  /** Moc patrona (przycisk w świątyni, przy oddziałach i klawisz B): od razu albo tryb wskazania miejsca. */
  function usePatron() {
    const pat = game?.dev.dyn?.pat;
    if (!pat) return;
    const d = PATRONS[pat.id];
    if (pat.ready > 0) { flashTip(`${d.power}: gotowa za ${mmss(pat.ready)}`); return; }
    if (mode.k === 'pray') { mode = { k: 'normal' }; cmdSig = ''; grpSig = ''; return; }
    if (d.target) {
      mode = { k: 'pray' }; cmdSig = ''; grpSig = '';
    } else { send({ t: 'pray' }); audio.play('order', 0.6); }
  }
  /** Karta patrona przed wyborem: pełny opis (na dotyku podpowiedzi nie widać), bo wybór jest jeden na całą grę. */
  function patronCard(id: PatronId) {
    const d = PATRONS[id];
    $('pickTitle').textContent = `${d.name}: ${d.power}`;
    $('pickText').textContent = `${d.info[0].toUpperCase()}${d.info.slice(1)}. Moc odnawia się co ${PATRON_CD / 60} minut. Patrona wybiera się raz na całą grę.`;
    const ok = $('pickOk');
    ok.textContent = `Wybierz: ${d.name}`;
    (ok as HTMLButtonElement).disabled = false;
    ok.onclick = () => { send({ t: 'patron', id }); audio.play('order', 0.6); modal($('pickBox'), false); };
    pickMore = 'Patron';
    modal($('pickBox'), true);
  }

  /** Hasło kodeksu dla przycisku „Więcej” w karcie wyboru. */
  let pickMore = '';
  /** Karta wiary przed wyborem (raz na całą grę): pełny opis i przycisk „Wybierz”. */
  function faithCard(f: FaithId) {
    const F = FAITHS[f];
    $('pickTitle').textContent = `Wiara: ${F.name}`;
    $('pickText').textContent = `${F.info} Wiarę wybiera się raz na całą grę: od niej zależą patroni, jednostka świątyni i przychylność ludów.`;
    const ok = $('pickOk');
    ok.textContent = `Wybierz: ${F.name}`;
    (ok as HTMLButtonElement).disabled = false;
    ok.onclick = () => { send({ t: 'faith', f }); audio.play('order', 0.6); modal($('pickBox'), false); };
    pickMore = 'Wiara';
    modal($('pickBox'), true);
  }

  /**
   * Podgląd „przed i po” (0.56): jak badanie zmieni atak, pancerz, zdrowie i zasięg twoich jednostek
   * (najpierw tych, które masz w wojsku, potem tych, które możesz szkolić); najwyżej 3 linie.
   */
  function techPreview(t: TechId, lead: string): string {
    const mo = game.dev.mo;
    if (!mo || game.player.techs.includes(t)) return '';
    const after: typeof mo = { ...mo, income: { ...mo.income } };
    TECHS[t].apply(after);
    const f = game.player.faction;
    const have = new Map<UnitType, number>();
    for (const u of game.units) if (u.team === game.me && u.hp > 0 && !UNITS[u.type].gatherer && !UNITS[u.type].animal) have.set(u.type, (have.get(u.type) ?? 0) + 1);
    const trainable = new Set<UnitType>();
    const fa = game.dev.dyn?.faith;
    for (const k of Object.keys(BUILDINGS) as BuildingKind[]) for (const x of BUILDINGS[k].trains ?? []) if (canTrain(x, f) && !UNITS[x].gatherer && !UNITS[x].animal && !UNITS[x].civil && (x !== 'woj' || fa === 'dawni')) trainable.add(x);
    const types = [...new Set<UnitType>([...[...have.keys()].sort((a, b) => have.get(b)! - have.get(a)!), ...trainable])];
    const lines: string[] = [];
    for (const ty of types) {
      const d = UNITS[ty], parts: string[] = [];
      const a0 = Math.round(modAtk(ty, f, mo)), a1 = Math.round(modAtk(ty, f, after));
      const r0 = modArmor(ty, f, mo), r1 = modArmor(ty, f, after);
      const h0 = Math.round(modHp(ty, f, mo)), h1 = Math.round(modHp(ty, f, after));
      if (a1 !== a0) parts.push(`atak ${a0}→${a1}`);
      if (r1 !== r0) parts.push(`pancerz ${r0}→${r1}`);
      if (h1 !== h0) parts.push(`zdrowie ${h0}→${h1}`);
      if (d.ranged && after.range !== mo.range) parts.push(`zasięg ${d.range + mo.range}→${d.range + after.range}`);
      if (parts.length) lines.push(`${d.name}: ${parts.join(', ')}`);
      if (lines.length >= 3) break;
    }
    return lines.length ? lead + lines.join('; ') : '';
  }

  /** Doktryna: karta z trzema drogami, wybór raz na całą grę (pozostałe dwie przepadają). */
  function doctrineCard(bld: number, opts: TechId[], ep: number) {
    const early = ep > game.dev.era;
    $('pickTitle').textContent = `Doktryna ${ep === 2 ? 'Księstwa' : 'Królestwa'}`;
    const txt = $('pickText'); txt.textContent = '';
    txt.append(el('span', { textContent: `Wybierasz jedną z trzech na całą grę; pozostałe dwie przepadną.${early ? ` Badanie zaczniesz w epoce: ${EPOCHS[ep].name}.` : ''}` }));
    let pick: TechId | null = null;
    const ok = $('pickOk') as HTMLButtonElement;
    const list = el('div', { className: 'dopts' });
    for (const t of opts) {
      const T = TECHS[t];
      const pv = techPreview(t, '');
      const o = el('button', { type: 'button', className: 'dopt' }, el('b', { textContent: T.name }), el('small', { textContent: `${T.info} · ${costText(T.cost)} · ${T.time} s` }), ...(pv ? [el('small', { className: 'pv', textContent: pv })] : []));
      o.addEventListener('click', () => {
        pick = t; list.querySelectorAll('.dopt').forEach(x => { x.classList.toggle('on', x === o); x.classList.toggle('x', x !== o); });
        ok.disabled = early || !affordable(T.cost); ok.textContent = `Badaj: ${T.short ?? T.name}`;
      });
      list.append(o);
    }
    txt.append(list);
    ok.textContent = 'Wybierz doktrynę'; ok.disabled = true;
    ok.onclick = () => { if (!pick) return; send({ t: 'research', bld, tech: pick }); audio.play('order', 0.6); modal($('pickBox'), false); };
    pickMore = 'Doktryny';
    modal($('pickBox'), true);
  }

  /** Świątynia po wyborze wiary: wybór patrona (raz na grę), potem przycisk jego mocy. */
  function patronCells(cells: (Btn | null)[]) {
    const dyn = game.dev.dyn, faith = dyn?.faith;
    if (!dyn || !faith) return;
    const pat = dyn.pat;
    if (!pat) {
      patronsOf(faith).forEach((id, i) => {
        const d = PATRONS[id];
        cells[4 + i] = { label: d.name, tip: `Patron (raz na całą grę): ${d.power}: ${d.info}. Moc odnawia się co ${PATRON_CD / 60} minut.`, icon: () => svgIcon(id === 'perun' ? 'piorun' : 'patron', '#ffd36a'), act: () => patronCard(id) };
      });
      return;
    }
    const d = PATRONS[pat.id];
    const ready = pat.ready <= 0;
    cells[8] = {
      label: ready ? d.power.split(' ')[0] : mmss(pat.ready),
      tip: `${d.power} (${d.name}): ${d.info}${(game.dev.pl?.cd ?? 1) < 1 ? ` · miejsca mocy: odnowienie −${Math.round((1 - game.dev.pl!.cd!) * 100)}%` : ''}${pat.bless ? ` · działa jeszcze ${mmss(pat.bless)}` : ''}${ready ? '' : ` · gotowa za ${mmss(pat.ready)}`}${d.target ? ' · wskaż miejsce na mapie' : ''} (klawisz B)`,
      poor: !ready, active: mode.k === 'pray' || pat.bless > 0,
      icon: () => svgIcon(pat.id === 'perun' ? 'piorun' : 'patron', '#ffd36a'),
      act: usePatron,
    };
  }

  // ---------- 0.62: kafelki badań, wyborów albo–albo, epoki i Biblioteki ----------
  /** Strona siatki badań budynku (0 albo 1), trzymana przez klienta. */
  const techPage: Partial<Record<BuildingKind, number>> = {};
  /** Pary albo–albo: krótka etykieta kafelka („Wybór: pobór”) i tytuł karty. */
  const GROUP_INFO: Record<string, { label: string; title: string }> = {
    w_lud: { label: 'pobór', title: 'Pobór: Zaciąg albo Pospolite ruszenie' },
    w_luk: { label: 'łuk', title: 'Łucznicy: Pawęże albo Długi łuk' },
    w_skarb: { label: 'skarb', title: 'Skarb: Mennica albo Kantor' },
    w_twierdza: { label: 'twierdza', title: 'Twierdze: Bastei albo Kasztelanie' },
  };
  /** Liczba z przecinkiem („1,7”). */
  const fmtN = (x: number, d = 1) => x.toFixed(d).replace('.', ',');
  /** Opis badania bez dopisku „Albo …” (karta wyboru pokazuje obie opcje obok siebie). */
  const infoOf = (t: TechId) => TECHS[t].info.replace(/\.? Albo [^.]*$/, '');
  type Bld = Game['buildings'][number];
  /** Kafelek badania: zbadane zostaje na polu jako przyciemnione „✓”, zablokowane z kłódką. */
  function techTile(b: Bld, t: TechId): Btn {
    const T = TECHS[t], P = game.player;
    if (P.techs.includes(t)) return { label: T.short ?? T.name, tip: `Zbadano. ${T.name}: ${infoOf(t)}`, done: true, tech: t, icon: () => techIcon(t), act: () => flashTip(`${T.name}: zbadano`) };
    const xn = needsOf(t), en = T.era ? game.dev.needs : [];
    const early = (T.epoch ?? 0) > game.dev.era, reqMiss = !!T.req && !P.techs.includes(T.req);
    const here = b.research === t, elsewhere = !here && game.buildings.some(o => o.team === game.me && o.research === t);
    return {
      label: T.short ?? T.name,
      // łańcuch i epoka są w liście „Czego brakuje” pod opisem
      tip: `${T.short && T.short !== T.name ? `${T.name}: ` : ''}${T.info}${techPreview(t, ' · ')}${elsewhere ? ' · trwa badanie w innym budynku' : ''}${here ? ' · trwa badanie (kliknij, by przerwać)' : ''}`,
      cost: T.cost, locked: reqMiss || early || xn.some(n => !n.ok) || en.some(n => !n.ok && n.k !== 'books' && n.k !== 'salt'), poor: !affordable(T.cost), active: here,
      tech: t, needs: [...en, ...xn], icon: () => techIcon(t),
      act: () => { if (here) send({ t: 'unresearch', bld: b.id }); else { send({ t: 'research', bld: b.id, tech: t }); audio.play('order', 0.6); } },
    };
  }
  /** Kafelek pary albo–albo: przed wyborem „Wybór: …” z kartą obu opcji, potem wybrana opcja (z „✓” po zbadaniu). */
  function choiceTile(b: Bld, g: string): Btn {
    const P = game.player, opts = TECH_LIST.filter(x => TECHS[x].group === g && (!TECHS[x].faction || TECHS[x].faction === P.faction));
    const got = opts.find(x => P.techs.includes(x));
    const gi = GROUP_INFO[g] ?? { label: opts.map(x => TECHS[x].short ?? TECHS[x].name).join('/'), title: opts.map(x => TECHS[x].name).join(' albo ') };
    if (got) { const tl = techTile(b, got); tl.tip = `Wybrano: ${TECHS[got].name} (${infoOf(got)}). ${opts.filter(x => x !== got).map(x => TECHS[x].name).join(', ')}: przepadło`; return tl; }
    const busy = opts.find(x => game.buildings.some(o => o.team === game.me && o.research === x));
    if (busy) return techTile(b, busy);
    const ep = Math.min(...opts.map(x => TECHS[x].epoch ?? 0)), early = ep > game.dev.era;
    return {
      label: `Wybór: ${gi.label}`, tip: `Albo–albo, raz na całą grę: ${opts.map(x => `${TECHS[x].name} (${infoOf(x)})`).join(' albo ')}; druga opcja przepadnie${early ? ` · wymaga epoki: ${EPOCHS[ep].name}` : ''}`,
      locked: early, choice: opts, icon: () => techIcon(opts[0]),
      act: () => choiceCard(b.id, opts, gi.title),
    };
  }
  /** Zamek, pole 4: przejście do następnej epoki (wymagania epoki w opisie). */
  function eraTile(b: Bld): Btn {
    const era = game.dev.era;
    if (era >= 4) return { label: 'Korona', tip: 'Twoje królestwo jest u szczytu potęgi (epoka Korona)', done: true, icon: () => svgIcon('korona', '#ffd36a'), act: () => { renderDev(true); modal(devBox, true); } };
    const tl = techTile(b, ERA_TECHS[era]);
    tl.label = EPOCHS[era + 1].name;
    tl.tip = `Epoka ${era + 2} z 5: ${EPOCHS[era + 1].name}. Odblokowuje: ${withShorts(EPOCHS[era + 1].info)}${tl.active ? ' · trwa badanie (kliknij, by przerwać)' : ''}`;
    tl.icon = () => svgIcon('korona', '#ffd36a');
    return tl;
  }
  /** Zamek, pole 5: doktryna Księstwa, potem Królestwa (karta trzech dróg); po obu: wybrana doktryna Królestwa ze „✓”. */
  function doctrineTile(b: Bld): Btn {
    const P0 = game.player;
    const open = (['dok2', 'dok3'] as const).filter(g => !TECH_LIST.some(x => TECHS[x].group === g && P0.techs.includes(x)));
    const busyG = open.find(g => TECH_LIST.some(x => TECHS[x].group === g && game.buildings.some(o => o.team === game.me && o.research === x)));
    const grp = busyG ?? open[0];
    if (!grp) { const last = TECH_LIST.find(x => TECHS[x].group === 'dok3' && P0.techs.includes(x))!; const tl = techTile(b, last); tl.icon = () => svgIcon('flaga', '#ffd36a'); return tl; }
    const opts = TECH_LIST.filter(x => TECHS[x].group === grp), ep = TECHS[opts[0]].epoch!;
    const busy = opts.find(x => game.buildings.some(o => o.team === game.me && o.research === x));
    return {
      label: busy ? TECHS[busy].short ?? TECHS[busy].name : 'Doktryna',
      tip: busy ? `Trwa badanie doktryny: ${TECHS[busy].name}${b.research === busy ? ' (kliknij, by przerwać)' : ''}` : `Doktryna ${ep === 2 ? 'Księstwa' : 'Królestwa'}: jedna z trzech na całą grę (${opts.map(x => TECHS[x].name).join(', ')})${ep > game.dev.era ? ` · wymaga epoki: ${EPOCHS[ep].name}` : ''}`,
      locked: ep > game.dev.era && !busy, active: !!busy && b.research === busy,
      icon: () => svgIcon('flaga', '#ffd36a'),
      act: () => { if (busy && b.research === busy) send({ t: 'unresearch', bld: b.id }); else if (!busy) doctrineCard(b.id, opts, ep); },
    };
  }
  /** Biblioteka, pola 0–1: „Skryba +” i „Wypuść n/m” (runda 12: wyraźne działanie, a nie kafelek stanu; wypuszcza po jednym skrybie,
   *  bez potwierdzenia: komenda unscribe). */
  function libraryCells(b: Bld, cells: (Btn | null)[]) {
    const lib = game.dev.lib, n = crewOf(b), cap = lib?.cap ?? (BUILDINGS.biblioteka.scribes ?? 2) + (game.dev.mo?.scribes ?? 0);
    const two = game.player.techs.includes('skryptorium');
    cells[0] = {
      label: 'Skryba +', tip: `Najbliższy wolny chłop idzie do Biblioteki pisać księgi (skrybowie ${n}/${cap}). Chłop dokłada 1 księgę na 120 s, kapłan i mnich ${two ? 'dwa razy' : 'półtora raza'} tyle: zaznacz go i kliknij Bibliotekę prawym przyciskiem. Skryba liczy się do ludności i jest bezpieczny w środku. Biblioteka pisze teraz ${lib ? fmtN(lib.rate) : '…'} księgi na minutę`,
      poor: n >= cap, icon: () => svgIcon('skryba', '#ffd36a'),
      act: () => { if (n >= cap) { flashTip(`Biblioteka jest pełna: ${n}/${cap} skrybów${cap < 4 ? ' (Uniwersytet: 4 miejsca)' : ''}`); return; } send({ t: 'scribe', bld: b.id }); audio.play('order', 0.6); },
    };
    cells[1] = {
      label: `Wypuść ${n}/${cap}`,
      tip: n ? `Wypuszcza jednego skrybę z Biblioteki (zostanie ${n - 1}/${cap}); każde stuknięcie to kolejny. Bez skrybów Biblioteka pisze sama, 1 księgę na 90 s` : `W Bibliotece nie ma skrybów (0/${cap}): Skryba + wysyła chłopa`,
      poor: !n, icon: () => svgIcon('wyjscie', '#ffd36a'),
      act: () => {
        if (!n) { flashTip('W Bibliotece nie ma skrybów: Skryba + wysyła chłopa'); return; }
        send({ t: 'unscribe', bld: b.id }); audio.play('order', 0.6);
        cmdSig = '';
      },
    };
  }
  /** Karta wyboru albo–albo (raz na całą grę): obie opcje z opisem, kosztem i wymaganiami; wybrana podświetlona, druga przekreślona. */
  function choiceCard(bld: number, opts: TechId[], title: string) {
    const ep = Math.min(...opts.map(x => TECHS[x].epoch ?? 0)), early = ep > game.dev.era;
    $('pickTitle').textContent = title;
    const txt = $('pickText'); txt.textContent = '';
    txt.append(el('span', { textContent: `Wybierasz jedną opcję na całą grę; druga przepadnie.${early ? ` Badanie zaczniesz w epoce: ${EPOCHS[ep].name}.` : ''}` }));
    let pick: TechId | null = null;
    const ok = $('pickOk') as HTMLButtonElement;
    const list = el('div', { className: 'dopts' });
    for (const t of opts) {
      const T = TECHS[t], pv = techPreview(t, ''), xn = needsOf(t);
      const o = el('button', { type: 'button', className: 'dopt' }, el('b', { textContent: T.name }), el('small', { textContent: `${infoOf(t)} · ${costText(T.cost)} · ${T.time} s` }),
        ...(pv ? [el('small', { className: 'pv', textContent: pv })] : []), ...xn.map(n => el('small', { className: n.ok ? 'nok' : 'nno', textContent: `${n.ok ? '✓' : '✗'} ${bezWiedzy(n.text)}` })));
      o.addEventListener('click', () => {
        pick = t; list.querySelectorAll('.dopt').forEach(x => { x.classList.toggle('on', x === o); x.classList.toggle('x', x !== o); });
        ok.disabled = early || !affordable(T.cost) || xn.some(n => !n.ok); ok.textContent = `Badaj: ${T.short ?? T.name}`;
      });
      list.append(o);
    }
    txt.append(list);
    ok.textContent = 'Wybierz'; ok.disabled = true;
    ok.onclick = () => { if (!pick) return; send({ t: 'research', bld, tech: pick }); audio.play('order', 0.6); modal($('pickBox'), false); };
    pickMore = 'Wybory albo–albo';
    modal($('pickBox'), true);
  }

  /** 0.63: karta run wieży (wielokrotnego użytku): trzy runy z opisem i kosztem; wybór zaklina broń żołnierzy przy wieży. */
  function runeCard(bld: number) {
    $('pickTitle').textContent = 'Runy na broń';
    const txt = $('pickText'); txt.textContent = '';
    txt.append(el('span', { textContent: `Runa trafia na broń wszystkich żołnierzy w promieniu ${RUNE_RADIUS} kafelków od wieży (koszt za każdego); żołnierz nosi jedną runę.` }));
    let pick: (typeof RUNE_LIST)[number] | null = null;
    const ok = $('pickOk') as HTMLButtonElement, list = el('div', { className: 'dopts' });
    for (const r of RUNE_LIST) {
      const d = RUNES[r];
      const o = el('button', { type: 'button', className: 'dopt' }, el('b', { textContent: d.name, style: `color:${d.color}` }), el('small', { textContent: `${d.info} · ${costText(d.cost)} za żołnierza` }));
      o.addEventListener('click', () => { pick = r; list.querySelectorAll('.dopt').forEach(x => x.classList.toggle('on', x === o)); ok.disabled = !affordable(d.cost); ok.textContent = `Zaklinaj: ${d.name}`; });
      list.append(o);
    }
    txt.append(list);
    ok.textContent = 'Zaklinaj'; ok.disabled = true;
    ok.onclick = () => { if (!pick) return; send({ t: 'rune', bld, rune: pick }); audio.play('order', 0.6); modal($('pickBox'), false); };
    pickMore = 'Wieża magów';
    modal($('pickBox'), true);
  }

  // ---------- 0.62: wymagania krzyżowe i „Czego brakuje” ----------
  /** Ukończone budynki gracza danego rodzaju (albo któregokolwiek z rodzajów). */
  const myDone = (...ks: BuildingKind[]) => game.buildings.filter(b => b.team === game.me && b.done && ks.includes(b.kind)).length;
  /** Budynki, w których bada się `t`. */
  const homesOf = (t: TechId) => (Object.keys(BUILDINGS) as BuildingKind[]).filter(k => BUILDINGS[k].research?.includes(t));
  type XNeed = Need & { tech?: TechId; bld?: BuildingKind };
  /** Wymagania krzyżowe badania z danych sesji (jak `techNeeds` w dev.ts; w grze sieciowej klient nie ma `Game`). */
  function needsOf(t: TechId): XNeed[] {
    const n = TECHS[t]?.needs;
    if (!n) return [];
    const P = game.player, out: XNeed[] = [];
    for (const x of n.techs ?? []) { const h = techHome(x); out.push({ text: `${TECHS[x].name}${h ? ` (${BUILDINGS[h].name})` : ''}`, ok: P.techs.includes(x), k: 'has', tech: x, bld: h ?? undefined }); }
    for (const [k, v] of Object.entries(n.bld ?? {}) as [BuildingKind, number][]) { const have = myDone(k); out.push({ text: `${bldCount(k, v)} (masz ${have})`, ok: have >= v, k: 'bld', bld: k }); }
    if (n.pop) out.push({ text: `ludność ${n.pop} (masz ${P.pop})`, ok: P.pop >= n.pop, k: 'pop' });
    // 0.63: trofeum (badania zwieńczające)
    if (n.trophy) out.push({ text: `Trofeum: ${TROPHIES[n.trophy].name} (${TROPHY_SHORT[n.trophy]})`, ok: !!P.trophies?.includes(n.trophy), k: 'trophy' });
    return out;
  }
  interface MissLine { depth: number; text: string; tech?: TechId; bld?: BuildingKind; /** 0.63: wiersz trofeum (0.68: i soli) otwiera zakładkę Wiedza */ act?: () => void; ic?: string }
  /** „Czego brakuje” rekurencyjnie: epoka, budynek, łańcuch w budynku, wymagania krzyżowe (z ich łańcuchami), liczby. Najwyżej `max` wierszy. */
  function missingTree(t: TechId, max = 6): { lines: MissLine[]; more: boolean } {
    const P = game.player, lines: MissLine[] = [], seen = new Set<string>();
    let more = false, epShown = 0;
    const push = (l: MissLine) => { if (seen.has(l.text)) return false; seen.add(l.text); if (lines.length >= max) { more = true; return false; } lines.push(l); return true; };
    const walk = (x: TechId, d: number) => {
      const T = TECHS[x], ep = T.epoch ?? 0;
      // epoka: tylko najwyższa (niższe wynikają z niej)
      if (ep > game.dev.era && ep > epShown) { epShown = ep; push({ depth: d, text: `Epoka ${EPOCHS[ep].name} (Zamek)`, bld: 'townhall' }); }
      const homes = homesOf(x);
      if (d > 0 && homes.length && !myDone(...homes)) push({ depth: d, text: `${BUILDINGS[homes[0]].name}: nie masz`, bld: homes[0] });
      const sub: TechId[] = [];
      if (T.req && !P.techs.includes(T.req)) sub.push(T.req);
      for (const y of T.needs?.techs ?? []) if (!P.techs.includes(y)) sub.push(y);
      for (const y of sub) { const h = techHome(y); if (push({ depth: d, text: `${TECHS[y].name}${h ? ` (${BUILDINGS[h].name})` : ''}`, tech: y, bld: h ?? undefined })) walk(y, d + 1); }
      for (const n of needsOf(x)) if (!n.ok && n.k !== 'has') push({ depth: d, text: bezWiedzy(n.text), bld: n.k === 'bld' ? n.bld : undefined, ...(n.k === 'trophy' ? { act: openKnowledge, ic: 'trofeum' } : n.k === 'salt' ? { act: openKnowledge, ic: 'sol' } : {}) });
    };
    walk(t, 0);
    return { lines, more };
  }
  /** Wiersz z budynkiem: zaznacza ten budynek, a gdy gracz go nie ma, otwiera menu budowy chłopa na właściwej stronie. */
  function goBld(k: BuildingKind) {
    hideTip(); modal(devBox, false);
    const mine = game.buildings.filter(b => b.team === game.me && b.kind === k), b = mine.find(o => o.done) ?? mine[0];
    if (b) { const sz = BUILDINGS[k].size; sel.units.clear(); sel.building = b.id; selectionChanged(); centerAt(b.x + sz / 2, b.y + sz / 2, game.world.height(b.x, b.y)); return; }
    const ps = game.units.filter(u => u.team === game.me && u.type === 'peasant' && u.hp > 0), p = ps.find(u => !u.moving && !u.working) ?? ps[0];
    if (!p) { flashTip(`Postaw: ${BUILDINGS[k].name} (nie masz chłopów)`); return; }
    sel.building = null; sel.units.clear(); sel.units.add(p.id); selectionChanged();
    const i = MENU.indexOf(k);
    if (i >= 0) buildPage = Math.floor(i / 10);
    // runda 12: od razu tryb stawiania (przycisk budynku podświetlony), a nie sama strona menu bez wyróżnienia
    const d = BUILDINGS[k], early = (d.epoch ?? 0) > game.dev.era;
    if (!early && (!d.limit || game.buildings.filter(o => o.team === game.me && o.kind === k).length < d.limit)) {
      mode = k === 'wall' ? { k: 'wall', start: null } : { k: 'place', kind: k };
      flashTip(`Postaw: ${d.name}: ${matchMedia('(pointer:coarse)').matches ? 'stuknij' : 'kliknij'} miejsce na mapie`);
    } else flashTip(`${d.name}: ${early ? `potrzebna epoka ${EPOCHS[d.epoch!].name}` : 'nie można teraz postawić'}`);
    cmdSig = '';
  }
  /** 0.63: okno Rozwój na zakładce „Wiedza” (księgi, sól, żupy, trofea). */
  function openKnowledge() { hideTip(); bookOpen = false; updateBookBox(); devTab = 'wiedza'; renderDev(true); modal(devBox, true); $('devBody').closest('.frame')?.scrollTo({ top: 0 }); }
  /** „Drzewo ↗”: okno Rozwój, zakładka drzewa badań, przewinięte do węzła i z zaznaczonym węzłem. */
  function openTree(t: TechId) {
    hideTip();
    devTab = 'badania'; treeSel = t; treeFocus = t;
    renderDev(true); modal(devBox, true);
  }

  function gridModel(): (Btn | null)[] {
    const cells: (Btn | null)[] = Array(12).fill(null);
    const b = sel.building !== null ? game.building(sel.building) : undefined;
    if (b) {
      if (b.team !== game.me || !b.done) return cells;
      const def = BUILDINGS[b.kind];
      if (b.kind === 'market') {
        const fair = game.director.world.some(w => w.kind === 'jarmark');
        const tr = game.dev.mo?.trade ?? 0.04 * game.dev.lv[1];
        const bp = (p: number) => tradeQuote(p, fair, tr).buy, sp = (p: number) => tradeQuote(p, fair, tr).sell;
        TRADE_RES.forEach((r, i) => {
          const price = game.market[i], gi = RES_LIST.indexOf(r);
          const lvl = price / BASE_PRICE[r], supply = lvl > 1.1 ? ` Teraz drogo (${Math.round((lvl - 1) * 100)}% ponad zwykłą cenę): w królestwach brakuje tego towaru.` : lvl < 0.9 ? ` Teraz tanio (${Math.round((1 - lvl) * 100)}% poniżej zwykłej ceny): w królestwach jest go pod dostatkiem.` : '';
          cells[i] = {
            label: `Kup ${RES_NAMES[r].toLowerCase()}`, tip: `${TRADE_LOT} za ${bp(price)} złota; każdy zakup podnosi cenę${fair ? ' (jarmark)' : ''}.${supply}`,
            cost: { gold: bp(price) }, poor: game.player.res.gold < bp(price),
            icon: () => svgIcon('buy', RES_COLOR[gi]), act: () => { send({ t: 'trade', bld: b.id, res: r, buy: true }); audio.play('order', 0.5); },
          };
          cells[4 + i] = {
            label: `Sprzedaj ${RES_NAMES[r].toLowerCase()}`, tip: `${TRADE_LOT} ${RES_GENITIVE[r]} za ${sp(price)} złota; każda sprzedaż obniża cenę${fair ? ' (jarmark)' : ''}.${supply}`,
            poor: game.player.res[r] < TRADE_LOT,
            icon: () => svgIcon('sell', RES_COLOR[gi]), act: () => { send({ t: 'trade', bld: b.id, res: r, buy: false }); audio.play('order', 0.5); },
          };
        });
        const hero = game.hero;
        // 0.63: druga strona Targu („Badania ▸”): badania 0–4, przedmioty 3–4 na polach 8–9; pole 10 przełącza strony
        const mpage = techPage.market ?? 0, mvis = (t: TechId) => (!TECHS[t].faction || TECHS[t].faction === game.player.faction) && (TECHS[t].epoch ?? 0) < game.dev.era + 2;
        const mt: TechId[] = [], mg = new Set<string>();
        for (const t of def.research ?? []) { const g = TECHS[t].group; if (!mvis(t) || (g && mg.has(g))) continue; if (g) mg.add(g); mt.push(t); }
        const mbusy = !!b.research && (def.research ?? []).includes(b.research);
        if (mpage) {
          for (let i = 0; i < 8; i++) cells[i] = null;
          mt.slice(0, 8).forEach((t, i) => { const g = TECHS[t].group; cells[i] = g ? choiceTile(b, g) : techTile(b, t); });
        }
        MARKET_ITEMS.forEach((it, i) => {
          if ((i < 2) === !!mpage) return;
          const d = ITEMS[it];
          const ic: Cost = Object.fromEntries(Object.entries(d.cost ?? {}).map(([r, v]) => [r, Math.round(v! * (fair ? 0.7 : 1))]));
          cells[8 + (i % 2)] = {
            label: d.name.split(' ').some(w => w.length > 11) ? d.name.split(' ')[0] : d.name, tip: `${d.name}: ${d.info} · dla bohatera${hero ? '' : ' (najpierw wyszkol go w zamku)'}${fair ? ' · jarmark −30%' : ''}`, cost: ic, poor: !hero || hero.items.length >= HERO_SLOTS || !affordable(ic),
            icon: () => svgIcon('item', d.color), act: () => { send({ t: 'buyitem', bld: b.id, item: it }); audio.play('order', 0.5); },
          };
        });
        if (mt.length) cells[10] = {
          label: mpage ? 'Wróć' : 'Badania ▸', tip: mpage ? 'Wróć do handlu' : `Badania Targu: ${mt.map(t => TECHS[t].group ? `Wybór: ${GROUP_INFO[TECHS[t].group!]?.label ?? '…'}` : TECHS[t].short ?? TECHS[t].name).join(', ')} oraz amulet i buty dla bohatera`,
          active: !mpage && mbusy, icon: () => svgIcon(mpage ? 'back' : 'more'), act: () => { techPage.market = mpage ? 0 : 1; cmdSig = ''; },
        };
        if (mbusy && !game.dev.lg) cells[11] = { label: 'Przerwij', tip: `Przerwij badanie: ${TECHS[b.research!].name} (zwrot kosztów)`, icon: () => svgIcon('cancel'), act: () => send({ t: 'unresearch', bld: b.id }) };
        if (b.team === game.me && b.done && game.dev.lg) cells[12 - 1] = {
          label: 'Pogłoska', tip: `Kupcy opowiedzą, co słychać w krainie (${RUMOUR_COST} złota; kupcy mówią prawdę cztery razy na pięć)`, cost: { gold: RUMOUR_COST }, poor: game.player.res.gold < RUMOUR_COST,
          icon: () => svgIcon('pogloska', '#f2d46a'), act: () => { send({ t: 'rumour' }); audio.play('order', 0.5); },
        };
        return cells;
      }
      const faith = game.dev.dyn?.faith ?? null;
      if (b.kind === 'swiatynia' && b.team === game.me && b.done && !faith && game.dev.dyn) {
        FAITH_LIST.forEach((f, i) => {
          cells[i] = { label: FAITHS[f].name, tip: `Wybór wiary (raz na całą grę): ${FAITHS[f].info}`, icon: () => svgIcon(f === 'dawni' ? 'wilki' : 'leczenie', '#ffd36a'), act: () => faithCard(f) };
        });
        crusadeCell(b, cells);
        return cells;
      }
      const trains = (def.trains || []).filter(t => canTrain(t, game.player.faction) || (!!b.fac && canTrain(t, b.fac)) || (b.kind === 'swiatynia' && faith && FAITHS[faith].unit === t));
      const hasHero = !!game.hero || game.units.some(u => u.team === game.me && UNITS[u.type].hero) || game.buildings.some(o => o.team === game.me && o.queue.some(q => UNITS[q].hero));
      trains.forEach((t, i) => {
        const hero = !!UNITS[t].hero;
        const needT = UNITS[t].tech && game.mode !== 'bitwa' && !game.player.techs.includes(UNITS[t].tech!) ? UNITS[t].tech! : null;
        const locked = (UNITS[t].epoch ?? 0) > game.dev.era || !!needT, uc = unitCost(t, game.dev.mo);
        cells[i] = {
          label: UNITS[t].name, tip: (UNITS[t].info ?? '') + siegeNote(t) + counterText(t) + (hero ? ` · bohater: czary ${UNITS[t].hero!.map(x => SPELLS[x].name).join(', ')}; jeden naraz` : '') + ((UNITS[t].epoch ?? 0) > game.dev.era ? ` · wymaga epoki: ${EPOCHS[UNITS[t].epoch!].name}` : '') + (needT ? ` · wymaga badania: ${chainText(needT)}` : ''),
          cost: uc, locked, poor: !affordable(uc) || (hero && hasHero),
          icon: () => icon('unit', t), act: () => { send({ t: 'train', bld: b.id, unit: t }); audio.play('order', 0.6); },
        };
      });
      crusadeCell(b, cells);
      if (b.kind === 'swiatynia' && faith) patronCells(cells);
      // umocnienie: wypuszczenie załogi
      if (def.crew) {
        const n = crewOf(b);
        cells[10] = { label: 'Wycieczka', tip: `Wycieczka: załoga wychodzi, bije wroga w promieniu 14 kafelków i sama wraca (po 40 s, gdy wróg zniknie albo gdy żołnierz jest ciężko ranny)`, poor: !n, icon: () => svgIcon('szarza'), act: () => { if (n) { send({ t: 'sortie', bld: b.id }); audio.play('order', 0.6); } } };
        cells[11] = { label: `Załoga (${n})`, tip: `Załoga: ${n} / ${def.crew}. Żołnierze w środku dokładają strzały (strzelec: 1, wojownik: pół) i leczą rany. Wejście: zaznacz wojsko i kliknij PPM na umocnienie. Kliknij tu, by wypuścić załogę`, poor: !n, icon: () => svgIcon('army'), act: () => { if (n) send({ t: 'ungarrison', bld: b.id }); } };
      }
      // 0.62 (§11.1): badania w STAŁEJ kolejności (jak w liście budynku), zbadane zostają na swoim polu jako „✓”,
      // pary albo–albo jako jeden kafelek „Wybór”, a gdy się nie mieszczą: strony (1: szkolenie i wcześniejsze epoki, 2: nadmiar).
      // Badania z epok o 2 i więcej wyżej są ukryte i nie zajmują pól (runda 12: kolejność według epoki, więc odsłonięte dochodzą na koniec).
      const P0 = game.player, era = game.dev.era;
      if (b.kind === 'biblioteka') libraryCells(b, cells);
      if (b.kind === 'wieza') {
        // mikstury i zwoje dla bohatera (pola 1–3); 0.63: runy jako jeden kafelek „Runy ▸” (pole 8) z kartą wyboru,
        // ustawione PRZED badaniami: badania biorą tylko wolne pola, a druga strona czyści 0–9
        const hero = game.hero;
        TOWER_ITEMS.forEach((it, i) => {
          const d = ITEMS[it];
          cells[1 + i] = {
            label: d.name, tip: `${d.info} · dla bohatera${hero ? '' : ' (najpierw wyszkol go w zamku)'}; użyjesz go z jego paska przedmiotów`, cost: d.cost, poor: !hero || hero.items.length >= HERO_SLOTS || !affordable(d.cost ?? {}),
            icon: () => svgIcon('item', d.color), act: () => { send({ t: 'buyitem', bld: b.id, item: it }); audio.play('order', 0.5); },
          };
        });
        if (game.player.techs.includes('runy')) cells[8] = {
          label: 'Runy ▸', tip: `Zaklina broń żołnierzy w promieniu ${RUNE_RADIUS} kafelków od wieży: ${RUNE_LIST.map(r => RUNES[r].name).join(', ')} (karta wyboru; każdy żołnierz nosi jedną runę)${game.player.techs.includes('runy2') ? ' · Runy mistrzowskie: o połowę taniej' : ''}`,
          icon: () => svgIcon('runa', '#c9a0ff'), act: () => runeCard(b.id),
        };
      }
      if (b.kind === 'townhall') { cells[4] = eraTile(b); cells[5] = doctrineTile(b); }
      const vis = (t: TechId) => { const T = TECHS[t]; return !T.era && !(T.group ?? '').startsWith('dok') && (!T.faith || T.faith === faith) && (!T.faction || T.faction === P0.faction); };
      const tiles: { t: TechId; grp?: string; ep: number }[] = [], groups = new Set<string>();
      for (const t of def.research ?? []) {
        if (!vis(t)) continue;
        const g = TECHS[t].group;
        if (g) { if (groups.has(g)) continue; groups.add(g); }
        tiles.push({ t, grp: g, ep: Math.min(...(g ? TECH_LIST.filter(x => TECHS[x].group === g) : [t]).map(x => TECHS[x].epoch ?? 0)) });
      }
      const tileBtn = (x: typeof tiles[number]): Btn | null => x.grp ? choiceTile(b, x.grp) : techTile(b, x.t);
      if (b.kind === 'swiatynia') {
        // patroni zajmują 4–7, moc patrona 8, krucjata 10, pielgrzymka 11: badania wiary na 2, 3 i 9
        const sh = tiles.filter(x => x.ep < era + 2);
        [2, 3, 9].forEach((at, i) => { if (sh[i] && !cells[at]) cells[at] = tileBtn(sh[i]); });
      } else if (tiles.length) {
        // runda 12: kolejność według epoki (w epoce: jak w liście budynku), badania z epok o 2 i więcej wyżej ukryte i NIE zajmują pól:
        // nowo odsłonięte badania zawsze dochodzą na koniec, więc nic się nie przesuwa, a strona 1 jest pełna (bez dziur);
        // strona 2 to tylko nadmiar. Szkolenie: badania od drugiego rzędu, chyba że od pierwszego wolnego pola wszystkie zmieszczą się na jednej stronie.
        const all = tiles.map((x, i) => ({ x, i })).sort((p, q) => p.x.ep - q.x.ep || p.i - q.i).map(o => o.x);
        const shown = all.filter(x => x.ep < era + 2);
        const last = def.crew ? 9 : 10, free = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i).filter(i => !cells[i]);
        let start = b.kind === 'townhall' ? 6 : b.kind === 'biblioteka' ? 2 : trains.length ? Math.max(4, trains.length) : 0;
        if (trains.length && trains.length < start && b.kind !== 'townhall' && all.length > free(start, last).length && all.length <= free(trains.length, last).length) start = trains.length;
        const one = free(start, last);
        if (shown.length <= one.length) shown.forEach((x, i) => { cells[one[i]] = tileBtn(x); });
        else {
          // kilka stron (0.63: do trzech): pole 10 to „Dalej 1/3” → „Dalej 2/3” → „Wróć”, pole 11 zostaje dla „Przerwij”
          const s1 = free(start, 9), pages = [shown.slice(0, s1.length)];
          for (let i = s1.length; i < shown.length; i += 10) pages.push(shown.slice(i, i + 10));
          const n = pages.length;
          let page = techPage[b.kind] ?? 0;
          if (page >= n) page = 0;
          const busyOn = (list: typeof tiles) => list.some(x => (x.grp ? TECH_LIST.filter(y => TECHS[y].group === x.grp) : [x.t]).includes(b.research as TechId));
          if (page === 0) pages[0].forEach((x, i) => { cells[s1[i]] = tileBtn(x); });
          else {
            // dalsze strony: same badania z nadmiaru od pola 0 (bez szkolenia i bez pól stałych: epoka i doktryna są na stronie 1)
            for (let i = 0; i < 10; i++) cells[i] = null;
            pages[page].forEach((x, i) => { cells[i] = tileBtn(x); });
          }
          const nameOf = (x: typeof tiles[number]) => x.grp ? `Wybór: ${GROUP_INFO[x.grp]?.label ?? '…'}` : TECHS[x.t].short ?? TECHS[x.t].name;
          const last = page === n - 1;
          cells[10] = {
            label: last ? 'Wróć' : `Dalej ${page + 1}/${n}`,
            tip: last ? `Strona 1/${n}: szkolenie i pierwsze badania` : `Strona ${page + 2}/${n}: ${pages[page + 1].map(nameOf).join(', ')}`,
            active: pages.some((pg, i) => i !== page && busyOn(pg)),
            icon: () => svgIcon(last ? 'back' : 'more'),
            act: () => { techPage[b.kind] = last ? 0 : page + 1; cmdSig = ''; },
          };
        }
      }
      // Anuluj/Przerwij tylko na WOLNYM polu (pole 11, a gdy zajęte: pierwsze wolne od 9 w dół; pole 10 to strony);
      // przy pełnej siatce nie zasłania niczego: trwające badanie przerywa też jego własne pole, kolejkę Backspace
      const stopAt = [11, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0].find(i => !cells[i]);
      if (stopAt !== undefined && b.queue.length) cells[stopAt] = { label: 'Anuluj', tip: 'Anuluj ostatnią jednostkę w kolejce (Backspace)', icon: () => svgIcon('cancel'), act: () => send({ t: 'cancel', bld: b.id }) };
      else if (stopAt !== undefined && b.research) cells[stopAt] = { label: 'Przerwij', tip: `Przerwij badanie: ${TECHS[b.research].name} (zwrot kosztów)`, icon: () => svgIcon('cancel'), act: () => send({ t: 'unresearch', bld: b.id }) };
      if (b.done && b.hp < b.maxHp && b.team === game.me) {
        const rc = repairCostOf(b.kind);
        // naprawa na pierwszym naprawdę wolnym polu, liczonym na końcu; gdy siatka pełna, zastępuje „Przerwij” (badanie przerywa też jego pole)
        const free = [11, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 10].find(i => !cells[i]) ?? (stopAt !== undefined && (b.research || b.queue.length) ? stopAt : undefined);
        if (free !== undefined) cells[free] = {
          label: 'Napraw', tip: `Wysyła do naprawy trzech najbliższych chłopów (oderwanych od pracy). Każde 10% życia kosztuje ${costText(rc)}. Możesz też zaznaczyć chłopów i kliknąć budynek prawym przyciskiem.`,
          cost: rc, poor: !affordable(rc), icon: () => svgIcon('naprawa'),
          act: () => {
            const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
            const ps = game.units.filter(u => u.team === game.me && UNITS[u.type].gatherer && u.hp > 0).sort((a, c) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(c.x - cx, c.y - cy)).slice(0, 3);
            if (!ps.length) { flashTip('Nie masz chłopów do naprawy'); return; }
            send({ t: 'help', ids: ps.map(u => u.id), bld: b.id }); audio.play('order', 0.6);
          },
        };
      }
      return cells;
    }
    const us = selUnits();
    if (!us.length) return cells;
    if (us.some(u => u.type === 'peasant')) {
      // budynków jest więcej niż miejsc w siatce: dwie strony (10 na pierwszej, reszta na drugiej)
      const PAGE = 10, pages = Math.ceil(MENU.length / PAGE);
      if (buildPage >= pages) buildPage = 0;
      cells[10] = {
        label: buildPage ? 'Wróć' : `Dalej 1/${pages}`, tip: buildPage ? 'Strona 1: domy, gospodarka, wojsko i Biblioteka' : `Strona 2/${pages}: ${MENU.slice(PAGE).map(k => BUILDINGS[k].short ?? BUILDINGS[k].name).join(', ')}`,
        icon: () => svgIcon(buildPage ? 'back' : 'more'), act: () => { buildPage = (buildPage + 1) % pages; cmdSig = ''; },
      };
      MENU.slice(buildPage * PAGE, buildPage * PAGE + PAGE).forEach((k, i) => {
        const d = BUILDINGS[k];
        // 0.62: limit (Biblioteka: jedna na gracza, także w budowie) i odbudowa za pół ceny
        const have = d.limit ? game.buildings.filter(o => o.team === game.me && o.kind === k).length : 0, full = !!d.limit && have >= d.limit;
        const cost = bldCost(k), half = cost !== d.cost;
        const locked = (d.epoch ?? 0) > game.dev.era || full;
        cells[i] = {
          label: d.short ?? d.name, tip: `${d.short ? `${d.name}: ` : ''}${(d.epoch ?? 0) > game.dev.era ? `${d.info} · wymaga epoki: ${EPOCHS[d.epoch!].name}` : d.info}${d.limit ? ` · najwyżej ${d.limit} na gracza` : ''}${full ? ` · masz już: ${d.name}${game.buildings.some(o => o.team === game.me && o.kind === k && !o.done) ? ' (w budowie)' : ''}` : ''}${half && !full ? ' · odbudowa za pół ceny (badania zostają: odbudowana Biblioteka z Uniwersytetem jest od razu Uniwersytetem)' : ''}`,
          cost, locked, poor: !affordable(cost),
          active: (mode.k === 'place' && mode.kind === k) || (mode.k === 'wall' && k === 'wall'),
          icon: () => (k === 'wall' ? svgIcon('wall') : k === 'gate' ? svgIcon('gate') : icon('bld', k)),
          act: () => { if (full) { flashTip(`Masz już: ${d.name} (najwyżej ${d.limit} na gracza)`); return; } if (locked) { flashTip(`${d.name}: potrzebna epoka ${EPOCHS[d.epoch!].name}. Przejście do epoki zbadasz w zamku (okno „Rozwój”).`); return; } mode = k === 'wall' ? { k: 'wall', start: null } : { k: 'place', kind: k }; cmdSig = ''; },
        };
      });
    }
    const h = us.find(u => u.team === game.me && UNITS[u.type].hero);
    if (h && !us.some(u => u.type === 'peasant')) {
      const info = game.hero && game.hero.id === h.id ? game.hero : null;
      const hs = info?.learn ? [...UNITS[h.type].hero!, info.learn] : UNITS[h.type].hero!;
      hs.forEach((sp, i) => {
        const d = SPELLS[sp], cd = info ? info.scd[i] : 0, mana = info ? info.mana : 0;
        cells[i] = {
          label: d.name + (cd > 0 ? ` ${Math.ceil(cd)} s` : ''), tip: `${d.info} · ${d.mana} many, odnowienie ${d.cd} s${d.target === 'point' ? ' · wskaż miejsce' : d.target === 'unit' ? ' · wskaż wroga' : ''}`,
          poor: cd > 0 || mana < d.mana, active: mode.k === 'cast' && mode.spell === sp,
          icon: () => svgIcon(sp, '#9cc4ff'),
          act: () => {
            if (d.target === 'self') { send({ t: 'cast', id: h.id, spell: sp }); audio.play('order', 0.6); }
            else { mode = { k: 'cast', id: h.id, spell: sp }; cmdSig = ''; }
          },
        };
      });
      (info?.items ?? []).forEach((it, i) => {
        const use = ITEMS[it].use;
        cells[4 + i] = {
          label: ITEMS[it].name, tip: `${ITEMS[it].info} · ${use ? 'kliknij, by użyć' : 'kliknij, by upuścić'}`, icon: () => svgIcon('item', ITEMS[it].color),
          act: () => { send(use ? { t: 'useitem', id: h.id, slot: i } : { t: 'dropitem', id: h.id, slot: i }); if (use) audio.play('order', 0.6); },
        };
      });
    }
    // czarodzieje: czary zbadane w wieży (rzucają też sami); z kilku rzuca ten, kto ma manę
    const casters = us.filter(u => u.team === game.me && UNITS[u.type].caster);
    if (casters.length && !h) {
      const known = TOWER_SPELLS.filter(([t]) => game.player.techs.includes(t)).map(([, sp]) => sp);
      const lg = game instanceof LocalSession ? game.game : null;
      known.forEach((sp, i) => {
        const d = SPELLS[sp];
        const ready = lg ? casters.filter(u => u.mana >= d.mana && u.scd[i] <= 0).length : null;
        // drugi rząd (A S D F): pierwszy zajmują patrol, straż i przejęcie
        cells[4 + i] = {
          label: d.name + (ready !== null ? ` (${ready})` : ''), tip: `${d.info} · ${d.mana} many, odnowienie ${d.cd} s · rzuca czarodziej, który ma manę${d.target === 'point' ? ' · wskaż miejsce' : d.target === 'unit' ? ' · wskaż wroga' : ''}. Czarodzieje rzucają też sami, gdy jest okazja`,
          poor: ready === 0, active: mode.k === 'cast' && mode.spell === sp, icon: () => svgIcon(sp, '#c9a4ff'),
          act: () => { mode = { k: 'cast', id: casters[0].id, spell: sp, ids: casters.map(u => u.id) }; cmdSig = ''; },
        };
      });
      if (!known.length) cells[4] = { label: 'Brak czarów', tip: 'Czary czarodziejów bada się w wieży magów', poor: true, icon: () => svgIcon('tech'), act: () => flashTip('Czary czarodziejów zbadasz w wieży magów') };
    }
    const soldiers = us.filter(u => u.team === game.me && !UNITS[u.type].gatherer && !UNITS[u.type].animal && !UNITS[u.type].civil);
    if (soldiers.length) {
      const st = soldiers[0].stance ?? 0;
      const STANCES = ['Agresywna', 'Obronna', 'W miejscu'];
      const STANCE_TIP = ['goni każdego wroga, którego zobaczy', 'walczy, ale nie odchodzi dalej niż 7 kafelków od swojego miejsca', 'nie rusza się; bije tylko to, co ma w zasięgu'];
      cells[8] = {
        label: STANCES[st], tip: `Postawa: ${STANCES[st].toLowerCase()} (${STANCE_TIP[st]}). Kliknij, by zmienić na: ${STANCES[(st + 1) % 3].toLowerCase()}`,
        active: st !== 0, icon: () => svgIcon(st === 0 ? 'amove' : st === 1 ? 'army' : 'stop'),
        act: () => { send({ t: 'stance', ids: soldiers.map(u => u.id), s: (st + 1) % 3 }); for (const u of soldiers) u.stance = (st + 1) % 3; cmdSig = ''; },
      };
      const CYCLE: (Formation | null)[] = [null, ...FORMS];
      const fi = CYCLE.indexOf(formation), next = CYCLE[(fi + 1) % CYCLE.length];
      cells[9] = {
        label: formation ? FORM_INFO[formation].name : 'Bez szyku',
        tip: `Szyk: ${formation ? `${FORM_INFO[formation].name} (${FORM_INFO[formation].info})` : 'brak (każdy na najbliższe wolne miejsce)'}. Premie działają, póki żołnierz ma w szyku co najmniej dwóch sąsiadów. Z przodu piechota i jazda, z tyłu strzelcy. Kliknięcie ustawia oddział od razu w miejscu. Następny: ${next ? FORM_INFO[next].name : 'bez szyku'}`,
        active: !!formation, icon: () => svgIcon('szyk'),
        act: () => {
          formation = next; cmdSig = '';
          // od razu w szyk, frontem tam, gdzie patrzy większość oddziału
          if (soldiers.length >= 2) {
            const cx = soldiers.reduce((s, u) => s + u.x, 0) / soldiers.length, cy = soldiers.reduce((s, u) => s + u.y, 0) / soldiers.length;
            const votes = Array(8).fill(0); for (const u of soldiers) votes[u.dir & 7]++;
            const [fx, fy] = FACE[votes.indexOf(Math.max(...votes))];
            send({ t: 'move', ids: soldiers.map(u => u.id), x: Math.floor(cx + fx * 2), y: Math.floor(cy + fy * 2), ...(next ? { form: next } : {}) });
          }
        },
      };
      if (!h && !us.some(u => u.type === 'peasant')) {
        cells[0] = { label: 'Patrol', tip: 'Patrol: wskaż punkt; oddział chodzi tam i z powrotem i bije wrogów po drodze', active: mode.k === 'patrol', icon: () => svgIcon('patrol'), act: () => { mode = { k: 'patrol' }; cmdSig = ''; } };
        cells[1] = { label: 'Straż', tip: 'Straż: wskaż swoją jednostkę albo budynek; oddział trzyma się przy nim i broni go', active: mode.k === 'guard', icon: () => svgIcon('army'), act: () => { mode = { k: 'guard' }; cmdSig = ''; } };
        cells[2] = { label: 'Przejmij', tip: 'Przejmij wrogi budynek: wskaż go. Oddział osłabia go do 1/3 życia (nie burzy), potem zajmuje, gdy w pobliżu nie ma obrońców. Im więcej żołnierzy przy murach, tym szybciej. Zdobyte koszary szkolą też jednostki frakcji wroga', active: mode.k === 'capture', icon: () => svgIcon('flaga'), act: () => { mode = { k: 'capture' }; cmdSig = ''; } };
      }
    }
    if (us.some(u => !UNITS[u.type].gatherer && !UNITS[u.type].animal && !UNITS[u.type].civil)) {
      cells[10] = { label: 'Atak', tip: 'Atak w marszu: idź i walcz po drodze ze wszystkim, co napotkasz', active: mode.k === 'amove', icon: () => svgIcon('amove'), act: () => { mode = { k: 'amove' }; cmdSig = ''; } };
    }
    // transportowce: wysadzenie tu, gdzie stoją (na najbliższy brzeg do 3 kafelków)
    const ships = us.filter(u => UNITS[u.type].capacity);
    if (ships.length) {
      const n = ships.reduce((s, u) => s + cargoOf(u), 0);
      cells[3] = { label: `Wysadź (${n})`, tip: `Wysadź wojsko z pokładu na najbliższy brzeg (do 3 kafelków). Wsiadanie: zaznacz oddział i kliknij PPM na kogę. Rejs z wysadzeniem: zaznacz kogę z wojskiem i kliknij PPM na ląd`, icon: () => svgIcon('flaga'), act: () => send({ t: 'unload', ids: ships.map(u => u.id), x: -1, y: -1 }) };
    }
    cells[11] = { label: 'Stój', tip: 'Przerwij rozkaz', icon: () => svgIcon('stop'), act: () => send({ t: 'stop', ids: us.map(u => u.id) }) };
    // salwa (doktryna strzelecka): na pierwszym wolnym polu, liczonym na końcu (wcześniej nadpisywały ją Atak i Stój)
    const archers = us.filter(u => u.team === game.me && volleyable(u.type));
    if (archers.length && game.dev.mo?.volley) {
      const left = game.dev.vo ?? 0, at = [3, 7, 6, 5, 4, 2, 1, 0, 9, 8].find(i => !cells[i]);
      if (at !== undefined) cells[at] = {
        label: left > 0 ? `Salwa ${left}s` : 'Salwa', tip: `Salwa (doktryna strzelecka): ${archers.length} strzelców strzela od razu i przez ${VOLLEY_TIME} s ma +30% ataku; odnowienie ${VOLLEY_CD} s${left > 0 ? ` · gotowa za ${left} s` : ''}`,
        poor: left > 0, icon: () => svgIcon('salwa'), act: () => { if (left <= 0) { send({ t: 'volley', ids: archers.map(u => u.id) }); audio.play('order', 0.6); } },
      };
    }
    return cells;
  }

  /** 0.70: przycisk niedostępny brzmi inaczej niż rozkaz: kłódka (epoka, badanie, wymagania) = zgrzyt zamka, brak surowców = sakiewka. */
  function denySfx(b: Btn) {
    if (b.done || b.active) return;
    if (b.locked) audio.deny('locked');
    else if (b.cost && !affordable(b.cost)) audio.deny('poor');
    else if (b.poor) audio.deny('locked');
  }

  function updateGrid() {
    // runda 12: w trybie stawiania na telefonie panel Misji chowa się (komunikat „Postaw: …” nie ląduje na nim)
    document.body.classList.toggle('placing', mode.k === 'place' || mode.k === 'wall');
    const m = gridModel();
    const sig = JSON.stringify(m.map(b => b && [b.label, b.poor, b.locked, b.active, b.done, b.cost && affordable(b.cost), b.needs?.map(n => n.ok)])) + myColor();
    if (sig === cmdSig) return;
    cmdSig = sig;
    grid = m;
    const coarse = matchMedia('(pointer:coarse)').matches;
    cmdBox.replaceChildren(...m.map((b, i) => {
      if (!b) return el('button', { type: 'button', className: 'empty', tabIndex: -1 });
      const e = el('button', { type: 'button', className: `${b.done ? 'done' : b.locked ? 'locked' : b.poor ? 'poor' : ''} ${b.active ? 'active' : ''}${b.choice ? ' choice' : ''}`, title: '' },
        b.icon(), ...tierMark(b.tech), el('kbd', { textContent: (GRID_KEYS[i] ?? '').toUpperCase() }), el('span', { className: `lb${lw(b.label)}`, textContent: b.label }));
      if (b.done) e.append(el('span', { className: 'ok', textContent: '✓' }));
      else if (b.locked && !b.active) { const k = svgIcon('klodka'); k.classList.add('lock'); e.append(k); }
      else if (b.cost?.ksiegi || b.cost?.sol) { const k = b.cost.sol ? svgIcon('sol', SALT_COLOR) : svgIcon('ksiega', '#ffd36a'); k.classList.add('bkb'); e.append(k); }
      e.setAttribute('aria-label', `${b.label}${b.cost ? ', ' + costText(b.cost) : ''}`);
      // dotyk: przytrzymanie palca pokazuje opis (bez wykonania; zostaje do stuknięcia poza nim), zwykłe stuknięcie działa jak klik.
      // Stan przytrzymania jest wspólny dla siatki (pole i), więc przebudowa siatki w trakcie nie gubi opisu ani nie zamienia go w klik.
      // runda 12: przy przyciętym wątku (setTimeout spóźniony) puszczenie po ≥ 400 ms też jest przytrzymaniem: opis zamiast wykonania
      e.addEventListener('click', () => {
        if (gridHeld === i) { gridHeld = -1; gridDownAt = 0; return; }
        const held = coarse && gridDownAt > 0 && performance.now() - gridDownAt >= 400;
        gridDownAt = 0;
        if (held) { clearTimeout(gridTimer); const cb = grid[i] ?? b, ce = (cmdBox.children[i] as HTMLElement | undefined) ?? e; tipFor(cb, ce.getBoundingClientRect(), true); return; }
        denySfx(b); b.act(); updateGrid();
      });
      if (!coarse) {
        e.addEventListener('pointerenter', () => tipFor(b, e.getBoundingClientRect(), false));
        e.addEventListener('pointerleave', () => hideTipSoon());
      } else {
        e.addEventListener('pointerdown', () => {
          gridHeld = -1; clearTimeout(gridTimer); gridDownAt = performance.now();
          gridTimer = window.setTimeout(() => { const cb = grid[i], ce = cmdBox.children[i] as HTMLElement | undefined; if (!cb || !ce) return; gridHeld = i; tipFor(cb, ce.getBoundingClientRect(), true); }, 450);
        });
        for (const ev of ['pointerup', 'pointercancel']) e.addEventListener(ev, () => clearTimeout(gridTimer));
        e.addEventListener('contextmenu', ev => ev.preventDefault());
      }
      return e;
    }));
    if (!tipPinned && !tipHover) tip.style.display = 'none';
  }
  // ---------- opis przycisku (0.62: wymagania, „Czego brakuje”, „Drzewo ↗”) ----------
  /** Opis przypięty (telefon: do stuknięcia poza nim) i wskaźnik nad opisem (komputer: można w nim kliknąć). */
  let tipPinned = false, tipHover = false, tipHide = 0, gridHeld = -1, gridTimer = 0, gridDownAt = 0;
  function hideTip() { clearTimeout(tipHide); tip.style.display = 'none'; tip.classList.remove('act'); tipPinned = false; tipHover = false; }
  function hideTipSoon() { clearTimeout(tipHide); tipHide = window.setTimeout(() => { if (!tipHover) hideTip(); }, 260); }
  for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, () => clearTimeout(gridTimer), true);
  tip.addEventListener('pointerenter', () => { tipHover = true; clearTimeout(tipHide); });
  tip.addEventListener('pointerleave', () => { tipHover = false; if (!tipPinned) hideTipSoon(); });
  document.addEventListener('pointerdown', ev => {
    if (tip.style.display !== 'none' && !tip.contains(ev.target as Node)) hideTip();
    // okienko ksiąg: zamyka je stuknięcie poza nim (poza żetonem, który sam je przełącza)
    if (bookOpen && !$('bookBox').contains(ev.target as Node) && !(ev.target as HTMLElement).closest?.('[data-act=rare]')) { bookOpen = false; updateBookBox(); }
  }, true);
  /** Koszt z ikonami: brakujący surowiec (także księgi) na czerwono. */
  function costLine(c: TechCost, cls = 'cost'): HTMLElement {
    const s = el('small', { className: cls });
    (Object.keys(c) as (Res | Rare)[]).filter(r => c[r]).forEach((r, i) => {
      if (i) s.append(', ');
      if (isRare(r)) {
        const have = game.player.rare?.[r] ?? 0, ic = r === 'sol' ? svgIcon('sol', SALT_COLOR) : svgIcon('ksiega', '#ffd36a'); ic.classList.add('bk'); if (r === 'sol') ic.classList.add('sl');
        s.append(el('span', { className: `rk${have < c[r]! ? ' miss' : ''}`, title: `${RARE_GENITIVE[r]}: ${c[r]} (masz ${Math.floor(have)})` }, ic, r === 'sol' ? saltText(c[r]!) : booksText(c[r]!)));
      } else s.append(el('span', { className: game.player.res[r] < (c[r] ?? 0) ? 'miss' : '', textContent: costText({ [r]: c[r] }) }));
    });
    return s;
  }
  /** Lista „Czego brakuje” (wiersz z budynkiem to stuknięcie: zaznacza budynek albo otwiera menu budowy). */
  function missingList(t: TechId): HTMLElement | null {
    const { lines, more } = missingTree(t);
    if (!lines.length) return null;
    const box = el('div', { className: 'lack' }, el('b', { textContent: 'Czego brakuje:' }));
    for (const l of lines) {
      const row = el(l.bld || l.act ? 'button' : 'span', { className: `ml${l.ic ? ' tro' : ''}`, style: `padding-left:${4 + l.depth * 12}px`, textContent: `${l.depth ? '← ' : ''}✗ ${l.text}` });
      if (l.ic) row.prepend(svgIcon(l.ic, '#ffb070'));
      if (l.act) { (row as HTMLButtonElement).type = 'button'; row.title = 'Jak zdobyć: zakładka Wiedza (okno Rozwój)'; row.addEventListener('click', ev => { ev.stopPropagation(); l.act!(); }); }
      else if (l.bld) { (row as HTMLButtonElement).type = 'button'; row.title = myDone(l.bld) ? `Pokaż: ${BUILDINGS[l.bld].name}` : `Postaw: ${BUILDINGS[l.bld].name}`; row.addEventListener('click', ev => { ev.stopPropagation(); goBld(l.bld!); }); }
      box.append(row);
    }
    if (more) box.append(el('span', { className: 'ml', textContent: '…' }));
    return box;
  }
  /** Opis przycisku siatki przy przycisku `r`; `pin`: zostaje do stuknięcia poza nim (telefon). */
  function tipFor(b: Btn, r: DOMRect, pin: boolean) {
    clearTimeout(tipHide);
    const kids: Node[] = [el('b', { textContent: b.label + (b.done ? ' · zbadano' : b.locked ? ' · zablokowane' : '') })];
    if (b.cost && Object.keys(b.cost).length && !b.done) kids.push(costLine(b.cost));
    if (b.tip) kids.push(el('small', { textContent: b.tip }));
    const ts = b.tech && !b.done && !TECHS[b.tech].era ? [b.tech] : b.choice ?? [];
    const miss = ts.length === 1 ? missingList(ts[0]) : null;
    // runda 12: niespełnione wymagania krzyżowe są już w „Czego brakuje” (wcześniej Geometria stała w opisie dwa, trzy razy): tu tylko spełnione
    const nl = (b.needs ?? []).filter(n => !miss || n.ok);
    if (nl.length && !b.done) kids.push(el('div', { className: 'needs' }, el('b', { textContent: b.tech && TECHS[b.tech].era ? 'Wymagania epoki:' : 'Wymagania spoza budynku:' }), ...nl.map(n => el('small', { className: n.ok ? 'nok' : 'nno', textContent: `${n.ok ? '✓' : '✗'} ${bezWiedzy(n.text)}` }))));
    if (miss) kids.push(miss);
    const tt = b.tech && !TECHS[b.tech].era ? b.tech : b.choice?.[0];
    if (tt) {
      const go = el('button', { type: 'button', className: 'tree', textContent: 'Drzewo ↗', title: 'Pokaż w drzewie badań (okno Rozwój)' });
      go.addEventListener('click', ev => { ev.stopPropagation(); openTree(tt); });
      kids.push(go);
    } else if (b.tech && TECHS[b.tech].era) {
      const go = el('button', { type: 'button', className: 'tree', textContent: 'Rozwój ↗', title: 'Okno Rozwój: wymagania epoki' });
      go.addEventListener('click', ev => { ev.stopPropagation(); hideTip(); devTab = 'rozwoj'; renderDev(true); modal(devBox, true); });
      kids.push(go);
    }
    tip.replaceChildren(...kids);
    tip.classList.toggle('act', !!tt || !!b.tech || !!tip.querySelector('.lack button'));
    tip.style.display = 'block';
    // runda 12: na dotyku opis stoi NAD całą siatką (nie zasłania sąsiednich przycisków), a gdy jest za wysoki, przewija się w sobie
    const cb = cmdBox.getBoundingClientRect(), inGrid = r.top >= cb.top - 2 && r.bottom <= cb.bottom + 2;
    const above = matchMedia('(pointer:coarse)').matches && inGrid ? cb.top : r.top;
    tip.style.maxHeight = inGrid ? `${Math.max(120, above - 16)}px` : '';
    tip.style.overflowY = inGrid ? 'auto' : '';
    const w = tip.offsetWidth;
    tip.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
    tip.style.top = `${Math.max(8, above - tip.offsetHeight - 8)}px`;
    tipPinned = pin;
  }

  // ---------- panel zaznaczenia ----------
  let selSig = '';
  let qbar: HTMLElement | null = null, hpFill: HTMLElement | null = null, metaLine: HTMLElement | null = null, rbar: HTMLElement | null = null, manaFill: HTMLElement | null = null;

  /** Panel podglądu: cudza jednostka, przedmiot na ziemi, artefakt albo kafelek z surowcem lub wodą. */
  function lookPanel(look: Look): Node[] {
    const kids: Node[] = [];
    const w = game.world;
    const meta = (html: string) => { const d = el('div', { className: 'meta' }); d.innerHTML = html; return d; };
    if (look.k === 'unit') {
      const u = game.unit(look.id)!, d = UNITS[u.type], max = u.maxHp || d.hp;
      const who = d.animal ? 'dzikie zwierzę' : d.beast ? 'bestia' : game.names[u.team] ?? '';
      const rel = d.animal ? '' : u.team === game.me ? 'twoi' : game.friendly(u.team, game.me) ? 'sojusznik' : game.enemy(game.me, u.team) ? 'wróg' : 'neutralni';
      kids.push(el('h2', {}, icon('unit', u.type, 40, 44, game.color(u.team)), d.name + (u.lvl ? ` · poziom ${u.lvl}` : u.rank ? ` · ${RANKS[u.rank].name}` : '')));
      kids.push(el('div', { className: `rel ${rel === 'wróg' ? 'foe' : rel === 'sojusznik' ? 'ally' : 'neutral'}`, textContent: [who, rel].filter(Boolean).join(' · ') }));
      const hp = el('div', { className: 'hp' }), fill = el('b'); fill.style.width = `${Math.max(0, Math.min(100, u.hp / max * 100))}%`;
      if (rel === 'wróg') fill.style.background = '#d6402e';
      hp.append(fill); kids.push(hp);
      kids.push(meta(d.animal ? `Zdrowie <b>${Math.ceil(u.hp)} / ${max}</b> · szybkość <b>${d.speed}</b>`
        : `Zdrowie <b>${Math.ceil(u.hp)} / ${max}</b> · atak <b>${d.atk}</b> · pancerz <b>${d.armor}</b>${d.ranged ? ` · zasięg <b>${d.range}</b>` : ''} · szybkość <b>${d.speed}</b>`));
      const tip = d.animal ? 'Zaznacz chłopów i kliknij zwierzę PPM (na telefonie stuknij je): polowanie daje mięso.'
        : rel === 'wróg' ? 'Zaznacz wojsko i kliknij PPM na wroga (na telefonie stuknij go), by zaatakować.'
        : rel === 'neutralni' ? 'Lud niezależny: nie zaczepiaj, jeśli nie chcesz wojny. Relacje w oknie Dyplomacja.' : '';
      if (d.info || tip) kids.push(el('div', { className: 'hint', textContent: [d.info, tip].filter(Boolean).join(' · ') + siegeNote(u.type) + counterText(u.type) }));
    } else if (look.k === 'loot') {
      const l = game.loot.find(x => x.id === look.id)!, it = ITEMS[l.kind];
      kids.push(el('h2', { style: `color:${it.color}`, textContent: it.name }));
      kids.push(el('div', { className: 'rel neutral', textContent: 'przedmiot na ziemi' }));
      kids.push(meta(`Działanie: <b>${it.info}</b>`));
      kids.push(el('div', { className: 'hint', textContent: 'Podniesie go bohater, który do niego podejdzie.' }));
    } else if (look.k === 'site') {
      const s = game.dev.pl!.sites.find(x => x.id === look.id)!;
      kids.push(el('h2', { textContent: SITE_NAMES[s.kind] }));
      const shrine = s.kind === 'gaj' || s.kind === 'kapliczka';
      if (s.kind === 'zupa') {
        // 0.63: żupa solna: rodzaj (bliska czyja / bogata), właściciel, postęp zajmowania, dochód
        const z = zupaText(s), r = zupaRate(s);
        const zi = svgIcon('sol', SALT_COLOR); zi.classList.add('zic');
        kids[kids.length - 1] = el('h2', {}, zi, s.rich ? ' Bogata żupa solna' : ' Żupa solna');
        kids.push(el('div', { className: `rel ${z.cls === 'mine' || z.cls === 'ally' ? 'ally' : z.cls === 'foe' ? 'foe' : 'neutral'}`, textContent: `${s.rich ? 'bogata (2× soli)' : s.home === game.me ? 'bliska żupa twojego grodu' : s.home !== undefined && s.home >= 0 ? `bliska żupa: ${game.names[s.home] ?? '?'}` : 'żupa'} · ${z.who}` }));
        if (z.cap) { const bar = el('div', { className: 'hp' }), f = el('b'); f.style.width = `${Math.round((s.cap ?? 0) * 100)}%`; f.style.background = s.capTeam === game.me ? '#9be28a' : '#d6402e'; bar.append(f); kids.push(bar); }
        kids.push(meta(`Sól: <b>${fmtN(r, 2)}</b>/min dla właściciela · <b>${distTo(s.x, s.y)}</b> kaf. od twojego grodu${z.cap ? ` · zajmuje: <b>${s.capTeam === game.me ? 'ty' : game.names[s.capTeam!] ?? '?'}</b> ${Math.round((s.cap ?? 0) * 100)}%` : ''}`));
        kids.push(el('div', { className: 'hint', textContent: `${s.owner === game.me ? 'Twoja żupa: pilnuj jej, wróg zajmie ją w 2,5 min.' : 'Zajmij: co najmniej 2 jednostki o wadze 3 (w tym wojownik, np. 3 miecznicy) przy żupie przez 1,5 min (cudzą 2,5 min), bez wrogów i bestii obok.'} Sól idzie na epoki Królestwo i Korona oraz późne badania; nie ma jej na targu.` }));
      } else {
      kids.push(el('div', { className: 'rel neutral', textContent: shrine ? ((s.owner ?? -1) >= 0 ? `miejsce mocy: ${s.owner === game.me ? 'twoje' : game.names[s.owner!]}` : 'miejsce mocy: niczyje') + ((s.capTeam ?? -1) >= 0 && (s.cap ?? 0) > 0 ? ` (zajmuje: ${game.names[s.capTeam!]}, ${Math.round(s.cap! * 100)}%)` : '') : s.looted ? 'już splądrowane' : 'nie zdobyte' }));
      kids.push(el('div', { className: 'hint', textContent: SITE_INFO[s.kind] + (!shrine && !s.looted ? ' Pokonaj strażników i podejdź jednostką do wejścia.' : '') }));
      }
    } else if (look.k === 'relic') {
      const r = game.relics.find(x => x.id === look.id)!, a = ARTIFACTS[r.kind];
      kids.push(el('h2', { style: `color:${a.color}`, textContent: a.name }));
      kids.push(el('div', { className: 'rel neutral', textContent: 'artefakt' }));
      kids.push(meta(`Daje całemu ludowi: <b>${a.info}</b>`));
      kids.push(el('div', { className: 'hint', textContent: 'Strzegą go bestie. Gdy padną, artefakt zdobywa drużyna, której jednostka pierwsza do niego dotrze.' }));
    } else {
      const { x, y } = look, o = w.obj(x, y), t = w.terrain(x, y), res = OBJECT_RES[o];
      const left = game.resourceLeft(x, y);
      kids.push(el('h2', { textContent: o ? OBJECT_NAMES[o] : TERRAIN[t].name }));
      kids.push(el('div', { className: 'rel neutral', textContent: o ? `teren: ${TERRAIN[t].name.toLowerCase()}` : 'teren' }));
      if (w.size >= REALM_FROM) { const r = w.gen.realm.regionAt(x, y); kids.push(meta(`Kraina: <b>${r.name}</b> · ${kindLabel(r, TERRAIN[t].cost > 0)}`)); }
      if (res) kids.push(meta(`Surowiec: <b>${RES_NAMES[res.res]}</b> · ${left !== null ? `zostało <b>${left}</b> z ${res.amount}` : `w złożu <b>${res.amount}</b>`}`));
      const tip = res ? 'Zaznacz chłopów i kliknij PPM (na telefonie stuknij), by zbierali.'
        : t === T.ROT ? 'Pole zgnilizny: grząska maź Nawii truje i spowalnia żywych (3 rany na sekundę), a umarłych i węże błotne leczy. Nie da się tu budować.'
        : t === T.ASH ? 'Martwa ziemia Nawii: klątwa wysysa życie z żywych, chyba że w pobliżu jest kapłan. Pod popiołem więcej złota i żelaza.'
        : t === T.ROAD ? 'Trakt między krainami: po ubitej drodze wojsko i wozy idą o ok. 40% szybciej.'
        : t === T.FORD ? 'Bród: tędy da się przejść przez wodę, ale wolniej.'
        : t === T.SNOWFIELD ? 'Mroźna północ: po śniegu chodzi się wolniej. Tu żyją renifery (polowanie daje dużo mięsa), wilki śnieżne, a w jamie śpi Eenhedver.'
        : t === T.ICE ? 'Lód: zamarznięta woda, da się po nim przejść, ale wolno i nic tu nie zbudujesz.'
        : t === T.DEEP || t === T.SHALLOW ? 'Woda: jednostki tędy nie przejdą. Szukaj brodu (żwir prześwitujący przez wodę).'
        : TERRAIN[t].cost === 0 ? 'Skały: nie do przejścia.' : '';
      if (tip) kids.push(el('div', { className: 'hint', textContent: tip }));
    }
    const close = el('button', { type: 'button', className: 'x', title: 'Zamknij podgląd (Esc)', textContent: '✕' });
    close.addEventListener('click', () => { sel.look = null; selSig = ''; });
    kids.unshift(close);
    return kids;
  }

  // ---------- okienko ludności (klik w „Ludność” na górnym pasku) ----------
  let popOpen = false;
  // ---------- misje: cele kampanii, złoża, łowy ----------
  // telefon w poziomie: panel misji domyślnie zwinięty (zasłaniał jedną trzecią mapy)
  let questFold = matchMedia('(max-height:520px)').matches;
  $('quest').classList.toggle('fold', questFold);
  $('quest').addEventListener('click', e => {
    const t = e.target as HTMLElement;
    if (t.closest('h3')) { questFold = !questFold; $('quest').classList.toggle('fold', questFold); return; }
    const li = t.closest<HTMLElement>('li[data-x]');
    if (li) { const x = Number(li.dataset.x), y = Number(li.dataset.y); centerAt(x + 0.5, y + 0.5, game.world.height(x, y)); }
  });
  function renderQuest() {
    const box = $('quest'), mi = game?.dev.mi, lg = game?.dev.lg, nw = game?.dev.nw;
    const lgHas = !!lg && (lg.rumours.length > 0 || lg.pilgrims.some(p => p.mine) || !!lg.crusade);
    const wr = game?.dev.wr;
    const has = ((!!mi && (!!mi.camp || mi.points.length > 0 || mi.hunts.length > 0)) || lgHas || !!nw || !!wr) && game.mode !== 'bitwa';
    box.classList.toggle('hidden', !has);
    if (!has) return;
    const name = (t: number) => t === game.me ? 'ty' : game.names[t] ?? '?';
    const rows: string[] = [];
    if (mi?.camp) {
      const cur = mi.camp.goals.findIndex(g => !g.done);
      rows.push(`<h3>${mi.camp.title}<span>${questFold ? '▸' : '▾'}</span></h3><ul>${mi.camp.goals.map((g, i) => `<li class="${g.done ? 'done' : i === cur ? 'now' : 'todo'}">${g.done ? '✓' : i === cur ? '▸' : '·'} ${inputText(g.text)}${i === cur && mi.camp!.hold >= 0 ? ` (${Math.floor(mi.camp!.hold / 60)}:${String(mi.camp!.hold % 60).padStart(2, '0')})` : ''}</li>`).join('')}</ul>`);
    } else rows.push(`<h3>Misje<span>${questFold ? '▸' : '▾'}</span></h3>`);
    if (wr) {
      const kor = game instanceof NetSession && !!(game.opts.korona || game.opts.kses);
      const mine = wr.own.filter(([t]) => (kor ? t === game.me : game.friendly(t, game.me))).reduce((s, [, n]) => s + n, 0);
      const top = wr.own.slice(0, 3).map(([t, n]) => `${name(t)} ${n}`).join(', ') || 'nikt';
      rows.push(`<ul><li class="${wr.holder >= 0 ? 'now' : 'todo'}" title="Każda kraina dzieli się na cztery ziemie; ziemia należy do tego, kto ma w niej najwięcej budowli (gród 10, umocnienie 5, budynek 1). Korona: ${wr.need} z ${wr.total} ziem przez ${kor ? holdText(koronaInfo?.hold ?? 43200) : '5 minut'}">⚔ ${kor ? 'Korona' : `Wielka Wojna, wieczór ${wr.evening}`}: ${kor ? 'twój ród' : 'twój sojusz'} ${mine}/${wr.total} ziem (korona: ${wr.need}) · ${top}${wr.holder >= 0 ? ` · <b>korona dla: ${name(wr.holder)} za ${kor ? dur(wr.left) : `${Math.floor(wr.left / 60)}:${String(wr.left % 60).padStart(2, '0')}`}</b>` : ''}</li></ul>`);
    }
    if (nw) rows.push(`<ul><li data-x="${nw.x}" data-y="${nw.y}" class="${nw.necro ? 'now' : 'done'}">☠ ${nw.necro ? `Nawia: nekropolia stoi, krypt: ${nw.crypts}${nw.raidIn !== null ? ` · pochód umarłych za ${Math.floor(nw.raidIn / 60)}:${String(nw.raidIn % 60).padStart(2, '0')}` : ''}` : `Nawia oczyszczona (${nw.cleansed === game.names[game.me] ? 'przez ciebie' : nw.cleansed ?? '?'})`}</li></ul>`);
    if (lg?.crusade) rows.push(`<ul><li class="now">✠ Krucjata przeciw: ${lg.crusade.what} · ${lg.crusade.score}/${lg.crusade.need} · ${Math.floor(lg.crusade.left / 60)}:${String(lg.crusade.left % 60).padStart(2, '0')}</li></ul>`);
    if (lg) for (const p of lg.pilgrims.filter(p => p.mine)) rows.push(`<ul><li class="now" data-x="${p.x}" data-y="${p.y}">⛪ Pielgrzymi (${p.n}) idą do twojej świątyni: osłoń ich</li></ul>`);
    if (lg?.rumours.length) rows.push(`<ul>${lg.rumours.slice(-2).map(r => `<li class="todo" data-x="${r.x}" data-y="${r.y}" title="${r.text.replace(/"/g, '&quot;')}">? ${r.text.replace(/^Pogłoska\. /, '').slice(0, 70)}${r.text.length > 80 ? '…' : ''}</li>`).join('')}</ul>`);
    if (mi && (mi.hunts.length || mi.points.length)) {
      rows.push('<ul>');
      for (const h of mi.hunts) rows.push(`<li data-x="${h.x}" data-y="${h.y}" class="now">✦ Łowy (${ARTIFACTS[h.kind].name}): ${h.stage === 'clue' ? 'idź do kamienia wróżebnego' : h.mine ? 'kryjówka znana tylko tobie' : 'kryjówka odkryta'}</li>`);
      for (const p of mi.points) {
        const mine = p.owner === game.me;
        const cap = p.capTeam >= 0 && p.cap > 0 ? `<span class="bar2" title="przejmuje: ${name(p.capTeam)}"><i style="width:${Math.round(p.cap * 100)}%;background:${p.capTeam === game.me ? '#9be28a' : '#ff9a84'}"></i></span>` : '';
        rows.push(`<li data-x="${p.x}" data-y="${p.y}" class="${mine ? 'done' : 'todo'}">⛏ ${POINT_NAMES[p.res]}: ${p.owner < 0 ? 'niczyje' : name(p.owner)}${mine ? ` (+${Math.round(POINT_INCOME[p.res]! * 60)}/min)` : ''}${cap}</li>`);
      }
      rows.push('</ul>');
    }
    const html = rows.join('');
    if (box.dataset.sig !== html) { box.dataset.sig = html; box.innerHTML = html; }
  }

  // ---------- 0.62: okienko ksiąg (klik w żeton ksiąg na górnym pasku); 0.63: także sól i żupy ----------
  let bookOpen = false, bookSig = '';
  function updateBookBox() {
    const box = $('bookBox');
    box.classList.toggle('hidden', !bookOpen || !game);
    if (!bookOpen || !game) { bookSig = ''; return; }
    box.style.top = `${Math.round(document.querySelector('.topbar')!.getBoundingClientRect().bottom + 6)}px`;
    const d = game.dev, lib = d.lib, kb = Math.floor(game.player.rare?.ksiegi ?? 0), bn = d.needs.find(n => n.k === 'books'), sn = d.needs.find(n => n.k === 'salt');
    const two = game.player.techs.includes('skryptorium'), uni = game.player.techs.includes('uniwersytet'), sl = saltNow(), sr = d.pl?.sr ?? 0;
    const zs = zupyList();
    const sig = JSON.stringify([kb, lib, bn, sn, d.era, two, uni, sl, sr, zs]);
    if (sig === bookSig) return;
    bookSig = sig;
    const kids: Node[] = [el('h3', {}, svgIcon('ksiega', '#ffd36a'), ` Księgi: ${kb}`)];
    kids.push(el('p', { className: lib ? '' : 'warn', textContent: lib ? `${uni ? 'Uniwersytet' : 'Biblioteka'} pisze ${fmtN(lib.rate)} księgi na minutę · skrybowie ${lib.crew}/${lib.cap}${lib.crew < lib.cap ? ' (wolne miejsce: Skryba +)' : ''}` : d.era >= 1 ? 'Nie masz Biblioteki: bez niej księgi przychodzą tylko z mapy.' : 'Bibliotekę postawisz od epoki Gród.' }));
    if (bn && d.era < 4) kids.push(el('p', { className: bn.ok ? 'ok' : 'goal', textContent: `${EPOCHS[d.era + 1].name}: ${bn.text}` }));
    kids.push(el('details', { className: 'wsrc' }, el('summary', { textContent: 'Skąd wziąć księgi' }), el('ul', {}, ...BOOK_SOURCES(two).map(t => el('li', { textContent: t })))));
    // 0.63: sól
    kids.push(el('h3', { className: 'salt' }, svgIcon('sol', SALT_COLOR), ` Sól: ${sl}`));
    kids.push(el('p', { className: sr > 0 ? '' : 'warn', textContent: sr > 0 ? `Żupy dają ${fmtN(sr, 2)} soli na minutę` : 'Nie masz żupy: zajmij bliską żupę solną (biała hałda między twoim grodem a środkiem mapy).' }));
    if (sn && d.era < 4) kids.push(el('p', { className: sn.ok ? 'ok' : 'goal', textContent: `${EPOCHS[d.era + 1].name}: ${bezWiedzy(sn.text)}` }));
    if (zs.length) kids.push(el('div', { className: 'zlist' }, ...zs.slice(0, 3).map(zupaRow)));
    kids.push(el('details', { className: 'wsrc' }, el('summary', { textContent: 'Skąd wziąć sól' }), el('ul', {}, ...saltSources().map(t => el('li', { textContent: t })))));
    kids.push(el('p', { className: 'sub', textContent: 'Księgi i sól wydajesz na późne badania i przejścia do epok. Nie ma ich na targu.' }));
    const acts = el('div', { className: 'acts' });
    const mk = (label: string, f: () => void, cls = '') => { const b = el('button', { type: 'button', className: cls, textContent: label }); b.addEventListener('click', ev => { ev.stopPropagation(); bookOpen = false; updateBookBox(); f(); }); acts.append(b); };
    const mine = game.buildings.some(b => b.team === game.me && b.kind === 'biblioteka');
    // 0.68: „Wiedza ↗” tylko, gdy zakładka Wiedza nie jest już otwarta
    if (!(isOpen(devBox) && devTab === 'wiedza')) mk('Wiedza ↗', openKnowledge, 'hot');
    if (d.era >= 1) mk(mine ? 'Pokaż Bibliotekę' : 'Postaw Bibliotekę', () => goBld('biblioteka'));
    mk('Rozwój ↗', () => { devTab = 'rozwoj'; renderDev(true); modal(devBox, true); });
    kids.push(acts);
    // stan <details> (rozwinięte źródła) przetrwa odświeżenie okienka
    const open = [...box.querySelectorAll('details')].map(x => (x as HTMLDetailsElement).open);
    box.replaceChildren(...kids);
    box.querySelectorAll('details').forEach((x, i) => { if (open[i]) (x as HTMLDetailsElement).open = true; });
  }
  // ---------- 0.63: sól, żupy, trofea i zakładka „Wiedza” ----------
  /** Tempo rozwoju tej gry (era: czas wyprawy uczonych; salt: mnożnik soli z żup). W sieci: z widoku miejsc (serwer), a bez niego
   *  (starszy serwer) z rozmiaru mapy albo Korony. */
  function paceInfo(): { era: number; salt: number } {
    if (game.dev.pl?.tp) return game.dev.pl.tp;
    const tp = game instanceof LocalSession ? game.game.techPace : game instanceof NetSession && game.opts.kses ? SESJE_TECH_PACE : game instanceof NetSession && game.opts.korona ? { era: 3, time: 1.5, rare: 0.22 } : techPaceFor(game.world.size);
    return { era: tp.era, salt: tp.salt ?? tp.rare };
  }
  type SiteV = PlacesView['sites'][number];
  /** Środek mojego grodu (zamek albo ratusz; bez nich miejsce startu). */
  function homeXY(): [number, number] {
    const th = game.buildings.find(b => b.team === game.me && b.kind === 'townhall' && b.done) ?? game.buildings.find(b => b.team === game.me && b.kind === 'townhall');
    return th ? [th.x + 1.5, th.y + 1.5] : [game.spawn[0], game.spawn[1]];
  }
  const distTo = (x: number, y: number) => { const [hx, hy] = homeXY(); return Math.round(Math.hypot(x - hx, y - hy)); };
  /** Pokaż miejsce na mapie: zamyka okna, centruje kamerę i pinguje minimapę. */
  function showAt(x: number, y: number) {
    modal(devBox, false); bookOpen = false; updateBookBox(); hideTip();
    centerAt(x + 0.5, y + 0.5, game.world.height(x, y)); minimap.ping = { x, y, t: performance.now() };
  }
  /** Żupy widoczne dla gracza: najpierw moja bliska, potem moje, bogate, reszta według odległości od grodu. */
  function zupyList(): SiteV[] {
    const all = (game.dev.pl?.sites ?? []).filter(s => s.kind === 'zupa');
    const rank = (s: SiteV) => s.home === game.me ? 0 : s.owner === game.me ? 1 : s.rich ? 2 : 3;
    return all.sort((a, b) => rank(a) - rank(b) || distTo(a.x, a.y) - distTo(b.x, b.y));
  }
  /** Soli na minutę z jednej żupy (szacunek: × Szlak solny × tempo; gdy mam żupy, z rzeczywistego dochodu). */
  function zupaRate(s: SiteV): number {
    const mine = zupyList().filter(z => z.owner === game.me), units = mine.reduce((n, z) => n + (z.rich ? 2 : 1), 0), sr = game.dev.pl?.sr ?? 0;
    const per = units > 0 && sr > 0 ? sr / units : (game.dev.mo?.salt ?? 1) * paceInfo().salt;
    return (s.rich ? 2 : 1) * per;
  }
  /** Nazwa żupy i stan: „Bliska żupa · twoja · +1/min”, „Bogata żupa · Ród Piastów · zajmujesz 40%”. */
  function zupaText(s: SiteV): { name: string; who: string; cls: string; cap: string } {
    const name = s.rich ? 'Bogata żupa' : s.home === game.me ? 'Bliska żupa (twoja okolica)' : s.home !== undefined && s.home >= 0 ? `Bliska żupa: ${game.names[s.home] ?? '?'}` : 'Żupa solna';
    const o = s.owner ?? -1;
    const who = o === game.me ? 'twoja' : o < 0 ? 'niczyja' : `${game.names[o] ?? '?'}${game.friendly(o, game.me) ? ' (sojusznik)' : ''}`;
    const ct = s.capTeam ?? -1, cap = ct >= 0 && (s.cap ?? 0) > 0 ? `zajmuje: ${ct === game.me ? 'ty' : game.names[ct] ?? '?'} ${Math.round((s.cap ?? 0) * 100)}%` : '';
    return { name, who, cls: o === game.me ? 'mine' : o < 0 ? 'free' : game.friendly(o, game.me) ? 'ally' : 'foe', cap };
  }
  /** Wiersz żupy z przyciskiem „Pokaż” (okienko soli i zakładka Wiedza). */
  function zupaRow(s: SiteV): HTMLElement {
    const z = zupaText(s), r = zupaRate(s);
    const go = el('button', { type: 'button', className: 'show', textContent: 'Pokaż', title: 'Pokaż żupę na mapie' });
    go.addEventListener('click', ev => { ev.stopPropagation(); showAt(s.x, s.y); });
    const capBar = z.cap ? [el('span', { className: 'bar2', title: z.cap }, el('i', { style: `width:${Math.round((s.cap ?? 0) * 100)}%;background:${s.capTeam === game.me ? '#9be28a' : '#ff9a84'}` }))] : [];
    return el('div', { className: `zrow ${z.cls}${s.rich ? ' rich' : ''}` }, svgIcon('sol', SALT_COLOR),
      el('div', { className: 'zm' }, el('b', { textContent: z.name }), el('small', { textContent: `${z.who} · ${s.owner === game.me ? '+' : ''}${fmtN(r, 2)} soli/min · ${distTo(s.x, s.y)} kaf. od grodu${z.cap ? ` · ${z.cap}` : ''}` }), ...capBar), go);
  }
  /** Skąd wziąć sól (wiersze z ✓ tam, gdzie źródło działa). */
  function saltSources(): string[] {
    const P = game.player, kupcy = game.nations.find(n => n.kind === 'kupcy' && !n.gone), szlak = P.techs.includes('szlak_solny');
    return [
      'Żupy solne: bliska 1 sól na minutę, bogata 2 (zajmij oddziałem: 2 jednostki o wadze 3, w tym wojownik; 1,5 min, cudzą 2,5 min)',
      `Szlak solny (Targ, Księstwo): żupy i kogi o 25% więcej soli${szlak ? ' ✓' : ''}`,
      `Koga do faktorii kupców: +1 sól za kurs${kupcy ? '' : ' (na tej mapie nie ma kupców)'}`,
      'Kupcy-sojusznik: +1 sól co 3 min',
      'Oczyszczona jaskinia: +2; wyprawy bohatera: Dalekie stepy +2, Góry Olbrzymów +3, Kraina Żmija +5',
    ];
  }
  const BOOK_SOURCES = (two: boolean) => [
    'Biblioteka: sama 1 księga na 90 s, nawet bez skrybów',
    `Skrybowie (2 miejsca, Uniwersytet 4): chłop dokłada 1 na 120 s, kapłan i mnich ${two ? 'dwa razy' : 'półtora raza'} tyle${two ? ' (Skryptorium)' : ''}`,
    'Kronika dziejów +15%, Uniwersytet +25%, Katedra +25%, Drukarnia +50%',
    'Ruiny +3, krypty Nawii +3, nekropolia +12, wyprawy +2 albo +5',
    'Klasztor-sojusznik +1 co 3 min; koga do klasztoru +1 za kurs',
    'Miejsca mocy: +1 co 5 min za każde (najwyżej 3)',
    'W trwałym świecie Korony i na mapach ultra stałe źródła (Biblioteka, klasztor, koga, miejsca mocy) dają księgi rzadziej',
  ];
  /** Najbliższe niewykorzystane miejsca danego rodzaju (ruiny, jaskinie). */
  const nearSites = (k: string, n = 3) => (game.dev.pl?.sites ?? []).filter(s => s.kind === k && !s.looted).sort((a, b) => distTo(a.x, a.y) - distTo(b.x, b.y)).slice(0, n);
  /** Druga droga do trofeum na mapie: cel do „Pokaż” (lud, ruiny, jaskinia, nekropolia) albo null. */
  function trophySpot(id: TrophyId): { x: number; y: number; what: string } | null {
    if (id === 'mapy') { const n = game.nations.filter(n => (n.kind === 'arabowie' || n.kind === 'kupcy') && !n.gone).sort((a, b) => distTo(a.x, a.y) - distTo(b.x, b.y))[0]; return n ? { x: n.x, y: n.y, what: n.name } : null; }
    if (id === 'kamien') { const s = nearSites('ruiny', 1)[0]; return s ? { x: s.x, y: s.y, what: 'ruiny' } : null; }
    if (id === 'luska') { const s = nearSites('jaskinia', 1)[0]; return s ? { x: s.x, y: s.y, what: 'jaskinia' } : null; }
    const nw = game.dev.nw; return nw?.necro ? { x: nw.x, y: nw.y, what: 'nekropolia' } : null;
  }
  /** Czy można wysłać uczonych (i dlaczego nie): Uniwersytet, Królestwo, nikt w drodze, koszt. */
  function scholarsWhy(id: TrophyId): string {
    const P = game.player, d = game.dev;
    if (P.trophies?.includes(id)) return 'masz już to trofeum';
    if (!P.techs.includes('uniwersytet') || !game.buildings.some(b => b.team === game.me && b.kind === 'biblioteka' && b.done)) return 'potrzebny Uniwersytet (badanie w Bibliotece)';
    if (d.era < 3) return 'potrzebna epoka Królestwo';
    if (d.pl?.sch) return 'uczeni są już w drodze';
    if (!affordable(SCHOLARS_COST)) return `brakuje: ${costText(SCHOLARS_COST)}`;
    return '';
  }
  /** Po „Wyprawa ↗”: okno Rozwój, sekcja „Dwór i wyprawy” z podświetlonym celem. */
  let expHl = -1;
  /** Zakładka „Wiedza”: księgi, sól i żupy, trofea (3 drogi, Wyprawa uczonych), źródła z mapy. */
  function knowledgeTab(): Node[] {
    const d = game.dev, P = game.player, out: Node[] = [];
    const kb = Math.floor(P.rare?.ksiegi ?? 0), lib = d.lib, sl = saltNow(), sr = d.pl?.sr ?? 0;
    const two = P.techs.includes('skryptorium') || P.techs.includes('katedra'), uni = P.techs.includes('uniwersytet');
    const sec = (cls: string, ic: SVGElement, title: string, ...kids: Node[]) => el('div', { className: `wsec ${cls}` }, el('h4', {}, ic, title), ...kids);
    const needP = (k: Need['k']) => { const n = d.needs.find(x => x.k === k); return n && d.era < 4 ? [el('p', { className: n.ok ? 'ok' : 'goal', textContent: `${EPOCHS[d.era + 1].name}: ${n.ok ? '✓ ' : ''}${bezWiedzy(n.text)}` })] : []; };
    // 1. Księgi
    {
      const lb = game.buildings.find(b => b.team === game.me && b.kind === 'biblioteka' && b.done);
      const acts = el('div', { className: 'acts' });
      if (lb && lib) {
        const add = el('button', { type: 'button', textContent: 'Skryba +', title: 'Najbliższy wolny chłop idzie do Biblioteki' }) as HTMLButtonElement;
        add.disabled = lib.crew >= lib.cap;
        add.addEventListener('click', () => { send({ t: 'scribe', bld: lb.id }); audio.play('order', 0.6); });
        const rel = el('button', { type: 'button', textContent: 'Wypuść', title: 'Wypuść jednego skrybę' }) as HTMLButtonElement;
        rel.disabled = !lib.crew;
        rel.addEventListener('click', () => { send({ t: 'unscribe', bld: lb.id }); audio.play('order', 0.6); });
        const show = el('button', { type: 'button', textContent: 'Pokaż Bibliotekę' });
        show.addEventListener('click', () => goBld('biblioteka'));
        acts.append(add, rel, show);
      } else if (d.era >= 1) { const b = el('button', { type: 'button', textContent: 'Postaw Bibliotekę' }); b.addEventListener('click', () => goBld('biblioteka')); acts.append(b); }
      out.push(sec('wbooks', svgIcon('ksiega', '#ffd36a'), ` Księgi: ${kb}`,
        el('p', { className: lib ? 'rate' : 'warn', textContent: lib ? `${uni ? 'Uniwersytet' : 'Biblioteka'} pisze ${fmtN(lib.rate)} księgi na minutę · skrybowie ${lib.crew}/${lib.cap}` : d.era >= 1 ? 'Nie masz Biblioteki: bez niej księgi przychodzą tylko z mapy.' : 'Bibliotekę postawisz od epoki Gród.' }),
        ...needP('books'), acts,
        el('details', { className: 'wsrc' }, el('summary', { textContent: 'Skąd wziąć księgi' }), el('ul', {}, ...BOOK_SOURCES(two).map(t => el('li', { textContent: t }))))));
    }
    // 2. Sól i żupy
    {
      const zs = zupyList(), mine = zs.filter(z => z.owner === game.me);
      const kids: Node[] = [el('p', { className: sr > 0 ? 'rate' : 'warn', textContent: sr > 0 ? `${fmtN(sr, 2)} soli na minutę · twoje żupy: ${mine.length}${P.techs.includes('szlak_solny') ? ' · Szlak solny +25%' : ''}` : 'Nie masz żupy: zajmij bliską żupę solną (biała hałda między twoim grodem a środkiem mapy).' }), ...needP('salt')];
      if (zs.length) kids.push(el('div', { className: 'zlist' }, ...zs.slice(0, 8).map(zupaRow)));
      else kids.push(el('p', { className: 'sub', textContent: 'Nie znasz jeszcze żadnej żupy: wyślij zwiad (Kartografia w Bibliotece pokazuje wszystkie miejsca na minimapie).' }));
      kids.push(el('details', { className: 'wsrc' }, el('summary', { textContent: 'Skąd wziąć sól' }), el('ul', {}, ...saltSources().map(t => el('li', { textContent: t })))));
      kids.push(el('p', { className: 'sub', textContent: 'Sól idzie na epoki Królestwo (5) i Korona (55) oraz na późne badania. Soli nie ma na targu.' }));
      out.push(sec('wsalt', svgIcon('sol', SALT_COLOR), ` Sól: ${sl}`, ...kids));
    }
    // 3. Trofea
    {
      const got = TROPHY_LIST.filter(t => P.trophies?.includes(t)).length, pace = paceInfo();
      const kids: Node[] = [el('p', { className: 'sub', textContent: `Masz ${got} z ${TROPHY_LIST.length}. Trofeum odblokowuje badanie zwieńczające epoki Korona i nie zużywa się. Każde zdobędziesz na trzy sposoby.` })];
      const sch = d.pl?.sch;
      if (sch) {
        const total = sch.all ?? SCHOLARS_TIME * pace.era, bar = el('div', { className: 'dbar' }), fill = el('b'); fill.style.width = `${Math.max(0, Math.min(100, (1 - sch.left / total) * 100))}%`; bar.append(fill);
        kids.push(el('p', { className: 'goal', textContent: `Uczeni w drodze po: ${TROPHIES[sch.trophy].name} · wrócą za ${Math.floor(sch.left / 60)}:${String(sch.left % 60).padStart(2, '0')}` }), bar);
      }
      const hero = game.units.find(u => u.team === game.me && UNITS[u.type].hero);
      for (const id of TROPHY_LIST) {
        const T = TROPHIES[id], has = !!P.trophies?.includes(id), tech = T.tech, home = techHome(tech);
        const card = el('div', { className: `tcard${has ? ' has' : ''}` });
        const tt = el('button', { type: 'button', className: 'ttech', textContent: `${TECHS[tech].name}${home ? ` (${BUILDINGS[home].name})` : ''}${P.techs.includes(tech) ? ' ✓' : ''}`, title: 'Pokaż w drzewie badań' });
        tt.addEventListener('click', () => openTree(tech));
        card.append(el('div', { className: 'th' }, el('span', { className: 'ti' }, svgIcon(TROPHY_ICON[id], has ? '#ffd36a' : '#c9b48a')), el('div', { className: 'tn' }, el('b', { textContent: T.name }), el('small', { textContent: T.info })),
          el('span', { className: `tst ${has ? 'ok' : 'no'}`, textContent: has ? '✓ masz' : '✗ brak' })),
          el('p', { className: 'tun' }, el('span', { className: 'k', textContent: 'Odblokowuje: ' }), tt));
        if (!has) {
          const ways = el('ol', { className: 'tways' });
          T.ways.forEach((w, i) => {
            const li = el('li', {}, el('span', { textContent: w }));
            if (i === 0) {
              const b = el('button', { type: 'button', textContent: 'Wyprawa ↗', title: 'Okno Rozwój: Dwór i wyprawy' }) as HTMLButtonElement;
              b.disabled = !hero || !!d.pl?.away;
              b.title = !hero ? 'Najpierw wyszkol bohatera w zamku' : d.pl?.away ? 'Wyprawa jest już w drodze' : `Wyślij bohatera: ${DESTS[T.dest].name}`;
              b.addEventListener('click', () => { expHl = T.dest; devTab = 'rozwoj'; renderDev(true); requestAnimationFrame(() => document.querySelector('#devBody .uni.dwor')?.scrollIntoView({ block: 'center' })); });
              li.append(b, ...(!hero ? [el('small', { className: 'why', textContent: 'najpierw bohater' })] : d.pl?.away ? [el('small', { className: 'why', textContent: 'wyprawa w drodze' })] : []));
            } else if (i === 1) {
              const sp = trophySpot(id);
              if (sp) { const b = el('button', { type: 'button', textContent: 'Pokaż', title: `Pokaż na mapie: ${sp.what}` }); b.addEventListener('click', () => showAt(sp.x, sp.y)); li.append(b); }
            } else {
              const why = scholarsWhy(id);
              const b = el('button', { type: 'button', className: why ? '' : 'hot', textContent: `Wyślij uczonych (${costText(SCHOLARS_COST)}, ${Math.round(SCHOLARS_TIME * pace.era / 60)} min)`, title: why || 'Uczeni z Uniwersytetu ruszają po trofeum' }) as HTMLButtonElement;
              b.disabled = !!why;
              b.addEventListener('click', () => { send({ t: 'scholars', trophy: id }); audio.play('order', 0.6); setTimeout(() => renderDev(true), 300); });
              li.append(b, ...(why ? [el('small', { className: 'why', textContent: why })] : []));
            }
            ways.append(li);
          });
          card.append(ways);
        }
        kids.push(card);
      }
      out.push(sec('wtro', svgIcon('trofeum', '#ffd36a'), ` Trofea: ${got}/${TROPHY_LIST.length}`, ...kids));
    }
    // 4. Źródła z mapy (od Królestwa): najbliższe niewykorzystane ruiny i jaskinie
    if (d.era >= 2) {
      const sites = [...nearSites('ruiny'), ...nearSites('jaskinia')].sort((a, b) => distTo(a.x, a.y) - distTo(b.x, b.y)).slice(0, 3);
      const kids: Node[] = [el('p', { className: 'sub', textContent: 'Ruiny: +3 księgi i Kamień Olbrzymów; jaskinia: +2 sole i Smocza łuska.' })];
      for (const s of sites) {
        const b = el('button', { type: 'button', className: 'show', textContent: 'Pokaż' });
        b.addEventListener('click', () => showAt(s.x, s.y));
        kids.push(el('div', { className: 'zrow' }, svgIcon(s.kind === 'ruiny' ? 'kolumny' : 'kamien', '#d8c69a'), el('div', { className: 'zm' }, el('b', { textContent: SITE_NAMES[s.kind] }), el('small', { textContent: `${distTo(s.x, s.y)} kaf. od grodu` })), b));
      }
      if (!sites.length) kids.push(el('p', { className: 'sub', textContent: 'Nie znasz niewykorzystanych ruin ani jaskiń.' }));
      out.push(sec('wmap', svgIcon('mapa', '#d8c69a'), ' Źródła z mapy', ...kids));
    }
    return out;
  }
  function updatePopBox() {
    const box = $('popBox');
    box.classList.toggle('hidden', !popOpen || !game);
    if (!popOpen || !game) return;
    box.style.top = `${Math.round(document.querySelector('.topbar')!.getBoundingClientRect().bottom + 6)}px`;
    const P = game.player, mine = game.units.filter(u => u.team === game.me && !UNITS[u.type].animal && u.life <= 0);
    const work: Record<string, number> = {};
    for (const u of mine) if (UNITS[u.type].gatherer) {
      const o = u.order;
      const k = o.k === 'gather' ? `zbiera: ${RES_NAMES[o.res].toLowerCase()}` : o.k === 'build' ? 'buduje' : u.moving ? 'w drodze' : 'bezczynni';
      work[k] = (work[k] || 0) + 1;
    }
    const kinds = new Map<UnitType, number>();
    for (const u of mine) if (!UNITS[u.type].gatherer) kinds.set(u.type, (kinds.get(u.type) || 0) + 1);
    const houses = game.buildings.filter(b => b.team === game.me && b.done && b.kind === 'house').length;
    const queued = game.buildings.filter(b => b.team === game.me).reduce((s, b) => s + b.queue.length, 0);
    const full = P.pop >= P.popCap;
    const rows = [
      `<h3>Ludność: ${P.pop} / ${P.popCap}</h3>`,
      `<p class="${full ? 'warn' : ''}">${full ? 'Limit osiągnięty: zbuduj dom (+10), by szkolić dalej.' : `Wolnych miejsc: <b>${P.popCap - P.pop}</b>`}${queued ? ` · w kolejkach: <b>${queued}</b>` : ''} · domów: <b>${houses}</b></p>`,
      `<h4>Chłopi: ${mine.filter(u => UNITS[u.type].gatherer).length}</h4>`,
      `<ul>${Object.entries(work).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<li>${k}: <b>${n}</b></li>`).join('') || '<li>brak</li>'}</ul>`,
      `<h4>Wojsko i inni: ${[...kinds.values()].reduce((s, n) => s + n, 0)}</h4>`,
      `<ul>${[...kinds].sort((a, b) => b[1] - a[1]).map(([t, n]) => `<li>${UNITS[t].name}: <b>${n}</b></li>`).join('') || '<li>brak</li>'}</ul>`,
    ].join('');
    if (box.dataset.sig !== rows) { box.dataset.sig = rows; box.innerHTML = rows; }
  }

  function updateSel() {
    const b = sel.building !== null ? game.building(sel.building) : undefined;
    const us = selUnits();
    const look = !b && !us.length ? sel.look ?? null : null;
    const lu = look?.k === 'unit' ? game.unit(look.id) : undefined;
    if (look && (look.k === 'unit' && !lu || look.k === 'loot' && !game.loot.some(l => l.id === look.id) || look.k === 'relic' && !game.relics.some(r => r.id === look.id) || look.k === 'site' && !game.dev.pl?.sites.some(s => s.id === look.id))) sel.look = null;
    const lookSig = look ? [look, lu ? Math.ceil(lu.hp) : 0, lu?.rank, look.k === 'tile' ? [game.world.obj(look.x, look.y), game.resourceLeft(look.x, look.y), game.world.terrain(look.x, look.y)] : look.k === 'site' ? (st => st ? [st.owner, st.capTeam, Math.round((st.cap ?? 0) * 50), game.dev.pl?.sr] : 0)(game.dev.pl?.sites.find(x => x.id === look.id)) : 0] : 0;
    const sig = JSON.stringify([b?.id, b?.done, b?.queue, b?.kind, b?.research, us.length === 1 ? [us[0].id, us[0].rank, us[0].lvl, game.hero?.items.join(), game.hero?.learn, us[0].rune] : us.map(u => u.type).sort().join(), myColor(), game.player.techs.length, lookSig]);
    if (sig !== selSig) {
      selSig = sig;
      qbar = hpFill = metaLine = rbar = manaFill = null;
      const kids: Node[] = [];
      if (b) {
        const def = BUILDINGS[b.kind];
        const enemy = !game.friendly(b.team, game.me);
        // 0.63: Biblioteka po badaniu Uniwersytetu (poziom 1) nazywa się Uniwersytet
        kids.push(el('h2', {}, icon('bld', b.kind, 40, 44, game.color(b.team)), `${b.kind === 'biblioteka' && (b.lv ?? 0) >= 1 ? 'Uniwersytet' : def.name}${enemy ? ` (${game.names[b.team]})` : b.team !== game.me ? ` (sojusznik)` : ''}`));
        const hp = el('div', { className: 'hp' }); hpFill = el('b'); hp.append(hpFill); kids.push(hp);
        metaLine = el('div', { className: 'meta' }); kids.push(metaLine);
        if (!enemy && b.team === game.me) {
          if (!b.done) kids.push(el('div', { className: 'hint', textContent: 'Zaznacz chłopów i kliknij PPM na budowę, by pomogli.' }));
          else {
            kids.push(el('div', { className: 'hint', textContent: def.info + (def.trains ? ' · PPM na mapie: punkt zbiórki' : '') }));
            if (b.research) {
              const q = el('div', { className: 'queue' });
              const bar = el('div', { className: 'qbar' }); rbar = el('b'); bar.append(rbar);
              q.append(`Badanie: ${TECHS[b.research].name}`, bar);
              kids.push(q);
            }
            if (def.trains) {
              const q = el('div', { className: 'queue' });
              if (b.queue.length) {
                const bar = el('div', { className: 'qbar' }); qbar = el('b'); bar.append(qbar);
                q.append(icon('unit', b.queue[0], 22, 22), `${UNITS[b.queue[0]].name}`, bar, b.queue.length > 1 ? `dalej: ${b.queue.slice(1).map(t => UNITS[t].name).join(', ')}` : '');
              } else q.textContent = 'Kolejka pusta';
              kids.push(q);
            }
          }
        }
      } else if (us.length === 1) {
        const u = us[0], d = UNITS[u.type], uname = unitName(u);
        kids.push(el('h2', {}, icon('unit', u.type, 40, 44), (uname ? `${uname} · ` : '') + d.name + (u.lvl ? ` · poziom ${u.lvl}` : u.rank ? ` · ${RANKS[u.rank].name}` : '')));
        const hp = el('div', { className: 'hp' }); hpFill = el('b'); hp.append(hpFill); kids.push(hp);
        if (d.hero && u.team === game.me) { const mp = el('div', { className: 'hp mana' }); manaFill = el('b'); mp.append(manaFill); kids.push(mp); }
        metaLine = el('div', { className: 'meta' }); kids.push(metaLine);
        const items = d.hero && game.hero?.id === u.id ? game.hero.items : [];
        if (items.length) kids.push(el('div', { className: 'items' }, ...items.map(it => el('span', { title: ITEMS[it].info, style: `--c:${ITEMS[it].color}` }, ITEMS[it].name))));
        // 0.61: karta bohatera albo weterana (Poczet)
        if (u.team === game.me && (d.hero || u.rank >= 2)) {
          const f = el('div', { className: 'filters' });
          const bt = el('button', { type: 'button', className: 'cardbtn', textContent: d.hero ? 'Karta bohatera' : 'Karta weterana', title: 'Karta jak do gry: wizerunek, czyny, rynsztunek; możesz ją udostępnić i zachować w Poczcie' });
          bt.addEventListener('click', () => { const live = game.unit(u.id) ?? u; openCard(cardOf(live), portraitOf(live.type, live.team), false); });
          f.append(bt); kids.push(f);
        }
        // 5. poziom: bohater wybiera czwarty czar
        const choice = HERO_CHOICE[u.type];
        if (choice && u.team === game.me && game.hero?.id === u.id && !game.hero.learn) {
          if (u.lvl >= HERO_CHOICE_LEVEL) {
            const f = el('div', { className: 'filters' });
            f.append(el('span', { className: 'hint', textContent: 'Nowy czar do wyboru: ' }));
            for (const sp of choice) {
              const bt = el('button', { type: 'button', textContent: SPELLS[sp].name, title: `${SPELLS[sp].info} · ${SPELLS[sp].mana} many, odnowienie ${SPELLS[sp].cd} s · wybór na całą grę` });
              bt.addEventListener('click', () => { send({ t: 'learn', id: u.id, spell: sp }); selSig = ''; });
              f.append(bt);
            }
            kids.push(f);
          } else kids.push(el('div', { className: 'hint', textContent: `Na ${HERO_CHOICE_LEVEL}. poziomie wybierze czwarty czar: ${choice.map(sp => SPELLS[sp].name).join(' albo ')}` }));
        }
        if (u.rune) kids.push(el('div', { className: 'hint', textContent: `${RUNES[u.rune].name}: ${RUNES[u.rune].info}` }));
        if (d.info) kids.push(el('div', { className: 'hint', textContent: d.info + siegeNote(u.type) + (d.gatherer ? (matchMedia('(pointer:coarse)').matches ? ' · stuknij drzewo, złoże, krzew lub farmę: zbieranie' : ' · PPM na drzewo, złoże, krzew lub farmę: zbieranie') : '') + counterText(u.type) }));
        const same = game.units.filter(v => v.team === game.me && v.type === u.type).length;
        if (same > 1 && u.team === game.me) {
          const f = el('div', { className: 'filters' });
          const btn = el('button', { type: 'button', title: 'Zaznacz wszystkie jednostki tego rodzaju na całej mapie (dwuklik: tylko na ekranie)', textContent: `Wszyscy: ${d.name.toLowerCase()} (${same})` });
          btn.addEventListener('click', () => selectWhere(v => v.type === u.type));
          f.append(btn); kids.push(f);
        }
      } else if (us.length) {
        kids.push(el('h2', {}, `Oddział: ${us.length}`));
        const counts = new Map<UnitType, number>();
        for (const u of us) counts.set(u.type, (counts.get(u.type) || 0) + 1);
        const g = el('div', { className: 'group' });
        for (const [t, n] of counts) {
          const btn = el('button', { type: 'button', title: `${UNITS[t].name}: zostaw w zaznaczeniu tylko ten typ` }, icon('unit', t, 38, 42), el('span', { textContent: String(n) }));
          btn.addEventListener('click', () => { for (const u of us) if (u.type !== t) sel.units.delete(u.id); selSig = ''; cmdSig = ''; });
          g.append(btn);
        }
        kids.push(g);
        // filtry: tylko konnica / strzelcy / piechota, gdy w oddziale jest kilka rodzajów
        const classes = [...new Set(us.map(u => unitClass(u.type)))];
        if (classes.length > 1) {
          const f = el('div', { className: 'filters' });
          for (const c of classes) {
            const btn = el('button', { type: 'button', title: `Zostaw w zaznaczeniu tylko: ${c.toLowerCase()}`, textContent: `${c} ${us.filter(u => unitClass(u.type) === c).length}` });
            btn.addEventListener('click', () => { for (const u of us) if (unitClass(u.type) !== c) sel.units.delete(u.id); selSig = ''; cmdSig = ''; grpSig = ''; });
            f.append(btn);
          }
          const hurt = us.filter(u => u.hp < (u.maxHp || UNITS[u.type].hp) * 0.5);
          if (hurt.length && hurt.length < us.length) {
            const btn = el('button', { type: 'button', title: 'Zostaw tylko rannych (poniżej połowy zdrowia), np. by ich wycofać', textContent: `Ranni ${hurt.length}` });
            btn.addEventListener('click', () => { const keep = new Set(hurt.map(u => u.id)); for (const u of us) if (!keep.has(u.id)) sel.units.delete(u.id); selSig = ''; cmdSig = ''; grpSig = ''; });
            f.append(btn);
          }
          kids.push(f);
        }
        metaLine = el('div', { className: 'meta' }); kids.push(metaLine);
      } else if (look) {
        kids.push(...lookPanel(look));
      } else {
        const f = game.player.faction;
        kids.push(el('h2', {}, `${FACTIONS[f].name}`));
        kids.push(el('div', { className: 'meta', textContent: `${inKoronaNow() ? 'Korona' : MODE_NAMES[game.mode]} · ${FACTIONS[f].bonus}` }));
        kids.push(el('div', { className: 'hint', textContent: matchMedia('(pointer:coarse)').matches
          ? 'Stuknij swoją jednostkę lub budynek, potem stuknij cel. Przytrzymaj i przeciągnij, by objąć grupę.'
          : 'Kliknij jednostkę lub budynek albo przeciągnij, by objąć grupę. PPM wydaje rozkaz.' }));
      }
      if (b || us.length) {
        const close = el('button', { type: 'button', className: 'x', title: 'Odznacz (Esc)', textContent: '✕' });
        close.addEventListener('click', () => { sel.units.clear(); sel.building = null; selectionChanged(); });
        kids.unshift(close);
      }
      selBox.replaceChildren(...kids);
    }
    // wartości zmieniające się co chwilę: bez przebudowy panelu
    if (b) {
      if (hpFill) { hpFill.style.width = `${Math.max(0, Math.min(100, b.hp / b.maxHp * 100))}%`; hpFill.style.background = b.hp / b.maxHp > 0.5 ? '' : '#d6402e'; }
      if (metaLine) metaLine.innerHTML = (b.done ? `Wytrzymałość <b>${Math.ceil(b.hp)} / ${b.maxHp}</b> · pancerz <b>${BUILDINGS[b.kind].armor}</b>${BUILDINGS[b.kind].crew ? ` · załoga <b>${crewOf(b)} / ${BUILDINGS[b.kind].crew}</b>` : ""}${BUILDINGS[b.kind].scribes && b.team === game.me ? ` · skrybowie <b>${crewOf(b)} / ${game.dev.lib?.cap ?? BUILDINGS[b.kind].scribes}</b>${game.dev.lib ? ` · <b>${fmtN(game.dev.lib.rate)}</b> księgi/min` : ''}` : ''}` : `W budowie: <b>${Math.floor(b.progress * 100)}%</b>`)
        + (b.cap && b.capTeam !== undefined ? ` · <b style="color:#ff8a6a">przejmuje: ${game.names[b.capTeam] ?? '?'} ${Math.floor(b.cap * 100)}%</b>` : '')
        + (b.fac && b.team === game.me ? ` · zdobyty: szkoli też jednostki (${FACTIONS[b.fac].name})` : '')
        + (b.done && b.team !== game.me && game.enemy(b.team, game.me) && b.hp <= b.maxHp / 3 + 0.5 ? ' · <b>można przejąć</b>' : '');
      if (qbar && b.queue.length) { qbar.style.width = `${Math.min(100, (b.qt / UNITS[b.queue[0]].time) * 100)}%`; qbar.style.background = b.stalled ? '#d6402e' : ''; }
      if (rbar && b.research) rbar.style.width = `${Math.min(100, (b.rt / TECHS[b.research].time) * 100)}%`;
    } else if (us.length === 1 && metaLine) {
      const u = us[0], d = UNITS[u.type], max = u.maxHp || d.hp;
      if (hpFill) hpFill.style.width = `${Math.max(0, u.hp / max * 100)}%`;
      const lg = game instanceof LocalSession ? game.game : null;
      if (d.animal) {
        const grown = u.age >= d.animal.grow;
        metaLine.innerHTML = `Zdrowie <b>${Math.ceil(u.hp)} / ${max}</b> · ${grown ? '<b>dorosła</b>' : `rośnie: <b>${Math.floor(Math.min(1, u.age / d.animal.grow) * 100)}%</b>`}`
          + (lg ? ` · mięsa <b>${u.stock}</b>` : '');
      } else {
        // w sieci: premie drużyny z widoku rozwoju (wcześniej gołe liczby z tabeli, bez badań i doktryn)
        const mo = u.team === game.me ? game.dev.mo : undefined;
        const atk = lg ? lg.atkOf(u) : mo ? Math.round(modAtk(u.type, game.factions[u.team], mo) * RANKS[u.rank].mul) : d.atk;
        const arm = lg ? lg.armorOf(u) : mo ? modArmor(u.type, game.factions[u.team], mo) + RANKS[u.rank].armor : d.armor;
        const rng = d.ranged ? Math.round((lg ? lg.rangeOf(u) : d.range + (mo?.range ?? 0)) * 10) / 10 : 0;
        const hi = d.hero && game.hero?.id === u.id ? game.hero : null;
        if (manaFill && hi) manaFill.style.width = `${Math.min(100, hi.mana / hi.maxMana * 100)}%`;
        metaLine.innerHTML = `Zdrowie <b>${Math.ceil(u.hp)} / ${max}</b> · atak <b>${atk}</b> · pancerz <b>${arm}</b>${d.ranged ? ` · zasięg <b>${rng}</b>` : ''}`
          + (hi ? ` · mana <b>${Math.floor(hi.mana)} / ${hi.maxMana}</b>` + (u.lvl < HERO_MAX_LEVEL ? ` · doświadczenie <b>${hi.xp}</b>/${HERO_XP[u.lvl]}` : '') : '')
          + (u.rank < 3 && !d.gatherer && !d.hero && lg ? ` · zabici <b>${u.xp}</b>/${RANKS[u.rank + 1].kills}` : '')
          + (u.carryN && u.carry ? ` · niesie <b>${u.carryN}</b> ${RES_NAMES[u.carry].toLowerCase()}` : '')
          + (u.form ? ` · ${FORM_INFO[u.form].name}${u.fok ? '' : ' (poza szeregiem)'}` : '')
          + (d.capacity ? ` · na pokładzie <b>${cargoOf(u)} / ${d.capacity + (u.team === game.me ? game.dev.mo?.shipCap ?? 0 : 0)}</b>` : '')
          + (u.order?.k === 'trade' ? ` · handel: kursów <b>${u.order.trips}</b>, zysk <b>${u.order.earned}</b>${u.order.leg ? ' (wraca z towarem)' : ''}` : d.capacity ? ' · <span style="opacity:.75">PPM na port ludu: handel</span>' : '')
          + (u.flee ? ' · <b style="color:#ff9a84">w rozsypce!</b>' : u.mor !== undefined && u.mor < 100 ? ` · morale <b>${Math.round(u.mor)}%</b>${u.insp ? ' (chorągiew)' : ''}` : u.insp ? ' · pod chorągwią' : '');
      }
    } else if (us.length > 1 && metaLine) {
      const hp = us.reduce((s, u) => s + u.hp, 0), max = us.reduce((s, u) => s + (u.maxHp || UNITS[u.type].hp), 0);
      // szyk: ilu trzyma szereg (premie działają tylko wtedy)
      const inForm = us.filter(u => u.form), held = inForm.filter(u => u.fok).length;
      const f = inForm.length ? inForm[0].form! : null;
      const mo = us.filter(u => u.mor !== undefined), routed = us.filter(u => u.flee).length;
      const morale = mo.length ? Math.round(mo.reduce((s, u) => s + (u.mor ?? 100), 0) / mo.length) : 100;
      metaLine.innerHTML = `Łączne zdrowie <b>${Math.round(hp / max * 100)}%</b>` + (mo.length ? ` · morale <b>${morale}%</b>` : '') + (routed ? ` · <b style="color:#ff9a84">w rozsypce: ${routed}</b>` : '') + (f ? ` · ${FORM_INFO[f].name}: szereg trzyma <b>${held}/${inForm.length}</b>` : '');
    }
  }

  // ---------- górna listwa ----------
  function idlePeasants() { return game.units.filter(u => u.team === game.me && u.type === 'peasant' && !u.moving && !u.working); }

  const narrowTop = matchMedia('(max-width:560px)');
  function updateTop() {
    const P = game.player;
    const parts: Node[] = RES_LIST.map((r, i) => {
      const ic = el('i'); ic.style.background = RES_COLOR[i];
      // 0.63: na wąskim ekranie (telefon) od 10 000 skrót „12k”, żeby żeton ksiąg i soli mieścił się w pasku
      const v = Math.floor(P.res[r]), short = v >= 10000 && narrowTop.matches;
      return el('span', { title: `${RES_NAMES[r]}: ${v}` }, ic, el('span', { className: 'lbl', textContent: RES_NAMES[r] }), el('b', { textContent: short ? `${Math.floor(v / 1000)}k` : String(v) }));
    });
    {
      const full = P.pop >= P.popCap, near = !full && P.popCap - P.pop <= 2;
      const chip = el('span', { className: `popchip${full ? ' full' : near ? ' near' : ''}`, title: 'Ludność: kliknij, by zobaczyć, kto czym się zajmuje', tabIndex: 0 }, el('span', { className: 'lbl', textContent: 'Ludność' }), el('b', { textContent: `${P.pop}/${P.popCap}` }));
      chip.dataset.act = 'pop';
      parts.push(chip);
    }
    {
      // 0.62: stały żeton ksiąg obok ludności (od Grodu albo gdy są księgi); stuknięcie: „Skąd wziąć księgi i sól” i tempo
      // 0.63: w tym samym żetonie sól (ikona bryły soli; od Grodu albo gdy jest), na telefonie bez tempa, ale z liczbą
      const kb = Math.floor(game.player.rare?.ksiegi ?? 0), lib = game.dev.lib, sl = saltNow(), sr = game.dev.pl?.sr ?? 0;
      if (game.mode !== 'bitwa' && (game.dev.era >= 1 || kb > 0 || sl > 0)) {
        const bn = game.dev.needs.find(n => n.k === 'books'), sn = game.dev.needs.find(n => n.k === 'salt');
        const withSalt = game.dev.era >= 1 || sl > 0;
        const rk = el('span', { className: `bookchip${bookOpen ? ' on' : ''}${game.dev.era >= 1 && !lib ? ' nolib' : ''}`, title: `Księgi: ${kb}${lib ? ` · Biblioteka: ${fmtN(lib.rate)}/min, skrybowie ${lib.crew}/${lib.cap}` : ' · nie masz Biblioteki'}${bn && !bn.ok ? ` · ${bn.text}` : ''}${withSalt ? ` · Sól: ${sl}${sr > 0 ? ` (+${fmtN(sr, 2)}/min)` : ' (zajmij żupę solną)'}${sn && !sn.ok ? ` · ${bezWiedzy(sn.text)}` : ''}` : ''}. Kliknij: skąd wziąć księgi i sól`, tabIndex: 0 },
          svgIcon('ksiega', '#ffd36a'), el('span', { className: 'lbl', textContent: 'Księgi' }), el('b', { textContent: `${kb}` }), ...(lib ? [el('small', { textContent: `+${fmtN(lib.rate)}` })] : []),
          ...(withSalt ? [el('span', { className: `slt${sr > 0 ? '' : ' none'}` }, svgIcon('sol', SALT_COLOR), el('span', { className: 'lbl', textContent: 'Sól' }), el('b', { textContent: `${sl}` }), ...(sr > 0 ? [el('small', { textContent: `+${fmtN(sr, 2)}` })] : []))] : []));
        rk.dataset.act = 'rare';
        parts.push(rk);
      }
    }
    const ns = netStatus();
    if (ns) parts.push(el('span', { className: `netstat ${ns.cls}`, title: ns.tip }, el('i'), ns.text));
    // bez odliczania do ataku: w Najeździe tylko postęp fal, a na początku czas pokoju
    const wi = game.waveInfo;
    if (wi && wi[1] > 0) parts.push(el('span', { className: 'wave', textContent: `Fala ${wi[0]}/${wi[1]}` }));
    if (game.mode !== 'bitwa' && game.time < game.peaceUntil) parts.push(el('span', { className: 'day', title: 'Czas pokoju: nikt jeszcze nie atakuje. Rozbuduj spokojnie osadę.', textContent: '☮ Czas pokoju' }));
    {
      const light = daylight(game.time), phase = (game.time % DAY_LENGTH) / DAY_LENGTH;
      const night = light < 0.5;
      // czas do zmiany pory: dzień kończy się na 0,66 doby, noc na 0,96
      const next = night ? (0.96 - phase + (phase > 0.96 ? 1 : 0)) * DAY_LENGTH : (0.66 - phase + (phase > 0.66 ? 1 : 0)) * DAY_LENGTH;
      for (const ev of game.director.world) {
        const icon = ev.kind === 'kometa' ? '☄' : ev.kind === 'zacmienie' ? '◐' : ev.kind === 'jarmark' ? '⚑' : '!';
        parts.push(chip(ev.kind === 'jarmark' ? 'Jarmark: targ taniej, przedmioty o 30% tańsze' : EVENT_NAMES[ev.kind], icon, EVENT_NAMES[ev.kind], mmss(ev.left)));
      }
      for (const f of game.director.fx) {
        const what = [f.atk ? `atak ${f.atk > 1 ? '+' : ''}${Math.round((f.atk - 1) * 100)}%` : '', f.gather ? `zbieranie ${f.gather > 1 ? '+' : ''}${Math.round((f.gather - 1) * 100)}%` : ''].filter(Boolean).join(', ');
        parts.push(el('span', { className: 'day', title: `${f.name}: ${what}`, textContent: `${f.name} ${Math.floor(f.left / 60)}:${String(f.left % 60).padStart(2, '0')}` }));
      }
      const ss = game.season;
      if (ss) parts.push(chip(`${SEASON_NAMES[ss.kind]} (rok ${ss.year}): ${SEASON_INFO[ss.kind]}. Każda pora roku trwa dobę gry.${ss.frozen ? ' Wody skute lodem.' : ''}`, ss.kind === 'zima' ? '❄' : ss.kind === 'wiosna' ? '✿' : ss.kind === 'lato' ? '☼' : '🍂', SEASON_NAMES[ss.kind], mmss(Math.floor(ss.left))));
      const w = game.weather;
      if (w.kind !== 'pogodnie' && w.k > 0.05) parts.push(chip(`${WEATHER_NAMES[w.kind]}: ${WEATHER_INFO[w.kind]}`, w.kind === 'deszcz' ? '☂' : w.kind === 'snieg' ? '❄' : '≋', WEATHER_NAMES[w.kind], ''));
      parts.push(chip(night ? 'Noc: wzrok jednostek słabnie' : 'Dzień', night ? '☾' : '☀', night ? 'Noc' : 'Dzień', mmss(Math.floor(next))));
    }
    {
      const d = game.dev;
      if (game.mode !== 'bitwa') { const ec = chip(`Epoka ${d.era + 1} z 5: ${EPOCHS[d.era].name}`, '♜', EPOCHS[d.era].name, ''); ec.classList.add('era'); parts.push(ec); }
      if (d.uni) parts.push(el('span', { className: 'wave', title: d.ug ? 'Zjednoczenie ludów: kto utrzyma poparcie ludów i przewagę ziem, zdobywa chwałę zjednoczyciela (Korona: sezonu to nie kończy)' : 'Zjednoczenie ludów: kto utrzyma poparcie ludów i przewagę ziem, wygrywa', textContent: `${d.uni.team === game.me ? 'Jednoczysz krainę' : `${game.names[d.uni.team]} jednoczy`} ${Math.floor(d.uni.left / 60)}:${String(d.uni.left % 60).padStart(2, '0')}` }));
      const btn = $('devBtn');
      // runda 12: na telefonie przycisk stoi zaraz po Menu i niesie nazwę epoki (chip epoki w pasku surowców był poza ekranem)
      const bl = `${d.pts > 0 ? `Rozwój ★${d.pts}` : 'Rozwój'}|${game.mode !== 'bitwa' ? EPOCHS[d.era].name : ''}`;
      if (btn.dataset.l !== bl) { btn.dataset.l = bl; btn.replaceChildren(d.pts > 0 ? `Rozwój ★${d.pts}` : 'Rozwój', ...(game.mode !== 'bitwa' ? [el('span', { className: 'dep', textContent: ` · ${EPOCHS[d.era].name}` })] : [])); }
      if (d.pts > 0) {
        const star = el('span', { className: 'wave devstar', title: 'Masz punkty ścieżek rozwoju do rozdania (otwórz Rozwój)', textContent: `★ ${d.pts}` });
        star.addEventListener('click', () => { renderDev(true); modal(devBox, true); });
        parts.push(star);
      }
      btn.classList.toggle('glow', d.pts > 0 || (d.era < 4 && d.needs.length > 0 && d.needs.every(n => n.ok)));
    }
    if (game.player.relics.length) parts.push(el('span', { title: game.player.relics.map(r => `${ARTIFACTS[r].name}: ${ARTIFACTS[r].info}`).join('\n'), textContent: `✦ ${game.player.relics.length}` }));
    if (game.regicide) {
      const king = game.units.find(u => u.team === game.me && u.type === 'king');
      parts.push(el('span', { className: 'king', textContent: king ? `Król ${Math.round(king.hp / UNITS.king.hp * 100)}%` : 'Król poległ' }));
    }
    resBar.replaceChildren(...parts);
    const idle = idlePeasants().length;
    $('idleBtn').textContent = idle ? `Bezczynni: ${idle}` : 'Bezczynni';
  }

  function updateMessages() {
    if (!preview) wyd.update(game);
    for (const m of game.messages) if (m.kind === 'story' || (m.n !== undefined && m.n >= 0)) {
      if (seenMsgs.has(m)) continue;
      seenMsgs.add(m); chron.push(m);
      if (chron.length > 200) chron.shift();
    }
    updateStories();
    // straty z ostatnich sekund w jednym wierszu („Straty: miecznik ×3, włócznik”) zamiast stosu „Poległ …” nad bitwą
    const all = game.messages.filter(m => game.time - m.t < (m.kind === 'story' ? 9 : 6));
    const fallen = all.filter(m => m.text.startsWith('Poległ '));
    let recent = all.filter(m => !m.text.startsWith('Poległ '));
    if (fallen.length === 1) recent.push(fallen[0]);
    else if (fallen.length > 1) {
      const n = new Map<string, number>();
      for (const m of fallen) { const k = m.text.slice(7); n.set(k, (n.get(k) ?? 0) + 1); }
      const last = fallen[fallen.length - 1];
      recent.push({ ...last, text: `Straty: ${[...n].map(([k, c]) => (c > 1 ? `${k} ×${c}` : k)).join(', ')}` });
    }
    // na dotyku mniej komunikatów naraz (w poziomie zasłaniały pół pola gry)
    const coarse = matchMedia('(pointer:coarse)').matches;
    recent = recent.sort((a, b) => a.t - b.t).slice(coarse ? (innerHeight < 520 ? -2 : -3) : -4);
    for (const m of recent) if (m.kind === 'alert' && m.x !== undefined && m.y !== undefined && (!lastAlert || lastAlert[0] !== m.x || lastAlert[1] !== m.y)) {
      lastAlert = [m.x, m.y]; minimap.ping = { x: m.x, y: m.y, t: performance.now() };
    }
    if (!preview) { const a = alarmy.przegladaj(game.messages, game.time); if (a) { lastAlert = [a.x, a.y]; minimap.alarm = { ...a, t: performance.now() }; } }
    msgBox.replaceChildren(...recent.map(m => {
      // długie opowieści: na pasku tylko tytuł, całość w karcie i w Kronice
      const short = m.kind === 'story' && m.text.length > 90 ? `${m.text.slice(0, m.text.indexOf('. ') > 0 ? m.text.indexOf('. ') : 80)} (Kronika)` : m.text;
      const d = el('div', { className: m.kind, textContent: short });
      if (m.kind === 'story') { d.title = 'Otwórz Kronikę'; d.addEventListener('click', () => openKronika()); }
      else if (m.x !== undefined && m.y !== undefined) { d.title = 'Pokaż na mapie'; d.addEventListener('click', () => centerAt(m.x! + 0.5, m.y! + 0.5, game.world.height(m.x!, m.y!))); }
      return d;
    }));
    renderChat();
  }

  // ---------- kamera ----------
  /** Środek widocznej części mapy (między listwami) ustawiony na punkcie świata. */
  function centerAt(x: number, y: number, z: number) {
    const [sx, sy] = toScreen(x, y, z);
    const barH = $('bar').offsetHeight, topH = document.querySelector<HTMLElement>('.topbar')!.offsetHeight;
    renderer.cam.x = sx;
    renderer.cam.y = sy + (barH - topH) / 2 / renderer.cam.zoom;
    clampCam();
  }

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

  function centerOnSelection(): boolean {
    const us = selUnits();
    const b = sel.building !== null ? game.building(sel.building) : undefined;
    let x = 0, y = 0, z = 0;
    if (us.length) { for (const u of us) { x += u.x; y += u.y; z += u.z; } x /= us.length; y /= us.length; z /= us.length; }
    else if (b) { x = b.x + b.size / 2; y = b.y + b.size / 2; z = game.world.height(b.x, b.y); }
    else return false;
    centerAt(x, y, z);
    return true;
  }

  // ---------- zaznaczanie i rozkazy ----------
  function selectionChanged() {
    if (sel.units.size || sel.building !== null) sel.look = null;
    cmdSig = ''; selSig = ''; grpSig = '';
    if (sel.units.size || sel.building !== null || sel.look) audio.play('select', 0.5);
  }

  /** Co leży na kafelku pod punktem ekranu: przedmiot, artefakt, surowiec albo szczególny teren (woda, bród, skały). */
  function lookAtTile(wx: number, wy: number): Look | null {
    const t = renderer.pickTile(wx, wy);
    if (!t) return null;
    const [x, y] = t;
    if (game.vision && !game.vision.isExplored(x, y)) return null;
    const near = (o: { x: number; y: number }) => Math.abs(o.x - x) <= 1 && Math.abs(o.y - y) <= 1;
    const l = game.loot.find(near);
    if (l) return { k: 'loot', id: l.id };
    const r = game.relics.find(near);
    if (r) return { k: 'relic', id: r.id };
    const st = game.dev.pl?.sites.find(s => Math.abs(s.x - x) <= 2 && Math.abs(s.y - y) <= 2);
    if (st) return { k: 'site', id: st.id };
    const tt = game.world.terrain(x, y);
    if (game.world.obj(x, y) || TERRAIN[tt].cost === 0 || tt === T.FORD) return { k: 'tile', x, y };
    return null;
  }

  /** Podgląd: cudza jednostka, budynek, przedmiot albo kafelek pod punktem ekranu (bez rozkazu). */
  function inspectAt(px: number, py: number) {
    const [wx, wy] = renderer.screenToWorld(px, py);
    const u = renderer.pickUnit(wx, wy, game.units);
    sel.units.clear(); sel.building = null; sel.look = null;
    if (u && u.team === game.me) sel.units.add(u.id);
    else if (u) sel.look = { k: 'unit', id: u.id };
    else {
      const b = renderer.pickBuilding(wx, wy);
      if (b) sel.building = b.id; else sel.look = lookAtTile(wx, wy);
    }
    selectionChanged();
  }

  function clickSelect(px: number, py: number, add: boolean) {
    const [wx, wy] = renderer.screenToWorld(px, py);
    const u = renderer.pickUnit(wx, wy, game.units);
    if (u && u.team === game.me) {
      if (!add) sel.units.clear();
      sel.building = null;
      if (add && sel.units.has(u.id)) sel.units.delete(u.id); else sel.units.add(u.id);
      selectionChanged();
      return u;
    }
    if (add && sel.units.size) return null;
    // cudza jednostka, budynek, przedmiot, surowiec: podgląd
    inspectAt(px, py);
    return null;
  }

  /** Wszystkie jednostki tego typu widoczne na ekranie (dwuklik). */
  function selectSameType(type: UnitType) {
    sel.units.clear(); sel.building = null;
    const [ax, ay] = renderer.screenToWorld(0, 0), [bx, by] = renderer.screenToWorld(renderer.cssW, renderer.cssH);
    for (const u of game.units) {
      if (u.team !== game.me || u.type !== type) continue;
      const [sx, sy] = toScreen(u.x, u.y, u.z);
      if (sx >= ax && sx <= bx && sy >= ay && sy <= by) sel.units.add(u.id);
    }
    selectionChanged();
  }

  function boxSelect(x0: number, y0: number, x1: number, y1: number, add: boolean) {
    if (!add) sel.units.clear();
    sel.building = null;
    const [ax, ay] = renderer.screenToWorld(Math.min(x0, x1), Math.min(y0, y1));
    const [bx, by] = renderer.screenToWorld(Math.max(x0, x1), Math.max(y0, y1));
    const picked: number[] = [];
    for (const u of game.units) {
      if (u.team !== game.me) continue;
      const [sx, sy] = toScreen(u.x, u.y, u.z);
      if (sx >= ax && sx <= bx && sy - 12 >= ay && sy - 12 <= by) picked.push(u.id);
    }
    // jak w Tzarze: gdy w ramce jest wojsko, chłopi nie wchodzą do zaznaczenia
    const army = picked.filter(id => !UNITS[game.unit(id)!.type].gatherer);
    for (const id of army.length ? army : picked) sel.units.add(id);
    selectionChanged();
  }

  function addMarker(x: number, y: number) {
    markers.push({ x, y, z: game.world.height(x, y), t: clock });
    if (markers.length > 8) markers.shift();
  }

  /** Załoga umocnienia (w grze sieciowej liczba przychodzi w migawce). */
  const crewOf = (b: Game['buildings'][number]) => b.crew ? b.crew.length : (b as { crewN?: number }).crewN ?? 0;
  /** Ile jednostek wiezie statek (w grze sieciowej liczba przychodzi w polu ładunku). */
  const cargoOf = (u: Unit) => u.cargo ? u.cargo.length : UNITS[u.type].capacity ? u.carryN : 0;

  /** Rozkaz zależny od tego, co jest pod kursorem (PPM albo stuknięcie). */
  function contextOrder(px: number, py: number) {
    if (mode.k !== 'normal') { mode = { k: 'normal' }; cmdSig = ''; return; }
    const [wx, wy] = renderer.screenToWorld(px, py);
    const tile = renderer.pickTile(wx, wy);
    const b0 = sel.building !== null ? game.building(sel.building) : undefined;
    if (b0 && b0.team === game.me) {
      if (tile && BUILDINGS[b0.kind].trains) { send({ t: 'rally', bld: b0.id, x: tile[0], y: tile[1] }); addMarker(tile[0], tile[1]); audio.play('order', 0.5); }
      return;
    }
    const ids = selUnits().map(u => u.id);
    if (!ids.length) return;
    audio.play('order', 0.6);
    const eu = renderer.pickUnit(wx, wy, game.units.filter(u => game.enemy(u.team, game.me)));
    if (eu) { send({ t: 'attack', ids, unit: eu.id }); return; }
    // własny transportowiec pod kursorem: piechota wsiada na pokład
    const tr = renderer.pickUnit(wx, wy, game.units.filter(u => u.team === game.me && UNITS[u.type].capacity));
    const landIds = selUnits().filter(u => !UNITS[u.type].ship && !UNITS[u.type].animal).map(u => u.id);
    if (tr && landIds.length) { send({ t: 'board', ids: landIds, ship: tr.id }); addMarker(Math.floor(tr.x), Math.floor(tr.y)); return; }
    // statki z wojskiem na pokładzie, wskazany ląd: płyną do brzegu i wysadzają
    const loaded = selUnits().filter(u => UNITS[u.type].capacity && cargoOf(u) > 0);
    if (loaded.length && tile && TERRAIN[game.world.terrain(tile[0], tile[1])].cost > 0 && !isSea(game.world.terrain(tile[0], tile[1]))) {
      send({ t: 'unload', ids: loaded.map(u => u.id), x: tile[0], y: tile[1] });
      const rest = selUnits().filter(u => !loaded.includes(u)).map(u => u.id);
      if (rest.length) send({ t: 'move', ids: rest, x: tile[0], y: tile[1] });
      addMarker(tile[0], tile[1]);
      return;
    }
    // własne dorosłe zwierzę: chłopi idą na ubój
    const an = renderer.pickUnit(wx, wy, game.units.filter(u => u.team === game.me && UNITS[u.type].animal));
    if (an && selUnits().some(u => UNITS[u.type].gatherer)) { send({ t: 'gather', ids, x: Math.floor(an.x), y: Math.floor(an.y), animal: an.id }); addMarker(Math.floor(an.x), Math.floor(an.y)); return; }
    const b = renderer.pickBuilding(wx, wy);
    if (b && game.enemy(b.team, game.me)) { send({ t: 'attack', ids, bld: b.id }); return; }
    // pusta koga na obcą przystań (port ludu albo sojusznika): kursy kupieckie
    const traders = selUnits().filter(u => UNITS[u.type].capacity && !cargoOf(u));
    if (b && b.kind === 'przystan' && b.team !== game.me && traders.length) {
      send({ t: 'seatrade', ids: traders.map(u => u.id), bld: b.id });
      const rest = selUnits().filter(u => !traders.includes(u)).map(u => u.id);
      if (rest.length && tile) send({ t: 'move', ids: rest, x: tile[0], y: tile[1] });
      addMarker(b.x + 1, b.y + 1);
      return;
    }
    // 0.62: kapłan albo mnich na własną Bibliotekę: wchodzi jako skryba (chłop PPM dalej naprawia; chłopów wysyła „Skryba +”)
    const scribeIds = selUnits().filter(u => u.type === 'kaplan' || u.type === 'mnich').map(u => u.id);
    if (b && b.team === game.me && b.done && BUILDINGS[b.kind].scribes && scribeIds.length) {
      send({ t: 'garrison', ids: scribeIds, bld: b.id });
      const rest = selUnits().filter(u => !scribeIds.includes(u.id));
      if (rest.some(u => UNITS[u.type].gatherer) && b.hp < b.maxHp) send({ t: 'help', ids: rest.map(u => u.id), bld: b.id });
      addMarker(b.x + 1, b.y + 1);
      return;
    }
    // własne gotowe umocnienie: wojsko wchodzi do załogi (chłopi dalej naprawiają)
    const crewIds = selUnits().filter(u => !UNITS[u.type].gatherer && !UNITS[u.type].civil && !UNITS[u.type].ship && !UNITS[u.type].animal).map(u => u.id);
    if (b && b.team === game.me && b.done && BUILDINGS[b.kind].crew && crewIds.length) {
      send({ t: 'garrison', ids: crewIds, bld: b.id });
      const rest = selUnits().filter(u => !crewIds.includes(u.id));
      if (rest.some(u => UNITS[u.type].gatherer) && b.hp < b.maxHp) send({ t: 'help', ids: rest.map(u => u.id), bld: b.id });
      return;
    }
    if (b && (!b.done || (b.hp < b.maxHp && selUnits().some(u => UNITS[u.type].gatherer))) && b.team === game.me) {
      send({ t: 'help', ids, bld: b.id });
      const others = selUnits().filter(u => !UNITS[u.type].gatherer).map(u => u.id);
      if (others.length && tile) send({ t: 'move', ids: others, x: tile[0], y: tile[1] });
      return;
    }
    if (!tile) return;
    if ((b && b.kind === 'farm' && b.team === game.me) || (OBJECT_RES[game.world.obj(tile[0], tile[1])] && (!game.vision || game.vision.isExplored(tile[0], tile[1])))) {
      send({ t: 'gather', ids, x: tile[0], y: tile[1] });
      addMarker(tile[0], tile[1]);
      return;
    }
    send({ t: 'move', ids, x: tile[0], y: tile[1] });
    addMarker(tile[0], tile[1]);
  }

  function ghost(): Ghost | null {
    if (!hover) return null;
    if (mode.k === 'wall') {
      const line = mode.start ? wallLine(mode.start[0], mode.start[1], hover[0], hover[1]) : [hover];
      let stone = game.player.res.stone;
      const cost = BUILDINGS.wall.cost.stone ?? 0;
      const tiles = line.map(([x, y]) => {
        const ok = game.canPlace('wall', x, y) && stone >= cost;
        if (ok) stone -= cost;
        return [x, y, ok] as [number, number, boolean];
      });
      return { kind: 'wall', x: hover[0], y: hover[1], ok: tiles.some(t => t[2]), tiles };
    }
    if (mode.k !== 'place') return null;
    const n = BUILDINGS[mode.kind].size;
    const x = hover[0] - Math.floor((n - 1) / 2), y = hover[1] - Math.floor((n - 1) / 2);
    return { kind: mode.kind, x, y, ok: game.canPlace(mode.kind, x, y) && affordable(bldCost(mode.kind)) };
  }

  function placeWall(a: [number, number], b: [number, number]) {
    send({ t: 'wall', ids: selUnits().map(u => u.id), x0: a[0], y0: a[1], x1: b[0], y1: b[1] });
    audio.play('order', 0.6);
  }

  /** LPM w trybie specjalnym (budowa, mur, atak w marszu). Zwraca true, gdy kliknięcie zostało zużyte. */
  function modeDown(shift: boolean): boolean {
    if (mode.k === 'patrol') {
      if (hover) { send({ t: 'patrol', ids: selUnits().map(u => u.id), x: hover[0], y: hover[1] }); addMarker(hover[0], hover[1]); audio.play('order', 0.6); }
      mode = { k: 'normal' }; cmdSig = '';
      return true;
    }
    if (mode.k === 'capture') {
      const [wx, wy] = renderer.screenToWorld(mouse.x, mouse.y);
      const cb = renderer.pickBuilding(wx, wy);
      if (cb && game.enemy(cb.team, game.me)) { send({ t: 'capture', ids: selUnits().map(u => u.id), bld: cb.id }); audio.play('order', 0.6); }
      else flashTip('Przejmij: wskaż wrogi budynek');
      mode = { k: 'normal' }; cmdSig = '';
      return true;
    }
    if (mode.k === 'guard') {
      const [wx, wy] = renderer.screenToWorld(mouse.x, mouse.y);
      const ids = selUnits().map(u => u.id);
      const gu = renderer.pickUnit(wx, wy, game.units.filter(u => game.friendly(u.team, game.me) && !sel.units.has(u.id)));
      const gb = gu ? null : renderer.pickBuilding(wx, wy);
      if (gu) send({ t: 'guard', ids, unit: gu.id });
      else if (gb && game.friendly(gb.team, game.me)) send({ t: 'guard', ids, bld: gb.id });
      else flashTip('Straż: wskaż swoją albo sojuszniczą jednostkę lub budynek');
      audio.play('order', 0.6);
      mode = { k: 'normal' }; cmdSig = '';
      return true;
    }
    if (mode.k === 'place') {
      const g = ghost();
      if (g) {
        send({ t: 'build', ids: selUnits().map(u => u.id), kind: g.kind, x: g.x, y: g.y });
        audio.play('order', 0.6);
        if (!shift) { mode = { k: 'normal' }; cmdSig = ''; }
      }
      return true;
    }
    if (mode.k === 'wall') {
      if (!hover) return true;
      if (!mode.start) { mode.start = hover; wallDrag = true; }
      else { placeWall(mode.start, hover); mode = shift ? { k: 'wall', start: null } : { k: 'normal' }; cmdSig = ''; }
      return true;
    }
    if (mode.k === 'pray') {
      if (!hover) return true;
      // dotyk: pierwsze stuknięcie pokazuje krąg mocy, drugie (w kręgu) uderza; pomyłka palcem nie marnuje 12 minut
      // drugie stuknięcie gdziekolwiek w kręgu uderza (wcześniej tylko 1,5 pola od środka: duży krąg Welesa się przesuwał)
      const pr = PATRONS[game.dev.dyn?.pat?.id ?? 'perun'].radius ?? 1.5;
      if (matchMedia('(pointer:coarse)').matches && (!mode.at || Math.hypot(hover[0] - mode.at[0], hover[1] - mode.at[1]) > Math.max(1.5, pr))) {
        mode.at = [hover[0], hover[1]];
        return true;
      }
      const at = mode.at ?? hover;
      send({ t: 'pray', x: at[0], y: at[1] }); audio.play('order', 0.6);
      mode = { k: 'normal' }; cmdSig = ''; grpSig = '';
      return true;
    }
    if (mode.k === 'cast') {
      const sp = SPELLS[mode.spell];
      if (sp.target === 'unit') {
        const [wx, wy] = renderer.screenToWorld(mouse.x, mouse.y);
        const eu = renderer.pickUnit(wx, wy, game.units.filter(u => game.enemy(u.team, game.me) && !UNITS[u.type].animal));
        if (eu) { send({ t: 'cast', id: mode.id, spell: mode.spell, unit: eu.id, ids: mode.ids, x: Math.floor(eu.x), y: Math.floor(eu.y) }); audio.play('order', 0.6); }
        else { game.note(`${sp.name}: wskaż wroga`, 'warn'); return true; }
      } else if (hover) { send({ t: 'cast', id: mode.id, spell: mode.spell, x: hover[0], y: hover[1], ids: mode.ids }); audio.play('order', 0.6); }
      mode = { k: 'normal' }; cmdSig = '';
      return true;
    }
    if (mode.k === 'amove') {
      if (hover) { send({ t: 'amove', ids: selUnits().map(u => u.id), x: hover[0], y: hover[1] }); addMarker(hover[0], hover[1]); audio.play('order', 0.6); }
      mode = { k: 'normal' }; cmdSig = '';
      return true;
    }
    return false;
  }
  let wallDrag = false;
  /** Puszczenie przycisku przy murze: przeciągnięta linia od razu staje. */
  function modeUp(shift: boolean) {
    if (mode.k !== 'wall' || !wallDrag) return;
    wallDrag = false;
    if (mode.start && hover && (hover[0] !== mode.start[0] || hover[1] !== mode.start[1])) {
      placeWall(mode.start, hover);
      mode = shift ? { k: 'wall', start: null } : { k: 'normal' }; cmdSig = '';
    }
  }

  // ---------- wejście: mysz ----------
  const mouse = { x: -1, y: -1, inside: false };
  let drag: { x0: number; y0: number; x1: number; y1: number; mode: 'select' | 'pan' | 'wait'; moved: boolean; t: number } | null = null;
  let lastClick = { t: 0, id: -1 };

  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerenter', e => { mouse.inside = true; mouse.x = e.clientX; mouse.y = e.clientY; });
  canvas.addEventListener('pointerleave', () => { mouse.inside = false; renderer.hoverUnit = -1; if (!drag) hover = null; });

  canvas.addEventListener('pointerdown', e => {
    if (!game) return;
    mouse.x = e.clientX; mouse.y = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType === 'touch') { touchDown(e); return; }
    hover = renderer.pickTile(...renderer.screenToWorld(e.clientX, e.clientY));
    if (e.button === 2) { contextOrder(e.clientX, e.clientY); return; }
    if (e.button === 1) { e.preventDefault(); drag = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, mode: 'pan', moved: false, t: 0 }; return; }
    if (e.button === 0) {
      if (modeDown(e.shiftKey)) return;
      drag = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, mode: 'select', moved: false, t: 0 };
    }
  });

  canvas.addEventListener('pointermove', e => {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.inside = true;
    if (game) hover = renderer.pickTile(...renderer.screenToWorld(e.clientX, e.clientY));
    if (e.pointerType === 'touch') { touchMove(e); return; }
    if (game) { const hu = renderer.pickUnit(...renderer.screenToWorld(e.clientX, e.clientY), game.units); renderer.hoverUnit = hu ? hu.id : -1; }
    if (!drag) return;
    const dx = e.clientX - drag.x1, dy = e.clientY - drag.y1;
    drag.x1 = e.clientX; drag.y1 = e.clientY;
    if (Math.hypot(drag.x1 - drag.x0, drag.y1 - drag.y0) > 6) drag.moved = true;
    if (drag.mode === 'pan') { renderer.cam.x -= dx / renderer.cam.zoom; renderer.cam.y -= dy / renderer.cam.zoom; clampCam(); }
  });

  canvas.addEventListener('pointerup', e => {
    if (e.pointerType === 'touch') { touchUp(e); return; }
    modeUp(e.shiftKey);
    if (!drag) return;
    if (drag.mode === 'select') {
      if (drag.moved) boxSelect(drag.x0, drag.y0, drag.x1, drag.y1, e.shiftKey);
      else {
        const u = clickSelect(e.clientX, e.clientY, e.shiftKey);
        const now = performance.now();
        if (u && lastClick.id === u.id && now - lastClick.t < 350) selectSameType(u.type);
        lastClick = { t: now, id: u?.id ?? -1 };
      }
    }
    drag = null;
  });

  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    if (game) zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)));
  }, { passive: false });

  // ---------- wejście: dotyk ----------
  const touches = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  let longPress: ReturnType<typeof setTimeout> | null = null;
  let lastTap = { t: 0, id: -1 };

  function touchDown(e: PointerEvent) {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (longPress) { clearTimeout(longPress); longPress = null; }
    if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); drag = null; return; }
    drag = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, mode: 'wait', moved: false, t: performance.now() };
    // przytrzymanie w miejscu: ramka zaznaczania
    longPress = setTimeout(() => {
      if (drag && drag.mode === 'wait' && !drag.moved) { drag.mode = 'select'; navigator.vibrate?.(20); }
    }, 420);
  }

  function touchMove(e: PointerEvent) {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) {
      const [a, b] = [...touches.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / pinch);
      pinch = d;
      return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x1, dy = e.clientY - drag.y1;
    drag.x1 = e.clientX; drag.y1 = e.clientY;
    if (Math.hypot(drag.x1 - drag.x0, drag.y1 - drag.y0) > 10) {
      drag.moved = true;
      if (drag.mode === 'wait') drag.mode = mode.k === 'wall' && wallDrag ? 'select' : 'pan';
    }
    if (drag.mode === 'pan') { renderer.cam.x -= dx / renderer.cam.zoom; renderer.cam.y -= dy / renderer.cam.zoom; clampCam(); }
  }

  function touchUp(e: PointerEvent) {
    touches.delete(e.pointerId);
    if (longPress) { clearTimeout(longPress); longPress = null; }
    if (touches.size < 2) pinch = 0;
    if (!drag) return;
    hover = renderer.pickTile(...renderer.screenToWorld(e.clientX, e.clientY));
    if (drag.mode === 'select' && drag.moved && mode.k !== 'wall') boxSelect(drag.x0, drag.y0, drag.x1, drag.y1, false);
    else if (drag.mode === 'select' && !drag.moved && mode.k === 'normal') inspectAt(e.clientX, e.clientY);
    else if (!drag.moved && performance.now() - drag.t < 420) tap(e.clientX, e.clientY);
    else if (mode.k === 'wall' && wallDrag) modeUp(false);
    drag = null;
  }

  /** Stuknięcie: swoje zaznacza, cudze albo pusty teren dostaje rozkaz od zaznaczonych. */
  function tap(px: number, py: number) {
    if (modeDown(false)) { wallDrag = false; return; }
    const [wx, wy] = renderer.screenToWorld(px, py);
    const u = renderer.pickUnit(wx, wy, game.units.filter(v => v.team === game.me));
    const now = performance.now();
    if (u && UNITS[u.type].animal && selUnits().some(v => UNITS[v.type].gatherer)) { contextOrder(px, py); return; }
    if (u) {
      if (lastTap.id === u.id && now - lastTap.t < 380) selectSameType(u.type);
      else { sel.units.clear(); sel.building = null; sel.units.add(u.id); selectionChanged(); }
      lastTap = { t: now, id: u.id };
      return;
    }
    lastTap = { t: now, id: -1 };
    const b = renderer.pickBuilding(wx, wy);
    const myB = b && b.team === game.me;
    if (myB && !(sel.units.size && (!b!.done || b!.kind === 'farm'))) { clickSelect(px, py, false); return; }
    if (sel.units.size || sel.building !== null) contextOrder(px, py);
    else clickSelect(px, py, false);
  }

  // ---------- minimapa ----------
  const miniCanvas = $<HTMLCanvasElement>('mini');
  let miniDrag = false;
  const miniJump = (e: PointerEvent) => {
    const r = miniCanvas.getBoundingClientRect();
    const [tx, ty] = minimap.miniToTile(e.clientX - r.left, e.clientY - r.top);
    centerAt(tx, ty, 0);
  };
  miniCanvas.addEventListener('pointerdown', e => {
    if (!game) return;
    // znacznik wydarzenia pod kursorem/palcem: kamera dokładnie na wydarzenie
    if (e.button === 0) {
      const r = miniCanvas.getBoundingClientRect();
      const hit = wyd.hitMini(e.clientX - r.left, e.clientY - r.top, (x, y) => minimap.tileToMini(x, y));
      if (hit) { centerAt(hit.x + 0.5, hit.y + 0.5, game.world.height(hit.x, hit.y)); minimap.ping = { x: hit.x, y: hit.y, t: performance.now() }; return; }
    }
    if (e.button === 2 && (sel.units.size)) {
      // PPM na minimapie: marsz zaznaczonych
      const r = miniCanvas.getBoundingClientRect();
      const [tx, ty] = minimap.miniToTile(e.clientX - r.left, e.clientY - r.top);
      send({ t: 'move', ids: selUnits().map(u => u.id), x: Math.floor(tx), y: Math.floor(ty) });
      audio.play('order', 0.6);
      return;
    }
    miniDrag = true; miniCanvas.setPointerCapture(e.pointerId); miniJump(e);
  });
  miniCanvas.addEventListener('pointermove', e => { if (miniDrag) miniJump(e); });
  miniCanvas.addEventListener('pointerup', () => { miniDrag = false; });
  miniCanvas.addEventListener('contextmenu', e => e.preventDefault());
  $('mapBtn').addEventListener('click', () => $('bar').classList.toggle('showmap'));

  $('idleBtn').addEventListener('click', () => nextIdle());
  let idleIdx = 0;
  function nextIdle() {
    const idle = idlePeasants();
    if (!idle.length) return;
    const u = idle[idleIdx++ % idle.length];
    sel.units.clear(); sel.building = null; sel.units.add(u.id); selectionChanged();
    centerAt(u.x, u.y, u.z);
  }

  // ---------- klawiatura ----------
  const keys = new Set<string>();
  addEventListener('keydown', e => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || !game) return;
    if (isOpen($('koronaBox')) && e.key === 'Escape') { modal($('koronaBox'), false); return; }
    if (isOpen(menu) || isOpen(lobbyBox) || isOpen(helpBox) || isOpen(devBox) || isOpen(econBox) || isOpen(armyBox) || isOpen(kronikaBox)) { if ((e.key === 'Escape' || (e.key.toLowerCase() === 'j' && isOpen(econBox)) || (e.key.toLowerCase() === 'k' && isOpen(armyBox)) || (e.key.toLowerCase() === 'l' && isOpen(kronikaBox))) && game) { modal(menu, false); modal(helpBox, false); modal(devBox, false); modal(econBox, false); modal(armyBox, false); modal(kronikaBox, false); } return; }
    const k = e.key.toLowerCase();
    if (e.key === 'Enter') { e.preventDefault(); openChat(); return; }
    if (e.key === 'Home') { e.preventDefault(); if (!wyd.jumpNext()) flashTip('Na mapie nie ma teraz żadnych wydarzeń'); return; }
    const digit = /^digit([1-9])$/i.exec(e.code)?.[1];
    if (digit && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      saveGroup(Number(digit));
      return;
    }
    if (digit && !e.altKey) { recallGroup(Number(digit)); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'a') {
      e.preventDefault();
      sel.building = null; sel.units.clear();
      for (const u of game.units) if (u.team === game.me && !UNITS[u.type].gatherer) sel.units.add(u.id);
      selectionChanged();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    keys.add(k);
    const gi = GRID_KEYS.indexOf(k);
    if (gi >= 0 && !e.shiftKey && grid[gi]) { denySfx(grid[gi]!); grid[gi]!.act(); updateGrid(); return; }
    if (k === 'g') renderer.showGrid = !renderer.showGrid;
    if (k === 'h' && game.mode !== 'bitwa') { renderDev(true); modal(devBox, true); }
    if (k === 'j') { renderEcon(true); modal(econBox, true); }
    if (k === 'k') { renderArmy(true); modal(armyBox, true); }
    if (k === 'l') openKronika();
    if (k === 'b') usePatron();
    if (e.key === 'F1' || e.key === '?') { e.preventDefault(); openCodex(); }
    if (k === ',') selectWhere(u => isArmy(u) && standing(u));
    if (k === 'e' && e.shiftKey) renderer.effects = !renderer.effects;
    if (k === '.') nextIdle();
    if (k === ' ') { e.preventDefault(); if (!centerOnSelection() && lastAlert) centerAt(lastAlert[0] + 0.5, lastAlert[1] + 0.5, game.world.height(lastAlert[0], lastAlert[1])); }
    if (k === '+' || k === '=') zoomAt(renderer.cssW / 2, renderer.cssH / 2, 1.25);
    if (k === '-' || k === '_') zoomAt(renderer.cssW / 2, renderer.cssH / 2, 0.8);
    if (k === 'escape') { if (isOpen($('pickBox'))) { modal($('pickBox'), false); return; } if (mode.k !== 'normal') mode = { k: 'normal' }; else { sel.units.clear(); sel.building = null; sel.look = null; } cmdSig = ''; selSig = ''; grpSig = ''; }
    if (k === 'backspace' && sel.building !== null) send({ t: 'cancel', bld: sel.building });
    if (k.startsWith('arrow')) e.preventDefault();
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  // ---------- pętla ----------
  function resize() {
    const dpr = lowPower() ? 1 : Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; ground.width = W; ground.height = H; }
    renderer.dpr = dpr;
    $('mapBtn').classList.toggle('hidden', innerWidth > 560);
  }

  let last = performance.now(), fpsT = 0, fpsN = 0, uiT = 0;
  let lastInfo = '';

  /** Opis kafelka pod kursorem w podpowiedzi przy pasku (tylko myszą). */
  function updateHoverTitle() {
    if (!hover || !matchMedia('(pointer:fine)').matches) return;
    const [x, y] = hover, w = game.world;
    if (game.vision && !game.vision.isExplored(x, y)) { canvas.title = ''; return; }
    const o = w.obj(x, y);
    const n = game.resourceLeft(x, y);
    const s = `${TERRAIN[w.terrain(x, y)].name}${o ? ' · ' + OBJECT_NAMES[o] + (OBJECT_RES[o] && n !== null ? ` (zostało ${n})` : '') : ''}`;
    if (s !== lastInfo) { lastInfo = s; canvas.title = s; }
  }

  /** Pomiar płynności dla trybu auto: średni odstęp klatek w oknach po 4 s. */
  const perf = { n: 0, sum: 0, slow: 0 };
  let lastDraw = 0;
  /** 0.68: wyjątek w klatce (np. ujemny promień w ellipse z Wielkiej Wojny na mapie 512) zatrzymywał całą pętlę gry
   *  (następna klatka była zamawiana dopiero na końcu): teraz przepada tylko ta klatka, a płótno wraca do stanu wyjściowego. */
  let frameErrs = 0;
  function frame(now: number) {
    try { frameStep(now); } catch (e) {
      if (frameErrs++ < 5) console.error('Błąd klatki (gra toczy się dalej):', e);
      try { renderer.recover(); } catch { /* bez płótna */ }
      requestAnimationFrame(frame);
    }
  }
  function frameStep(now: number) {
    // limit klatek: ekrany 90/120 Hz nie rysują częściej niż 60 razy na sekundę (połowa pracy i ciepła telefonu),
    // tryb oszczędny 30, a za otwartym menu wystarczy jedna klatka na sekundę (przewijanie menu zostaje płynne)
    const gap = isOpen(menu) ? 1000 : lowPower() ? 30 : 14;
    if (now - lastDraw < gap) { requestAnimationFrame(frame); return; }
    lastDraw = now;
    if (preview && game && !isOpen(menu)) preview = false;
    if (gfx === 'auto' && !gfxLow && game && !document.hidden && !isOpen(menu)) {
      const d = now - last;
      if (d < 250) { perf.n++; perf.sum += d; }
      if (perf.sum > 4000) {
        const avg = perf.sum / perf.n;
        perf.slow = avg > 45 ? perf.slow + 1 : 0; perf.n = 0; perf.sum = 0;
        if (perf.slow >= 2) { gfxLow = true; flashTip('Grafika oszczędna: urządzenie nie nadążało, więc obniżyłem rozdzielczość (zmienisz w menu: Grafika)'); }
      }
    }
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now; clock += dt;
    resize();
    if (game) {
      const c = renderer.cam, sp = 900 * dt / c.zoom;
      let vx = 0, vy = 0;
      if (keys.has('arrowleft')) vx -= 1;
      if (keys.has('arrowright')) vx += 1;
      if (keys.has('arrowup')) vy -= 1;
      if (keys.has('arrowdown')) vy += 1;
      if (mouse.inside && mouse.x >= 0 && !drag && document.hasFocus() && matchMedia('(pointer:fine)').matches && !isOpen(menu)) {
        const m = 6;
        if (mouse.x < m) vx -= 1; else if (mouse.x > renderer.cssW - m) vx += 1;
        if (mouse.y < m) vy -= 1; else if (mouse.y > renderer.cssH - m) vy += 1;
      }
      if (vx || vy) { c.x += vx * sp; c.y += vy * sp; clampCam(); }

      // gra z komputerem stoi, gdy menu jest otwarte (przez sieć toczy się dalej)
      if (!(isOpen(menu) && game instanceof LocalSession)) game.update(dt);
      // zaznaczenie nie może wskazywać poległych ani tego, co skryła mgła
      let lost = false;
      for (const id of sel.units) if (!game.unit(id)) { sel.units.delete(id); lost = true; }
      if (sel.building !== null) { const b = game.building(sel.building); if (!b || !renderer.seesBuilding(b)) { sel.building = null; lost = true; } }
      if (lost) { cmdSig = ''; selSig = ''; }

      canvas.style.cursor = mode.k === 'amove' || mode.k === 'cast' || mode.k === 'pray' || mode.k === 'capture' ? 'crosshair' : mode.k === 'place' || mode.k === 'wall' ? 'copy' : 'default';
      renderer.aim = null;
      // podpowiedź celowania w jednym miejscu (zamiast kilku komunikatów), panel misji schowany na czas celowania
      document.body.classList.toggle('aiming', mode.k === 'pray' || mode.k === 'cast');
      {
        const pat = game.dev.dyn?.pat, at = $('aimTip');
        // Korona: czy stawiana budowla będzie się liczyć do ziem (łańcuch od stolicy)
        let chainTip = '';
        const wv = game.dev.wr;
        if (mode.k === 'place' && hover && wv?.chain && wv.reach) {
          const pts: [number, number][] = [...(wv.chain.cap ? [wv.chain.cap] : []), ...wv.chain.links.map(l => [l[2], l[3]] as [number, number])];
          const d = pts.length ? Math.min(...pts.map(p => Math.hypot(p[0] - hover![0], p[1] - hover![1]))) : Infinity;
          const anchorKind = mode.kind === 'warownia' || mode.kind === 'forteca' || mode.kind === 'townhall';
          const lim = anchorKind ? wv.reach * 3 : wv.reach;
          if (!pts.length) chainTip = wv.chain.moveIn >= 0 ? `Bez stolicy: ziemie wrócą po odbudowie grodu przy miejscu startu albo za ${Math.ceil(wv.chain.moveIn / 60)} min` : '';
          else if (d > lim && !BUILDINGS[mode.kind].wall) chainTip = anchorKind ? `Poza łańcuchem ziem (${Math.round(d)} pól od kotwicy, skok do ${lim}): nie da ziemi` : `Poza zasięgiem warowni (${Math.round(d)} z ${lim} pól): nie liczy się do ziem`;
        }
        const txt = chainTip || (mode.k === 'pray' && pat ? (matchMedia('(pointer:coarse)').matches ? (mode.at ? `${PATRONS[pat.id].power}: stuknij w krąg, żeby uderzyć` : `${PATRONS[pat.id].power}: stuknij miejsce na mapie`) : `${PATRONS[pat.id].power}: wskaż miejsce (Esc: anuluj)`) : '');
        if (at.textContent !== txt) { at.textContent = txt; at.classList.toggle('hidden', !txt); }
      }
      if (mode.k === 'pray') {
        const pat = game.dev.dyn?.pat, at = mode.at ?? hover;
        if (!pat) { mode = { k: 'normal' }; cmdSig = ''; }
        else if (at) renderer.aim = { x: at[0] + 0.5, y: at[1] + 0.5, r: PATRONS[pat.id].radius ?? 1, from: [at[0] + 0.5, at[1] + 0.5], range: 0 };
      }
      if (mode.k === 'cast' && hover) {
        const sp = SPELLS[mode.spell], h = game.unit(mode.id);
        if (!h) { mode = { k: 'normal' }; cmdSig = ''; }
        else renderer.aim = { x: hover[0] + 0.5, y: hover[1] + 0.5, r: sp.target === 'unit' ? 0.7 : sp.radius, from: [h.x, h.y], range: sp.range };
      }
      // 0.68: kadr końca w miejscu ostatniego ważnego zdarzenia. W tej samej klatce kamera jedzie na miejsce, rysujemy
      // scenę i robimy kadr (teren: blit na karcie, warstwa 2D: kopia), a potem kamera wraca i klatka rysuje się
      // zwyczajnie: przeglądarka pokazuje tylko drugi obraz, więc gracz nie widzi mrugnięcia (koszt: jedna podwójna klatka).
      const go = !preview ? chwile.goTo : null;
      if (go) {
        const c = renderer.cam, back = { x: c.x, y: c.y, zoom: c.zoom }, w = game.world;
        // teren wokół miejsca mógł się jeszcze nie wygenerować (gracz tam nie patrzył)
        const ccx = Math.floor(go[0] / CHUNK), ccy = Math.floor(go[1] / CHUNK);
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const cx = ccx + dx, cy = ccy + dy;
          if (cx >= 0 && cy >= 0 && cx < w.chunksPerSide && cy < w.chunksPerSide && !w.hasChunk(cx, cy)) w.chunk(cx, cy);
        }
        const [gx, gy] = toScreen(go[0], go[1], w.height(Math.floor(go[0]), Math.floor(go[1])));
        c.x = gx; c.y = gy; c.zoom = Math.max(0.7, Math.min(1.2, c.zoom)); clampCam();
        try {
          renderer.render(clock, sel, null, [], null);
          if (chwile.ready(() => true)) chwile.capture([ground, canvas], (sx, sy, sw, sh, ow, oh) => terrain.grab(sx, sy, sw, sh, ow, oh));
        } finally { c.x = back.x; c.y = back.y; c.zoom = back.zoom; }
      }
      renderer.render(clock, sel, hover, markers, ghost());
      // 0.67: kadr wielkiej chwili: tylko tuż po narysowaniu sceny (obraz WebGL jest ważny tylko w tej klatce)
      // (środek widoku musi być poznany: kadr samej mgły nic nie pokazuje)
      if (!preview && chwile.wanted && viewKnown() && chwile.ready((x, y) => {
        const [px, py] = renderer.worldToScreen(...toScreen(x + 0.5, y + 0.5, game.world.height(Math.floor(x), Math.floor(y))));
        return px > renderer.cssW * 0.15 && px < renderer.cssW * 0.85 && py > renderer.cssH * 0.15 && py < renderer.cssH * 0.85;
      })) chwile.capture([ground, canvas], (sx, sy, sw, sh, ow, oh) => terrain.grab(sx, sy, sw, sh, ow, oh));
      if (!preview) wyd.drawMap(canvas.getContext('2d')!, renderer, game);
      if (drag && drag.mode === 'select' && drag.moved) renderer.drawBox(drag.x0, drag.y0, drag.x1, drag.y1);
      const corners: [number, number][] = [[0, 0], [renderer.cssW, 0], [renderer.cssW, renderer.cssH], [0, renderer.cssH]].map(([x, y]) => renderer.screenToWorld(x, y));
      const mi = game.dev.mi;
      const lgv = game.dev.lg;
      minimap.marks = [...(mi ? [...mi.points.map(p => ({ x: p.x, y: p.y, c: p.owner >= 0 ? TEAM_COLORS[game.color(p.owner)] : '#efe4c4' })), ...mi.hunts.map(h => ({ x: h.x, y: h.y, c: '#8fd4ff', star: true }))] : []),
        ...(lgv ? [...lgv.rumours.map(r => ({ x: r.x, y: r.y, c: '#f2d46a', dot: true })), ...lgv.pilgrims.map(p => ({ x: p.x, y: p.y, c: '#ffffff', star: true }))] : []),
        ...(game.dev.nw?.necro ? [{ x: game.dev.nw.x, y: game.dev.nw.y, c: '#8fe07a', star: true }] : []),
        // miejsca mocy: kółko w barwie właściciela (niczyje: białe)
        ...(game.dev.pl?.sites ?? []).filter(s => s.owner !== undefined && s.kind !== 'zupa').map(s => ({ x: s.x, y: s.y, c: s.owner! >= 0 ? TEAM_COLORS[game.color(s.owner!)] : '#f4ecd0', dot: true })),
        // 0.63: po Kartografii także niewykorzystane ruiny i jaskinie (małe brązowe kropki)
        ...((game.dev.mo?.sitesSeen ?? 0) >= 1 ? (game.dev.pl?.sites ?? []).filter(s => (s.kind === 'ruiny' || s.kind === 'jaskinia') && !s.looted).map(s => ({ x: s.x, y: s.y, c: '#c9a26a', dot: true, r: 2.2 })) : []),
        // 0.63: żupy: biały romb (bogata większy), obwódka w barwie właściciela
        ...(game.dev.pl?.sites ?? []).filter(s => s.kind === 'zupa').map(s => ({ x: s.x, y: s.y, c: '#ffffff', r: s.rich ? 6 : 4.5, ...((s.owner ?? -1) >= 0 ? { ring: TEAM_COLORS[game.color(s.owner!)] } : {}) }))];
      const wv = game.dev.wr;
      // szlak pielgrzymki: trwającej albo podglądanej z okna wyboru (przez 8 s)
      const pp = game.dev.lg?.pilg?.path;
      minimap.trail = pp ?? (pilgPreview && performance.now() - pilgPreview[4] < 8000 ? [pilgPreview[0], pilgPreview[1], pilgPreview[2], pilgPreview[3]] : null);
      minimap.chain = wv?.chain ? { ...wv.chain, c: TEAM_COLORS[game.color(game.me)] } : null;
      minimap.flags = wv?.reg && wv.at ? wv.reg.map((o, id) => ({ o, p: wv.at![id] })).filter(f => f.o >= 0 && f.p && f.p[0] >= 0).map(f => ({ x: f.p[0], y: f.p[1], c: TEAM_COLORS[game.color(f.o)] })) : [];
      minimap.render(game.units, corners, game.buildings, game.vision, t => game.color(t), u => renderer.seesUnit(u), b => renderer.seesBuilding(b));
      if (!preview) minimap.drawLayer((g, toMini, big) => wyd.drawMini(g, toMini, big, game, b => renderer.seesBuilding(b)));
      alarmy.klatka();
      audio.observe(game, { x: renderer.cam.x, y: renderer.cam.y, zoom: renderer.cam.zoom, w: renderer.cssW, h: renderer.cssH }, dt);

      fpsN++; fpsT += dt;
      if (fpsT >= 0.5) { fpsN = 0; fpsT = 0; }
      uiT += dt;
      if (uiT > 0.2) {
        uiT = 0;
        // nazwa krainy pod środkiem widoku (wielkie mapy, tylko poznane ziemie)
        const rl = $('realmName');
        if (game.world.size >= REALM_FROM) {
          const [wx, wy] = renderer.screenToWorld(renderer.cssW / 2, renderer.cssH / 2), S = game.world.size;
          const [cx, cy] = renderer.pickTile(wx, wy) ?? [S / 2, S / 2];
          const ix = Math.max(0, Math.min(S - 1, Math.floor(cx))), iy = Math.max(0, Math.min(S - 1, Math.floor(cy)));
          const v = game.vision, known = !v || v.state(iy * S + ix) > 0;
          const r = game.world.gen.realm.regionAt(ix, iy), txt = known ? `${r.name} · ${kindLabel(r, TERRAIN[game.world.terrain(ix, iy)].cost > 0)}` : 'nieznane ziemie';
          if (rl.textContent !== txt) rl.textContent = txt;
          rl.hidden = false;
        } else rl.hidden = true;
        $('musicBtn').title = audio.musicOn ? `Muzyka: ${audio.theme}` : 'Muzyka (wyłączona)';
        // automatyczny zarządca został wycofany (zbyt ułatwiał grę): stare zapisy z włączonym wyłączamy
        if (game.econ.st.on && !game.outcome && (performance.now() - stewardOff > 3000)) { stewardOff = performance.now(); send({ t: 'steward', on: false, want: game.econ.st.want, rest: null }); }
        updateTop(); updateMessages(); updateGrid(); updateHoverTitle(); renderGroups(); updatePopBox(); updateBookBox(); renderQuest(); renderDev(); renderEcon(); renderArmy(); reinforce();
        if (watching()) updateWatchBar();
        else if (!preview) {
          const [wx, wy] = renderer.screenToWorld(renderer.cssW / 2, renderer.cssH / 2), ct = renderer.pickTile(wx, wy);
          if (ct) chwile.observe({ me: game.me, time: game.time, names: game.names, chronicle: game.chronicle, units: game.units, buildings: game.buildings, outcome: game.outcome, known: game.vision ? (x, y) => !!game.vision?.isExplored(x, y) : undefined },
            { cx: ct[0], cy: ct[1], r: Math.min(renderer.cssW, renderer.cssH) / 2 / (HW * renderer.cam.zoom) * 0.9 }, u => renderer.seesUnit(u));
          // Wielka Wojna przez sieć (bez Korony w sesjach, która ma własne podsumowanie): koniec wieczoru z kroniki serwera
          if (game instanceof NetSession && !game.opts.kses && game.dev.wr) {
            const end = game.chronicle.find(e => e.id > netEveSeen && e.k === 'session' && !e.n?.[1]);
            if (end) {
              netEveSeen = Math.max(netEveSeen, end.id);
              const st = game.chronicle.filter(e => e.k === 'session' && e.n?.[1] && e.t <= end.t).sort((a, b) => b.t - a.t)[0];
              void pamiatkaWieczoru({ no: end.n?.[0] ?? game.dev.wr.evening, from: st?.t ?? 0, to: end.t }, 'Wielka Wojna').then(() => flashTip(`Latopis wieczoru ${end.n?.[0] ?? ''} trafił do Albumu (Kronika → Album)`));
            }
          }
        }
        if (game.outcome && !isOpen(endBox) && !endShown && !watching()) {
          endShown = true;
          void pamiatkaKonca(game.outcome === 'win');
          clearLive();
          keepHeroCard(false);
          const win = game.outcome === 'win';
          const camp = game.dev.mi?.camp;
          if (camp && win) { campWon(camp.n); showCampCard(camp.n, true); } else {
          $('endTitle').textContent = win ? 'Zwycięstwo!' : 'Porażka';
          const t = `${Math.floor(game.time / 60)} min ${Math.floor(game.time % 60)} s`;
          let text: string;
          if (game.mode === 'najazd') text = win ? `Horda rozbita po ${t}. Osady ocalały!` : 'Horda zalała osady. Spróbujcie jeszcze raz, może z murami.';
          else if (game.mode === 'obrona') text = win ? `Obóz wroga zrównany z ziemią po ${t}.` : 'Twoja osada upadła. Spróbuj ponownie, może z innym seedem.';
          else if (camp) text = `${camp.title}: twoje państwo upadło. Spróbuj jeszcze raz z menu kampanii.`;
          else text = win ? `Pokonałeś wszystkich rywali po ${t}.` : game.winnerName ? `Mecz wygrywa ${game.winnerName}.` : 'Twoje państwo upadło.';
          $('endText').textContent = text;
          // po wygranym Podboju można grać dalej na spokojnie
          $('endGoOn').hidden = !(win && game.mode === 'podboj' && !camp);
          modal(endBox, true);
          }
        }
      }
      updateSel();
      if (now - heroCardAt > 2000) { heroCardAt = now; trackHeroCard(); }
    }
    requestAnimationFrame(frame);
  }

  // ---------- dyplomacja ----------
  const diploBox = $('diplo');
  function renderDiplo() {
    renderNations();
    const list = $('diploList'), to = $<HTMLSelectElement>('tribTo'), res = $<HTMLSelectElement>('tribRes');
    const others = game.names.map((n, t) => ({ n, t })).filter(({ t }) => t !== game.me && !game.isAi(t));
    for (const id of ['tribLabel', 'tribTo']) $(id).parentElement && $(id).classList.toggle('hidden', !others.length);
    $('tribSend').parentElement!.classList.toggle('hidden', !others.length);
    list.replaceChildren(...others.map(({ n, t }) => {
      const dot = el('i'); dot.style.background = TEAM_COLORS[game.color(t)];
      const mine = game.wantsAlly(game.me, t), theirs = game.wantsAlly(t, game.me);
      const state = game.defeated[t] ? 'pokonany' : mine && theirs ? 'sojusznik' : theirs ? 'proponuje sojusz' : mine ? 'czekam na odpowiedź' : 'wróg';
      const btn = el('button', { type: 'button', className: mine ? 'on' : '', textContent: mine ? 'Zerwij sojusz' : theirs ? 'Przyjmij sojusz' : 'Zaproponuj sojusz', disabled: game.defeated[t] });
      btn.addEventListener('click', () => { send({ t: 'diplo', to: t, ally: !mine }); setTimeout(renderDiplo, 250); });
      return el('li', {}, dot, el('span', {}, n, ' ', el('small', { textContent: `· ${FACTIONS[game.factions[t]].name} · ${state}` })), btn);
    }));
    const keep = to.value;
    to.replaceChildren(...others.filter(o => !game.defeated[o.t]).map(o => new Option(o.n, String(o.t))));
    if (keep) to.value = keep;
    if (!res.options.length) for (const r of RES_LIST) res.add(new Option(RES_NAMES[r], r));
  }
  // ---------- ludy niezależne: dyplomacja, karta decyzji, kronika ----------
  let cardKey = '';
  const statusColor = (st: string) => st === 'wrogi' ? '#ff8a70' : st === 'nieufny' ? '#f3c27a' : st === 'neutralny' ? '#d8cdb0' : '#9fe07a';
  let warArm = -1;

  function renderNations() {
    const list = $('nationList');
    $('nationBox').classList.toggle('hidden', !game.nations.length);
    list.replaceChildren(...game.nations.map(n => {
      const def = NATIONS[n.kind];
      const dot = el('i'); dot.style.background = TEAM_COLORS[def.color];
      const st = n.gone ? 'zniknął' : repStatus(n.rep, n.lord === game.me);
      const chip = el('span', { className: 'st', textContent: `${st} · ${n.rep > 0 ? '+' : ''}${n.rep}` }); chip.style.color = statusColor(st);
      const bar = el('div', { className: 'repbar' }), fill = el('b');
      const f = n.rep / 100; fill.style.left = `${50 + Math.min(0, f) * 50}%`; fill.style.width = `${Math.abs(f) * 50}%`; fill.style.background = n.rep < 0 ? '#d6402e' : '#6fd04a';
      bar.append(fill, el('span'));
      const notes: string[] = [];
      if (n.lord === game.me) notes.push('płacą ci daninę');
      if (n.trade) notes.push(`dostawy: ${n.trade} na minutę`);
      if (n.kind === 'kupcy' && n.tariff >= 0) notes.push(['niskie cło', 'wysokie cło', 'zakaz wjazdu'][n.tariff]);
      if (n.blessed) notes.push('błogosławieństwo klasztoru');
      const kids: Node[] = [
        el('div', { className: 'hd' }, dot, el('b', { textContent: n.name }), el('small', { textContent: `${def.people} · ${n.leader}` }), chip),
        bar, el('small', { textContent: def.info + (notes.length ? ` · ${notes.join(' · ')}` : '') }),
      ];
      if (n.memory.length) kids.push(el('ul', { className: 'mem' }, ...n.memory.slice().reverse().map(m => el('li', { textContent: `${Math.floor(m.t / 60)}. min: ${m.text}${m.d ? ` (${m.d > 0 ? '+' : ''}${m.d})` : ''}` }))));
      if (!n.gone) {
        const acts = el('div', { className: 'acts' });
        for (const [r, amt] of [['food', 100], ['wood', 100], ['gold', 100]] as [Res, number][]) {
          const b = el('button', { type: 'button', textContent: `Dar: ${amt} ${RES_GENITIVE[r]}`, disabled: game.player.res[r] < amt });
          b.addEventListener('click', () => { send({ t: 'tribute', to: n.team, res: r, amount: amt }); audio.play('order', 0.5); setTimeout(renderDiplo, 300); });
          acts.append(b);
        }
        if (n.rep > REP_HOSTILE || n.lord === game.me) {
          const w = el('button', { type: 'button', textContent: warArm === n.team ? 'Na pewno? Kliknij jeszcze raz' : 'Wypowiedz wojnę' });
          w.addEventListener('click', () => {
            if (warArm !== n.team) { warArm = n.team; renderDiplo(); return; }
            warArm = -1; send({ t: 'war', nation: n.team }); setTimeout(renderDiplo, 300);
          });
          acts.append(w);
        }
        if (n.x >= 0) {
          const show = el('button', { type: 'button', textContent: 'Pokaż na mapie' });
          show.addEventListener('click', () => { modal(diploBox, false); centerAt(n.x + 0.5, n.y + 0.5, game.world.height(n.x, n.y)); });
          acts.append(show);
        }
        kids.push(acts);
      }
      return el('li', {}, ...kids);
    }));
  }

  const nationOf = (team: number) => game.nations.find(n => n.team === team);
  const myName = () => game.names[game.me];

  /** Karta decyzji: pokazuje się, gdy historia czeka na wybór gracza. */
  function updateStories() {
    const pending = [...game.quests.filter(q => q.phase === 'choice'), ...game.director.decisions];
    const keyOf = (q: { nation: number; step: string; phase: string }) => `${q.nation}:${q.step}:${q.phase}`;
    const decKeys = game.director.decisions.map(d => `d:${d.id}`);
    const btn = $('kronikaBtn');
    btn.textContent = pending.length ? `Kronika (${pending.length})` : 'Kronika';
    btn.classList.toggle('active', pending.length > 0);
    // znaczniki celów na mapie
    renderer.questMarks = game.quests.filter(q => q.phase === 'goal' && q.spot).map(q => ({ x: q.spot![0], y: q.spot![1] }));
    if (isOpen(cardBox)) {
      if (!game.quests.some(q => keyOf(q) === cardKey) && !decKeys.includes(cardKey)) modal(cardBox, false);
      else renderCard(cardKey);
      return;
    }
    if ([menu, lobbyBox, helpBox, endBox, diploBox, kronikaBox].some(isOpen) || watching()) return;
    // nowa opowieść z celem albo decyzja: karta, póki gracz jej nie odłoży
    // obrzęd ma pierwszeństwo (krótko ważny, a gracz szuka go przy świątyni)
    const rite = game.director.decisions.find(d => d.kind === 'obrzed' && !cardLater.has(`d:${d.id}`));
    const dk = rite ? `d:${rite.id}` : decKeys.find(k => !cardLater.has(k));
    const q = game.quests.find(x => !cardLater.has(keyOf(x)));
    const key = dk ?? (q ? keyOf(q) : '');
    if (!key) return;
    // nie w środku bitwy (alarm w ostatnich 20 s) i najwyżej raz na 45 s; do tego czasu czeka w Kronice (licznik na przycisku)
    const fight = game.messages.some(m => m.kind === 'alert' && m.team === game.me && game.time - m.t < 20);
    // ani w trakcie celowania, budowania czy wyboru w świątyni (karta zasłaniała przyciski)
    const busy = mode.k !== 'normal' || isOpen($('pickBox')) || (!rite && sel.building !== null && game.building(sel.building)?.kind === 'swiatynia');
    if (fight || busy || (!rite && performance.now() - lastCardAt < 45000)) return;
    lastCardAt = performance.now();
    cardKey = key; cardSig = ''; renderCard(cardKey); modal(cardBox, true); audio.play('chime', 0.5);
  }

  let cardSig = '';
  function renderCard(key: string) {
    if (key.startsWith('d:')) { renderDecision(key); return; }
    const q = game.quests.find(x => `${x.nation}:${x.step}:${x.phase}` === key);
    const n = q && nationOf(q.nation);
    if (!q || !n) return;
    const st = STORIES[n.kind].steps[q.step];
    const sig = `${key}|${q.mask}|${q.phase === 'goal' ? Math.floor(q.left / 10) : ''}|${RES_LIST.map(r => Math.floor(game.player.res[r] / 10)).join()}`;
    if (sig === cardSig) return;
    cardSig = sig;
    $('cardFrom').textContent = `${n.name} · ${n.leader}`;
    $('cardTitle').textContent = st.title;
    $('cardLater').textContent = q.phase === 'goal' ? 'Rozumiem' : 'Później (decyzja czeka w Kronice)';
    if (q.phase === 'goal') {
      // opowieść z celem: tekst, zadanie, czas i przycisk do celu
      $('cardText').textContent = fillText(st.text, n, myName());
      const goal = el('p', {}, el('b', { textContent: 'Zadanie: ' }), fillText(st.goalText ?? '', n, myName()), q.left >= 0 ? ` (zostało ${Math.floor(q.left / 60)}:${String(q.left % 60).padStart(2, '0')})` : '');
      const kids: Node[] = [goal];
      if (q.spot) {
        const b = el('button', { type: 'button', textContent: 'Pokaż cel na mapie' });
        b.addEventListener('click', () => { cardLater.add(key); modal(cardBox, false); centerAt(q.spot![0] + 0.5, q.spot![1] + 0.5, game.world.height(q.spot![0], q.spot![1])); minimap.ping = { x: q.spot![0], y: q.spot![1], t: performance.now() }; });
        kids.push(b);
      }
      $('cardOpts').replaceChildren(...kids);
      return;
    }
    $('cardText').textContent = fillText(st.goal ? st.doneText ?? st.text : st.text, n, myName());
    $('cardOpts').replaceChildren(...st.options.map((o, i) => {
      const can = !!(q.mask & (1 << i)) && (!o.cost || affordable(o.cost));
      const b = el('button', { type: 'button', disabled: !can }, o.label, el('small', { textContent: `${o.cost ? costText(o.cost) + ' · ' : ''}${o.info}${!(q.mask & (1 << i)) ? ' · niedostępne' : ''}` }));
      b.addEventListener('click', () => { send({ t: 'choose', nation: q.nation, option: i }); audio.play('order', 0.6); modal(cardBox, false); cardSig = ''; });
      return b;
    }));
  }
  /** Karta wydarzenia (kometa, zaćmienie, wędrowny bohater): tekst i opcje z serwera. */
  function renderDecision(key: string) {
    const d = game.director.decisions.find(x => `d:${x.id}` === key);
    if (!d) return;
    const left = Math.max(0, Math.ceil(d.until - game.time));
    const sig = `${key}|${Math.floor(left / 5)}|${RES_LIST.map(r => Math.floor(game.player.res[r] / 10)).join()}`;
    if (sig === cardSig) return;
    cardSig = sig;
    $('cardFrom').textContent = `${d.kind === 'obrzed' ? 'Obrzęd' : 'Wydarzenie'} · decyzja w ${left} s`;
    $('cardTitle').textContent = d.title;
    $('cardText').textContent = d.text;
    $('cardLater').textContent = 'Później (bez decyzji przepadnie: ostatnia opcja)';
    $('cardOpts').replaceChildren(...d.options.map((o, i) => {
      const b = el('button', { type: 'button', disabled: !!o.cost && !affordable(o.cost) }, o.label, el('small', { textContent: `${o.cost ? costText(o.cost) + ' · ' : ''}${o.info}` }));
      b.addEventListener('click', () => { send({ t: 'decide', id: d.id, option: i }); audio.play('order', 0.6); modal(cardBox, false); cardSig = ''; });
      return b;
    }));
  }
  $('cardLater').addEventListener('click', () => { cardLater.add(cardKey); modal(cardBox, false); cardSig = ''; });

  // ---------- okno rozwoju: epoki, ścieżki, zjednoczenie ----------
  let devSig = '';
  // ---------- dowództwo: wojsko, oddziały, posiłki ----------
  /** Stoi bez zajęcia (po stronie klienta nie znamy rozkazów, więc: nie idzie i nie walczy). */
  const standing = (u: Unit) => !u.moving && !u.working;
  const wounded = (u: Unit) => u.hp < (u.maxHp || UNITS[u.type].hp) * 0.5;
  let armySig = '';
  /** Posiłki: do którego oddziału dołączają nowi żołnierze (0: do żadnego). */
  let reinforceTo = 0;
  let seenUnits: Set<number> | null = null, seenFor: unknown = null;
  /** Nowi żołnierze dołączają do wybranego oddziału i maszerują do niego. */
  function reinforce() {
    if (seenFor !== game) { seenFor = game; seenUnits = null; reinforceTo = 0; }
    if (!game || game.outcome) { seenUnits = null; return; }
    const mine = game.units.filter(u => u.team === game.me && isArmy(u));
    if (!seenUnits) { seenUnits = new Set(mine.map(u => u.id)); return; }
    const fresh = mine.filter(u => !seenUnits!.has(u.id));
    for (const u of fresh) seenUnits.add(u.id);
    if (!fresh.length || !reinforceTo) return;
    const g = (groups.get(reinforceTo) ?? []).map(id => game.unit(id)).filter((u): u is Unit => !!u);
    groups.set(reinforceTo, [...g.map(u => u.id), ...fresh.map(u => u.id)]);
    grpSig = '';
    if (g.length) {
      const cx = g.reduce((s, u) => s + u.x, 0) / g.length, cy = g.reduce((s, u) => s + u.y, 0) / g.length;
      send({ t: 'amove', ids: fresh.map(u => u.id), x: Math.floor(cx), y: Math.floor(cy) });
    }
  }
  /** Punkt zbiórki przy zamku (przed bramą). */
  function castleSpot(): [number, number] | null {
    const th = game.buildings.find(b => b.team === game.me && b.kind === 'townhall' && b.done) ?? game.buildings.find(b => b.team === game.me && b.done);
    return th ? [th.x + Math.floor(th.size / 2), th.y + th.size + 2] : null;
  }
  function renderArmy(force = false) {
    if (!game || (!force && !isOpen(armyBox))) return;
    const army = game.units.filter(u => u.team === game.me && isArmy(u));
    const sig = JSON.stringify([army.map(u => [u.id, u.type, Math.round(u.hp / 10), standing(u), u.stance ?? 0]), [...groups].map(([n, ids]) => [n, ids.length]), reinforceTo, game.econ.ret]);
    if (sig === armySig && !force) return;
    armySig = sig;
    const kids: Node[] = [];
    const idle = army.filter(standing), hurt = army.filter(wounded);
    const cls = new Map<string, number>();
    for (const u of army) cls.set(unitClass(u.type), (cls.get(unitClass(u.type)) ?? 0) + 1);
    kids.push(el('div', { className: 'sum', innerHTML: `Wojsko <b>${army.length}</b>${[...cls].map(([k, n]) => ` · ${k.toLowerCase()} <b>${n}</b>`).join('')} · stoi bez zajęcia <b>${idle.length}</b> · rannych <b>${hurt.length}</b>` }));
    const btn = (label: string, tip: string, f: () => void, dis = false) => { const b = el('button', { type: 'button', textContent: label, title: tip, disabled: dis }) as HTMLButtonElement; b.addEventListener('click', f); return b; };
    const home = castleSpot();
    const ids = (us: Unit[]) => us.map(u => u.id);
    kids.push(el('div', { className: 'acts' },
      btn(`Zaznacz bezczynnych (${idle.length})`, 'Żołnierze, którzy stoją bez zajęcia (klawisz ,)', () => { selectWhere(u => isArmy(u) && standing(u)); modal(armyBox, false); }, !idle.length),
      btn('Bezczynni pod zamek', 'Stojący bez zajęcia zbierają się przed zamkiem', () => { if (home) send({ t: 'move', ids: ids(idle), x: home[0], y: home[1] }); }, !idle.length || !home),
      btn(`Ranni na odpoczynek (${hurt.length})`, 'Ranni poniżej połowy zdrowia wracają pod zamek; przy zamku, koszarach i stajni stojący się leczą', () => { if (home) send({ t: 'move', ids: ids(hurt), x: home[0], y: home[1] }); }, !hurt.length || !home),
      btn('Wszyscy: obrona', 'Postawa obronna dla całego wojska: gonią wroga tylko w pobliżu swojego miejsca', () => send({ t: 'stance', ids: ids(army), s: 1 }), !army.length),
      btn('Wszyscy: atak', 'Postawa agresywna dla całego wojska', () => send({ t: 'stance', ids: ids(army), s: 0 }), !army.length)));
    const ret = el('input', { type: 'checkbox', checked: game.econ.ret }) as HTMLInputElement;
    ret.addEventListener('change', () => send({ t: 'retreat', on: ret.checked }));
    kids.push(el('label', { className: 'sw' }, ret, el('span', { innerHTML: '<b>Odwrót rannych:</b> żołnierz z mniej niż 30% zdrowia sam wraca pod zamek, koszary albo świątynię i czeka, aż wydobrzeje' })));
    const rf = el('select', { title: 'Nowo wyszkoleni żołnierze dołączają do oddziału i maszerują do niego' }) as HTMLSelectElement;
    rf.append(el('option', { value: '0', textContent: 'nie, zostają przy koszarach' }), ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => el('option', { value: String(n), textContent: `do oddziału ${n}${groups.get(n)?.some(id => game.unit(id)) ? '' : ' (pusty: zbierze nowych)'}` })));
    rf.value = String(reinforceTo);
    rf.addEventListener('change', () => { reinforceTo = Number(rf.value); armySig = ''; });
    kids.push(el('div', { className: 'sum' }, 'Posiłki: nowi żołnierze ', rf));
    // rodzaje jednostek
    const types = new Map<UnitType, Unit[]>();
    for (const u of army) types.set(u.type, [...(types.get(u.type) ?? []), u]);
    if (types.size) kids.push(el('h3', { textContent: 'Rodzaje' }));
    for (const [t, us] of [...types].sort((a, b) => b[1].length - a[1].length)) {
      const hp = us.reduce((s, u) => s + u.hp / (u.maxHp || UNITS[t].hp), 0) / us.length;
      const bar = el('div', { className: 'bar2' }), fill = el('i'); fill.style.width = `${hp * 100}%`; fill.style.background = hp > 0.6 ? '#7cc45a' : hp > 0.3 ? '#e0b040' : '#d0503a'; bar.append(fill);
      const st = us.filter(standing).length, hr = us.filter(wounded).length;
      kids.push(el('div', { className: 'urow' },
        el('div', {}, el('b', { textContent: UNITS[t].name }), el('small', { textContent: `${unitClass(t)}${st ? ` · stoi ${st}` : ''}${hr ? ` · rannych ${hr}` : ''}` })),
        el('span', { className: 'n', textContent: String(us.length) }),
        el('small', { textContent: `zdrowie ${Math.round(hp * 100)}%` }), bar,
        el('div', { className: 'ctl' },
          btn('Zaznacz', `Zaznacz wszystkich: ${UNITS[t].name}`, () => { selectWhere(u => u.type === t); modal(armyBox, false); }),
          btn('Stojących', 'Tylko tych bez zajęcia', () => { selectWhere(u => u.type === t && standing(u)); modal(armyBox, false); }, !st))));
    }
    // oddziały
    const live = [...groups].map(([n, gi]) => [n, gi.map(id => game.unit(id)).filter((u): u is Unit => !!u)] as [number, Unit[]]).filter(([, us]) => us.length).sort((a, b) => a[0] - b[0]);
    kids.push(el('h3', { textContent: 'Oddziały' }));
    if (!live.length) kids.push(el('p', { className: 'sub', textContent: 'Zaznacz żołnierzy i wciśnij Ctrl+cyfra (albo „+” na pasku nad minimapą), by zapisać oddział.' }));
    for (const [n, us] of live) {
      const comp = new Map<UnitType, number>();
      for (const u of us) comp.set(u.type, (comp.get(u.type) ?? 0) + 1);
      const hp = us.reduce((s, u) => s + u.hp / (u.maxHp || UNITS[u.type].hp), 0) / us.length;
      const bar = el('div', { className: 'bar2' }), fill = el('i'); fill.style.width = `${hp * 100}%`; fill.style.background = hp > 0.6 ? '#7cc45a' : hp > 0.3 ? '#e0b040' : '#d0503a'; bar.append(fill);
      kids.push(el('div', { className: 'urow squad' },
        el('div', {}, el('b', { textContent: `Oddział ${n}${reinforceTo === n ? ' · posiłki' : ''}` }), el('small', { textContent: [...comp].map(([t, k]) => `${k} ${UNITS[t].name.toLowerCase()}`).join(', ') })),
        el('span', { className: 'n', textContent: String(us.length) }),
        el('small', { textContent: `zdrowie ${Math.round(hp * 100)}%` }), bar,
        el('div', { className: 'ctl' },
          btn('Zaznacz', `Klawisz ${n}`, () => { recallGroup(n); modal(armyBox, false); }),
          btn('Pokaż', 'Pokaż oddział na mapie', () => { recallGroup(n); centerOnSelection(); modal(armyBox, false); }),
          btn('Pod zamek', 'Oddział wraca pod zamek', () => { if (home) send({ t: 'move', ids: ids(us), x: home[0], y: home[1] }); }, !home),
          btn('✕', 'Rozwiąż oddział (jednostki zostają)', () => { groups.delete(n); if (reinforceTo === n) reinforceTo = 0; grpSig = ''; armySig = ''; renderArmy(true); }))));
    }
    $('armyBody').replaceChildren(...kids);
  }

  // ---------- gospodarka: przydział chłopów ----------
  let econSig = '';
  /** Próbki zebranych surowców (czas gry, suma) do tempa na minutę. */
  let gotHist: { t: number; got: Record<Res, number> }[] = [];
  /** Szybkie układy: udział chłopów w surowcach (ułamki). */
  function econRates(): Record<Res, number> | null {
    const e = game.econ;
    if (!gotHist.length || gotHist[gotHist.length - 1].t !== e.t) gotHist.push({ t: e.t, got: e.got });
    gotHist = gotHist.filter(h => h.t >= e.t - 65 && h.t <= e.t);
    const a = gotHist[0], b = gotHist[gotHist.length - 1];
    if (!a || b.t - a.t < 15) return null;
    const out = {} as Record<Res, number>;
    for (const r of RES_LIST) out[r] = Math.round(((b.got[r] - a.got[r]) / (b.t - a.t)) * 60);
    return out;
  }
  function renderEcon(force = false) {
    if (!game) return;
    const rates = econRates();
    if (!force && !isOpen(econBox)) return;
    const e = game.econ, st = e.st, j = e.jobs;
    const sig = JSON.stringify([e.jobs, st, rates, e.no]);
    if (sig === econSig && !force) return;
    econSig = sig;
    const total = RES_LIST.reduce((s, r) => s + j[r], 0) + j.build + j.idle + j.other;
    const kids: Node[] = [];
    kids.push(el('div', { className: 'sum', innerHTML: `Chłopów <b>${total}</b> · przy surowcach <b>${RES_LIST.reduce((s, r) => s + j[r], 0)}</b> · przy budowie <b>${j.build}</b> · bezczynnych <b>${j.idle}</b>${j.other ? ` · w drodze lub w walce <b>${j.other}</b>` : ''}` }));
    const maxN = Math.max(1, ...RES_LIST.map(r => j[r]));
    for (const r of RES_LIST) {
      const n = j[r];
      const bar = el('div', { className: 'bar2' }), fill = el('i');
      fill.style.width = `${(n / maxN) * 100}%`; fill.style.background = RES_COLOR[RES_LIST.indexOf(r)]; bar.append(fill);
      const rate = rates ? `${rates[r]} na minutę` : 'tempo: za chwilę';
      const ctl = el('div', { className: 'ctl' });
      const btn = (label: string, tip: string, f: () => void) => { const b = el('button', { type: 'button', textContent: label, title: tip }); b.addEventListener('click', f); return b; };
      ctl.append(btn('−', 'Odwołaj jednego chłopa (stanie bezczynny)', () => send({ t: 'assign', res: r, n: -1 })), btn('+', 'Dodaj chłopa: najpierw bezczynny, potem z najliczniejszej grupy', () => send({ t: 'assign', res: r, n: 1 })), btn('+5', 'Dodaj pięciu chłopów', () => send({ t: 'assign', res: r, n: 5 })));
      const cls = 'n';
      kids.push(el('div', { className: 'row' },
        el('span', { className: 'dot', style: `background:${RES_COLOR[RES_LIST.indexOf(r)]}` }),
        el('div', {}, el('b', { textContent: RES_NAMES[r] }), el('small', { textContent: `${rate} · w skarbcu ${Math.floor(game.player.res[r])}` }),
          ...(e.no.includes(r) ? [el('small', { className: 'nowork', textContent: `⚠ ${NO_WORK[r]}` })] : [])),
        el('span', { className: cls, textContent: String(n), title: `${n} chłopów` }),
        bar, ctl));
    }
    kids.push(el('p', { className: 'sub', textContent: '+/− przesuwają chłopów od razu: najpierw bezczynnych, potem z najliczniejszej grupy. Budowniczych nikt nie rusza. Nowych i bezczynnych chłopów kierujesz sam (przycisk „Bezczynni” na górze).' }));
    $('econBody').replaceChildren(...kids);
  }

  /** Co odblokowuje epoka: budowle, jednostki (twojej frakcji) i badania, liczone z danych gry (opisy ręczne pomijały połowę). */
  /** Runda 12: pełna nazwa z krótką z siatki, gdy się różnią: „Stal damasceńska (Ostrza III)”. */
  function fullShort(t: TechId): string {
    const T = TECHS[t];
    return T.short && T.short !== T.name && !T.name.toLowerCase().includes(T.short.toLowerCase()) ? `${T.name} (${T.short})` : T.name;
  }
  /** Opis epoki z krótkimi nazwami badań w nawiasie („stal damasceńska (Ostrza III)”). */
  function withShorts(text: string): string {
    for (const t of TECH_LIST) {
      const T = TECHS[t], nm = T.name.toLowerCase();
      if (fullShort(t) === T.name) continue;
      const i = text.toLowerCase().indexOf(nm);
      if (i >= 0) text = `${text.slice(0, i + nm.length)} (${T.short})${text.slice(i + nm.length)}`;
    }
    return text;
  }
  function unlocksOf(era: number): string {
    const f = game.player.faction;
    const blds = (Object.keys(BUILDINGS) as BuildingKind[]).filter(k => (BUILDINGS[k].epoch ?? 0) === era).map(k => BUILDINGS[k].name);
    const units = (Object.keys(UNITS) as UnitType[]).filter(u => (UNITS[u].epoch ?? 0) === era && canTrain(u, f) && !UNITS[u].hero).map(u => UNITS[u].name);
    const techs = (Object.keys(TECHS) as TechId[]).filter(t => (TECHS[t].epoch ?? 0) === era && !TECHS[t].era && !TECHS[t].faith && (!TECHS[t].faction || TECHS[t].faction === f)).map(fullShort);
    const parts = [blds.length ? `budowle: ${blds.join(', ')}` : '', units.length ? `jednostki: ${units.join(', ')}` : '', techs.length ? `badania: ${techs.join(', ')}` : ''].filter(Boolean);
    if (era === 4) parts.push('szczyt potęgi: +10% ataku i zbierania, ścieżki do 5. poziomu');
    parts.push('+2 punkty ścieżek');
    return parts.join('; ');
  }
  /** Klasa etykiety przycisku według najdłuższego słowa: na telefonie zamiast łamać wyraz w środku zmniejszamy pismo. */
  function lw(t: string) { const n = Math.max(...t.split(/\s+/).map(w => w.length)); return n >= 9 ? ' w3' : n >= 7 ? ' w2' : ''; }
  // ---------- okno Rozwój: drzewo rozwoju i drzewo badań (0.61) ----------
  /** Zakładka okna, filtr „tylko moje budynki”, zaznaczone badanie, wybrana epoka i przewinięcie drzewa (−1: do bieżącej epoki). */
  let devTab: 'rozwoj' | 'badania' | 'wiedza' = 'rozwoj', treeMine = false, treeSel: TechId | null = null, devEra = -1, treeScroll = -1;
  /** 0.62: węzeł do przewinięcia (Drzewo ↗) i filtr „Dostępne teraz + następna epoka” (domyślnie włączony). */
  let treeFocus: TechId | null = null, treeNear = true, treeColLo = 0, treeFit = false;
  /** 0.63: filtry kategorii drzewa (wielokrotny wybór; żaden: wszystko) i „Zwieńczenia” (badania z trofeum); pamiętane w localStorage. */
  type TreeCat = 'gosp' | 'woj' | 'obl' | 'wiara' | 'nauka' | 'szczyt';
  const TREE_CATS: { k: TreeCat; label: string; title: string }[] = [
    { k: 'gosp', label: 'Gospodarka', title: 'Magazyn, farma, zagroda, targ, przystań i gospodarka zamku' },
    { k: 'woj', label: 'Wojsko', title: 'Koszary, stajnia, kuźnia, akademia' },
    { k: 'obl', label: 'Umocnienia', title: 'Oblężenia i umocnienia: warsztat, baszty, warownie, fortece, mury' },
    { k: 'wiara', label: 'Wiara i magia', title: 'Świątynia i wieża magów' },
    { k: 'nauka', label: 'Nauka', title: 'Biblioteka i Uniwersytet' },
    { k: 'szczyt', label: 'Zwieńczenia', title: 'Tylko badania zwieńczające (wymagają trofeum)' },
  ];
  const CAT_OF_BLD: Partial<Record<BuildingKind, TreeCat>> = {
    storehouse: 'gosp', farm: 'gosp', pen: 'gosp', market: 'gosp', przystan: 'gosp', townhall: 'gosp',
    barracks: 'woj', stable: 'woj', forge: 'woj', akademia: 'woj',
    warsztat: 'obl', baszta: 'obl', warownia: 'obl', forteca: 'obl',
    swiatynia: 'wiara', wieza: 'wiara', biblioteka: 'nauka',
  };
  const CAT_OF_TECH: Partial<Record<TechId, TreeCat>> = { murarstwo: 'obl', mury2: 'obl', mury_olbrz: 'obl' };
  const techCat = (t: TechId): TreeCat => CAT_OF_TECH[t] ?? CAT_OF_BLD[techHome(t) ?? 'townhall'] ?? 'gosp';
  let treeCats: TreeCat[] = (() => { try { const v = JSON.parse(localStorage.getItem('korona.treeCats') ?? '[]'); return Array.isArray(v) ? v.filter((x: string) => TREE_CATS.some(c => c.k === x)) : []; } catch { return []; } })();
  /** Czy badanie przechodzi przez filtry kategorii (Zwieńczenia zawęża do badań z trofeum). */
  const catOk = (t: TechId) => { const cs: TreeCat[] = treeCats.filter(c => c !== 'szczyt'); return (!cs.length || cs.includes(techCat(t))) && (!treeCats.includes('szczyt') || !!TECHS[t].needs?.trophy); };
  /** Szerokość kolumny epoki w drzewie badań (px). */
  const TREE_COL = 140;
  const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
  const PATH_ICON: Record<string, string> = { wojna: 'szarza', handel: 'buy', wiara: 'patron', wiedza: 'ksiega', ziemia: 'klos' };
  const nodeIcon = (t: TechId) => DOC_ICON[t] ? svgIcon(DOC_ICON[t]!) : techIcon(t);
  /** Koszt z brakującym surowcem na czerwono. */
  const costSpans = (c: TechCost) => costLine(c, 'tcost');
  /** Budynki, w których bada się dane badanie. */
  const techKinds = (t: TechId) => (Object.keys(BUILDINGS) as BuildingKind[]).filter(k => BUILDINGS[k].research?.includes(t));
  /** Klawiatura dla elementów-przycisków (div z role=button). */
  const tapEl = (e: HTMLElement, f: () => void) => { e.tabIndex = 0; e.setAttribute('role', 'button'); e.addEventListener('click', f); e.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); f(); } }); return e; };
  /** Stan badania w drzewach: zbadane, trwa, odrzucona doktryna, zablokowane, dostępne albo brak budynku. */
  function techState(t: TechId) {
    const P = game.player, T = TECHS[t], kinds = techKinds(t);
    const done = P.techs.includes(t);
    const busyB = game.buildings.find(b => b.team === game.me && b.research === t);
    const have = game.buildings.some(b => b.team === game.me && b.done && kinds.includes(b.kind));
    const reqOk = !T.req || P.techs.includes(T.req), early = (T.epoch ?? 0) > game.dev.era;
    const lost = !!T.group && !done && P.techs.some(x => x !== t && TECHS[x].group === T.group);
    const grpBusy = !!T.group && !busyB && game.buildings.some(b => b.team === game.me && !!b.research && b.research !== t && TECHS[b.research].group === T.group);
    const xmiss = needsOf(t).filter(n => !n.ok), dok = (T.group ?? '').startsWith('dok');
    const open = !done && !busyB && !early && reqOk && !lost && !grpBusy && !xmiss.length;
    const st = done ? 'done' : busyB ? 'busy' : lost ? 'lost' : !open ? 'lock' : have ? 'open' : 'nob';
    const why = done ? 'Zbadane' : busyB ? 'Trwa badanie' : lost ? `Wybrano ${dok ? 'inną doktrynę' : 'drugą opcję'}: ta przepadła` : [early ? `wymaga epoki: ${EPOCHS[T.epoch!].name}` : '', !reqOk ? `najpierw: ${TECHS[T.req!].name}` : '', xmiss.length ? `wymaga: ${xmiss.map(n => bezWiedzy(n.text)).join(', ')}` : '', grpBusy ? `trwa badanie ${dok ? 'innej doktryny' : 'drugiej opcji'}` : '', !have ? 'nie masz budynku' : ''].filter(Boolean).join(' · ') || 'Dostępne';
    return { kinds, done, busyB, have, open, lost, st, why };
  }
  const ST_WORD: Record<string, string> = { done: 'zbadane', busy: 'trwa', lost: 'odrzucona', lock: 'zablokowane', open: 'dostępne', nob: 'brak budynku' };
  /** Wiersze drzewa: budynki z tą samą listą badań (baszta, warownia, forteca) jako jedna grupa. Badania wiary tylko wybranej wiary, frakcyjne tylko swojej frakcji. */
  function treeRows() {
    const f = game.player.faction, faith = game.dev.dyn?.faith ?? null;
    const rows = new Map<string, { kinds: BuildingKind[]; list: TechId[]; faithLess: boolean }>();
    // 0.62: Biblioteka (klucze nauki) zaraz po Zamku
    const order: BuildingKind[] = (Object.keys(BUILDINGS) as BuildingKind[]).filter(k => k !== 'biblioteka');
    order.splice(order.indexOf('townhall') + 1, 0, 'biblioteka');
    for (const k of order) {
      const all = (BUILDINGS[k].research ?? []).filter(t => !TECHS[t].era && (!TECHS[t].faction || TECHS[t].faction === f));
      if (!all.length) continue;
      const key = all.join(','), r = rows.get(key);
      if (r) r.kinds.push(k);
      else { const list = all.filter(t => !TECHS[t].faith || TECHS[t].faith === faith); rows.set(key, { kinds: [k], list, faithLess: list.length < all.length && !faith }); }
    }
    return [...rows.values()];
  }
  /** Układ wiersza: kolumna = epoka, miejsce w kolumnie; następnik staje na wysokości poprzednika, a jego miejsce jest trzymane w kolumnach pośrednich (strzałka idzie prosto); doktryny razem jako blok. */
  function treeLayout(list: TechId[]) {
    const ep = (t: TechId) => Math.min(4, TECHS[t].epoch ?? 0), inRow = (t?: TechId) => !!t && list.includes(t);
    const pos = new Map<TechId, [number, number]>(), blocks: { col: number; slot: number; n: number; group: string }[] = [];
    let rows = 1;
    for (let c = 0; c < 5; c++) {
      const used = new Set<number>();
      for (const [p, [pc, ps]] of pos) if (pc < c && list.some(x => TECHS[x].req === p && ep(x) > c)) used.add(ps);
      const items = list.filter(t => ep(t) === c);
      const put = (t: TechId, want: number) => { let s = want >= 0 && !used.has(want) ? want : 0; while (used.has(s)) s++; used.add(s); pos.set(t, [c, s]); rows = Math.max(rows, s + 1); };
      for (const t of items) if (inRow(TECHS[t].req) && pos.has(TECHS[t].req!)) put(t, pos.get(TECHS[t].req!)![1]);
      const rest = items.filter(t => !pos.has(t) && !TECHS[t].group), hasKid = (t: TechId) => list.some(x => TECHS[x].req === t);
      for (const t of [...rest.filter(hasKid), ...rest.filter(t => !hasKid(t))]) put(t, -1);
      for (const g of [...new Set(items.filter(t => TECHS[t].group && !pos.has(t)).map(t => TECHS[t].group!))]) {
        const opts = items.filter(t => TECHS[t].group === g);
        let s = 0; while (opts.some((_, i) => used.has(s + i))) s++;
        opts.forEach((t, i) => { used.add(s + i); pos.set(t, [c, s + i]); });
        blocks.push({ col: c, slot: s, n: opts.length, group: g }); rows = Math.max(rows, s + opts.length);
      }
    }
    return { pos, blocks, rows };
  }
  /** Pasek postępu badania (aktualizowany na miejscu, bez przebudowy drzewa). */
  const progBar = (t: TechId, cls: string) => { const bar = el('i', { className: cls }), fill = el('b'); fill.dataset.t = t; bar.append(fill); return bar; };
  function treeProgress() {
    for (const f of document.querySelectorAll<HTMLElement>('#devBody [data-t]')) {
      const t = f.dataset.t as TechId, b = game.buildings.find(o => o.team === game.me && o.research === t);
      if (b) f.style.width = `${Math.min(100, b.rt / TECHS[t].time * 100)}%`;
    }
    // przewinięcie drzewa w bok: zachowane po przebudowie, a za pierwszym razem do bieżącej epoki (dopiero gdy okno jest widoczne)
    const sc = document.querySelector<HTMLElement>('#devBody .tscroll');
    if (sc && sc.clientWidth && Number(sc.dataset.at ?? -2) !== treeScroll) {
      sc.scrollLeft = treeScroll >= 0 ? treeScroll : Math.max(0, (game.dev.era - treeColLo) * TREE_COL - 40);
      treeScroll = sc.scrollLeft; sc.dataset.at = String(treeScroll);
    }
    if (sc && sc.clientWidth && !sc.dataset.xd) { sc.dataset.xd = '1'; crossArrows(sc); if (!treeFocus && !treeFit) xChips(sc); }
    // „Drzewo ↗” i stuknięcie węzła: węzeł z partnerami krzyżowymi przewinięty nad lepki panel szczegółów (w bok i w pionie okna)
    if (sc && sc.clientWidth && (treeFocus || treeFit)) {
      const t = treeFocus ?? treeSel;
      treeFocus = null; treeFit = false;
      if (t) treeFitTo(sc, t, crossPairs(treeSel).flat().filter(x => x !== t));
      xChips(sc);
    }
  }
  /** Widoczny obszar drzewa (współrzędne ekranu): pod górą okna, nad lepkim panelem szczegółów i na prawo od kolumny nazw. */
  function treeView(sc: HTMLElement, fit = false) {
    const fr = sc.closest<HTMLElement>('.frame');
    if (!fr) return null;
    const fq = fr.getBoundingClientRect(), sr = sc.getBoundingClientRect(), det = sc.parentElement?.querySelector<HTMLElement>('.tdet');
    const lbl = parseFloat(getComputedStyle(sc).getPropertyValue('--lbl')) || 0;
    const cs = getComputedStyle(fr), ft = fq.top + fr.clientTop, fb = fq.top + fr.clientTop + fr.clientHeight - parseFloat(cs.paddingBottom), dq = det?.getBoundingClientRect();
    // do przewijania: obszar okna nad panelem przyklejonym do dołu (po przewinięciu drzewo może wypełnić całe okno);
    // do chipów: to, co widać teraz (drzewo bywa krótsze od okna, panel jeszcze nieprzyklejony stoi niżej)
    if (fit) return { fr, top: ft + 6, bottom: fb - (det ? det.offsetHeight + 8 : 0) - 6, left: sr.left + lbl + 4, right: sr.left + sc.clientWidth - 4 };
    const pt = det && dq ? Math.min(dq.top, fb) : fb;
    return { fr, top: Math.max(ft, sr.top) + 6, bottom: Math.min(sr.bottom, pt) - 6, left: sr.left + lbl + 4, right: sr.left + sc.clientWidth - 4 };
  }
  /** Przewija okno i drzewo tak, by węzeł `t` i (jeśli się mieszczą) partnerzy byli widoczni nad panelem. */
  function treeFitTo(sc: HTMLElement, t: TechId, partners: TechId[]) {
    const node = (x: TechId) => sc.querySelector<HTMLElement>(`.tnode[data-n="${x}"]`);
    const n = node(t), v = treeView(sc, true);
    if (!n || !v) return;
    const rs = [n, ...partners.map(node).filter((x): x is HTMLElement => !!x)].map(e => e.getBoundingClientRect()), r0 = rs[0];
    const fit = (lo: number, hi: number, a: number, b: number, c: number) => b - a <= hi - lo ? (a < lo ? a - lo : b > hi ? b - hi : 0) : c - (lo + hi) / 2;
    const dy = fit(v.top, v.bottom, Math.min(...rs.map(r => r.top)), Math.max(...rs.map(r => r.bottom)), (r0.top + r0.bottom) / 2);
    const dx = fit(v.left, v.right, Math.min(...rs.map(r => r.left)), Math.max(...rs.map(r => r.right)), (r0.left + r0.right) / 2);
    if (dy) v.fr.scrollTop += dy;
    if (dx) { sc.scrollLeft += dx; treeScroll = sc.scrollLeft; sc.dataset.at = String(treeScroll); }
    n.focus({ preventScroll: true });
  }
  /** Partner krzyżowy poza widokiem (pod panelem, nad oknem albo w bok): klikalny chip „↓ Geometria” na brzegu widoku, po stronie partnera. */
  function xChips(sc: HTMLElement) {
    sc.querySelectorAll('.xchip').forEach(c => c.remove());
    const v = treeView(sc), t = treeSel;
    if (!v || !t) return;
    const sr = sc.getBoundingClientRect(), taken: DOMRect[] = [];
    for (const [a, b] of crossPairs(t)) {
      const p = a === t ? b : a, pn = sc.querySelector<HTMLElement>(`.tnode[data-n="${p}"]`);
      if (!pn) continue;
      const r = pn.getBoundingClientRect();
      const dir = r.bottom - 10 < v.top ? '↑' : r.top + 10 > v.bottom ? '↓' : r.right - 10 < v.left ? '←' : r.left + 10 > v.right ? '→' : '';
      if (!dir) continue;
      const h = techHome(p), on = game.player.techs.includes(a);
      const c = el('button', { type: 'button', className: `xchip${on ? ' on' : ''}`, textContent: `${dir} ${TECHS[p].short ?? TECHS[p].name}`, title: `${a === t ? 'Wymaga go' : 'Wymagane'}: ${TECHS[p].name}${h ? ` (${BUILDINGS[h].name})` : ''}. Kliknij, by przewinąć` });
      c.addEventListener('click', ev => { ev.stopPropagation(); treeFitTo(sc, p, []); xChips(sc); });
      sc.append(c);
      const w = c.offsetWidth, ch = c.offsetHeight, cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
      const clampX = (x: number) => Math.max(v.left, Math.min(v.right - w, x)), clampY = (y: number) => Math.max(v.top, Math.min(v.bottom - ch, y));
      const x = dir === '←' ? v.left : dir === '→' ? v.right - w : clampX(cx - w / 2);
      let y = dir === '↑' ? v.top : dir === '↓' ? v.bottom - ch : clampY(cy - ch / 2);
      // kilka chipów w jednym miejscu (Mechanika: Tartak, Szyby, Korba): jeden pod drugim (przy dolnej krawędzi: nad drugim)
      for (let k = 0; k < 8 && taken.some(q => x < q.right && x + w > q.left && y < q.bottom + 3 && y + ch > q.top - 3); k++) y += dir === '↓' ? -(ch + 4) : ch + 4;
      taken.push(new DOMRect(x, y, w, ch));
      c.style.left = `${x - sr.left + sc.scrollLeft}px`; c.style.top = `${y - sr.top}px`;
    }
  }
  /** Chipy nadążają za przewijaniem okna i drzewa (raz na klatkę). */
  let xChipRaf = 0;
  const xChipsSoon = () => { if (xChipRaf) return; xChipRaf = requestAnimationFrame(() => { xChipRaf = 0; const sc = document.querySelector<HTMLElement>('#devBody .tscroll'); if (sc && treeSel) xChips(sc); }); };
  /** Pary wymagań krzyżowych zaznaczonego węzła: [skąd, dokąd] (wymaga ← zaznaczony ← jest wymagany przez). */
  function crossPairs(t: TechId | null): [TechId, TechId][] {
    if (!t || !TECHS[t]) return [];
    const out: [TechId, TechId][] = (TECHS[t].needs?.techs ?? []).map(x => [x, t] as [TechId, TechId]);
    for (const y of TECH_LIST) if (TECHS[y].needs?.techs?.includes(t)) out.push([t, y]);
    return out;
  }
  /** Przerywane strzałki wymagań krzyżowych (między wierszami budynków) po wybraniu węzła. */
  function crossArrows(sc: HTMLElement) {
    sc.querySelector('svg.txarr')?.remove();
    const pairs = crossPairs(treeSel);
    if (!pairs.length) return;
    const sr = sc.getBoundingClientRect(), box = (t: TechId) => { const n = sc.querySelector<HTMLElement>(`.tnode[data-n="${t}"]`); if (!n) return null; const r = n.getBoundingClientRect(); return { x: r.left - sr.left + sc.scrollLeft, y: r.top - sr.top + sc.scrollTop, w: r.width, h: r.height }; };
    let paths = '';
    for (const [a, b] of pairs) {
      const A = box(a), B = box(b);
      if (!A || !B) continue;
      const on = game.player.techs.includes(a) ? ' on' : '';
      // trasa przerwami między kolumnami (nie przez kafelki): w bok, w pionie w szczelinie, do celu
      const y1 = A.y + A.h / 2, y2 = B.y + B.h / 2, x1 = A.x + A.w, r = 6, sy = y2 > y1 ? 1 : -1;
      if (B.x > A.x + A.w / 2) {
        const x2 = B.x - 1, gx = B.x - 8;
        paths += `<path class="xl${on}" d="M${x1} ${y1}H${gx - r}Q${gx} ${y1} ${gx} ${y1 + sy * r}V${y2 - sy * r}Q${gx} ${y2} ${gx + r / 2} ${y2}H${x2 - 7}"/><path class="xh${on}" d="M${x2 - 9} ${y2 - 6}L${x2} ${y2}L${x2 - 9} ${y2 + 6}z"/>`;
      } else {
        // ta sama kolumna: klamra w szczelinie po prawej, grot do prawego boku celu
        const x2 = B.x + B.w + 1, gx = Math.max(x1, x2) + 8;
        paths += `<path class="xl${on}" d="M${x1} ${y1}H${gx - r}Q${gx} ${y1} ${gx} ${y1 + sy * r}V${y2 - sy * r}Q${gx} ${y2} ${gx - r} ${y2}H${x2 + 8}"/><path class="xh${on}" d="M${x2 + 9} ${y2 - 6}L${x2} ${y2}L${x2 + 9} ${y2 + 6}z"/>`;
      }
    }
    if (!paths) return;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'txarr'); svg.setAttribute('width', String(sc.scrollWidth)); svg.setAttribute('height', String(sc.scrollHeight)); svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = paths;
    sc.append(svg);
  }
  /** Szczegóły zaznaczonego badania: opis, koszt (brakujący surowiec na czerwono), łańcuch, miejsce, „Badaj” i „Pokaż budynek”. */
  function treeDetails(t: TechId): HTMLElement {
    const T = TECHS[t], s = techState(t), P = game.player, f = P.faction, faith = game.dev.dyn?.faith ?? null;
    const close = el('button', { type: 'button', className: 'tx', textContent: '✕', title: 'Zamknij szczegóły' });
    close.addEventListener('click', () => { treeSel = null; renderDev(true); });
    const box = el('div', { className: `tdet ${s.st}` },
      el('div', { className: 'th' }, el('span', { className: 'ti' }, nodeIcon(t), ...tierMark(t)), el('b', { textContent: T.name }), ...(T.short && T.short !== T.name ? [el('small', { textContent: ` ${T.short}` })] : []), el('span', { className: `tst ${s.st}`, textContent: ST_WORD[s.st] }), close));
    box.append(el('p', { textContent: T.info + (T.group ? '. Doktryna: wybierasz jedną z trzech na całą grę, pozostałe dwie przepadają.' : '') }));
    const pv = techPreview(t, '');
    if (pv) box.append(el('p', { className: 'pv', textContent: `Twoje wojsko: ${pv}` }));
    box.append(el('p', {}, el('span', { className: 'k', textContent: 'Koszt: ' }), costLine(T.cost, 'tcost'), ` · ${T.time} s`));
    box.append(el('p', {}, el('span', { className: 'k', textContent: 'Gdzie: ' }), `${s.kinds.map(k => BUILDINGS[k].name).join(', ')} · od epoki ${EPOCHS[T.epoch ?? 0].name}${s.have ? '' : ' · nie masz tego budynku'}`));
    if (T.req) box.append(el('p', {}, el('span', { className: 'k', textContent: 'Łańcuch: ' }), chainText(t)));
    // 0.62: wymagania spoza budynku (✓/✗) i rekurencyjna lista „Czego brakuje”
    const miss = !s.done && !s.busyB && !s.lost ? missingList(t) : null;
    // runda 12: niespełnione wymagania krzyżowe są w „Czego brakuje” (bez powtórzeń): tu tylko spełnione
    const xn = needsOf(t).filter(n => !miss || n.ok);
    if (xn.length) box.append(el('p', { className: 'xneeds' }, el('span', { className: 'k', textContent: 'Wymagania spoza budynku: ' }), ...xn.flatMap((n, i) => [...(i ? ['; '] : []), el('span', { className: n.ok ? 'nok' : 'nno', textContent: `${n.ok ? '✓' : '✗'} ${bezWiedzy(n.text)}` })])));
    const need = TECH_LIST.filter(y => TECHS[y].needs?.techs?.includes(t) && (!TECHS[y].faction || TECHS[y].faction === f));
    if (need.length) box.append(el('p', {}, el('span', { className: 'k', textContent: 'Potrzebne do (↗): ' }), need.map(y => `${TECHS[y].name} (${BUILDINGS[techHome(y) ?? 'townhall'].name})`).join(', ')));
    if (miss) box.append(miss);
    const kids = TECH_LIST.filter(x => TECHS[x].req === t && (!TECHS[x].faction || TECHS[x].faction === f) && (!TECHS[x].faith || TECHS[x].faith === faith));
    if (kids.length) box.append(el('p', {}, el('span', { className: 'k', textContent: 'Prowadzi do: ' }), kids.map(x => TECHS[x].name).join(', ')));
    const mine = game.buildings.filter(b => b.team === game.me && s.kinds.includes(b.kind)), idle = mine.find(b => b.done && !b.research);
    if (!s.done && !s.busyB) box.append(el('p', { className: `why ${s.st}${s.st === 'open' && (!idle || !affordable(T.cost)) ? ' wait' : ''}`, textContent: s.st !== 'open' ? (miss && s.st === 'lock' ? `Zablokowane: zobacz „Czego brakuje”${s.have ? '' : ' (nie masz też budynku)'}` : s.why) : !idle ? `${BUILDINGS[mine[0].kind].name} bada teraz coś innego: poczekaj albo postaw drugi budynek.` : affordable(T.cost) ? 'Możesz badać.' : 'Brakuje surowców (na czerwono).' }));
    if (s.busyB) box.append(el('p', { className: 'why busy', textContent: 'Trwa badanie' }), progBar(t, 'dbar2'));
    const acts = el('div', { className: 'tacts' });
    if (s.open && s.have) {
      const go = el('button', { type: 'button', className: 'on', textContent: `Badaj (${BUILDINGS[(idle ?? mine[0]).kind].name})`, title: !idle ? 'Budynek bada już coś innego' : !affordable(T.cost) ? 'Brakuje surowców' : 'Zacznij badanie' }) as HTMLButtonElement;
      go.disabled = !idle || !affordable(T.cost);
      go.addEventListener('click', () => { if (!idle) return; send({ t: 'research', bld: idle.id, tech: t }); audio.play('order', 0.6); renderDev(true); });
      acts.append(go);
    }
    const show = mine.find(b => b.research === t) ?? mine.find(b => b.done) ?? mine[0];
    if (show) {
      const sb = el('button', { type: 'button', textContent: 'Pokaż budynek' });
      sb.addEventListener('click', () => { const sz = BUILDINGS[show.kind].size; sel.units.clear(); sel.building = show.id; selectionChanged(); centerAt(show.x + sz / 2, show.y + sz / 2, game.world.height(show.x, show.y)); modal(devBox, false); });
      acts.append(sb);
    }
    if (acts.childNodes.length) box.append(acts);
    return box;
  }
  /** Drzewo badań: kolumny epok, wiersze budynków, kafelki ze stanem i strzałki od wymaganego badania. */
  function techTree(era: number): HTMLElement {
    const COL = TREE_COL, NW = 124, NH = 48, PITCH = 62, TOP = 18;
    const wrap = el('div', { className: 'ttree2' });
    const filt = el('button', { type: 'button', className: `tfilt${treeMine ? ' on' : ''}`, textContent: `${treeMine ? '☑' : '☐'} Tylko moje budynki`, title: 'Pokaż tylko budynki, które masz' });
    filt.addEventListener('click', () => { treeMine = !treeMine; treeScroll = -1; renderDev(true); });
    // 0.62: domyślnie „Dostępne teraz + następna epoka” (niezbadane do epoki o jeden wyżej; zbadane jako „✓ n” przy budynku)
    const near = el('button', { type: 'button', className: `tfilt${treeNear ? ' on' : ''}`, textContent: `${treeNear ? '☑' : '☐'} Dostępne teraz + następna epoka`, title: treeNear ? 'Pokaż całe drzewo' : 'Pokaż tylko niezbadane badania do następnej epoki' });
    near.addEventListener('click', () => { treeNear = !treeNear; treeScroll = -1; renderDev(true); });
    // runda 12: legenda zwijana (na telefonie domyślnie zwinięta: filtry i legenda zajmowały ~170 px nad drzewem)
    const leg = el('details', { className: 'tlegd' }, el('summary', { textContent: 'Legenda' }), el('span', { className: 'tleg' }, ...['done', 'open', 'busy', 'lock', 'nob', 'lost'].map(k => el('span', { className: `lg ${k}`, textContent: ST_WORD[k] })),
      el('span', { className: 'lg xn', textContent: '↗ wymaga spoza budynku' })));
    if (!matchMedia('(max-width:560px)').matches) leg.open = true;
    // 0.63: chipy kategorii (na telefonie jeden przewijany wiersz)
    const cats = el('div', { className: 'tcats' }); cats.setAttribute('role', 'group'); cats.setAttribute('aria-label', 'Kategorie badań');
    for (const c of TREE_CATS) {
      const on = treeCats.includes(c.k);
      const b = el('button', { type: 'button', className: `tcat${on ? ' on' : ''}${c.k === 'szczyt' ? ' top' : ''}`, textContent: c.label, title: c.title });
      b.setAttribute('aria-pressed', String(on));
      if (c.k === 'szczyt') b.prepend(svgIcon('trofeum', on ? '#ffe08a' : '#c9b48a'));
      b.addEventListener('click', () => {
        treeCats = on ? treeCats.filter(x => x !== c.k) : [...treeCats, c.k];
        try { localStorage.setItem('korona.treeCats', JSON.stringify(treeCats)); } catch { /* prywatne okno */ }
        treeScroll = -1; renderDev(true);
      });
      cats.append(b);
    }
    if (treeCats.length) { const x = el('button', { type: 'button', className: 'tcat clr', textContent: `✕ Wszystkie (${treeCats.length})`, title: 'Wyłącz filtry kategorii' }); x.addEventListener('click', () => { treeCats = []; try { localStorage.setItem('korona.treeCats', '[]'); } catch { /* */ } treeScroll = -1; renderDev(true); }); cats.prepend(x); }
    // przewinięcie paska chipów (telefon) przetrwa przebudowę drzewa
    const oldCats = document.querySelector<HTMLElement>('#devBody .tcats');
    if (oldCats?.scrollLeft) { const x = oldCats.scrollLeft; requestAnimationFrame(() => { cats.scrollLeft = x; }); }
    wrap.append(el('div', { className: 'tbar' }, near, filt, leg), cats);
    // widoczne węzły: przy filtrze niezbadane do epoki era+1, a zawsze zaznaczony węzeł z jego wymaganiami krzyżowymi
    const keep = new Set<TechId>(treeSel ? [treeSel, ...crossPairs(treeSel).flat()] : []);
    const P = game.player, show = (t: TechId) => keep.has(t) || (catOk(t) && (!treeNear || (!P.techs.includes(t) && (TECHS[t].epoch ?? 0) <= era + 1 && techState(t).st !== 'lost')));
    const rowsAll = treeRows().map(r => ({ ...r, vis: r.list.filter(show) }));
    const eps = rowsAll.flatMap(r => r.vis.map(t => Math.min(4, TECHS[t].epoch ?? 0)));
    const lo = treeNear && eps.length ? Math.min(era, ...eps) : 0, hi = treeNear ? Math.min(4, Math.max(era + 1, ...eps)) : 4;
    treeColLo = lo;
    const LANE = COL * (hi - lo + 1);
    const sc = el('div', { className: 'tscroll' });
    sc.addEventListener('scroll', xChipsSoon, { passive: true });
    sc.style.setProperty('--lane', `${LANE}px`);
    const cols = `repeating-linear-gradient(90deg,transparent 0 ${COL - 1}px,rgba(201,160,74,.13) ${COL - 1}px ${COL}px),linear-gradient(90deg,transparent ${(era + 1 - lo) * COL}px,rgba(0,0,0,.28) ${(era + 1 - lo) * COL}px)`;
    sc.append(el('div', { className: 'trow2 thead' }, el('div', { className: 'tlbl', textContent: 'Budynek' }),
      el('div', { className: 'tlane' }, ...EPOCHS.map((e, i) => i < lo || i > hi ? null : el('span', { className: i < era ? 'past' : i === era ? 'now' : 'fut', style: `width:${COL}px` }, el('i', { textContent: ROMAN[i] }), ` ${e.name}`)).filter((x): x is HTMLElement => !!x))));
    let shown = 0, hidden = 0;
    for (const row of rowsAll) {
      const have = game.buildings.some(b => b.team === game.me && b.done && row.kinds.includes(b.kind));
      if (treeMine && !have) continue;
      const doneN = row.list.filter(t => P.techs.includes(t)).length;
      if ((treeNear || treeCats.length) && !row.vis.length && !(row.faithLess && !row.list.length && !treeCats.length)) { hidden++; continue; }
      shown++;
      const forts = row.kinds.length > 1 && row.kinds.includes('baszta');
      const names = row.kinds.map(k => BUILDINGS[k].name).join(', ');
      const lbl = el('div', { className: `tlbl${have ? '' : ' none'}`, title: names }, el('b', { textContent: forts ? 'Wieże obronne' : names }), ...(forts ? [el('small', { textContent: names })] : []), ...(have ? [] : [el('small', { className: 'nob', textContent: 'brak budynku' })]),
        ...(treeNear && doneN ? [el('small', { className: 'tdone', textContent: `✓ ${doneN} zbadane` })] : []));
      const { pos, blocks, rows } = treeLayout(row.vis);
      const H = TOP + rows * PITCH - (PITCH - NH) + 10;
      const lane = el('div', { className: 'tlane', style: `height:${H}px;background:${cols}` });
      if (row.faithLess && !row.list.length) { lane.style.height = '64px'; lane.append(el('div', { className: 'tnote', textContent: 'Badania świątyni zależą od wiary: wybierz ją w zakładce „Drzewo rozwoju” (po zbudowaniu Świątyni).' })); }
      const X = (c: number) => (c - lo) * COL + (COL - NW) / 2, Y = (s: number) => TOP + s * PITCH;
      for (const bl of blocks) lane.append(el('div', { className: 'tgrp', style: `left:${X(bl.col) - 6}px;top:${Y(bl.slot) - 6}px;width:${NW + 12}px;height:${bl.n * PITCH - (PITCH - NH) + 12}px` }, el('span', { textContent: bl.group.startsWith('dok') ? 'jedna z trzech' : 'albo–albo' })));
      let paths = '';
      for (const [t, [c, s]] of pos) {
        const r = TECHS[t].req, rp = r ? pos.get(r) : undefined;
        if (!rp) continue;
        const x1 = X(rp[0]) + NW, y1 = Y(rp[1]) + NH / 2, x2 = X(c) - 1, y2 = Y(s) + NH / 2, dx = Math.max(12, (x2 - x1) / 2);
        const on = P.techs.includes(r!) ? ' on' : '';
        if (rp[0] === c) {
          // 0.62: następnik w tej samej kolumnie (Uniwersytet → Metalurgia, Mechanika): klamra w szczelinie po lewej, bez skosów przez kafelki
          const gx = X(c) - 5, xa = X(c), sy = y2 > y1 ? 1 : -1;
          paths += `<path class="ln${on}" d="M${xa} ${y1}H${gx + 2}Q${gx} ${y1} ${gx} ${y1 + sy * 3}V${y2 - sy * 3}Q${gx} ${y2} ${gx + 2} ${y2}H${xa - 6}"/><path class="hd${on}" d="M${xa - 6} ${y2 - 4}L${xa} ${y2}L${xa - 6} ${y2 + 4}z"/>`;
          continue;
        }
        paths += `<path class="ln${on}" d="M${x1} ${y1}C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2 - 7} ${y2}"/><path class="hd${on}" d="M${x2 - 8} ${y2 - 5}L${x2} ${y2}L${x2 - 8} ${y2 + 5}z"/>`;
      }
      if (paths) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'tarr'); svg.setAttribute('width', String(LANE)); svg.setAttribute('height', String(H)); svg.setAttribute('aria-hidden', 'true');
        svg.innerHTML = paths; lane.append(svg);
      }
      for (const [t, [c, s]] of pos) {
        const T = TECHS[t], st = techState(t), xn = needsOf(t);
        const rel = treeSel && treeSel !== t && keep.has(t);
        const n = el('div', { className: `tnode ${st.st}${st.have ? '' : ' nob'}${treeSel === t ? ' tsel' : ''}${rel ? ' trel' : ''}`, style: `left:${X(c)}px;top:${Y(s)}px;width:${NW}px;height:${NH}px`, title: `${T.name}: ${T.info} · ${st.why}${xn.length ? ` · spoza budynku: ${xn.map(x => `${x.ok ? '✓' : '✗'} ${bezWiedzy(x.text)}`).join(', ')}` : ''}` },
          el('span', { className: 'ti' }, nodeIcon(t), ...tierMark(t)), el('span', { className: `nm${lw(T.short ?? T.name)}`, textContent: T.short ?? T.name }));
        n.dataset.n = t;
        if (st.st === 'done') n.append(el('span', { className: 'bd', textContent: '✓' }));
        else if (st.st === 'lock') { const k = svgIcon('klodka'); k.classList.add('bd', 'lk'); n.append(k); }
        else if (st.st === 'busy') n.append(el('span', { className: 'bd', textContent: '◷' }), progBar(t, 'pr'));
        if (xn.length) n.append(el('span', { className: `xn${xn.every(x => x.ok) ? ' ok' : ''}`, textContent: '↗' }));
        if ((T.cost.ksiegi || T.cost.sol) && st.st !== 'done') {
          const bk = el('span', { className: `bk${(P.rare?.ksiegi ?? 0) < (T.cost.ksiegi ?? 0) || (P.rare?.sol ?? 0) < (T.cost.sol ?? 0) ? ' miss' : ''}`, title: [T.cost.ksiegi ? booksText(T.cost.ksiegi) : '', T.cost.sol ? saltText(T.cost.sol) : ''].filter(Boolean).join(', ') });
          if (T.cost.ksiegi) bk.append(svgIcon('ksiega', '#ffd36a'), String(T.cost.ksiegi));
          if (T.cost.sol) { const sk = svgIcon('sol', SALT_COLOR); sk.classList.add('sl'); bk.append(sk, String(T.cost.sol)); }
          n.append(bk);
        }
        if (T.needs?.trophy && st.st !== 'done') { const tk = svgIcon(TROPHY_ICON[T.needs.trophy], P.trophies?.includes(T.needs.trophy) ? '#9be28a' : '#ffb070'); tk.classList.add('tro'); tk.setAttribute('aria-label', `trofeum: ${TROPHIES[T.needs.trophy].name}`); n.append(tk); }
        if (!st.have && st.st !== 'done') n.append(el('span', { className: 'nb', title: 'Nie masz budynku', textContent: '⌂' }));
        tapEl(n, () => { treeSel = treeSel === t ? null : t; treeFit = !!treeSel; renderDev(true); });
        lane.append(n);
      }
      sc.append(el('div', { className: 'trow2' }, lbl, lane));
    }
    if (!shown) sc.append(el('p', { className: 'sub', textContent: treeCats.length ? 'W wybranych kategoriach nie ma tu badań. Zmień kategorie albo wyłącz filtry.' : treeNear ? 'Nie ma teraz niezbadanych badań do następnej epoki. Wyłącz filtr, żeby zobaczyć całe drzewo.' : 'Nie masz jeszcze żadnego budynku z badaniami. Wyłącz filtr, żeby zobaczyć całe drzewo.' }));
    wrap.append(sc);
    if (hidden) wrap.append(el('p', { className: 'sub thid', textContent: `Ukryte budynki bez widocznych badań: ${hidden} (${[treeNear ? '„Dostępne teraz + następna epoka”' : '', treeCats.length ? `kategorie: ${treeCats.map(c => TREE_CATS.find(x => x.k === c)!.label).join(', ')}` : ''].filter(Boolean).join('; ')}).` }));
    if (treeSel && (!TECHS[treeSel] || TECHS[treeSel].era)) treeSel = null;
    wrap.append(treeSel ? treeDetails(treeSel) : el('p', { className: 'sub thint', textContent: matchMedia('(pointer:coarse)').matches ? 'Stuknij badanie, żeby zobaczyć szczegóły i strzałki wymagań spoza budynku (↗). Drzewo przewiniesz w bok.' : 'Kliknij badanie, żeby zobaczyć szczegóły, koszt, łańcuch i strzałki wymagań spoza budynku (↗).' }));
    return wrap;
  }
  /** 0.62: licznik czasu do celu na górze okna Rozwój: „Księgi 12/40 · +1,9/min · Królestwo: brakuje 28 ksiąg, ok. 15 min (z 2 skrybami: ok. 11 min)”. */
  function booksStrip(): HTMLElement | null {
    const d = game.dev, kb = Math.floor(game.player.rare?.ksiegi ?? 0), lib = d.lib, bn = d.needs.find(n => n.k === 'books');
    if (game.mode === 'bitwa' || (d.era < 1 && !kb)) return null;
    const m = bn ? /^Księgi (\d+)\/(\d+)(?: \((.*)\))?$/.exec(bn.text) : null;
    const goal = m ? Number(m[2]) : 0;
    let tail = '';
    if (bn && m) {
      const inner = (m[3] ?? '').replace(/^brakuje (\d+)/, (_, n) => `brakuje ${n} ${n === '1' ? 'księgi' : 'ksiąg'}`).replace(/; z (\d+) skrybami ok\./, ' (z $1 skrybami: ok.').replace(/(skrybami: ok\. \d+ min)$/, '$1)');
      tail = bn.ok ? `${EPOCHS[d.era + 1].name}: księgi gotowe ✓` : `${EPOCHS[d.era + 1].name}: ${inner}`;
    } else if (bn) tail = `${EPOCHS[d.era + 1].name}: ${bn.text}`;
    const bar = el('div', { className: 'dbar bkbar' }), fill = el('b'); fill.style.width = `${goal ? Math.min(100, kb / goal * 100) : 100}%`; bar.append(fill);
    const box = el('div', { className: `bstrip${bn && !bn.ok ? ' wait' : ''}` },
      el('span', { className: 'bi' }, svgIcon('ksiega', '#ffd36a')),
      el('div', { className: 'bm' },
        el('div', {}, el('b', { textContent: `Księgi ${kb}${goal ? `/${goal}` : ''}` }), el('span', { className: 'rate', textContent: lib ? ` · +${fmtN(lib.rate)}/min · skrybowie ${lib.crew}/${lib.cap}` : ' · brak Biblioteki' }), ...(tail ? [el('span', { className: 'goal', textContent: ` · ${tail}` })] : [])),
        ...(goal ? [bar] : []), ...saltStrip()));
    if (lib && lib.crew < lib.cap || !lib) {
      const go = el('button', { type: 'button', textContent: lib ? 'Skryba +' : 'Postaw Bibliotekę', title: lib ? 'Wyślij chłopa do Biblioteki' : 'Menu budowy chłopa' });
      go.addEventListener('click', () => {
        const lb = game.buildings.find(b => b.team === game.me && b.kind === 'biblioteka' && b.done);
        if (lib && lb) { send({ t: 'scribe', bld: lb.id }); audio.play('order', 0.6); } else goBld('biblioteka');
      });
      box.append(go);
    }
    return box;
  }
  /** 0.63: wiersz soli pod księgami w pasku okna Rozwój (od Grodu albo gdy jest sól): stan, cel epoki, tempo; stuknięcie: Wiedza. */
  function saltStrip(): HTMLElement[] {
    const d = game.dev, sl = saltNow(), sr = d.pl?.sr ?? 0, sn = d.needs.find(n => n.k === 'salt');
    if (d.era < 1 && !sl) return [];
    const goal = sn ? Number(/^Sól \d+\/(\d+)/.exec(sn.text)?.[1] ?? 0) : 0;
    const row = el('div', { className: 'sstrip' }, svgIcon('sol', SALT_COLOR), el('b', { textContent: `Sól ${sl}${goal ? `/${goal}` : ''}` }),
      el('span', { className: sr > 0 ? 'rate' : 'goal', textContent: sr > 0 ? ` · +${fmtN(sr, 2)}/min` : ' · brak żupy' }), ...(sn && !sn.ok ? [el('span', { className: 'goal', textContent: ` · ${EPOCHS[d.era + 1].name}: ${sn.text.replace(/^Sól \d+\/\d+ ?/, '').replace(/^\((.*)\)$/, '$1')}` })] : sn ? [el('span', { className: 'rate', textContent: ` · ${EPOCHS[d.era + 1].name}: sól gotowa ✓` })] : []));
    tapEl(row, openKnowledge); row.title = 'Zakładka Wiedza: sól i żupy';
    return [row];
  }
  const NEED_ICON: Record<string, string> = { pop: 'ludzie', bld: 'gate', techs: 'tech', from: 'tech', has: 'uczelnia', books: 'ksiega', salt: 'sol', keys: 'kodeks', trophy: 'trofeum' };
  /** Wiersz wymagania epoki: ikona rodzaju, ✓/✗ i (gdy się da) stuknięcie: budynek, węzeł drzewa albo Biblioteka. */
  function needRow(n: Need): HTMLElement {
    // 0.63: sól: stuknięcie pokazuje najbliższą nie moją żupę (najpierw bliską), a gdy żadnej nie znasz: zakładka Wiedza
    // (0.68: „Pokaż w zakładce Wiedza” w tekście tylko wtedy, gdy stuknięcie ją otwiera)
    const z = n.k === 'salt' && !n.ok ? zupyList().find(s => s.owner !== game.me) : undefined;
    const txt = n.k === 'salt' && (z || devTab === 'wiedza') ? bezWiedzy(n.text) : n.text;
    const li = el('li', { className: `${n.ok ? 'ok' : 'no'} k-${n.k ?? 'x'}` }, svgIcon(NEED_ICON[n.k ?? ''] ?? 'tech'), el('span', { textContent: `${n.ok ? '✓' : '✗'} ${txt}` }));
    if (n.ok) return li;
    if (n.k === 'salt') {
      li.classList.add('go'); li.title = z ? 'Pokaż żupę solną na mapie' : 'Zakładka Wiedza: skąd wziąć sól';
      tapEl(li, () => z ? showAt(z.x, z.y) : openKnowledge());
      return li;
    }
    // klucze Uniwersytetu: pierwszy niezbadany w drzewie
    if (n.k === 'keys') {
      const k = UNI_KEYS.find(t => !game.player.techs.includes(t));
      if (k) { li.classList.add('go'); li.title = `Pokaż w drzewie badań: ${TECHS[k].name}`; tapEl(li, () => openTree(k)); }
      return li;
    }
    if (n.k === 'trophy') { li.classList.add('go'); li.title = 'Zakładka Wiedza: jak zdobyć trofeum'; tapEl(li, openKnowledge); return li; }
    const tech = n.k === 'has' ? TECH_LIST.find(t => n.text.startsWith(TECHS[t].name)) : undefined;
    const bld = n.k === 'bld' ? (Object.keys(BUILDINGS) as BuildingKind[]).find(k => n.text.startsWith(BUILDINGS[k].name)) : n.k === 'books' ? 'biblioteka' as BuildingKind : undefined;
    if (tech) { li.classList.add('go'); li.title = 'Pokaż w drzewie badań'; tapEl(li, () => openTree(tech)); }
    else if (bld) { li.classList.add('go'); li.title = game.buildings.some(b => b.team === game.me && b.kind === bld) ? `Pokaż: ${BUILDINGS[bld].name}` : `Postaw: ${BUILDINGS[bld].name}`; tapEl(li, () => goBld(bld)); }
    return li;
  }
  /** Zakładki okna Rozwój z licznikiem badań. */
  function devTabs(): HTMLElement {
    const vis = treeRows().flatMap(r => r.list), done = vis.filter(t => game.player.techs.includes(t)).length;
    const mk = (k: typeof devTab, label: string) => { const b = el('button', { type: 'button', className: devTab === k ? 'on' : '', textContent: label }); b.addEventListener('click', () => { if (devTab === k) return; devTab = k; renderDev(true); $('devBody').closest('.frame')?.scrollTo({ top: 0 }); }); return b; };
    const tro = TROPHY_LIST.filter(t => game.player.trophies?.includes(t)).length;
    return el('div', { className: 'devtabs', role: 'tablist' }, mk('rozwoj', 'Drzewo rozwoju'), mk('badania', `Drzewo badań ${done}/${new Set(vis).size}`), ...(game.mode !== 'bitwa' ? [mk('wiedza', `Wiedza ${tro ? `· ${tro}/${TROPHY_LIST.length}` : ''}`.trim())] : []));
  }
  const ERA_TECH = ['epoka1', 'epoka2', 'epoka3', 'epoka4'] as const;
  const i2c = (i: number, era: number) => i < era ? 'past' : i === era ? 'now' : i === era + 1 ? 'next' : 'fut';
  const sel2 = (id: number) => { sel.units.clear(); sel.building = id; selectionChanged(); };
  /** Drzewo rozwoju: oś pięciu epok z wymaganiami następnej i badaniem epoki w zamku. */
  function eraAxis(): Node[] {
    const d = game.dev, sel = devEra >= 0 && devEra < EPOCHS.length ? devEra : Math.min(EPOCHS.length - 1, d.era + 1), out: Node[] = [];
    const axis = el('div', { className: 'eaxis' }, el('i', { className: 'eline' }, el('b', { style: `width:${d.era / (EPOCHS.length - 1) * 100}%` })));
    EPOCHS.forEach((e, i) => {
      const cls = i < d.era ? 'past' : i === d.era ? 'now' : i === d.era + 1 ? 'next' : 'fut';
      const tid = ERA_TECH[i - 1], busy = tid && game.buildings.some(b => b.team === game.me && b.research === tid);
      const note = i < d.era ? '✓ osiągnięta' : i === d.era ? 'obecna' : busy ? '◷ trwa' : i === d.era + 1 ? (d.needs.every(n => n.ok) ? 'gotowa' : 'następna') : 'później';
      axis.append(tapEl(el('div', { className: `ep ${cls}${i === sel ? ' esel' : ''}`, title: i ? unlocksOf(i) : e.info }, el('span', { className: 'med', textContent: ROMAN[i] }), el('b', { textContent: e.name }), el('small', { textContent: note })), () => { devEra = i; renderDev(true); }));
    });
    out.push(axis);
    const pan = el('div', { className: `epanel ${i2c(sel, d.era)}` }, el('h4', {}, el('span', { textContent: `${ROMAN[sel]} · ${EPOCHS[sel].name}` }), el('small', { textContent: sel < d.era ? ' · osiągnięta' : sel === d.era ? ' · twoja epoka' : sel === d.era + 1 ? ' · następna epoka' : '' })));
    pan.append(el('p', { className: 'sub', textContent: sel ? `Odblokowuje: ${unlocksOf(sel)}.` : `Początek: ${EPOCHS[0].info}.` }));
    if (sel === d.era + 1) {
      const tid = ERA_TECH[d.era], tech = TECHS[tid];
      const busy = game.buildings.find(b => b.team === game.me && b.research === tid);
      pan.append(el('ul', { className: 'needs' }, ...d.needs.map(needRow)));
      pan.append(el('p', {}, el('span', { className: 'k', textContent: 'Koszt: ' }), costSpans(tech.cost), ` · badanie trwa ${tech.time} s w zamku`));
      if (busy) {
        const bar = el('div', { className: 'dbar' }), fill = el('b'); fill.style.width = `${Math.min(100, busy.rt / tech.time * 100)}%`; bar.append(fill);
        pan.append(el('p', { textContent: `Trwa badanie: ${Math.round(busy.rt)} / ${tech.time} s` }), bar);
      } else {
        const th = game.buildings.find(b => b.team === game.me && b.kind === 'townhall' && b.done && !b.research);
        const ok = d.needs.every(n => n.ok) && affordable(tech.cost) && !!th;
        const go = el('button', { type: 'button', className: ok ? 'primary' : '', textContent: ok ? `Badaj: ${EPOCHS[sel].name}` : 'Pokaż zamek' });
        go.addEventListener('click', () => {
          const t = game.buildings.find(b => b.team === game.me && b.kind === 'townhall');
          if (ok && th) { send({ t: 'research', bld: th.id, tech: tid }); audio.play('order', 0.6); renderDev(true); return; }
          if (t) { sel2(t.id); centerAt(t.x + 1.5, t.y + 1.5, game.world.height(t.x, t.y)); modal(devBox, false); }
        });
        pan.append(go);
      }
    } else if (sel > d.era + 1) pan.append(el('p', {}, el('span', { className: 'k', textContent: 'Koszt: ' }), costSpans(TECHS[ERA_TECH[sel - 1]].cost), ` · najpierw epoka ${EPOCHS[sel - 1].name}`));
    else if (d.era === EPOCHS.length - 1 && sel === d.era) pan.append(el('p', { className: 'sub', textContent: 'Twoje królestwo jest u szczytu potęgi.' }));
    out.push(pan);
    return out;
  }
  /** Ścieżki jako paski poziomów (5 stopni, ponad limit epoki z kłódką) z postępem czynów. */
  function pathCards(): HTMLElement {
    const d = game.dev, cap = pathCap(d.era);
    const box = el('div', { className: 'pathsg' }, el('div', { className: 'pts' }, 'Punkty ścieżek do rozdania: ', el('b', { textContent: String(d.pts) }), el('span', { className: 'sub', textContent: ` · najwyższy poziom w tej epoce: ${cap}` })));
    PATH_LIST.forEach((p, i) => {
      const def = PATHS[p], lv = d.lv[i];
      const plus = el('button', { type: 'button', textContent: '+', title: `Dodaj punkt: ${def.name}` }) as HTMLButtonElement;
      plus.disabled = d.pts <= 0 || lv >= cap;
      plus.addEventListener('click', () => { send({ t: 'path', path: p }); audio.play('order', 0.6); });
      const segs = el('span', { className: 'plv' }, ...Array.from({ length: PATH_MAX }, (_, k) => el('i', { className: k < lv ? 'on' : k >= cap ? 'cap' : '', title: k >= cap ? `poziom ${k + 1}: od epoki ${EPOCHS[Math.min(4, k)].name}` : `poziom ${k + 1}` }, String(k + 1))));
      const bar = el('div', { className: 'dbar', title: `Czyny: ${def.deed}` }), fill = el('b'); fill.style.width = `${Math.round(d.prog[i] * 100)}%`; bar.append(fill);
      box.append(el('div', { className: 'pcard' }, el('span', { className: 'pic' }, svgIcon(PATH_ICON[p] ?? 'tech')),
        el('div', { className: 'pmid' }, el('div', { className: 'pt' }, el('b', { textContent: def.name }), segs), el('small', { textContent: def.info }), bar, el('small', { className: 'deed', textContent: `Punkt za czyny: ${def.deed} · ${Math.round(d.prog[i] * 100)}%` })), plus));
    });
    return box;
  }
  /** Doktryny Księstwa i Królestwa: po trzy karty, wybrana podświetlona, odrzucone przekreślone; klik otwiera badanie w drzewie. */
  function doctrineCards(): HTMLElement {
    const box = el('div', { className: 'docs' }, el('h4', { textContent: 'Doktryny (zamek)' }));
    for (const g of ['dok2', 'dok3']) {
      const opts = TECH_LIST.filter(t => TECHS[t].group === g), ep = TECHS[opts[0]].epoch ?? 0;
      const row = el('div', { className: 'drow' });
      for (const t of opts) {
        const s = techState(t), T = TECHS[t];
        row.append(tapEl(el('div', { className: `dcard ${s.st}`, title: `${T.name}: ${T.info}` }, el('span', { className: 'ti' }, nodeIcon(t)), el('b', { textContent: T.short ?? T.name }), el('small', { textContent: ST_WORD[s.st] }),
          ...(s.busyB ? [progBar(t, 'pr')] : [])), () => { devTab = 'badania'; treeSel = t; treeScroll = -1; renderDev(true); }));
      }
      box.append(el('div', { className: 'dgrp' }, el('div', { className: 'dgh' }, el('b', { textContent: EPOCHS[ep].name }), el('small', { textContent: ' · jedna z trzech na całą grę' })), row));
    }
    // 0.62: wybory albo–albo (Koszary): wybrana opcja podświetlona, druga przekreślona
    const f = game.player.faction, wg = [...new Set(TECH_LIST.filter(t => (TECHS[t].group ?? '').startsWith('w_') && (!TECHS[t].faction || TECHS[t].faction === f)).map(t => TECHS[t].group!))];
    if (wg.length) box.append(el('h4', { textContent: 'Wybory albo–albo' }));
    for (const g of wg) {
      const opts = TECH_LIST.filter(t => TECHS[t].group === g), home = techHome(opts[0]), row = el('div', { className: 'drow two' });
      for (const t of opts) {
        const s = techState(t), T = TECHS[t];
        row.append(tapEl(el('div', { className: `dcard ${s.st}`, title: `${T.name}: ${infoOf(t)}` }, el('span', { className: 'ti' }, nodeIcon(t)), el('b', { textContent: T.short ?? T.name }), el('small', { textContent: ST_WORD[s.st] }),
          ...(s.busyB ? [progBar(t, 'pr')] : [])), () => { devTab = 'badania'; treeSel = t; treeFocus = t; renderDev(true); }));
      }
      box.append(el('div', { className: 'dgrp' }, el('div', { className: 'dgh' }, el('b', { textContent: GROUP_INFO[g]?.title ?? opts.map(t => TECHS[t].name).join(' albo ') }), el('small', { textContent: ` · ${home ? BUILDINGS[home].name : ''}, ${EPOCHS[TECHS[opts[0]].epoch ?? 0].name}` })), row));
    }
    return box;
  }

  function renderDev(force = false) {
    if (!game || (!force && !isOpen(devBox))) return;
    const d = game.dev, P = game.player;
    if (devTab === 'badania') {
      // drzewo badań przebudowujemy tylko przy zmianie stanu; postęp badań idzie na miejscu (klik w węzeł nie ginie)
      const mine = game.buildings.filter(b => b.team === game.me), ts = treeSel;
      const sig = 'b' + JSON.stringify([P.techs, d.era, d.dyn?.faith ?? null, [...new Set(mine.filter(b => b.done).map(b => b.kind))].sort(), mine.filter(b => b.research).map(b => [b.id, b.research]), treeMine, treeNear, treeCats, ts, ts ? RES_LIST.map(r => P.res[r] >= (TECHS[ts].cost[r] ?? 0)) : 0, Math.floor(P.rare?.ksiegi ?? 0), P.pop, d.lib?.crew]);
      if (sig === devSig && !force) { treeProgress(); return; }
      devSig = sig;
      const old = $('devBody').querySelector<HTMLElement>('.tscroll');
      if (old && old.clientWidth) treeScroll = old.scrollLeft;
      const bs = booksStrip();
      $('devBody').replaceChildren(devTabs(), ...(bs ? [bs] : []), techTree(d.era));
      treeProgress();
      return;
    }
    if (devTab === 'wiedza') {
      const sig = 'w' + JSON.stringify([d.needs, d.lib, d.pl, d.era, d.nw?.necro, P.techs.length, P.trophies, Math.floor(P.rare?.ksiegi ?? 0), saltNow(), RES_LIST.map(r => P.res[r] >= (SCHOLARS_COST[r] ?? 0)), game.units.some(u => u.team === game.me && UNITS[u.type].hero)]);
      if (sig === devSig && !force) return;
      const was = devSig.startsWith('w');
      devSig = sig;
      const fr = $('devBody').closest('.frame'), top = fr?.scrollTop ?? 0;
      const open = [...$('devBody').querySelectorAll('details')].map(x => (x as HTMLDetailsElement).open);
      $('devBody').replaceChildren(devTabs(), el('div', { className: 'wiedza' }, ...knowledgeTab()));
      $('devBody').querySelectorAll('details').forEach((x, i) => { if (open[i]) (x as HTMLDetailsElement).open = true; });
      if (fr && was) fr.scrollTop = top;
      return;
    }
    const sig = 'r' + JSON.stringify([d, P.pop, P.techs, devEra, Object.values(P.res).map(v => Math.floor(v / 50)), game.buildings.filter(b => b.team === game.me && b.research).map(b => [b.research, Math.floor(b.rt)])]);
    if (sig === devSig && !force) return;
    devSig = sig;
    const kids: Node[] = [devTabs()];
    const bs = booksStrip();
    if (bs) kids.push(bs);
    kids.push(...eraAxis(), pathCards(), doctrineCards());
    const pl = d.pl;
    if (pl) {
      const mm = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      const box = el('div', { className: 'uni dwor' }, el('b', { textContent: 'Dwór i wyprawy' }), el('br'));
      // turniej
      if (pl.tourney > 0) box.append(el('span', { textContent: `Turniej trwa: zostało ${pl.tourney} s` }), el('br'));
      else {
        const tb = el('button', { type: 'button', textContent: `Turniej rycerski (${TOURNEY_COST.gold} złota, ${TOURNEY_COST.food} żywności)`, title: 'Minuta zawodów przy zamku: ludy +8 reputacji, do 3 żołnierzy awansuje, sława daje punkt rozwoju' }) as HTMLButtonElement;
        tb.disabled = d.era < 1 || pl.nextTourney > 0 || game.player.res.gold < TOURNEY_COST.gold || game.player.res.food < TOURNEY_COST.food;
        tb.addEventListener('click', () => { send({ t: 'tournament' }); audio.play('order', 0.6); });
        box.append(tb, el('small', { className: 'sub', textContent: d.era < 1 ? ' od epoki Grodu' : pl.nextTourney > 0 ? ` następny za ${mm(pl.nextTourney)}` : ` co ${TOURNEY_EVERY / 60} min` }), el('br'));
      }
      // mapa skarbów
      if (pl.treasure) {
        const tr = pl.treasure;
        const b = el('button', { type: 'button', textContent: 'Pokaż skarb' });
        b.addEventListener('click', () => { modal(devBox, false); centerAt(tr.x + 0.5, tr.y + 0.5, game.world.height(tr.x, tr.y)); minimap.ping = { x: tr.x, y: tr.y, t: performance.now() }; });
        box.append(el('span', { textContent: `Mapa skarbów: poślij kogoś na krzyżyk i poczekaj chwilę, aż odkopie skarb${tr.dig > 0 ? ` (kopanie ${Math.round(tr.dig / 8 * 100)}%)` : ''}. ` }), b, el('br'));
      } else {
        const kupcy = game.nations.find(n => n.kind === 'kupcy');
        const mb = el('button', { type: 'button', textContent: `Kup mapę skarbów od kupców (${MAP_COST} złota)` }) as HTMLButtonElement;
        mb.disabled = !kupcy || game.player.res.gold < MAP_COST;
        mb.addEventListener('click', () => { send({ t: 'buymap' }); audio.play('order', 0.6); });
        box.append(mb, el('small', { className: 'sub', textContent: kupcy ? ' mapy znajdziesz też w ruinach' : ' bez kupców: mapy tylko w ruinach' }), el('br'));
      }
      // wyprawa
      if (pl.away) { expHl = -1; box.append(el('span', { textContent: `Wyprawa: ${DESTS[pl.away.dest].name} (${pl.away.n} os.), powrót za ${mm(pl.away.left)}` })); }
      else {
        const hero = game.units.find(u => u.team === game.me && UNITS[u.type].hero);
        if (!hero) box.append(el('span', { className: 'sub', textContent: 'Wyprawy: najpierw wyszkol bohatera w zamku (epoka Gród).' }));
        else {
          const escort = selUnits().filter(u => u.id !== hero.id && !UNITS[u.type].gatherer && !UNITS[u.type].civil && !UNITS[u.type].animal);
          box.append(el('span', { className: 'sub', textContent: `Wyprawa bohatera w tle: ${UNITS[hero.type].name} i ${escort.length} zaznaczonych żołnierzy (zaznacz drużynę przed otwarciem okna).` }), el('br'));
          DESTS.forEach((D, i) => {
            // 0.63: „Wyprawa ↗” z zakładki Wiedza podświetla cel (trofeum)
            const tro = TROPHY_LIST.find(t => TROPHIES[t].dest === i), hl = expHl === i;
            const b = el('button', { type: 'button', className: hl ? 'hot' : '', textContent: `${D.name} (${Math.round(D.time / 60)} min)`, title: `${D.info}${tro ? ` · trofeum: ${TROPHIES[tro].name}` : ''}` });
            b.addEventListener('click', () => { send({ t: 'expedition', id: hero.id, dest: i, ids: escort.map(u => u.id) }); audio.play('order', 0.6); });
            box.append(b, el('small', { className: 'sub', textContent: ` ${D.info} ` }), el('br'));
          });
        }
      }
      kids.push(box);
    }
    const dy = d.dyn;
    if (dy) {
      // wiara
      const fbox = el('div', { className: 'uni' }, el('b', { textContent: 'Wiara' }), el('br'));
      if (dy.faith) fbox.append(el('span', { textContent: `${FAITHS[dy.faith].name}. ${FAITHS[dy.faith].info}` }));
      else {
        const temple = game.buildings.some(b => b.team === game.me && b.kind === 'swiatynia' && b.done);
        fbox.append(el('span', { className: 'sub', textContent: temple ? 'Wybierz wiarę (raz na całą grę):' : 'Zbuduj Świątynię (epoka Gród), żeby wybrać wiarę.' }));
        if (temple) for (const f of FAITH_LIST) {
          const b = el('button', { type: 'button', textContent: FAITHS[f].name, title: FAITHS[f].info });
          b.addEventListener('click', () => { send({ t: 'faith', f }); audio.play('order', 0.6); });
          fbox.append(el('br'), b, el('small', { className: 'sub', textContent: ` ${FAITHS[f].info}` }));
        }
      }
      kids.push(fbox);
      // dynastia
      const tr = (ts: string[]) => ts.length ? ` · ${ts.map(x => TRAITS[x as keyof typeof TRAITS].name).join(', ')}` : '';
      const dbox = el('div', { className: 'uni' }, el('b', { textContent: 'Dynastia' }), el('br'));
      const r = dy.ruler;
      dbox.append(el('span', { className: r.weak ? 'no' : '', title: r.traits.map(x => `${TRAITS[x].name}: ${TRAITS[x].info}`).join('\n'), textContent: `${r.female ? 'Władczyni' : 'Władca'}: ${r.name} (${r.reign}.), ${r.age} lat${tr(r.traits)}${r.weak ? ' · słabnie' : ''}` }), el('br'));
      dbox.append(el('span', { textContent: dy.spouse ? `Małżonek: ${dy.spouse}` : 'Bez małżonka: dzieci rodzą się tylko w małżeństwie.' }), el('br'));
      if (dy.kids.length) {
        const ul = el('ul', { className: 'needs' });
        for (const k of dy.kids) {
          const isHeir = k.id === dy.heir, adult = k.age >= ADULT;
          const li = el('li', { title: k.traits.map(x => `${TRAITS[x].name}: ${TRAITS[x].info}`).join('\n') }, `${k.female ? 'Córka' : 'Syn'} ${k.name}, ${k.age} lat${tr(k.traits)}${adult ? '' : ' (małoletni)'} `);
          if (isHeir) li.append(el('b', { textContent: dy.ready > 0 ? `dziedzic: przygotowanie ${Math.floor(dy.ready / 60)}:${String(dy.ready % 60).padStart(2, '0')}` : 'dziedzic: gotowy do rządów' }));
          else {
            const b = el('button', { type: 'button', textContent: 'Dziedzic', title: 'Wskaż dziedzica. Po 3 minutach przygotowań przejmie tron spokojnie i zyska cechę Wykształcony.' });
            b.addEventListener('click', () => { send({ t: 'heir', id: k.id }); audio.play('order', 0.5); });
            li.append(b);
          }
          ul.append(li);
        }
        dbox.append(ul);
      } else dbox.append(el('span', { className: 'no', textContent: 'Brak dzieci: po śmierci władcy grozi bunt możnych.' }), el('br'));
      if (!dy.spouse && dy.marry.length) {
        dbox.append(el('span', { className: 'sub', textContent: 'Małżeństwo z ludem: sojusz, posag (200 złota i żywności) i dzieci.' }), el('br'));
        for (const m of dy.marry) {
          const b = el('button', { type: 'button', textContent: `Ślub: ${m.name}`, title: m.why ?? 'Sojusz przez małżeństwo' }) as HTMLButtonElement;
          b.disabled = !!m.why;
          b.addEventListener('click', () => { send({ t: 'marry', nation: m.team }); audio.play('order', 0.6); });
          dbox.append(b, el('small', { className: 'sub', textContent: m.why ? ` ${m.why} ` : ' ' }));
        }
      }
      kids.push(dbox);
    }
    if (d.me) {
      const u = d.uni, me = d.me;
      const lines: Node[] = [el('b', { textContent: 'Zjednoczenie ludów' }), el('br'),
        el('span', { className: me.majority ? 'ok' : 'no', textContent: `${me.majority ? '✓' : '✗'} Ludy po twojej stronie: ${me.friends} z ${me.total} (potrzeba więcej niż połowy; sojusznik albo wasal)` }), el('br'),
        el('span', { className: me.ahead ? 'ok' : 'no', textContent: `${me.ahead ? '✓' : '✗'} Ziemie: ${me.land}, najsilniejszy rywal: ${me.rival} (potrzeba o 25% więcej)` }), el('br'),
        el('span', { className: 'sub', textContent: u ? `${u.team === game.me ? 'Jednoczysz krainę' : `${game.names[u.team]} jednoczy krainę`}: zostało ${Math.floor(u.left / 60)}:${String(u.left % 60).padStart(2, '0')}`
          : d.ug ? (d.ug.includes(game.me) ? 'Twój ród zjednoczył już ludy w tym sezonie: chwała zjednoczyciela jest twoja (drugi raz się nie liczy).' : `Korona: gdy oba warunki spełnisz, po ${UNITY_TIME / 60} minutach ród zdobędzie chwałę zjednoczyciela (raz w sezonie; sezonu to nie kończy — o koronie rozstrzygają ziemie).`)
          : `Gdy oba warunki spełnisz, po ${UNITY_TIME / 60} minutach wygrasz.` })];
      kids.push(el('div', { className: 'uni' }, ...lines));
    }
    $('devBody').replaceChildren(...kids);
  }
  $('devBtn').addEventListener('click', () => { hideTip(); renderDev(true); modal(devBox, true); });
  devBox.querySelector('.frame')?.addEventListener('scroll', xChipsSoon, { passive: true });
  $('econBtn').addEventListener('click', () => { renderEcon(true); modal(econBox, true); });
  $('armyBtn').addEventListener('click', () => { renderArmy(true); modal(armyBox, true); });
  $('armyClose').addEventListener('click', () => modal(armyBox, false));
  $('pickNo').addEventListener('click', () => modal($('pickBox'), false));
  $('pickMore').addEventListener('click', () => { modal($('pickBox'), false); openCodex(pickMore); });
  $('reportOk').addEventListener('click', () => modal($('reportBox'), false));
  /** Okno z listą: list od namiestnika, podsumowanie wieczoru, koniec sezonu. */
  function showReport(title: string, lines: string[]) {
    $('reportTitle').textContent = title;
    $('reportList').replaceChildren(...lines.map(l => el('li', { textContent: l })));
    // „Do dzieła” po liście od namiestnika; po końcu wieczoru albo sezonu gra stoi, więc zwykłe „Zamknij”
    $('reportOk').textContent = /^(Podsumowanie wieczoru|Koniec sezonu)/.test(title) ? 'Zamknij' : 'Do dzieła';
    $('reportLat').classList.toggle('hidden', !(title === 'Podsumowanie wieczoru' && lastPamiatka?.card.outcome === 'evening'));
    modal($('reportBox'), true);
  }
  armyBox.addEventListener('pointerdown', e => { if (e.target === armyBox) modal(armyBox, false); });
  $('econClose').addEventListener('click', () => modal(econBox, false));
  econBox.addEventListener('pointerdown', e => { if (e.target === econBox) modal(econBox, false); });
  $('devClose').addEventListener('click', () => modal(devBox, false));
  devBox.addEventListener('pointerdown', e => { if (e.target === devBox) modal(devBox, false); });

  function openKronika() {
    const ql = $('questList');
    ql.replaceChildren(...game.quests.map(q => {
      const n = nationOf(q.nation)!;
      const st = STORIES[n.kind].steps[q.step];
      const li = el('li', {}, el('b', { textContent: `${st.title} ` }), el('small', { textContent: `(${n.name})` }), el('br'),
        q.phase === 'choice' ? 'Decyzja czeka.' : fillText(st.goalText ?? '', n, myName()) + (q.left >= 0 ? ` · zostało ${Math.floor(q.left / 60)}:${String(q.left % 60).padStart(2, '0')}` : ''));
      if (q.phase === 'choice') {
        const b = el('button', { type: 'button', textContent: 'Decyduj' });
        b.addEventListener('click', () => { cardLater.delete(`${q.nation}:${q.step}:${q.phase}`); modal(kronikaBox, false); cardSig = ''; });
        li.append(b);
      } else if (q.spot) {
        const b = el('button', { type: 'button', textContent: 'Pokaż cel' });
        b.addEventListener('click', () => { modal(kronikaBox, false); centerAt(q.spot![0] + 0.5, q.spot![1] + 0.5, game.world.height(q.spot![0], q.spot![1])); minimap.ping = { x: q.spot![0], y: q.spot![1], t: performance.now() }; });
        li.append(b);
      }
      return li;
    }));
    for (const d of game.director.decisions) {
      const b = el('button', { type: 'button', textContent: 'Decyduj' });
      b.addEventListener('click', () => { cardLater.delete(`d:${d.id}`); modal(kronikaBox, false); cardSig = ''; });
      ql.append(el('li', {}, el('b', { textContent: `${d.title} ` }), el('small', { textContent: `(wydarzenie, ${Math.max(0, Math.ceil(d.until - game.time))} s)` }), el('br'), 'Decyzja czeka.', b));
    }
    if (!game.quests.length && !game.director.decisions.length) ql.replaceChildren(el('li', { textContent: 'Na razie żaden lud nie prosi cię o pomoc. Odkrywaj mapę: posłańcy przyjdą sami.' }));
    $('questWrap').hidden = !game.nations.length && !game.quests.length && !game.director.decisions.length;
    renderChron();
    modal(kronikaBox, true);
  }
  // ---------- kronika królestwa ----------
  let chronFilter: 'all' | 'big' | 'battle' = 'all';
  const chronShown = () => game.chronicle.filter(e => chronFilter === 'all' || (chronFilter === 'big' ? e.w >= 2 : e.k === 'battle'));
  function renderChron() {
    for (const b of $('chronBar').querySelectorAll<HTMLButtonElement>('[data-f]')) b.classList.toggle('on', b.dataset.f === chronFilter);
    const list = chronSorted(chronShown()).reverse(), out: HTMLElement[] = [];
    let day = -1;
    for (const e of list) {
      const d = Math.floor(e.t / DAY_LENGTH) + 1;
      if (d !== day) { day = d; out.push(el('li', { className: 'day', textContent: `Dzień ${d}` })); }
      const li = el('li', { className: `w${e.w}` }, el('small', { textContent: `${Math.floor(e.t / 60)}:${String(Math.floor(e.t % 60)).padStart(2, '0')} · ` }), chronText(e, game.names));
      if (e.x !== undefined && e.y !== undefined) { li.style.cursor = 'pointer'; li.title = 'Pokaż na mapie'; li.addEventListener('click', () => { modal(kronikaBox, false); centerAt(e.x! + 0.5, e.y! + 0.5, game.world.height(e.x!, e.y!)); minimap.ping = { x: e.x!, y: e.y!, t: performance.now() }; }); }
      out.push(li);
    }
    if (!list.length) out.push(el('li', { textContent: chronFilter === 'battle' ? 'Jeszcze nie było większej bitwy.' : 'Kronika jest jeszcze pusta.' }));
    $('chronList').replaceChildren(...out);
  }
  for (const b of $('chronBar').querySelectorAll<HTMLButtonElement>('[data-f]')) b.addEventListener('click', () => { chronFilter = b.dataset.f as typeof chronFilter; renderChron(); });
  const chronTitle = () => `Korona · kronika królestwa (${myName()}) · ${new Date().toLocaleDateString('pl-PL')}`;
  $('chronShare').addEventListener('click', async () => {
    const text = chronExport(chronShown(), game.names, chronTitle()), btn = $('chronShare');
    try {
      if (navigator.share) await navigator.share({ title: 'Kronika królestwa', text });
      else { await navigator.clipboard.writeText(text); btn.textContent = 'Skopiowano!'; setTimeout(() => { btn.textContent = 'Udostępnij'; }, 1500); }
    } catch { /* anulowane */ }
  });
  $('chronSave').addEventListener('click', () => {
    const blob = new Blob([chronExport(chronShown(), game.names, chronTitle())], { type: 'text/plain;charset=utf-8' });
    const a = el('a', { href: URL.createObjectURL(blob), download: `kronika-${game.world.gen.params.seed}-${Math.floor(game.time / 60)}min.txt` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  $('kronikaBtn').addEventListener('click', () => openKronika());
  $('kronikaClose').addEventListener('click', () => modal(kronikaBox, false));
  // ---------- 0.67: pamiątki po partii: latopis, rycina, kadry, Album ----------
  function viewKnown(): boolean {
    const v = game.vision; if (!v) return true;
    const [wx, wy] = renderer.screenToWorld(renderer.cssW / 2, renderer.cssH / 2), ct = renderer.pickTile(wx, wy);
    return !!ct && v.isExplored(Math.floor(ct[0]), Math.floor(ct[1]));
  }
  const albumUI = new AlbumUI($, el, modal, t => flashTip(t));
  /** Koniec gry: kadr zwycięstwa albo porażki, latopis w oknie końca gry i w Albumie. */
  async function pamiatkaKonca(win: boolean) {
    const s = game;
    $('endLat').hidden = true; $('endLatRow').hidden = true;
    // 0.68: kadr końca w miejscu ostatniego ważnego zdarzenia (bitwa, upadek grodu, śmierć króla), a bez niego: własna
    // stolica; wcześniej kadr pokazywał to, na co akurat patrzył gracz (czasem pusty widok)
    const hall = s.buildings.find(b => b.team === s.me && b.kind === 'townhall');
    const spot = miejsceKonca(s.chronicle, s.me) ?? (hall ? [hall.x + hall.size / 2, hall.y + hall.size / 2] as [number, number] : null);
    chwile.request(win ? 'win' : 'lose', 5, win ? 'Zwycięstwo' : 'Porażka', s.time, spot ?? undefined, true, !!spot);
    // klatka z kadrem w innym miejscu jest podwójna, a na słabym telefonie klatka trwa i sekundę: czekamy dłużej
    await chwile.flush(6000);
    if (game !== s) return;
    try {
      const p = await makePamiatka(s, chwile, { outcome: win ? 'win' : 'lose', title: s instanceof NetSession && s.opts.kses ? 'Korona w sesjach' : undefined });
      chwile.finish(false);
      if (game !== s) return;
      lastPamiatka = p;
      albumUI.preview($('endLat'), p);
      $('endLatRow').hidden = false;
    } catch (e) { console.warn('Latopis', e); }
  }
  /** Koniec wieczoru (Korona w sesjach, Wielka Wojna): latopis wieczoru (rycina tylko z poznanych ziem). */
  async function pamiatkaWieczoru(ev: { no: number; from: number; to: number }, title: string) {
    const s = game;
    if (!s || watching()) return;
    await chwile.flush(4000);
    try {
      const p = await makePamiatka(s, chwile, { outcome: null, evening: ev, title });
      chwile.finish(true);
      lastPamiatka = p;
      if (isOpen($('reportBox')) && $('reportTitle').textContent === 'Podsumowanie wieczoru') $('reportLat').classList.remove('hidden');
    } catch (e) { console.warn('Latopis wieczoru', e); }
  }
  $('endShare').addEventListener('click', () => { if (lastPamiatka) void albumUI.shareRow(lastPamiatka); });
  $('endAlbum').addEventListener('click', () => void albumUI.openAlbum());
  $('chronAlbum').addEventListener('click', () => void albumUI.openAlbum());
  $('menuAlbum').addEventListener('click', () => void albumUI.openAlbum());
  $('reportLat').addEventListener('click', () => { if (lastPamiatka) { modal($('reportBox'), false); void albumUI.openRow(lastPamiatka.row, lastPamiatka.map); } });
  addEventListener('keydown', e => { if (e.key === 'Escape') { if (albumUI.zoom.open) { albumUI.zoom.close(); e.stopImmediatePropagation(); } else if (isOpen($('latBox'))) { modal($('latBox'), false); e.stopImmediatePropagation(); } else if (isOpen($('albumBox'))) { modal($('albumBox'), false); e.stopImmediatePropagation(); } } }, true);
  // 0.61: karta bohatera i Poczet
  $('hcClose').addEventListener('click', () => modal($('heroCardBox'), false));
  $('hcShare').addEventListener('click', () => { if (cardShown) void shareCard(cardShown.c, `${cardShown.d.name} ${cardShown.d.epithet}`.trim()); });
  $('hcSave').addEventListener('click', () => { if (cardShown && saveToPoczet(cardShown.d, cardShown.p)) { flashTip(`${cardShown.d.name}: karta zachowana w Poczcie`); $('hcSave').hidden = true; } });
  $('hcDel').addEventListener('click', () => { if (cardShown) { removeFromPoczet(cardShown.d.key); modal($('heroCardBox'), false); void renderPoczet(); } });
  $('chronPoczet').addEventListener('click', () => { void renderPoczet(); modal($('poczetBox'), true); });
  $('poczetClose').addEventListener('click', () => modal($('poczetBox'), false));
  addEventListener('keydown', e => { if (e.key === 'Escape') { if (isOpen($('heroCardBox'))) modal($('heroCardBox'), false); else if (isOpen($('poczetBox'))) modal($('poczetBox'), false); } }, true);
  kronikaBox.addEventListener('pointerdown', e => { if (e.target === kronikaBox) modal(kronikaBox, false); });

  $('diploBtn').addEventListener('click', () => { warArm = -1; renderDiplo(); modal(diploBox, true); });
  $('diploClose').addEventListener('click', () => modal(diploBox, false));
  diploBox.addEventListener('pointerdown', e => { if (e.target === diploBox) modal(diploBox, false); });
  $('tribSend').addEventListener('click', () => {
    const to = Number($<HTMLSelectElement>('tribTo').value), r = $<HTMLSelectElement>('tribRes').value as Res, n = Number($<HTMLSelectElement>('tribAmt').value);
    if (Number.isFinite(to)) send({ t: 'tribute', to, res: r, amount: n });
    audio.play('order', 0.6);
  });

  // ---------- zapis gry ----------
  const netSaveTitle = (d: SaveData) => `Przez sieć · ${(d.opts.names ?? []).slice(0, d.opts.players ?? 2).join(', ')} · ${MODE_NAMES[d.opts.mode]}`;
  function downloadSave(d: SaveData) {
    const blob = new Blob([JSON.stringify(d)], { type: 'application/json' });
    const a = el('a', { href: URL.createObjectURL(blob), download: `korona-${d.params.seed}-${Math.floor(d.time / 60)}min.korona` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  /** Kontynuacja gry sieciowej: zakłada pokój i wysyła zapis do poczekalni. */
  function continueOnline(d: SaveData) {
    pendingLoad = d;
    netTab = true; renderMenu();
    // imię jak w zapisie, żeby gospodarz wrócił na swoje miejsce (Korona w sesjach: imiona członków rodów, nie nazwy rodów)
    const names = d.korona ? d.korona.members.map(m => m.name) : (d.opts.names ?? []).slice(0, d.opts.players ?? 2);
    if (!names.includes(nameIn.value.trim()) && names[0] && (!d.korona || !nameIn.value.trim())) nameIn.value = names[0];
    $('create').click();
  }
  // ---------- 0.64: Korona w sesjach — zapisy kor-<ziarno> (ostatni zamknięty wieczór) i kor-<ziarno>-auto ----------
  function korTitle(d: SaveData) { return `Korona w sesjach · wieczór ${d.war?.evening ?? 1} · ${d.korona!.members.map(m => m.name).join(', ') || 'same rody komputera'}`; }
  function korSaved(d: SaveData, auto: boolean) {
    const k = d.korona!;
    void writeSave(`kor-${d.params.seed}${auto ? '-auto' : ''}`, korTitle(d), d).then(() => refreshSaves()).catch(e => console.warn('Zapis Korony', e));
    if (exportNext) { exportNext = false; downloadSave(d); }
    if (auto) return;
    flashTip('Korona zapisana w tej przeglądarce (Menu → „Kontynuuj Koronę”).');
    // podsumowanie zamkniętego wieczoru: ziemie rodów i chwała
    const e = !k.open ? k.evenings[k.evenings.length - 1] : undefined;
    if (e && !k.summary && Math.abs(e.to - d.time) < 2) {
      const rows: string[] = [`Wieczór ${e.no}: ${hmText(e.to - e.from)} gry · grali: ${e.who.join(', ') || 'nikt'}.`];
      const rep: [number, number, number, number][] = [];
      for (let i = 0; i + 4 < e.rep.length; i += 5) if (e.rep[i] < k.rules.houses) rep.push([e.rep[i], e.rep[i + 1], e.rep[i + 2], e.rep[i + 3]]);
      for (const [t, lands, blds, army] of rep.sort((a, b) => b[1] - a[1])) rows.push(`${(d.opts.names ?? [])[t] ?? t}: ${landsPl(lands)}, ${blds} ${blds === 1 ? 'budowla' : blds % 10 >= 2 && blds % 10 <= 4 && (blds % 100 < 12 || blds % 100 > 14) ? 'budowle' : 'budowli'}, wojsko ${army}${k.members.some(m => m.team === t) ? ` · ${k.members.filter(m => m.team === t).map(m => m.name).join(', ')}` : ''}`);
      const top = [...k.members].sort((a, b) => b.glory - a.glory).filter(m => m.glory > 0).slice(0, 5);
      if (top.length) rows.push(`Chwała w sezonie: ${top.map(m => `${m.name} ${m.glory}`).join(', ')}.`);
      rows.push('Następnym razem: Menu → Przez sieć → „Kontynuuj Koronę”. Gospodarzem może być każdy z was.');
      lastPamiatka = null;
      showReport('Podsumowanie wieczoru', rows);
      void pamiatkaWieczoru({ no: e.no, from: e.from, to: e.to }, 'Korona w sesjach');
    }
  }
  function hmText(sec: number) { const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60); return h ? `${h} h ${m} min` : `${m} min`; }
  /** Najnowszy zapis Korony w sesjach (do „Kontynuuj Koronę” i ostrzeżenia o nowszym zapisie u gościa). */
  async function newestKor() {
    const list = (await listSaves().catch(() => [])).filter(m => m.slot.startsWith('kor-'));
    return list.sort((a, b) => b.when - a.when)[0] ?? null;
  }
  function korSeed(slot: string) { return slot.replace(/^kor-/, '').replace(/-auto$/, ''); }
  $('pauseBtn').addEventListener('click', () => { if (game?.online) net.send({ t: 'pause', on: !netPaused }); });
  const local = () => (game instanceof LocalSession && !(game instanceof ReplaySession) ? game.game : null);
  const saveTitle = (g: Game) => `${MODE_NAMES[g.mode]} · ${FACTIONS[g.players[0].faction].name} · ${g.params.seed}`;
  const fmtTime = (s: number) => `${Math.floor(s / 60)} min`;
  async function refreshSaves() {
    const lg = local();
    const onl = !!game?.online && !game.outcome;
    $<HTMLButtonElement>('saveBtn').disabled = $<HTMLButtonElement>('exportBtn').disabled = !onl && (!lg || lg.over);
    let saves: Awaited<ReturnType<typeof listSaves>> = [];
    try { saves = await listSaves(); } catch { $('saves').classList.add('hidden'); return; }
    // 0.66: „Kontynuuj” = najnowszy zapis albo autozapis gry z komputerem, jednym kliknięciem (dwie linie jak „Kontynuuj grę sieciową”)
    const last = saves.find(m => !netSlot(m.slot));
    const cont = $('continueBtn');
    cont.classList.toggle('hidden', !last || (!!game && !preview && !game.outcome));
    if (last) cont.replaceChildren(el('span', { textContent: `Kontynuuj: ${last.title.split(' · ').slice(0, 2).join(' · ')}` }), el('small', { className: 'ncd', textContent: `${fmtTime(last.time)} gry${last.desc ? ` · ${last.desc}` : ''} · ${isAuto(last.slot) ? 'autozapis' : 'zapis'} ${whenText(last.when)}` }));
    cont.onclick = () => { if (last) void loadSlot(last.slot); };
    const kor = saves.filter(m => m.slot.startsWith('kor-')).sort((a, b) => b.when - a.when)[0];
    const kc = $('korContinue');
    kc.classList.toggle('hidden', !kor);
    if (kor) kc.replaceChildren(el('span', { textContent: `Kontynuuj Koronę: wieczór ${kor.title.match(/wieczór (\d+)/)?.[1] ?? '?'} · ${hmText(kor.time)}` }), el('small', { className: 'ncd', textContent: `${kor.title.replace(/^Korona w sesjach · wieczór \d+ · /, '')} · zapis ${new Date(kor.when).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' })}` }));
    kc.onclick = () => { if (kor) void continueSlot(kor.slot); };
    const netSave = saves.find(m => m.slot.startsWith('net'));
    const nc = $('netContinue');
    nc.classList.toggle('hidden', !netSave);
    // dwie linie: krótki napis i szczegóły drobniej (na telefonie pełny napis w jednej linii się ucinał)
    if (netSave) nc.replaceChildren(el('span', { textContent: 'Kontynuuj grę sieciową' }), el('small', { className: 'ncd', textContent: `${netSave.title.replace(/^Przez sieć · /, '')} · ${fmtTime(netSave.time)} gry · ${new Date(netSave.when).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' })}` }));
    nc.onclick = () => { if (netSave) void continueSlot(netSave.slot); };
    $('saveList').replaceChildren(...saves.map(m => {
      const isNet = m.slot.startsWith('net') || m.slot.startsWith('kor-');
      const load = el('button', { type: 'button', textContent: isNet ? 'Kontynuuj przez sieć' : 'Wczytaj', title: isNet ? 'Zakłada pokój z tym zapisem; kolega dołącza i wraca na swoje miejsce' : '' });
      load.addEventListener('click', () => void (isNet ? continueSlot(m.slot) : loadSlot(m.slot)));
      const label = isAuto(m.slot) ? `Autozapis · ${m.title}` : m.slot === 'net-auto' ? `Autozapis sieciowy · ${m.title.replace(/^Przez sieć · /, '')}` : m.slot.startsWith('kor-') && m.slot.endsWith('-auto') ? `Autozapis · ${m.title}` : m.title;
      const kids: Node[] = [el('span', {}, label, el('small', { textContent: `${fmtTime(m.time)} gry${m.desc ? ` · ${m.desc}` : ''} · ${whenText(m.when)}` })), load];
      if (!isAuto(m.slot) && m.slot !== 'net-auto') {
        const del = el('button', { type: 'button', textContent: 'Usuń' });
        del.addEventListener('click', async () => { await deleteSave(m.slot); void refreshSaves(); });
        kids.push(del);
      }
      return el('li', { className: isAuto(m.slot) ? 'auto' : '' }, ...kids);
    }));
    void showStorage(saves);
  }
  const netSlot = (slot: string) => slot.startsWith('net') || slot.startsWith('kor-');
  /** „dziś 14:05”, „wczoraj 21:40”, „12.12 18:03”. */
  function whenText(t: number) {
    const d = new Date(t), now = new Date(), hm = d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
    const day = (x: Date) => Math.floor((x.getTime() - x.getTimezoneOffset() * 60e3) / 864e5);
    const ago = day(now) - day(d);
    return ago === 0 ? `dziś ${hm}` : ago === 1 ? `wczoraj ${hm}` : `${d.toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit' })} ${hm}`;
  }
  const mb = (b: number) => b >= 1e9 ? `${(b / 1e9).toLocaleString('pl-PL', { maximumFractionDigits: 1 })} GB` : `${(b / 1e6).toLocaleString('pl-PL', { maximumFractionDigits: b < 1e7 ? 1 : 0 })} MB`;
  /** 0.66: zajęte miejsce i czy przeglądarka trzyma zapisy na stałe (navigator.storage). */
  async function showStorage(saves: SaveMeta[]) {
    const box = $('storeInfo'), info = await storageInfo();
    if (!info) { box.hidden = true; return; }
    box.hidden = false;
    const autos = saves.filter(m => isAuto(m.slot)).length;
    const head = `Zapisów: ${saves.length}${autos ? ` (w tym autozapisy: ${autos} z 3)` : ''} · zajęte miejsce: ${mb(info.idb ?? info.usage)}${info.idb !== undefined ? ` (cała gra z pamięcią podręczną: ${mb(info.usage)})` : ''}${info.quota ? ` z dostępnych ${mb(info.quota)}` : ''}.`;
    const tail = info.persisted
      ? 'Zapisy leżą w trwałym miejscu: przeglądarka nie usunie ich sama, nawet gdy zabraknie jej miejsca.'
      : 'Przeglądarka może usunąć zapisy, gdy zabraknie jej miejsca. Bezpieczniej: zainstaluj grę jako aplikację albo pobierz ważny zapis do pliku.';
    box.replaceChildren(el('span', { className: info.persisted ? 'ok' : 'warn', textContent: info.persisted ? '✓ ' : '! ' }), head + ' ' + tail);
  }
  /** Wczytanie zapisu; na wielkich mapach teren najpierw w wątkach (z paskiem). */
  async function openSave(d: SaveData) {
    if (d.params.size >= PREGEN_FROM) {
      setLoad('Wznoszę świat…', 0); loading.classList.add('on');
      const world = await pregenWorld(d.params, f => setLoad(`Wznoszę świat… ${Math.round(f * 100)}%`, f * 0.9));
      try { startFromSave(d, world); } finally { loading.classList.remove('on'); }
    } else startFromSave(d);
  }
  function startFromSave(d: SaveData, world?: World) {
    net.close();
    const g = loadGame(d, world);
    seedIn.value = d.params.seed;
    startSession(new LocalSession(g));
    // kamera na pierwszy własny budynek lub jednostkę
    const b = g.buildings.find(x => x.team === 0), u = g.units.find(x => x.team === 0);
    if (b) centerAt(b.x + 1, b.y + 1, g.world.height(b.x, b.y)); else if (u) centerAt(u.x, u.y, u.z);
    game.note(`Wczytano grę: ${fmtTime(g.time)}`, 'info');
  }
  async function loadSlot(slot: string) {
    try {
      const d = await readSave(slot);
      if (d) await openSave(d);
      else notice('Nie można wczytać zapisu', ['Tego zapisu nie ma już w przeglądarce (usunięty w innej karcie?).']);
    } catch (e) { notice('Nie można wczytać zapisu', [loadErrorText(e)]); }
  }
  /** Kontynuacja gry sieciowej z zapisu: najpierw sprawdzenie wersji (jasny komunikat zamiast błędu z poczekalni). */
  async function continueSlot(slot: string) {
    const d = await readSave(slot).catch(() => null);
    if (!d) return;
    try { checkSave(d); } catch (e) { notice('Nie można kontynuować', [loadErrorText(e)]); return; }
    continueOnline(d);
  }
  /** Krótki opis stanu gry do listy zapisów: epoka, ludność, wojsko. */
  function saveDesc(g: Game): string {
    const P = g.players[0];
    const army = g.units.filter(u => u.team === 0 && u.hp > 0 && !UNITS[u.type].gatherer && !UNITS[u.type].civil && !UNITS[u.type].animal).length;
    return `epoka ${EPOCHS[epochOf(P)]?.name ?? '?'} · ludność ${P.pop} · wojsko ${army}`;
  }
  let autosaving = false;
  async function autosave() {
    const lg = local();
    // tło menu przy starcie to nie twoja gra: nie nadpisuje autozapisu
    if (!lg || lg.over || lg.time < 10 || preview || autosaving) return;
    autosaving = true;
    try {
      // 0.66: trzy autozapisy na zmianę (nowe miejsce co ok. 10 minut gry albo dla innej gry), z opisem stanu
      const title = saveTitle(lg), { slot, since } = autoSlot(await listSaves().catch(() => []), title, lg.time);
      await writeSave(slot, title, lg.toSave(), saveDesc(lg), since);
      try { localStorage.setItem('korona-live', String(Date.now())); } catch { /* bez pamięci */ }
    } catch (e) { console.warn('Autozapis', e); } finally { autosaving = false; }
  }
  const clearLive = () => { try { localStorage.removeItem('korona-live'); } catch { /* bez pamięci */ } };
  /**
   * Po starcie: jeśli poprzednia gra z komputerem została przerwana (telefon zamknął aplikację albo kartę),
   * wracamy do niej od razu z autozapisu, bez szukania w menu.
   */
  function finishBoot() { setLoad('Gotowe', 1); loading.classList.remove('on'); setTimeout(() => loading.classList.remove('boot'), 400); if (!newsDone) { newsDone = true; void bootNews(); } }
  let newsDone = false;
  /** 0.66: przy pierwszym uruchomieniu nowej wersji okno z nowościami od ostatnio widzianej (nowemu graczowi nie). */
  async function bootNews() {
    let seen: string | null = null;
    try { seen = localStorage.getItem(NEWS_KEY); } catch { return; }
    const ret = returning || (await listSaves().catch(() => [])).length > 0;
    showNews(seen, ret);
    try { localStorage.setItem(NEWS_KEY, __VERSION__); } catch { /* prywatne okno */ }
  }
  function showNews(seen: string | null, ret: boolean) {
    const o = coNowego(__VERSION__, seen, ret);
    if (!o) return false;
    $('newsTitle').textContent = o.tytul;
    $('newsSub').textContent = o.pod;
    $('newsList').replaceChildren(...o.punkty.map(p => el('li', {}, el('i', { textContent: p.ikona, ariaHidden: 'true' }), el('div', {}, el('b', { textContent: p.tytul }), el('p', { textContent: p.opis })))));
    modal($('newsBox'), true);
    $('newsOk').focus();
    return true;
  }
  $('newsOk').addEventListener('click', () => modal($('newsBox'), false));
  $('newsHelp').addEventListener('click', () => { modal($('newsBox'), false); $('menuHelp').click(); });
  /** Komunikat w oknie (błąd wczytania z wersją itp.): widać go nad menu, w przeciwieństwie do linijki stanu. */
  function notice(title: string, lines: string[]) {
    $('noticeTitle').textContent = title;
    $('noticeBody').replaceChildren(...lines.map(l => el('p', { textContent: l })));
    modal($('noticeBox'), true);
    $('noticeOk').focus();
  }
  $('noticeOk').addEventListener('click', () => modal($('noticeBox'), false));
  async function tryResume(): Promise<boolean> {
    let at = 0;
    try { at = Number(localStorage.getItem('korona-live')) || 0; } catch { /* bez pamięci */ }
    if (!at || Date.now() - at > 6 * 3600e3) return false;
    const last = await newestAuto().catch(() => null);
    const d = last ? await readSave(last.slot).catch(() => null) : null;
    if (!d) return false;
    setLoad('Wracam do przerwanej gry…', 0.95);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    try { await openSave(d); } catch (e) { console.warn('Wznowienie', e); clearLive(); return false; }
    const ago = Math.max(0, Math.round((Date.now() - at) / 60000));
    game.note(`Wznowiono przerwaną grę (autozapis sprzed ${ago ? ago + ' min' : 'chwili'})`, 'info');
    return true;
  }
  $('saveBtn').addEventListener('click', async () => {
    if (game?.online) { net.send({ t: 'save' }); genStat.textContent = 'Zapisuję grę sieciową…'; return; }
    const lg = local();
    if (!lg) return;
    const saves = await listSaves().catch(() => []);
    // trzy miejsca na zapis ręczny: nadpisujemy najstarszy
    const slots = ['zapis-1', 'zapis-2', 'zapis-3'];
    const free = slots.find(sl => !saves.some(m => m.slot === sl)) ?? slots.map(sl => saves.find(m => m.slot === sl)!).sort((a, b) => a.when - b.when)[0].slot;
    await writeSave(free, saveTitle(lg), lg.toSave(), saveDesc(lg));
    genStat.textContent = 'Gra zapisana.';
    void refreshSaves();
  });
  $('exportBtn').addEventListener('click', () => {
    if (game?.online) { exportNext = true; net.send({ t: 'save' }); return; }
    const lg = local();
    if (!lg) return;
    downloadSave(lg.toSave());
  });
  $('importBtn').addEventListener('click', () => $<HTMLInputElement>('importFile').click());
  $('replayBtn').addEventListener('click', () => downloadReplay());
  $('eveningBtn').addEventListener('click', async () => {
    if (!game?.dev.wr) return;
    if (game instanceof NetSession) {
      if (game.opts.kses && !confirm(`Zakończyć wieczór ${game.dev.wr.evening}? Zapis trafi do wszystkich, gra stanie.`)) return;
      send({ t: 'evening' }); genStat.textContent = 'Kończę wieczór: raport w kronice, zapis u wszystkich, pauza.'; return;
    }
    const lg = local();
    if (!lg) return;
    const ev = game.dev.wr.evening;
    send({ t: 'evening' });
    await writeSave('wojna', `Wielka Wojna · wieczór ${ev} · ${lg.params.seed}`, lg.toSave());
    genStat.textContent = `Koniec wieczoru ${ev}: raport w kronice, gra zapisana (miejsce „wojna”).`;
    void refreshSaves();
    // 0.67: latopis wieczoru: od początku tego wieczoru (wpis kroniki) do teraz
    const st = game.chronicle.filter(e => e.k === 'session' && e.t < lg.time - 1).sort((a, b) => b.t - a.t)[0];
    void pamiatkaWieczoru({ no: ev, from: st?.t ?? 0, to: lg.time }, 'Wielka Wojna').then(() => flashTip(`Latopis wieczoru ${ev} trafił do Albumu (Kronika → Album)`));
  });
  $('endReplay').addEventListener('click', () => downloadReplay());
  $<HTMLInputElement>('importFile').addEventListener('change', async e => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    let replay = false;
    try {
      let d: SaveData | ReplayData;
      try { d = JSON.parse(await f.text()) as SaveData | ReplayData; } catch { throw new Error(`plik „${f.name}” nie jest zapisem ani powtórką gry`); }
      if ('kind' in d && d.kind === 'korona-powtorka') { replay = true; checkReplay(d); await openReplay(d); return; }
      const sd = d as SaveData;
      checkSave(sd);
      // zapis gry z kolegą albo Korony w sesjach: kontynuacja przez sieć
      if (sd.korona || (sd.opts.players ?? 1) >= 2) continueOnline(sd); else await openSave(sd);
    }
    catch (err) { notice(replay ? 'Nie można odtworzyć powtórki' : 'Nie można wczytać pliku', [loadErrorText(err)]); }
    finally { (e.target as HTMLInputElement).value = ''; }
  });
  // autozapis co minutę i zawsze, gdy karta znika z ekranu (telefon potrafi ją potem zamknąć)
  setInterval(() => void autosave(), 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void autosave(); });
  addEventListener('pagehide', () => void autosave());
  addEventListener('beforeunload', e => {
    const lg = local();
    if (lg && !lg.over && lg.time > 30) { void autosave(); e.preventDefault(); e.returnValue = ''; }
    else if (game?.online && !game.outcome) { e.preventDefault(); e.returnValue = ''; }
  });
  // telefon zabiera grafice pamięć, gdy przeglądarka idzie w tło: odtwarzamy teren bez przeładowania
  let lostTimer = 0;
  ground.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    void autosave();
    setLoad('Przywracam obraz…');
    loading.classList.add('on');
    clearTimeout(lostTimer);
    lostTimer = window.setTimeout(() => { setLoad('Karta graficzna zgubiła obraz. Odśwież stronę i wybierz „Kontynuuj”.'); }, 8000);
  });
  ground.addEventListener('webglcontextrestored', () => {
    clearTimeout(lostTimer);
    try { terrain.restore(); loading.classList.remove('on'); }
    catch (err) { setLoad('Karta graficzna zgubiła obraz. Odśwież stronę i wybierz „Kontynuuj”.'); console.warn(err); }
  });

  // ekran nie gaśnie w trakcie gry (ważne zwłaszcza u gospodarza gry przez przeglądarkę)
  let wake: { release(): Promise<void> } | null = null;
  const keepAwake = async () => {
    const wl = (navigator as unknown as { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
    if (!wl || wake || document.visibilityState !== 'visible' || !game || game.outcome) return;
    try { wake = await wl.request('screen'); (wake as unknown as EventTarget).addEventListener?.('release', () => { wake = null; }); } catch { /* bateria oszczędna albo brak zgody */ }
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void keepAwake(); });
  addEventListener('pointerdown', () => void keepAwake(), { passive: true });

  // ---------- aplikacja instalowana (PWA) i przycisk „Wstecz” ----------
  // manifest i service worker tylko tam, gdzie leżą obok strony (GitHub Pages, własny serwer), nie w podglądzie claude.ai
  if (location.protocol === 'https:' || location.hostname === 'localhost') {
    if (!/claude(usercontent)?\.(ai|com)$/.test(location.hostname)) {
      for (const [rel, href] of [['manifest', 'manifest.webmanifest'], ['apple-touch-icon', 'apple-touch-icon.png']]) {
        document.head.append(el('link', { rel, href }));
      }
      if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn('Service worker:', e));
    }
  }
  let installPrompt: (Event & { prompt(): Promise<void> }) | null = null;
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    installPrompt = e as Event & { prompt(): Promise<void> };
    $('installBtn').classList.remove('hidden');
  });
  $('installBtn').addEventListener('click', async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    installPrompt = null;
    $('installBtn').classList.add('hidden');
  });
  // „Wstecz” (przycisk albo gest Androida) nie zamyka gry: otwiera menu albo zamyka otwarte okno
  let lastBack = 0;
  const backHint = el('div', { className: 'backhint', textContent: 'Wstecz jeszcze raz otworzy menu' });
  document.body.append(backHint);
  history.pushState({ korona: 1 }, '');
  addEventListener('popstate', () => {
    history.pushState({ korona: 1 }, '');
    if (albumUI.zoom.open) { albumUI.zoom.close(); return; }
    const open = [$('latBox'), $('albumBox'), helpBox, diploBox, endBox].find(isOpen);
    if (open) { modal(open, false); return; }
    if (isOpen(chatBox)) { closeChat(); return; }
    if (isOpen(menu)) { if (game) modal(menu, false); return; }
    if (isOpen(lobbyBox)) return;
    // gest „wstecz” z krawędzi ekranu łatwo wywołać przy przesuwaniu mapy: menu dopiero za drugim razem
    const now = performance.now();
    if (game && !game.outcome && now - lastBack > 2500) {
      lastBack = now;
      backHint.classList.add('on');
      setTimeout(() => backHint.classList.remove('on'), 2200);
      return;
    }
    lastBack = 0; backHint.classList.remove('on');
    void autosave();
    renderMenu(); modal(menu, true);
  });

  // uchwyt do testów automatycznych i konsoli
  (window as unknown as { rts: object }).rts = {
    get game() { return game; }, get local() { return game instanceof LocalSession ? game.game : null; }, renderer, sel, audio, minimap,
    send: (c: Command) => send(c), newGame: (m?: Mode) => { if (m) localMode = m; newGame(); }, centerAt: (x: number, y: number) => centerAt(x, y, game.world.height(Math.floor(x), Math.floor(y))),
    select: (ids: number[]) => { sel.units = new Set(ids); sel.building = null; selectionChanged(); },
    selectBuilding: (id: number) => { sel.units.clear(); sel.building = id; selectionChanged(); },
    setMode: (m: UiMode) => { mode = m; cmdSig = ''; }, hover: (t: [number, number]) => { hover = t; },
    autosave, loadSlot, notice, chwile, openAlbum: () => albumUI.openAlbum(), pamiatka: (w: boolean) => pamiatkaKonca(w), showNews: (seen: string | null, ret = true) => showNews(seen, ret), refreshSaves,
    /** Punkt na ekranie (px CSS) dla kafelka: do testów dotykiem. */
    /** Tylko z ?test w adresie: wiadomość czatu pokazana u mnie (do zrzutów ekranu), nic nie idzie do innych graczy. */
    ...(new URLSearchParams(location.search).has('test') ? { chatTest: (from: string, text: string, team = 1, allies = false) => onChat({ from, text, team, allies }), netDrop: () => net.close() } : {}),
    screenOf: (x: number, y: number) => renderer.worldToScreen(...toScreen(x, y, game.world.height(Math.floor(x), Math.floor(y)))),
  };
  $('ver').textContent = `· wersja ${__VERSION__}`;
  performance.mark('k:ui');
  renderMenu();
  performance.mark('k:menu');
  requestAnimationFrame(frame);
  // start: najpierw grafika (w tle, z paskiem), potem mały świat za menu; dopiero wtedy znika ekran wczytywania
  // jeśli poprzednia gra została przerwana (telefon zamknął aplikację), wracamy prosto do niej
  void initPoczet();
  void packReady.then(async () => { if (await tryResume()) finishBoot(); else newGame(true, true); });
  void HH;
}
