// Protokół sieciowy: wiadomości klient ↔ serwer i zwięzłe migawki stanu gry.
// Klient wysyła tylko komendy; serwer liczy grę i co 1/15 s odsyła migawkę. Migawka jest binarna i różnicowa:
// jednostka trafia do niej tylko wtedy, gdy coś się w niej zmieniło, a wrogowie tylko wtedy, gdy ich widać
// (mgła wojny liczona na serwerze, więc klient nie może jej „podejrzeć”).
import { Barrow, Building, Command, Corpse, Effect, FORMS, Game, GameMessage, Loot, Mode, Pace, Projectile, Unit } from '../sim/game';
import { Difficulty } from '../sim/skirmish';
import { NationInfo, QuestInfo, nationsView } from '../sim/nations';
import { DirectorView, directorView } from '../sim/director';
import { DevView, devView, epochOf } from '../sim/dev';
import { EconView, econView } from '../sim/steward';
import { MapParams } from '../sim/mapgen';
import { ChronEntry } from '../sim/chronicle';
import { RUNE_LIST, SPELL_LIST, SpellId, ARTIFACT_KEYS, ArtifactId, BUILDINGS, BUILDING_LIST, FACTION_LIST, FactionId, ITEM_LIST, ItemId, RES_LIST, TECH_LIST, TRADE_RES, TechId, TROPHY_LIST, TrophyId, UNITS, UNIT_TYPE_LIST } from '../sim/rules';

export { BUILDING_LIST, UNIT_TYPE_LIST };

export interface MatchOptions { /** Korona: trwały świat na serwerze (bez pauzy i zapisów u graczy). */ korona?: boolean; regicide: boolean; fog: boolean; waves: number; beasts: boolean; bots: number; difficulty: Difficulty; nations: boolean; events: boolean; pace: Pace; missions?: boolean; nawia?: boolean; war?: boolean; seasons?: boolean;
  /** 0.64: Korona w sesjach (świat u gospodarza na wiele wieczorów): liczba rodów (4, 6 albo 8). */
  kses?: { houses: number }; }
export const DEFAULT_OPTIONS: MatchOptions = { regicide: true, fog: true, waves: 12, beasts: true, bots: 1, difficulty: 'sredni', nations: true, events: true, pace: 'spokojne', missions: true, nawia: true, seasons: true };

export type ClientMsg =
  | { t: 'create'; name: string; params: MapParams; mode: Mode; opts: MatchOptions; faction: FactionId; /** 0.64: wersja gry (ostrzeżenie w poczekalni przy różnicy). */ ver?: string }
  /** have (0.64): najnowszy zapis Korony w sesjach u gracza (ostrzeżenie, gdy jest nowszy niż wczytany). */
  | { t: 'join'; name: string; code: string; faction: FactionId; ver?: string; have?: { seed: string; time: number; evening?: number } }
  /**
   * 0.64, Korona w sesjach: wybór wolnego rodu w poczekalni (−1: bez wyboru). 0.65: join — „Dołącz do rodu” (wspólne rządy);
   * także w trakcie wieczoru od widza (spóźniony gracz obejmuje ród komputera albo dołącza do rodu znajomego).
   */
  | { t: 'kpick'; house: number; join?: boolean }
  | { t: 'setup'; params?: MapParams; mode?: Mode; opts?: MatchOptions }
  | { t: 'faction'; faction: FactionId }
  | { t: 'start' }
  | { t: 'leave' }
  | { t: 'chat'; text: string; allies: boolean }
  | { t: 'cmd'; c: Command }
  /** Zapis gry: prośba o zapis, kawałek wczytywanego zapisu (gospodarz w poczekalni), pauza. */
  | { t: 'save' }
  | { t: 'loadpart'; i: number; n: number; part: string }
  | { t: 'unload' }
  | { t: 'pause'; on: boolean }
  /** Sygnał życia co 2 s (serwer odpowiada „pong” z tym samym znacznikiem: opóźnienie łącza). */
  | { t: 'ping'; ts: number }
  /** Widz: czyimi oczami patrzy (drużyna). Powtórka: prośba o plik powtórki trwającej gry. */
  | { t: 'watch'; team: number }
  | { t: 'replay' }
  /** Korona: wejście do trwałego świata (konto: imię + klucz z tej przeglądarki; ród tylko przy pierwszym wejściu w sezonie). */
  | { t: 'kenter'; name: string; key?: string; house?: number; invite?: string }
  /** Korona, starszy rodu: wyrzucenie członka albo nowy kod zaproszenia. */
  | { t: 'khouse'; kick?: string; newInvite?: boolean };

/** Ród w Koronie (stan dla menu i rankingu). */
export interface KoronaHouse {
  team: number; name: string; faction: FactionId; color: number;
  members: number; online: number; lands: number; alive: boolean;
  /** Kto rządzi teraz: gracze w grze, namiestnik (wszyscy poza grą), komputer (ród bez graczy). */
  lord: 'gracze' | 'namiestnik' | 'komputer';
  /** Tarcza nieobecnych: budowle dostają tylko część obrażeń. */
  ward: boolean;
  /** Pokonany ród odrodzi się za tyle sekund (−1: nie czeka). */
  revive: number;
  /** Ród bez graczy (prowadzi go komputer): może go objąć każdy; do rodu z graczami wchodzi się z kodem zaproszenia. */
  open: boolean;
  /** Rozejm nowego władcy: tyle sekund (−1: brak). */
  shield: number;
  /** Ktoś uderzył w budowle rodu w ostatnich 5 minutach. */
  siege: boolean;
  /** Starszy rodu w grze (prowadzi skarbiec i dyplomację); pusty: nikt. */
  elder: string;
  /** 0.65, Korona w sesjach: władcy rodu (wspólne rządy) i kto z nich jest w grze; chwała rodu (suma członków). */
  who?: { name: string; on: boolean }[];
  glory?: number;
}
/** Stan Korony: sezon, rody, ranking (HTTP /api/korona i wiadomość kinfo w grze). */
export interface KoronaInfo {
  on: boolean;
  state: 'trwa' | 'przerwa';
  season: number; started: number; ends: number; now: number;
  /** Przerwa między sezonami: początek następnego (ms). */
  next: number;
  size: number; time: number;
  houses: KoronaHouse[];
  total: number; need: number; holder: number; holdLeft: number; hold: number;
  maxMembers: number;
  /** Część ziem do korony (jeden ród). */
  share: number;
  /** Najlepsi w sezonie i w ogóle. */
  seasonTop: { name: string; glory: number; house: number; on: boolean }[];
  top: { name: string; glory: number; crowns: number }[];
  last: { season: number; winner: string; why: string; ended: number } | null;
  /** Wieści z ostatniej doby (z kroniki świata): godzina (ms) i zdanie. */
  news: { at: number; text: string }[];
  /** Komunikat serwera (np. świat wstrzymany po niezgodnej aktualizacji). */
  note?: string;
  /** 0.64: Korona w sesjach. */
  ses?: KoronaSesInfo;
}
/** 0.64: Korona w sesjach — wieczór, czas sezonu i kronika wieczorów (zamiast dni i dat serwera). */
export interface KoronaSesInfo {
  evening: number; played: number; length: number; host: string;
  evenings: { no: number; at: number; who: string[]; lead: string; leadLands: number; /** 0.65: rody, które w tym wieczorze zjednoczyły ludy. */ uni?: string[] }[];
  /** Ród, który kończy wieczory (gospodarz); podsumowanie zakończonego sezonu. */
  over?: { winner: string; why: string };
  /** 0.65: rody, które w tym sezonie zjednoczyły ludy (kolejno). */
  unified?: number[];
}
/** 0.64: Korona w sesjach w poczekalni: rody, ich władcy i obecność, wolne rody do objęcia. */
export interface KoronaLobby {
  evening: number; played: number; length: number; houses: number;
  rows: {
    team: number; name: string; faction: FactionId; lord: string; present: boolean; cpu: boolean; lands: number; glory: number; free: boolean; alive: boolean; pick?: string;
    /** 0.65: współwładcy (poza pierwszym władcą) i chętni z „Dołącz do rodu”; czy są w pokoju. */
    co?: { name: string; present: boolean; /** wybór w poczekalni („Dołącz do rodu”), jeszcze nie członek */ pick?: boolean }[];
  }[];
  /** 0.65: najwięcej członków jednego rodu. */
  max?: number;
  /** Ktoś w pokoju ma nowszy zapis tego sezonu. */
  newer?: { name: string; evening: number; time: number };
  /** Sezon rozstrzygnięty (wczytany zapis po końcu). */
  over?: string;
}
/** Korona: stan własnego rodu (tylko dla jego członków): kod zaproszenia u starszego, członkowie. */
export interface KoronaMe { house: number; elder: boolean; invite?: string; members: { name: string; on: boolean; glory: number; elder: boolean }[]; }

export interface LobbyPlayer { name: string; connected: boolean; faction: FactionId; /** 0.64 */ ver?: string; }
/** Wczytany zapis w poczekalni: czas gry i miejsca (imiona graczy z zapisu). */
export interface LoadInfo { time: number; names: string[]; mode: Mode; size: number; /** 0.64: Korona w sesjach. */ kor?: { evening: number; played: number; members: string[] }; }
/** Dzieli długi tekst na kawałki do wysłania (ramki WebRTC mają ograniczony rozmiar). */
export const CHUNK = 16000; // znaki; po UTF-8 i opakowaniu JSON wiadomość mieści się w limicie 64 KB serwera
export function chunks(text: string): string[] { const out: string[] = []; for (let i = 0; i < text.length; i += CHUNK) out.push(text.slice(i, i + CHUNK)); return out.length ? out : ['']; }

export interface StartMsg {
  t: 'start';
  params: MapParams;
  mode: Mode;
  opts: MatchOptions;
  team: number;
  /** Widz: ogląda grę (bez rozkazów), bez mgły wojny. */
  watch?: boolean;
  names: string[];
  factions: FactionId[];
  /** Numer sojuszu każdej drużyny. */
  allies: number[];
  ai: boolean[];
  /** Barwa każdej drużyny (indeks w TEAM_COLORS). */
  colors?: number[];
  spawns: [number, number][];
  /** Zmiany obiektów mapy od początku gry: [x, y, obiekt]. */
  objs: [number, number, number][];
}

export interface ChatMsg { t: 'chat'; from: string; team: number; text: string; allies: boolean; }

export type ServerMsg =
  | { t: 'lobby'; code: string; you: number; host: number; players: LobbyPlayer[]; params: MapParams; mode: Mode; opts: MatchOptions; load?: LoadInfo; /** 0.64 */ kor?: KoronaLobby }
  | { t: 'error'; text: string }
  | StartMsg
  | ChatMsg
  /** Kawałek zapisu gry sieciowej (zapis bywa większy niż jedna ramka WebRTC). */
  | { t: 'savepart'; id: number; i: number; n: number; part: string; auto: boolean }
  /** Kawałek pliku powtórki (na prośbę gracza albo widza). */
  | { t: 'replaypart'; i: number; n: number; part: string }
  | { t: 'paused'; on: boolean; by: string }
  | { t: 'pong'; ts: number }
  /** Obecność graczy w trwającej grze: połączony i ile sekund temu był ostatni sygnał. */
  | { t: 'presence'; players: { name: string; on: boolean; ago: number }[] }
  /** Korona: wejście przyjęte (nowe konto dostaje klucz do zapamiętania w przeglądarce) i stan świata. */
  | { t: 'kwelcome'; name: string; key?: string; house: number; glory: number; text: string; /** List od namiestnika: co się działo pod nieobecność. */ report?: string[]; /** 0.64: Korona w sesjach (bez konta serwera). */ ses?: true; /** 0.65: tytuł listu (domyślnie „List od namiestnika”; nowy władca: „Witaj w rodzie”). */ title?: string }
  | { t: 'kinfo'; info: KoronaInfo }
  | { t: 'kme'; me: KoronaMe };

/** Część migawki zapisana jako JSON (budynki, pociski i reszta drobiazgów). */
export interface SnapshotInfo {
  time: number;
  /** Budynki: [id, rodzaj, drużyna, x, y, zdrowie, maks., postęp ×1000, gotowy, kolejka, czas ×100, zbiórka x, zbiórka y, wstrzymany]. */
  b: (number | number[])[][];
  /** Pociski: po 9 liczb. */
  p: number[];
  /** Nowi polegli: po 6 liczb. */
  d: number[];
  /** Zmienione obiekty mapy: po 3 liczby (x, y, obiekt). */
  o: number[];
  res: number[];
  /** 0.62: rzadkie surowce [księgi, sól] i liczba ukończonych Bibliotek (odbudowa za pół ceny). */
  rk?: number[];
  /** 0.63: trofea gracza (maska bitowa w kolejności TROPHY_LIST). */
  tr?: number;
  lb?: number;
  pop: [number, number];
  m: [string, GameMessage['kind'], number, number, number][];
  def: number[];
  /** Zwycięskie drużyny (null: gra trwa). */
  win: number[] | null;
  /** Dyplomacja: dla każdej drużyny maska drużyn, z którymi chce sojuszu. */
  al: number[];
  /** Epoka każdej drużyny (wygląd zamków i domów). */
  er?: number[];
  /** Moje technologie i artefakty (indeksy). */
  tech: number[];
  rel: number[];
  /** Artefakty na mapie w odkrytym terenie: [id, rodzaj, x, y]. */
  rl: number[][];
  wave: number;
  wv: [number, number] | null;
  /** Ceny na targu (złoto za 100: żywność, drewno, kamień, żelazo). */
  mk: number[];
  /** Przedmioty na ziemi w odkrytym terenie: [id, rodzaj, x, y]. */
  lt: number[][];
  /** Nowe efekty czarów: [rodzaj, x ×100, y ×100, promień ×10, czas ×100]. */
  fx: number[][];
  /** Reżyser: moje karty decyzji, wydarzenia na mapie, moje skutki czasowe (tylko po zmianie). */
  dr?: DirectorView;
  /** Rozwój: epoka, ścieżki, zjednoczenie. */
  dv?: DevView;
  /** Gospodarka: chłopi według zajęć i zarządca (tylko po zmianie). */
  ec?: EconView;
  /** Ludy niezależne i moje zadania (wysyłane tylko po zmianie). */
  na?: { nations: NationInfo[]; quests: QuestInfo[] };
  /** Kronika: [1 = od nowa, nowe wpisy widoczne dla mnie]. */
  kr?: [number, ChronEntry[]];
  /** Mój bohater: [id, mana, maks. many, doświadczenie, przedmioty, odnowienie czarów ×10]. */
  hr: [number, number, number, number, number[], number[], number?, number?, number?, number?] | null;
  /** 0.61: kurhany (wysyłane tylko po zmianie liczby). */
  kh?: Barrow[];
}

/** Szczegóły własnego bohatera (reszta jest w zwykłych danych jednostki). */
export interface HeroInfo { id: number; mana: number; maxMana: number; xp: number; items: ItemId[]; scd: number[]; /** Czwarty czar wybrany na 5. poziomie. */ learn?: SpellId; /** 0.61: zabici, bestie, czas powołania (s gry). */ kl?: number; bk?: number; bt?: number; }

/** Odczytana migawka: jednostki zmienione od poprzedniej i te, które zniknęły (zginęły albo skryły się we mgle). */
export interface Snapshot { info: SnapshotInfo; units: number[]; gone: number[]; }

const r100 = (v: number) => Math.round(v * 100);
/**
 * Bajtów na jednostkę: id 4, typ 1, drużyna 1, x 2, y 2, z 1, kierunek i flagi 1, zdrowie 2, ładunek 1,
 * stopień 1 (bity 0–1 stopień, 2 dorosłe zwierzę, 3–6 poziom bohatera), zdrowie maks. 2, efekty 1 (szał, spowolnienie, pęd, przywołany),
 * efekty 2: 1 (bit 0 kamień/ogłuszenie, 1 tarcza, 2–3 runa).
 */
const UNIT_BYTES = 22;
const UNIT_FIELDS = 14;

/** Co serwer pamięta o kliencie: ostatnio wysłany stan każdej jednostki (do migawek różnicowych). */
export class ClientView {
  sent = new Map<number, [number, number, number, number, number]>();
  na = '';
  kh = -1;
  dr = '';
  dv = '';
  ec = '';
  /** Kronika: numer ostatniego wysłanego wpisu (-1: wyślij całą), czy już po końcu gry (wtedy widać wszystko). */
  kr = -1;
  krOver = false;
  reset() { this.sent.clear(); this.kh = -1; this.na = ''; this.dr = ''; this.dv = ''; this.ec = ''; this.kr = -1; this.krOver = false; }
}

function packUnit(u: Unit): [number, number, number, number, number] {
  const flags = (u.dir & 7) | (u.moving ? 8 : 0) | (u.working ? 16 : 0) | ((u.carry ? RES_LIST.indexOf(u.carry) + 1 : 0) << 5);
  const a = (Math.round(u.x * 16) & 0xffff) | ((Math.round(u.y * 16) & 0xffff) << 16);
  const b = (Math.min(255, Math.round(u.z * 25)) & 0xff) | (flags << 8) | ((Math.max(0, Math.ceil(u.hp)) & 0xffff) << 16);
  const mature = UNITS[u.type].animal && u.age >= UNITS[u.type].animal!.grow ? 4 : 0;
  const c = UNIT_TYPE_LIST.indexOf(u.type) | (u.team << 8) | (Math.min(255, u.cargo ? u.cargo.length : u.carryN) << 16) | ((u.rank | mature | (Math.min(15, u.lvl) << 3)) << 24);
  const d = Math.min(0xffff, Math.round(u.maxHp));
  const e = (u.bAtk > 0 ? 1 : 0) | (u.bSlow > 0 ? 2 : 0) | (u.bHaste > 0 ? 4 : 0) | (u.life > 0 ? 8 : 0) | ((u.stance ?? 0) & 3) << 4 | (u.air ? 64 : 0)
    | ((u.bStun ?? 0) > 0 ? 256 : 0) | ((u.bArm ?? 0) > 0 ? 512 : 0) | ((u.rune ? RUNE_LIST.indexOf(u.rune) + 1 : 0) << 10)
    | ((u.form ? FORMS.indexOf(u.form) + 1 : 0) << 13) | (u.fok ? 1 << 16 : 0)
    | ((u.mor === undefined ? 127 : Math.round(u.mor)) << 17) | (u.flee ? 1 << 24 : 0) | (u.insp ? 1 << 25 : 0);
  return [a | 0, b | 0, c | 0, d, e];
}

/** Migawka dla jednej drużyny jako bajty: [u32 długość JSON][JSON][u16 n][n jednostek][u16 m][m identyfikatorów]. */
export function encodeSnapshot(g: Game, team: number, since: number, objKeys: number[], view: ClientView, spectate = false): Uint8Array {
  const vis = g.over || !g.fog || spectate ? null : g.visionFor(team);
  const seeUnit = (u: Unit) => !vis || g.friends(team, u.team) || vis.visible(u.x, u.y);
  const seeBld = (b: Building) => !vis || g.friends(team, b.team) || vis.seenBuildings.has(b.id) || vis.visibleRect(b.x, b.y, b.size);

  const changed: [number, number, number, number, number, number][] = [];
  const present = new Set<number>();
  for (const u of g.units) {
    if (!seeUnit(u)) continue;
    present.add(u.id);
    const p = packUnit(u), old = view.sent.get(u.id);
    if (old && old[0] === p[0] && old[1] === p[1] && old[2] === p[2] && old[3] === p[3] && old[4] === p[4]) continue;
    view.sent.set(u.id, p);
    changed.push([u.id, p[0], p[1], p[2], p[3], p[4]]);
  }
  const gone: number[] = [];
  for (const id of view.sent.keys()) if (!present.has(id)) { gone.push(id); view.sent.delete(id); }

  const b = g.buildings.filter(seeBld).map(x => [
    x.id, BUILDING_LIST.indexOf(x.kind), x.team, x.x, x.y, Math.ceil(x.hp), x.maxHp, Math.round(x.progress * 1000), x.done ? 1 : 0,
    x.team === team ? x.queue.map(q => UNIT_TYPE_LIST.indexOf(q)) : [], r100(x.qt), x.rally && x.team === team ? x.rally[0] : -1, x.rally && x.team === team ? x.rally[1] : -1, x.stalled ? 1 : 0,
    x.team === team && x.research ? TECH_LIST.indexOf(x.research) : -1, r100(x.rt),
    x.cap ? Math.round(x.cap * 100) : 0, x.capTeam ?? -1, x.fac ? FACTION_LIST.indexOf(x.fac) : -1, x.crew?.length ?? 0, x.fire ? Math.max(1, Math.round(x.fire * 100)) : 0, x.lv ?? 0,
  ]);
  const p: number[] = [];
  for (const q of g.projectiles) {
    if (vis && !vis.visible(q.sx, q.sy) && !vis.visible(q.tx, q.ty)) continue;
    p.push(r100(q.sx), r100(q.sy), r100(q.sz), r100(q.tx), r100(q.ty), r100(q.tz), Math.round(q.t * 1000), Math.round(q.dur * 1000), q.kind);
  }
  const d: number[] = [];
  for (const c of g.corpses) if (c.t > since && (!vis || vis.visible(c.x, c.y))) d.push(r100(c.x), r100(c.y), r100(c.z), UNIT_TYPE_LIST.indexOf(c.type), c.team, c.dir);
  const o: number[] = [];
  for (const k of objKeys) o.push(k % g.world.size, Math.floor(k / g.world.size), g.world.changed.get(k) ?? 0);
  const P = g.players[team];
  const info: SnapshotInfo = {
    time: g.time, b, p, d, o,
    res: RES_LIST.map(r => Math.floor(P.res[r])), pop: [P.pop, P.popCap],
    rk: [Math.floor(P.rare.ksiegi), Math.floor(P.rare.sol)], lb: P.libs ?? 0, tr: encodeTrophies(P.trophies),
    m: g.messages.filter(x => x.t > since && (x.team === team || x.team === -1)).map(x => [x.text, x.kind, x.x ?? -1, x.y ?? -1, x.n ?? -1]),
    def: g.defeated.map(x => (x ? 1 : 0)), win: g.endless ? null : g.winners, wave: g.nextWaveIn ?? -1, wv: g.waveInfo,
    al: g.players.map((_, a) => g.players.reduce((m, __, b) => (g.wantsAlly(a, b) ? m | (1 << b) : m), 0)),
    er: g.players.map(p => epochOf(p)),
    tech: P.techs.map(t => TECH_LIST.indexOf(t)), rel: P.relics.map(r => ARTIFACT_KEYS.indexOf(r)),
    rl: g.relics.filter(r => !vis || vis.isExplored(r.x, r.y)).map(r => [r.id, ARTIFACT_KEYS.indexOf(r.kind), r.x, r.y]),
    mk: TRADE_RES.map(r => Math.round(g.market[r])),
    lt: g.loot.filter(l => !vis || vis.isExplored(l.x, l.y)).map(l => [l.id, ITEM_LIST.indexOf(l.kind), l.x, l.y]),
    fx: g.effects.filter(e => e.t > since && (!vis || vis.visible(e.x, e.y))).map(e => [e.k, r100(e.x), r100(e.y), Math.round(e.r * 10), r100(e.t)]),
    hr: null,
  };
  {
    const d = devView(g, team), key = JSON.stringify(d);
    if (key !== view.dv) { view.dv = key; info.dv = d; }
  }
  {
    const e = econView(g, team), key = JSON.stringify(e);
    if (key !== view.ec) { view.ec = key; info.ec = e; }
  }
  {
    // kronika: tylko nowe wpisy; po końcu gry raz jeszcze cała (odsłania bitwy innych)
    const C = g.chronicle.entries, last = C.length ? C[C.length - 1].id : 0;
    const all = g.over || spectate;
    if (all && !view.krOver) { view.krOver = true; view.kr = -1; }
    if (view.kr < 0) { info.kr = [1, g.chronicle.view(team, all)]; view.kr = last; }
    else if (last > view.kr) { const from = view.kr; info.kr = [0, C.filter(x => x.id > from && (all || !x.vis || x.vis.includes(team)))]; view.kr = last; }
  }
  if (g.director) {
    const dv = directorView(g, team), key = JSON.stringify(dv);
    if (key !== view.dr) { view.dr = key; info.dr = dv; }
  }
  if (g.nations) {
    const nv = nationsView(g, team), key = JSON.stringify(nv);
    if (key !== view.na) { view.na = key; info.na = nv; }
  }
  const h = g.heroOf(team);
  if (h) info.hr = [h.id, Math.floor(h.mana), g.maxManaOf(h), h.xp, h.items.map(i => ITEM_LIST.indexOf(i)), h.scd.map(x => Math.ceil(x * 10)), h.learn ? SPELL_LIST.indexOf(h.learn) : -1, h.kl ?? 0, h.bk ?? 0, Math.floor(h.bt ?? 0)];
  if (g.barrows.length !== view.kh) { view.kh = g.barrows.length; info.kh = g.barrows; }
  const json = new TextEncoder().encode(JSON.stringify(info));
  const buf = new ArrayBuffer(4 + json.length + 2 + changed.length * UNIT_BYTES + 2 + gone.length * 4);
  const dv = new DataView(buf), bytes = new Uint8Array(buf);
  dv.setUint32(0, json.length, true);
  bytes.set(json, 4);
  let o2 = 4 + json.length;
  dv.setUint16(o2, changed.length, true); o2 += 2;
  for (const [id, a, bb, c, d4, e] of changed) {
    dv.setUint32(o2, id, true);
    dv.setUint8(o2 + 4, c & 0xff); dv.setUint8(o2 + 5, (c >> 8) & 0xff);
    dv.setUint16(o2 + 6, a & 0xffff, true); dv.setUint16(o2 + 8, (a >>> 16) & 0xffff, true);
    dv.setUint8(o2 + 10, bb & 0xff); dv.setUint8(o2 + 11, (bb >> 8) & 0xff);
    dv.setUint16(o2 + 12, (bb >>> 16) & 0xffff, true);
    dv.setUint8(o2 + 14, (c >> 16) & 0xff);
    dv.setUint8(o2 + 15, (c >>> 24) & 0xff);
    dv.setUint16(o2 + 16, d4 & 0xffff, true);
    dv.setUint32(o2 + 18, e >>> 0, true);
    o2 += UNIT_BYTES;
  }
  dv.setUint16(o2, gone.length, true); o2 += 2;
  for (const id of gone) { dv.setUint32(o2, id, true); o2 += 4; }
  return bytes;
}

/** Odczyt migawki. Jednostki jako płaska tablica po UNIT_FIELDS liczb (patrz decodeUnit). */
export function decodeSnapshot(raw: ArrayBuffer | ArrayBufferView): Snapshot {
  // przez WebSocket i WebRTC przychodzi ArrayBuffer, w pętli gospodarza P2P sam Uint8Array
  const data: ArrayBuffer = raw instanceof ArrayBuffer ? raw
    : (raw.byteOffset === 0 && raw.byteLength === raw.buffer.byteLength && raw.buffer instanceof ArrayBuffer ? raw.buffer
      : new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength).slice().buffer);
  const dv = new DataView(data);
  const jl = dv.getUint32(0, true);
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, jl))) as SnapshotInfo;
  let o = 4 + jl;
  const n = dv.getUint16(o, true); o += 2;
  const units: number[] = [];
  for (let i = 0; i < n; i++, o += UNIT_BYTES) {
    const flags = dv.getUint8(o + 11);
    units.push(
      dv.getUint32(o, true), dv.getUint8(o + 4), dv.getUint8(o + 5),
      dv.getUint16(o + 6, true) / 16, dv.getUint16(o + 8, true) / 16, dv.getUint8(o + 10) / 25,
      flags & 7, dv.getUint16(o + 12, true), (flags >> 3) & 3, (flags >> 5) - 1, dv.getUint8(o + 14),
      dv.getUint8(o + 15), dv.getUint16(o + 16, true), dv.getUint32(o + 18, true),
    );
  }
  const m = dv.getUint16(o, true); o += 2;
  const gone: number[] = [];
  for (let i = 0; i < m; i++, o += 4) gone.push(dv.getUint32(o, true));
  return { info, units, gone };
}

export const SNAP_UNIT_FIELDS = UNIT_FIELDS;
export const decodeTechs = (a: number[]): TechId[] => a.map(i => TECH_LIST[i]);
export const decodeRelicKinds = (a: number[]): ArtifactId[] => a.map(i => ARTIFACT_KEYS[i]);
export const decodeLoot = (a: number[][]): Loot[] => a.map(([id, k, x, y]) => ({ id, kind: ITEM_LIST[k], x, y }));
export const decodeEffects = (a: number[][]): Effect[] => a.map(([k, x, y, r, t]) => ({ k, x: x / 100, y: y / 100, r: r / 10, t: t / 100 }));
export function decodeHero(h: SnapshotInfo['hr']): HeroInfo | null {
  if (!h) return null;
  return { id: h[0], mana: h[1], maxMana: h[2], xp: h[3], items: h[4].map(i => ITEM_LIST[i]), scd: h[5].map(x => x / 10), learn: (h[6] ?? -1) >= 0 ? SPELL_LIST[h[6]!] : undefined, kl: h[7] ?? 0, bk: h[8] ?? 0, bt: h[9] ?? 0 };
}

/** Odtworzenie jednostki z migawki po stronie klienta (pozycję ustawia wołający, bo ją wygładza). */
export function decodeUnit(a: number[], i: number, into?: Unit): Unit {
  const u: Unit = into ?? {
    id: a[i], type: 'peasant', team: 0, x: 0, y: 0, z: 0, path: [], pathIndex: 0, pathWait: false, dir: 2, walk: 0,
    moving: false, working: false, hp: 1, cd: 0, order: { k: 'idle' }, carry: null, carryN: 0, timer: 0, think: 0, goal: -1,
    stuck: 0, blocked: 0, lastX: 0, lastY: 0, maxHp: 1, xp: 0, rank: 0, age: 0, stock: 0, trickle: 0, home: -1, hx: 0, hy: 0,
    lvl: 0, mana: 0, items: [], scd: [0, 0, 0], bAtk: 0, bSlow: 0, bHaste: 0, life: 0, charge: false,
  };
  u.type = UNIT_TYPE_LIST[a[i + 1]]; u.team = a[i + 2];
  u.dir = a[i + 6]; u.hp = a[i + 7];
  u.moving = (a[i + 8] & 1) !== 0; u.working = (a[i + 8] & 2) !== 0;
  u.carry = a[i + 9] >= 0 ? RES_LIST[a[i + 9]] : null; u.carryN = a[i + 10];
  u.rank = a[i + 11] & 3; u.maxHp = a[i + 12] || UNITS[u.type].hp;
  u.age = a[i + 11] & 4 ? 1e9 : 0;
  u.lvl = (a[i + 11] >> 3) & 15;
  const e = a[i + 13];
  u.bAtk = e & 1 ? 1 : 0; u.bSlow = e & 2 ? 1 : 0; u.bHaste = e & 4 ? 1 : 0; u.life = e & 8 ? 1 : 0;
  u.stance = (e >> 4) & 3;
  u.air = (e >> 6) & 1;
  u.bStun = e & 256 ? 1 : 0; u.bArm = e & 512 ? 1 : 0;
  const rn = (e >> 10) & 3; u.rune = rn ? RUNE_LIST[rn - 1] : undefined;
  const fm = (e >> 13) & 7; u.form = fm ? FORMS[fm - 1] : undefined; u.fok = ((e >> 16) & 1) === 1;
  const mo = (e >> 17) & 127; u.mor = mo === 127 ? undefined : mo; u.flee = (e >> 24) & 1 ? 1e9 : undefined; u.insp = ((e >> 25) & 1) === 1;
  return u;
}

/** 0.63: trofea jako maska bitowa (kolejność TROPHY_LIST) i z powrotem. */
export const encodeTrophies = (t?: readonly TrophyId[]) => (t ?? []).reduce((m, x) => m | (1 << TROPHY_LIST.indexOf(x)), 0);
export const decodeTrophies = (m: number): TrophyId[] => TROPHY_LIST.filter((_, i) => (m >> i) & 1);

export function decodeBuilding(a: (number | number[])[], into?: Building): Building {
  const n = a as number[];
  const kind = BUILDING_LIST[n[1]];
  const b: Building = into ?? { id: n[0], kind, team: n[2], x: n[3], y: n[4], size: 0, hp: 0, maxHp: 1, progress: 0, done: false, queue: [], qt: 0, rally: null, stalled: false, research: null, rt: 0 };
  b.kind = kind; b.team = n[2]; b.x = n[3]; b.y = n[4]; b.size = BUILDINGS[kind].size;
  b.hp = n[5]; b.maxHp = n[6]; b.progress = n[7] / 1000; b.done = n[8] === 1;
  b.queue = (a[9] as number[]).map(q => UNIT_TYPE_LIST[q]); b.qt = n[10] / 100;
  b.rally = n[11] >= 0 ? [n[11], n[12]] : null; b.stalled = n[13] === 1;
  b.research = n[14] >= 0 ? TECH_LIST[n[14]] : null; b.rt = (n[15] ?? 0) / 100;
  b.cap = n[16] ? n[16] / 100 : undefined; b.capTeam = (n[17] ?? -1) >= 0 ? n[17] : undefined; b.fac = (n[18] ?? -1) >= 0 ? FACTION_LIST[n[18]] : undefined;
  (b as { crewN?: number }).crewN = n[19] ?? 0;
  b.fire = n[20] ? n[20] / 100 : undefined;
  b.lv = n[21] || undefined;
  return b;
}

export function decodeProjectiles(p: number[]): Projectile[] {
  const out: Projectile[] = [];
  for (let i = 0; i < p.length; i += 9) {
    out.push({ sx: p[i] / 100, sy: p[i + 1] / 100, sz: p[i + 2] / 100, tx: p[i + 3] / 100, ty: p[i + 4] / 100, tz: p[i + 5] / 100, t: p[i + 6] / 1000, dur: p[i + 7] / 1000, kind: p[i + 8], dmg: 0, team: 0, from: 0 });
  }
  return out;
}

export function decodeCorpses(d: number[], time: number): Corpse[] {
  const out: Corpse[] = [];
  for (let i = 0; i < d.length; i += 6) out.push({ x: d[i] / 100, y: d[i + 1] / 100, z: d[i + 2] / 100, type: UNIT_TYPE_LIST[d[i + 3]], team: d[i + 4], dir: d[i + 5], t: time });
  return out;
}
