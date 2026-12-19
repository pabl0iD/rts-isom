// Rdzeń symulacji: stan gry, komendy graczy i krok czasu.
// Nie zależy od przeglądarki. Gracze wpływają na grę wyłącznie przez komendy (Command),
// więc ten sam kod liczy grę na serwerze, a klienci tylko wysyłają komendy.
import type { KoronaSesSave } from './korona-rules';
import { MapParams } from './mapgen';
import { findPath, freeTilesAround, pathStats, reachableTilesAround } from './pathfinding';
import { Rng } from './rng';
import {
  FACTIONS, ARTIFACTS, ARTIFACT_LIST, ArtifactId, BASE_PRICE, BUILDINGS, BuildingKind, CARRY, Cost, FACTION_LIST, FACTION_MUL, FACTION_UNIQUE, FactionId, GATHER_TIME,
  HERO_CHOICE, HERO_CHOICE_LEVEL, HERO_MAX_LEVEL, HERO_SLOTS, RUNES, RUNE_RADIUS, RuneId, TOWER_ITEMS, TOWER_SPELLS, HERO_XP, ITEMS, ITEM_LIST, ItemId, MARKET_ITEMS, Mods, OBJECT_RES, PEN_CAPACITY, POP_LIMIT, QUEUE_LIMIT, RANKS, RES_GENITIVE, RES_LIST, Res,
  SPELLS, START_RES, SpellId, TECHS, TRADE_LOT, TRADE_RES, TechId, TradeRes, UNITS, UnitType,
  bldMaxHp, canCapture, modAtk, modArmor, modHp, soldierLike, tradeQuote, unitCost, volleyable, VOLLEY_CD, VOLLEY_TIME, canTrain, repairCostOf, costText, damage, heroMul, isAnimal, sightMul,
  flammable, newMods, LIB_BASE, LIB_SCRIBE, RARE_GENITIVE, RARE_LIST, Rare, TechCost, scribeWeight, booksText, TROPHIES, TrophyId,
} from './rules';
import { WeatherFx, weatherAt, weatherFx } from './weather';
import { BOT_NAMES, BotState, Difficulty, SkirmishAI } from './skirmish';
import { NATIONS, NATION_LIST, Nation, Nations } from './nations';
import { Director, DirectorState } from './director';
import { DynState, FAITHS, FaithId, applyDynMods, applyFaithMods, chooseFaith, marry, newDynasty, updateDynasty } from './dynasty';
import { PATRONS, PATRON_CD, PATRON_GIFT, PERUN_DELAY, PERUN_DMG, PERUN_MAX, PERUN_MISS_CD, PatronId } from './patrons';
import { Places, PlacesState } from './places';
import { CAMPAIGN, Missions, MissionsState } from './missions';
import { Legends, LegendsState } from './legends';
import { Coarse } from './hpa';
import { REALM_FROM, kindLabel } from './regions';
import { Nawia, NawiaState, nightMul } from './undead';
import { Wilds, WildsState } from './wilds';
import { Steward, assign, updateStewards } from './steward';
import { DevState, ERA_POINTS, ERA_TECHS, EPOCHS, PATHS, PATH_LIST, PathId, UNITY_TIME, UnityState, addDeed, applyPathMods, epochOf, eraNeeds, newDev, pathCap, techHome, techNeeds, unityFor } from './dev';
import { O, T, TERRAIN, isTree, objectBlocks } from './terrain';
import { SightSource, Vision } from './vision';
import { AVOID, NAVAL, PENS, World } from './world';
import { Chronicle, ChronicleSave } from './chronicle';
import { GreatWar, WarState } from './war';
import { FREEZE_LAG, seasonAt } from './seasons';
import { RARE_CHANCE, TRADE_GOODS, TRADE_REP_CAP, marketTarget, tradeLoad, tradePartner } from './trade';
import { personName, veteranName } from './names';
import { SAVE_REV, checkReplay, migrateSave } from './migrate';
import { GAME_VERSION } from '../version';

export const HUMAN = 0;
export const ENEMY = 1;

export type Order =
  | { k: 'idle' }
  | { k: 'move'; x: number; y: number }
  | { k: 'amove'; x: number; y: number }
  | { k: 'attack'; unit?: number; bld?: number; auto: boolean; resume?: Order; cap?: boolean }
  /** fail: kolejne próby bez drogi (0.64); skip: złoża, do których chłop nie doszedł (klucze y·size+x; szuka innych). */
  | { k: 'gather'; x: number; y: number; res: Res; farm?: number; animal?: number; phase: 'go' | 'work' | 'return'; fail?: number; skip?: number[] }
  /** Budowa; rep: naprawa gotowego budynku. */
  | { k: 'build'; bld: number; rep?: boolean; /** 0.64: kolejne próby bez drogi do budowy. */ fail?: number }
  /** Bohater idzie w zasięg czaru i go rzuca. */
  | { k: 'cast'; spell: SpellId; x: number; y: number; unit?: number }
  /** Patrol: atak w marszu do (x, y), potem z powrotem do (bx, by) i tak w kółko. */
  | { k: 'patrol'; x: number; y: number; bx: number; by: number }
  /** Straż: trzyma się jednostki albo budynku i bije wrogów w pobliżu. */
  | { k: 'guard'; unit?: number; bld?: number }
  /** Wejście na pokład statku (transportowca). */
  | { k: 'board'; ship: number }
  /** Statek płynie do brzegu przy (x, y) i wysadza wojsko. */
  | { k: 'unload'; x: number; y: number }
  /** Wejście do umocnienia (załoga). */
  | { k: 'garrison'; bld: number }
  /** Handel: koga kursuje między własną przystanią (home) a portem (port); leg 0 tam, 1 z powrotem; ładunek w pay. */
  | { k: 'trade'; port: number; home: number; leg: 0 | 1; dx: number; dy: number; pay?: Partial<Record<Res, number>>; item?: ItemId; trips: number; earned: number; /** 0.62: księgi z kursu (klasztor) */ rk?: number; /** 0.63: sól z kursu (faktoria kupców) */ rs?: number };

/** Szyk oddziału: kształt przy marszu i premie w walce, póki żołnierz trzyma szereg (co najmniej dwóch sąsiadów w szyku). */
export type Formation = 'linia' | 'klin' | 'kolumna' | 'luzem' | 'czworobok';
export const FORMS: Formation[] = ['linia', 'klin', 'kolumna', 'luzem', 'czworobok'];
export const FORM_INFO: Record<Formation, { name: string; info: string }> = {
  linia: { name: 'Szyk zwarty', info: 'mur tarcz: ciosy od przodu o 20% słabsze, strzały od przodu o 2; marsz o 10% wolniejszy' },
  klin: { name: 'Klin', info: 'uderzenie: +20% obrażeń wręcz, ale 1 obrażenie więcej od każdego ciosu' },
  kolumna: { name: 'Kolumna', info: 'marsz o 15% szybszy, ale w zasadzce 2 obrażenia więcej od każdego ciosu' },
  luzem: { name: 'Rozproszenie', info: 'odłamki i czary obszarowe o połowę słabsze, strzały o 20%; walka wręcz o 10% słabsza' },
  czworobok: { name: 'Czworobok', info: 'najeżony włóczniami: bez słabych boków i tyłów, +50% obrażeń w jeźdźców, marsz o 40% wolniejszy' },
};
/** Premia za cios z boku i od tyłu (strzały: połowa). */
export const FLANK_MUL = 1.25, REAR_MUL = 1.5;
/** Kierunek patrzenia jednostki (u.dir, kierunek ekranowy) jako wektor w kafelkach. */
export const FACE: [number, number][] = Array.from({ length: 8 }, (_, d) => {
  const c = Math.cos((d * Math.PI) / 4), s = Math.sin((d * Math.PI) / 4), vx = (c + 2 * s) / 2, vy = (2 * s - c) / 2, L = Math.hypot(vx, vy);
  return [vx / L, vy / L];
});

export interface Unit {
  id: number;
  type: UnitType;
  team: number;
  /** Pozycja w kafelkach; środek kafelka (x, y) to (x + 0.5, y + 0.5). */
  x: number;
  y: number;
  /** Płynnie zmieniana wysokość terenu pod jednostką. */
  z: number;
  path: number[];
  pathIndex: number;
  /** Trasa czeka na wolny budżet wyszukiwania (wiele jednostek naraz). */
  pathWait: boolean;
  /** Kierunek 0..7 na ekranie: 0 = w prawo, 2 = w dół, 4 = w lewo, 6 = w górę. */
  dir: number;
  walk: number;
  moving: boolean;
  /** Pracuje albo walczy w miejscu: renderer pokazuje animację ruchu rąk. */
  working: boolean;
  hp: number;
  cd: number;
  order: Order;
  carry: Res | null;
  carryN: number;
  timer: number;
  think: number;
  goal: number;
  stuck: number;
  /** Jak długo atak stoi w miejscu, bo cel jest za przeszkodą (np. za murem). */
  blocked: number;
  lastX: number;
  /** Miejsce ostatniego doliczenia trasy w dalekim marszu (bez postępu nie liczymy znowu). */
  rx?: number; ry?: number;
  /** Szyk oddziału i czy żołnierz trzyma szereg (liczone co trzecią część sekundy). */
  form?: Formation; fok?: boolean;
  /** Nieumarły z pochodu Nawii (nie wraca do krypty). */
  raid?: boolean;
  /** Wycieczka z umocnienia: id budynku, do którego wraca, i czas powrotu. */
  sortie?: number; sortieEnd?: number;
  /** Morale 0–100 (brak: pełne), ucieczka do chwili (s) i czy w zasięgu chorągwi (liczone co pół sekundy). */
  mor?: number; flee?: number; insp?: boolean;
  /** Transportowiec: jednostki na pokładzie (poza mapą, wracają przy wysadzeniu). */
  cargo?: Unit[];
  /** Kiedy ostatnio pokazano cios z flanki (żeby nie migało przy każdym ciosie). */
  fl?: number;
  lastY: number;
  /** Maksymalne zdrowie (rośnie z awansem i technologiami). */
  maxHp: number;
  /** Zabici wrogowie i stopień weterana (0 rekrut … 3 bohater). */
  xp: number;
  rank: number;
  /** Zwierzęta: wiek (s), mięso do zebrania, zegar dochodu, zagroda. Bestie: legowisko (hx, hy). */
  age: number;
  stock: number;
  trickle: number;
  home: number;
  hx: number;
  hy: number;
  /** Bohater: poziom (0: zwykła jednostka), mana, przedmioty i odnowienie trzech czarów (s). */
  lvl: number;
  mana: number;
  items: ItemId[];
  scd: number[];
  /** Efekty czarów (s do końca): szał bojowy, spowolnienie, pęd. Przywołany: ile jeszcze żyje (0: na stałe). */
  bAtk: number;
  bSlow: number;
  bHaste: number;
  life: number;
  /** Szarża: następny cios podwójny. */
  charge: boolean;
  /** Konny łucznik odskakuje od piechoty (czas gry, do którego się cofa). */
  kite?: number;
  /** Postawa (0 agresywna, 1 obronna, 2 stój w miejscu) i miejsce, którego broni postawa obronna. */
  stance?: number;
  ax?: number;
  ay?: number;
  /** W powietrzu (smok w locie): sięgają go tylko strzelcy i czary. */
  air?: number;
  /** Drużyna, która ostatnio zadała cios (pogromca bestii). */
  by?: number;
  /** Wycofuje się ranny (1), dopóki nie wydobrzeje. */
  ret?: number;
  /** Czwarty czar bohatera (wybrany na 5. poziomie). */
  learn?: SpellId;
  /** Kamień albo ogłuszenie (s): nie rusza się i nie walczy. Tarcza (s): +3 pancerza. */
  bStun?: number;
  bArm?: number;
  /** Runa na broni (z wieży magów). */
  rune?: RuneId;
  /** 0.61: zabici wrogowie (bez zwierząt), w tym bestie i potwory; czas powołania bohatera (s gry). */
  kl?: number;
  bk?: number;
  bt?: number;
}

/** 0.61: kurhan poległego weterana albo bohatera (imię, drużyna, liczba zabitych, czas). */
export interface Barrow { x: number; y: number; team: number; name: string; type: UnitType; kills: number; t: number; }

/** Przedmiot leżący na ziemi (z bestii albo po poległym bohaterze). */
export interface Loot { id: number; kind: ItemId; x: number; y: number; }
/** Efekt wizualny czaru: rodzaj (EFFECT), miejsce, promień, czas. */
export interface Effect { k: number; x: number; y: number; r: number; t: number; }
/** Nacisk: promień wokół siedziby, w którym rany jednostek się liczą, i próg „ataku”. */
export const PRESS_NEAR = 25, PRESS_SIEGE = 150;
/** Umocnienia, które wzmacnia murarstwo (obok murów i bram). */
const FORTS = new Set<string>(['baszta', 'warownia', 'forteca']);
export const EFFECT = { okrzyk: 0, wir: 1, leczenie: 2, burza: 3, wybuch: 4, przyzwanie: 5, poziom: 6, szarza: 7, tarcza: 8, grom: 9, kamien: 10, sidla: 11, runa: 12, flanka: 13, chmura: 14 } as const;

/** Artefakt na mapie, strzeżony przez bestie; zdobywa go, kto pierwszy dotrze, gdy strażnicy padną. */
export interface Relic { id: number; kind: ArtifactId; x: number; y: number; }

export interface Building {
  /** Drużyna, która zadała ostatni cios (kronika: kto zburzył). */
  by?: number;
  /** Pożar 0–1 (brak: nie płonie). */
  fire?: number;
  id: number;
  kind: BuildingKind;
  team: number;
  x: number;
  y: number;
  size: number;
  hp: number;
  maxHp: number;
  progress: number;
  done: boolean;
  queue: UnitType[];
  /** Koszt zapłacony za każdą pozycję kolejki (do zwrotu przy anulowaniu). */
  qc?: Cost[];
  qt: number;
  rally: [number, number] | null;
  stalled: boolean;
  /** Trwające badanie i jego postęp (s). */
  research: TechId | null;
  rt: number;
  /** Przejmowanie: postęp 0..1 i drużyna, która przejmuje. */
  cap?: number;
  capTeam?: number;
  /** Czas gry, kiedy budynek przeszedł do obecnej drużyny przez zdobycie (brak: jej własny od początku). */
  heldAt?: number;
  /** Zdobyty budynek innej frakcji: szkoli jej jednostki. */
  fac?: FactionId;
  /** Naprawa: ile punktów życia jest już opłacone. */
  rc?: number;
  /** Umocnienie: czas do salwy, licznik salw i załoga (żołnierze w środku, poza mapą). */
  fcd?: number;
  volley?: number;
  crew?: Unit[];
  /** 0.62: Biblioteka: postęp bieżącej księgi (0..1). */
  bk?: number;
  /** 0.62 (runda 12): Biblioteka: od kiedy ma wolne miejsce dla skryby i czy podpowiedź już padła. */
  fr?: number;
  frm?: boolean;
  /** 0.63: poziom budynku (Biblioteka: 1 = Uniwersytet, wygląd i 2× wytrzymałość). */
  lv?: number;
}

export interface Player {
  res: Record<Res, number>;
  pop: number;
  popCap: number;
  faction: FactionId;
  /** Grupa startowa: drużyny z tej samej grupy zaczynają jako sojusznicy. */
  ally: number;
  /** Steruje komputer (obóz w obronie, Horda, bestie). */
  ai: boolean;
  techs: TechId[];
  relics: ArtifactId[];
  /** Modyfikatory z technologii i artefaktów (liczone, nie zapisywane). */
  mods: Mods;
  /** Komputerowy przeciwnik w Podboju i Bitwie (poziom trudności); null: człowiek albo obóz, Horda, bestie. */
  bot: Difficulty | null;
  /** Ścieżki rozwoju: poziomy, punkty do rozdania i czyny. */
  dev: DevState;
  /** Wybrana wiara (null: jeszcze nie) i dynastia władcy (tylko gracze i komputerowi rywale). */
  faith?: FaithId | null;
  dyn?: DynState;
  /** Zarządca gospodarki: przydział chłopów do surowców. */
  steward?: Steward;
  /** Ranni żołnierze sami wycofują się na odpoczynek do zamku, koszar albo świątyni. */
  retreat?: boolean;
  /** Patron (raz na grę, po wyborze wiary), kiedy jego moc będzie gotowa i trwające błogosławieństwo [patron, do kiedy]. */
  patron?: PatronId; patronAt?: number; bless?: [PatronId, number];
  /** Salwa gotowa od (czas gry; doktryna strzelecka). */
  volleyAt?: number;
  /** Zapowiedziany grom Peruna: miejsce i chwila uderzenia (cień chmury sekundę wcześniej). */
  strike?: [number, number, number];
  /** Zebrane surowce od początku (do tempa w panelu gospodarki; nie zapisywane). */
  got?: Record<Res, number>;
  /** 0.62: rzadkie surowce (księgi; sól od 0.63) — osobny licznik, nie ma ich na targu. */
  rare: Record<Rare, number>;
  /** 0.62: ile Bibliotek gracz już ukończył (odbudowa za pół ceny). */
  libs?: number;
  /** 0.63: trofea (odblokowują badania zwieńczające; nie są zużywane). */
  trophies?: TrophyId[];
  /** 0.63: awaryjne dostawy soli (gdy dla gracza nie znalazło się miejsce na bliską żupę). */
  saltDole?: boolean;
}

export interface Projectile {
  sx: number; sy: number; sz: number;
  unit?: number; bld?: number; from: number;
  tx: number; ty: number; tz: number;
  dmg: number; t: number; dur: number; team: number;
  /** 0 bełt, 1 czar, 2 strzała, 3 kamień z katapulty. */
  kind: number;
  splash?: number;
  /** Czar bohatera: pełne obrażenia obszarowe i wybuch. */
  spell?: boolean;
  /** 0.63: mnożnik oblężniczy strzelca (głaz: odłamki bez niego) i pocisk tylko na budowle (trebusz: odłamki nie ranią ludzi). */
  sg?: number; bo?: true;
}

export interface Corpse { x: number; y: number; z: number; type: UnitType; team: number; dir: number; t: number; }
/** Komunikat dla drużyny (team = −1: dla wszystkich). Może wskazywać miejsce na mapie. */
export interface GameMessage { text: string; t: number; kind: 'info' | 'warn' | 'alert' | 'story'; team: number; x?: number; y?: number; /** Lud, którego dotyczy wpis kroniki. */ n?: number; }

/**
 * Tryby gry:
 * obrona – jeden gracz przeciw obozowi komputera, który wysyła fale;
 * podboj – 2–4 graczy, pełna ekonomia, wygrywa ostatni z budynkami lub wojskiem;
 * bitwa  – 2–4 graczy, same armie bez ekonomii;
 * najazd – 1–4 graczy razem przeciw falom Hordy nadciągającym z krańców mapy.
 */
export type Mode = 'obrona' | 'podboj' | 'bitwa' | 'najazd';
export const MODE_NAMES: Record<Mode, string> = { obrona: 'Obrona przed falami', podboj: 'Podbój', bitwa: 'Bitwa', najazd: 'Najazd Hord (razem)' };
export const MODE_INFO: Record<Mode, string> = {
  obrona: 'Sam przeciw obozowi wroga, który co dwie minuty wysyła coraz większy oddział.',
  podboj: 'Każdy na każdego. Rozbuduj osadę i zniszcz rywali.',
  bitwa: 'Same armie, bez ekonomii. Szybki mecz.',
  najazd: 'Wszyscy gracze razem bronią się przed falami Hordy. Przetrwajcie ostatnią falę.',
};
export interface GameOptions {
  mode: Mode;
  players: number;
  names?: string[];
  factions?: FactionId[];
  /** Królobójstwo: każdy ma króla, jego śmierć to porażka. */
  regicide?: boolean;
  /** Mgła wojny (domyślnie włączona). */
  fog?: boolean;
  /** Liczba fal w Najeździe Hord. */
  waves?: number;
  /** Bestie strzegące artefaktów (domyślnie włączone). */
  beasts?: boolean;
  /** Ludy niezależne: plemiona, klasztor, kupcy (domyślnie włączone poza Bitwą). */
  nations?: boolean;
  /** Reżyser: najazdy zależne od bogactwa i wydarzenia losowe (domyślnie włączony poza Bitwą). */
  events?: boolean;
  /** Tempo najazdów i ataków: brak, spokojne (domyślnie, długi czas pokoju), umiarkowane. */
  pace?: Pace;
  /** Komputerowi przeciwnicy w Podboju i Bitwie (0–3) i ich poziom. */
  bots?: number;
  difficulty?: Difficulty;
  /** Misje: łowy na artefakt i złoża do zajęcia (domyślnie włączone poza Bitwą). */
  missions?: boolean;
  /** Scenariusz kampanii (numer w CAMPAIGN); gra w trybie Podboju, cele i zwycięstwo z kampanii. */
  campaign?: number;
  /** Nawia, kraina nieumarłych w środku mapy (Podbój poza kampanią; domyślnie włączona). */
  nawia?: boolean;
  /** Wielka Wojna: krainy do zdobycia, wieczory z raportem (Podbój na mapach od 512). */
  war?: boolean;
  /** Pory roku: zimą zamarzają rzeki, śnieg spowalnia marsz (domyślnie włączone poza Bitwą i kampanią). */
  seasons?: boolean;
  /** 0.62: tempo rozwoju (brak: z rozmiaru mapy, techPaceFor); serwer Korony ustawia własne. */
  techPace?: TechPace;
}
/**
 * 0.62: tempo rozwoju: mnożniki czasu badań epok (era) i zwykłych badań od Księstwa (time) oraz mnożnik pisania ksiąg (rare).
 * 0.63: salt: mnożnik soli z żup i kog (brak: jak rare).
 */
export interface TechPace { era: number; time: number; rare: number; salt?: number; }
/**
 * Domyślne tempo rozwoju z rozmiaru mapy: do 512 bez zmian; ultra 1024 wolniej (Korona ok. 2,5 h),
 * 2048 jak w trybie Korona (ok. 4 h). Deterministyczne (zależy tylko od rozmiaru).
 */
export function techPaceFor(size: number): TechPace {
  if (size <= 512) return { era: 1, time: 1, rare: 1 };
  // 0.63: ultra 1024: Korona ok. 2–2,5 h; sól z żup szybsza niż księgi (bez tego sama bliska żupa to 44 min czekania)
  if (size <= 1024) return { era: 1.8, time: 1.25, rare: 0.4, salt: 0.6 };
  return { era: 3, time: 1.5, rare: 0.22 };
}
export const MAX_PLAYERS = 8;
/** Tarcza nieobecnych: taka część obrażeń trafia w budowle (i tak rzadziej wybucha pożar). */
export const WARD_MUL = 0.25;
/** Parametry mapy dla gry: Nawia tylko w Podboju (poza kampanią), gdy nie wyłączona. Zmienia teren, więc liczona przed światem. */
export function withNawia(params: MapParams, opts: GameOptions): MapParams {
  const on = opts.mode === 'podboj' && opts.nawia !== false && (opts.campaign === undefined || opts.campaign < 0);
  return { seed: params.seed, size: params.size, type: params.type, ...(on ? { nawia: true } : {}) };
}
/** Ile stron (ludzi i komputera) zmieści mapa: małe mapy są ciasne. */
export const maxSides = (size: number) => (size <= 128 ? 4 : size <= 256 ? 6 : 8);
/** Barwa gracza w TEAM_COLORS: czterej pierwsi 0–3, kolejni 10–13 (4–9 to Horda, bestie i ludy). */
export const playerColor = (team: number) => (team < 4 ? team : 10 + ((team - 4) % 4));

export type Command =
  /** Po zwycięstwie: graj dalej (bez końca meczu). */
  | { t: 'continue' }
  /** Załoga umocnienia: wejście żołnierzy i wypuszczenie wszystkich. */
  | { t: 'garrison'; ids: number[]; bld: number }
  | { t: 'ungarrison'; bld: number }
  /** Wycieczka załogi: wychodzi, bije wroga w pobliżu i sama wraca. */
  | { t: 'sortie'; bld: number }
  /** Wielka Wojna: koniec wieczoru (raport w kronice). */
  | { t: 'evening' }
  /** Wejście oddziału na pokład własnego transportowca. */
  | { t: 'board'; ids: number[]; ship: number }
  /** Handel morski: koga kursuje do portu ludu albo sojusznika i z powrotem. */
  | { t: 'seatrade'; ids: number[]; bld: number }
  /** Transportowiec płynie do brzegu i wysadza wojsko (x < 0: tu, gdzie stoi). */
  | { t: 'unload'; ids: number[]; x: number; y: number }
  | { t: 'move'; ids: number[]; x: number; y: number; form?: Formation }
  | { t: 'amove'; ids: number[]; x: number; y: number; form?: Formation }
  | { t: 'attack'; ids: number[]; unit?: number; bld?: number }
  /** Przejęcie wrogiego budynku: wojsko osłabia go do 1/3 życia i zajmuje, gdy w pobliżu nie ma obrońców. */
  | { t: 'capture'; ids: number[]; bld: number }
  /** Gospodarka: n chłopów do surowca (n < 0: odwołaj), zarządca z liczbą chłopów na surowiec. */
  | { t: 'assign'; res: Res; n: number }
  /** Pogłoska kupiona na targu; krucjata ogłoszona w świątyni (cel: drużyna, −2 potwory, −3 Horda). */
  | { t: 'rumour' }
  | { t: 'crusade'; target: number }
  | { t: 'steward'; on: boolean; want: Record<Res, number>; rest?: Res | null }
  /** Dowództwo: ranni sami wracają na odpoczynek. */
  | { t: 'retreat'; on: boolean }
  /** Magia: czwarty czar bohatera, runy na broni żołnierzy przy wieży, użycie mikstury albo zwoju. */
  | { t: 'learn'; id: number; spell: SpellId }
  | { t: 'rune'; bld: number; rune: RuneId }
  | { t: 'useitem'; id: number; slot: number }
  | { t: 'gather'; ids: number[]; x: number; y: number; animal?: number }
  | { t: 'build'; ids: number[]; kind: BuildingKind; x: number; y: number }
  | { t: 'wall'; ids: number[]; x0: number; y0: number; x1: number; y1: number }
  | { t: 'help'; ids: number[]; bld: number }
  | { t: 'train'; bld: number; unit: UnitType }
  | { t: 'cancel'; bld: number }
  | { t: 'rally'; bld: number; x: number; y: number }
  | { t: 'stop'; ids: number[] }
  | { t: 'research'; bld: number; tech: TechId }
  | { t: 'unresearch'; bld: number }
  /** Dyplomacja: chęć sojuszu z drużyną (sojusz działa, gdy obie strony go chcą). */
  | { t: 'diplo'; to: number; ally: boolean }
  | { t: 'pilgrim'; kind: 's' | 't'; dest: number }
  /** Trybut: przekazanie surowców innej drużynie. */
  | { t: 'tribute'; to: number; res: Res; amount: number }
  /** Patron (raz na grę, po wyborze wiary) i jego moc (x, y: miejsce dla mocy wskazujących cel). */
  | { t: 'patron'; id: PatronId }
  | { t: 'pray'; x?: number; y?: number }
  /** Czar bohatera: na siebie, w miejsce (x, y) albo we wroga (unit). */
  | { t: 'cast'; id: number; spell: SpellId; x?: number; y?: number; unit?: number; /** Czarodzieje: rzuca pierwszy gotowy z listy. */ ids?: number[] }
  /** Targ: kupno albo sprzedaż 100 jednostek surowca za złoto. */
  | { t: 'trade'; bld: number; res: TradeRes; buy: boolean }
  | { t: 'buyitem'; bld: number; item: ItemId }
  | { t: 'dropitem'; id: number; slot: number }
  /** Karta decyzji w historii ludu: wybór opcji. */
  | { t: 'choose'; nation: number; option: number }
  /** Karta decyzji z wydarzenia (kometa, zaćmienie, wędrowny bohater). */
  | { t: 'decide'; id: number; option: number }
  /** Wypowiedzenie wojny ludowi niezależnemu. */
  | { t: 'war'; nation: number }
  /** Punkt rozwoju w ścieżkę. */
  | { t: 'path'; path: PathId }
  /** Turniej rycerski, mapa skarbów od kupców, wyprawa bohatera (z drużyną) w tle. */
  | { t: 'tournament' }
  | { t: 'buymap' }
  | { t: 'expedition'; id: number; dest: number; ids?: number[] }
  /** Wiara (raz na grę, gdy stoi świątynia), małżeństwo władcy z ludem, wybór dziedzica. */
  | { t: 'faith'; f: FaithId }
  | { t: 'marry'; nation: number }
  | { t: 'heir'; id: number }
  /** Postawa: 0 agresywna, 1 obronna, 2 stój w miejscu. */
  | { t: 'stance'; ids: number[]; s: number }
  /** Salwa (doktryna strzelecka): zaznaczeni strzelcy strzelają od razu z premią. */
  | { t: 'volley'; ids: number[] }
  /** 0.62: najbliższy chłop idzie do Biblioteki jako skryba. */
  | { t: 'scribe'; bld: number }
  /** 0.62 (runda 12): wypuszcza jednego skrybę z Biblioteki. */
  | { t: 'unscribe'; bld: number }
  /** Patrol między obecnym miejscem a (x, y). */
  | { t: 'patrol'; ids: number[]; x: number; y: number }
  /** Straż przy jednostce albo budynku. */
  | { t: 'guard'; ids: number[]; unit?: number; bld?: number }
  /** 0.63: Wyprawa uczonych z Uniwersytetu po trofeum. */
  | { t: 'scholars'; trophy: TrophyId };

const IDLE: Order = { k: 'idle' };
/** Przejmowanie budynków: próg życia, czas (s, dla budynku 2×2 i jednego żołnierza; do 5 żołnierzy przyspiesza) i promień obrony. */
export const CAPTURE_HP = 1 / 3, CAPTURE_TIME = 30, CAPTURE_GUARD = 6;
/** Naprawa: szybkość względem budowy (na chłopa). */
export const REPAIR_SPEED = 0.8;
const repairCost = (b: Building) => repairCostOf(b.kind);
/** Ile węzłów A* wolno przejrzeć w jednym kroku symulacji; reszta tras czeka na następny krok. */
const PATH_BUDGET = 30000;
/** Bok kubełka siatki przestrzennej (w kafelkach). */
const CELL = 8;
/** Rozmiar tablicy mieszającej rozpychania (potęga dwójki). */
const SEP_TABLE = 1 << 15;

/** Kierunek na ekranie izometrycznym dla ruchu (vx, vy) w kafelkach. */
export function screenDir(vx: number, vy: number): number {
  const sx = vx - vy, sy = (vx + vy) * 0.5;
  return (Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) + 8) % 8;
}

function distRect(x: number, y: number, x0: number, y0: number, x1: number, y1: number): number {
  const dx = Math.max(x0 - x, 0, x - x1), dy = Math.max(y0 - y, 0, y - y1);
  return Math.hypot(dx, dy);
}

const LAND_BAD = new Set<number>([T.DEEP, T.SHALLOW, T.FORD, T.ROCK, T.SNOW, T.ICE, T.ROT]);

/**
 * Kafelki linii muru od (x0, y0) do (x1, y1). Linia przyciąga się do jednej z ośmiu osi siatki
 * (wzdłuż x, wzdłuż y albo po skosie), jak mury w Tzarze. Najwyżej 40 odcinków naraz.
 */
export function wallLine(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  let dx = x1 - x0, dy = y1 - y0;
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (ax > ay * 2) dy = 0;
  else if (ay > ax * 2) dx = 0;
  else { const m = Math.max(ax, ay); dx = Math.sign(dx) * m; dy = Math.sign(dy) * m; }
  const n = Math.min(39, Math.max(Math.abs(dx), Math.abs(dy)));
  const sx = Math.sign(dx), sy = Math.sign(dy);
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) out.push([x0 + sx * i, y0 + sy * i]);
  return out;
}

/** 0.63: promień placu miejsca na mapie (żupa, miejsce mocy, ruiny, jaskinia): kwadrat 3×3 wokół jego kafelka jest wolny od budynków. */
export const SITE_PLOT = 1;
/**
 * Czy budynek zmieści się w tym miejscu. Wspólne dla serwera i klienta (podgląd stawiania).
 * 0.63: `sites`: miejsca na mapie (żupy, miejsca mocy, ruiny, jaskinie); na ich placu (3×3) nie wolno budować.
 */
export function canPlaceAt(w: World, buildings: Building[], units: Unit[], kind: BuildingKind, x: number, y: number, team = -1, sites?: readonly { x: number; y: number }[]): boolean {
  const def = BUILDINGS[kind];
  const n = def.size;
  if (!w.inBounds(x, y) || !w.inBounds(x + n - 1, y + n - 1)) return false;
  if (sites?.some(s => s.x + SITE_PLOT >= x && s.x - SITE_PLOT < x + n && s.y + SITE_PLOT >= y && s.y - SITE_PLOT < y + n)) return false;
  // budować można na płaskim albo lekko nachylonym terenie (mur zniesie więcej)
  if (w.footprint(x, y, n).uneven > (n === 1 ? 1.0 : 0.7)) return false;
  for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) {
    const tx = x + dx, ty = y + dy;
    if (LAND_BAD.has(w.terrain(tx, ty)) || w.obj(tx, ty) !== O.NONE) return false;
    for (const b of buildings) {
      if (tx < b.x || ty < b.y || tx >= b.x + b.size || ty >= b.y + b.size) continue;
      // bramę można wstawić w swój mur
      if (def.gate && b.kind === 'wall' && b.team === team) continue;
      return false;
    }
  }
  // przystań: na brzegu, co najmniej trzy kafelki wody wokół
  if (kind === 'przystan') {
    let wet = 0;
    for (let dy = -1; dy <= n; dy++) for (let dx = -1; dx <= n; dx++) {
      if (dx >= 0 && dy >= 0 && dx < n && dy < n) continue;
      if (w.sailCost(x + dx, y + dy) > 0) wet++;
    }
    if (wet < 3) return false;
  }
  // mury można stawiać pod nogami jednostek (zejdą z nich), inne budynki nie
  if (n > 1) for (const u of units) {
    const ux = Math.floor(u.x), uy = Math.floor(u.y);
    if (ux >= x && uy >= y && ux < x + n && uy < y + n) return false;
  }
  return true;
}

export class Game {
  readonly world: World;
  units: Unit[] = [];
  buildings: Building[] = [];
  projectiles: Projectile[] = [];
  corpses: Corpse[] = [];
  players: Player[];
  messages: GameMessage[] = [];
  time = 0;
  readonly mode: Mode;
  readonly names: string[];
  readonly regicide: boolean;
  readonly fog: boolean;
  /** Drużyny, które wzięły udział w grze, i te już pokonane. */
  active: boolean[] = [];
  defeated: boolean[] = [];
  /** Zwycięskie drużyny (null: gra trwa). */
  winners: number[] | null = null;
  /** Gra po zwycięstwie: zwycięzcy grają dalej spokojnie (eksploracja, Nawia, bestie i potwory), bez nowego końca. */
  endless = false;
  spawns: [number, number][] = [];
  enemySpawn: [number, number] | null = null;
  /** Widok drużyn ludzi (indeks: drużyna); sojusznicy widzą to samo. */
  visions: (Vision | null)[] = [];
  /** allied[a][b]: drużyna a chce sojuszu z b. Sojusz działa, gdy chcą obie. */
  allied: boolean[][] = [];
  relics: Relic[] = [];
  loot: Loot[] = [];
  /** 0.61: kurhany poległych weteranów i bohaterów. */
  barrows: Barrow[] = [];
  effects: Effect[] = [];
  /** Ceny na targu (złoto za 100 jednostek), wspólne dla wszystkich. */
  market: Record<TradeRes, number> = { ...BASE_PRICE };
  bots: SkirmishAI[] = [];
  nations: Nations | null = null;
  director: Director | null = null;
  /** Ruiny, jaskinie, gaje, mapy skarbów, turnieje i wyprawy bohaterów. */
  places: Places | null = null;
  /** Dzicz: odradzające się legowiska, nocne wędrówki, Grambuar, Eenhedver. */
  wilds: Wilds | null = null;
  missions: Missions | null = null;
  legends: Legends | null = null;
  /** Kto jednoczy ludy (zwycięstwo przez zjednoczenie) i od kiedy. */
  unity: UnityState | null = null;
  /** Jednostki, które odchodzą bez śladu (karawana opuszcza mapę). */
  private vanished = new Set<number>();
  /** Pogoda w tym kroku. */
  wfx: WeatherFx = { speed: 1, sight: 1, range: 1, food: 1 };
  private sightK = 1;
  /** Drużyna bestii (−1: brak). */
  beastTeam = -1;
  /** Nieumarli z Nawii (−1: brak Nawii). */
  deadTeam = -1;
  nawia: Nawia | null = null;
  /** Wielka Wojna (krainy i wieczory); null poza nią. */
  war: GreatWar | null = null;
  /** Pory roku włączone; bieżąca pokrywa śnieżna (0…1). */
  readonly seasons: boolean;
  snow = 0;
  readonly beasts: boolean;
  readonly params: MapParams;
  readonly waves: number;
  /** Horda: fale, ich liczba i miejsca, skąd nadchodzą. */
  readonly horde = { wave: 0, total: 0, next: 0, team: -1, spawns: [] as [number, number][], warned: false };
  private nextId = 1;
  private resLeft = new Map<number, number>();
  private unitById = new Map<number, Unit>();
  private bldById = new Map<number, Building>();
  private ai = { next: 210, wave: 0, warned: false };
  /** Tempo najazdów i koniec czasu pokoju na start (s): wcześniej nikt nie atakuje. */
  readonly pace: Pace;
  readonly peaceUntil: number;
  /**
   * 0.62: tempo rozwoju: czas badań epok ×era, zwykłych od Księstwa ×time, księgi z Biblioteki ×rare.
   * Domyślnie z rozmiaru mapy (mapy ultra rozwijają się wolniej, techPaceFor), opcja `techPace` nadpisuje (serwer Korony);
   * zapisywane w zapisie gry.
   */
  techPace: TechPace = { era: 1, time: 1, rare: 1 };
  private rng: Rng;
  rnd = () => this.rng.next();
  steps = 0;
  private pathBudget = PATH_BUDGET;
  /** Ostatnie wyszukiwanie ścieżki przycięte do reszty budżetu kroku (pusta ścieżka nie znaczy wtedy „nie ma drogi”). */
  private pathCut = false;
  /**
   * 0.64: złoża, do których chłopi drużyny nie znaleźli drogi (klucz y·size+x → do kiedy, czas gry); komputer i namiestnik
   * ich nie wybierają (wcześniej chłopi co 0,3 s szukali drogi do złota za cudzym murem: 60% czasu symulacji).
   */
  unreach = new Map<number, Map<number, number>>();
  /**
   * 0.65: Korona (serwer i sesje): zjednoczenie ludów nie kończy gry, tylko daje rodowi chwałę (wpis `unity` w kronice;
   * chwałę liczy korona-rules). Każdy ród raz na sezon (`unified`). Nie w zapisie: ustawia je `applyKoronaRules` przy starcie.
   * Zwykłe gry: zjednoczenie wygrywa jak dotąd.
   */
  unityGlory = false;
  /** 0.65, Korona: rody, które w tym sezonie już zjednoczyły ludy (kolejność zjednoczeń). */
  unified: number[] = [];
  private ugrid = new Map<number, Unit[]>();
  private bgrid = new Map<number, Building[]>();
  private gridCols: number;
  private lastAlert: number[] = [];
  private kings: (number | null)[] = [];

  /** Siatka bloków do dalekich marszów (tylko wielkie mapy). */
  private coarse: Coarse | null = null;
  /** Zgrubna siatka wody (dalekie rejsy statków). */
  seaCoarse: Coarse | null = null;
  /** Trwa przygotowanie gry (rozstawienie): dostępność terenu z etykiet obszarów zamiast wyszukiwania drogi. */
  private preparing = true;
  /** world: świat wygenerowany wcześniej (wielkie mapy liczone w wątkach w tle); musi mieć te same parametry. */
  constructor(params: MapParams, opts: GameOptions = { mode: 'obrona', players: 1 }, save?: SaveData, world?: World) {
    if (!save) params = withNawia(params, opts);
    this.params = params;
    // powtórka: punkt wyjścia (nowa gra albo wczytany zapis) i komendy graczy z numerem kroku
    // (zapis kopiujemy: wczytana gra przejmuje jego obiekty i zmienia je w trakcie)
    this.replayBase = save ? { save: JSON.parse(JSON.stringify(save)) } : { params, opts: JSON.parse(JSON.stringify(opts)) };
    this.world = world && world.size === params.size && world.params.seed === params.seed && world.params.type === params.type && !!world.params.nawia === !!params.nawia ? world : new World(params);
    this.mode = opts.mode;
    this.waves = opts.waves ?? 12;
    this.gridCols = Math.ceil(this.world.size / CELL);
    this.rng = new Rng(this.world.gen.seedNum ^ 0x9e3779b9);
    this.regicide = !!opts.regicide && (opts.mode === 'podboj' || opts.mode === 'bitwa');
    this.fog = opts.fog !== false;
    this.beasts = opts.beasts !== false;
    this.pace = PACE_LIST.includes(opts.pace as Pace) ? opts.pace! : 'spokojne';
    const campPeace = opts.campaign !== undefined && opts.campaign >= 0 ? CAMPAIGN[opts.campaign]?.peace : undefined;
    this.peaceUntil = campPeace ?? peaceTime(opts.mode, this.pace);
    this.techPace = { ...(opts.techPace ?? techPaceFor(params.size)) };
    const match = opts.mode === 'podboj' || opts.mode === 'bitwa';
    const sides = maxSides(params.size);
    let humans = opts.mode === 'obrona' ? 1 : Math.max(1, Math.min(MAX_PLAYERS, opts.players));
    const bots = match ? Math.max(0, Math.min(sides - humans, Math.floor(opts.bots ?? 0))) : 0;
    const camp = opts.campaign !== undefined && opts.campaign >= 0 && opts.mode === 'podboj' ? opts.campaign : -1;
    if (match && humans + bots < 2 && camp < 0) humans = 2;
    const aiTeam = opts.mode === 'obrona' || opts.mode === 'najazd' ? humans : -1;
    const withNations = opts.nations !== false && opts.mode !== 'bitwa';
    const n0 = humans + bots + (aiTeam >= 0 ? 1 : 0) + (this.beasts ? 1 : 0);
    const withEvents = opts.events !== false && opts.mode !== 'bitwa';
    const n1 = n0 + (withNations ? NATION_LIST.length : 0);
    const withRebels = opts.mode !== 'bitwa';
    const hasNawia = !!this.world.gen.nawia;
    const n2 = n1 + (withEvents ? 1 : 0) + (withRebels ? 1 : 0);
    const n = n2 + (hasNawia ? 1 : 0);
    const raidTeam = withEvents ? n1 : -1;
    const rebelTeam = withRebels ? n2 - 1 : -1;
    const deadTeam = hasNawia ? n - 1 : -1;
    this.deadTeam = deadTeam;
    this.rebel = rebelTeam;
    if (this.beasts) this.beastTeam = n0 - 1;
    const nationTeam = (i: number) => withNations && i >= n0 && i < n1;
    const isBot = (i: number) => i >= humans && i < humans + bots;
    const diff: Difficulty = opts.difficulty ?? 'sredni';
    const seed = this.world.gen.seedNum >>> 0;
    this.names = Array.from({ length: n }, (_, i) =>
      i === deadTeam ? 'Nieumarli z Nawii' : i === rebelTeam ? 'Buntownicy' : i === raidTeam ? 'Najeźdźcy' : nationTeam(i) ? NATIONS[NATION_LIST[i - n0]].names[0] : i === this.beastTeam ? 'Bestie' : i === aiTeam ? (opts.mode === 'najazd' ? 'Horda' : 'Wróg') : (camp >= 0 && i > 0 ? CAMPAIGN[camp].rivals[i - 1] : undefined) || opts.names?.[i] || (isBot(i) ? BOT_NAMES[(seed + i) % BOT_NAMES.length] : `Gracz ${i + 1}`));
    this.players = Array.from({ length: n }, (_, i) => ({
      res: { ...START_RES }, pop: 0, popCap: 0,
      faction: opts.factions?.[i] ?? (isBot(i) ? FACTION_LIST[(seed + i * 3) % FACTION_LIST.length] : i >= humans ? 'europa' : FACTION_LIST[i % 4]),
      ally: i === deadTeam ? 600 : i === rebelTeam ? 400 : i === raidTeam ? 300 : nationTeam(i) ? 200 + i : i === this.beastTeam ? 99 : opts.mode === 'najazd' ? (i === aiTeam ? 1 : 0) : i,
      ai: i >= humans, techs: [], relics: [], mods: newMods(), bot: isBot(i) ? diff : null, dev: newDev(), rare: { ksiegi: 0, sol: 0 }, trophies: [],
    }));
    // dynastie władców (osobne losowanie, żeby nie zmieniać reszty świata)
    if (opts.mode !== 'bitwa') {
      const dr = new Rng((seed ^ 0xd1a57e5) >>> 0);
      this.players.forEach((p, i) => { if (i < humans || p.bot) p.dyn = newDynasty(() => dr.next(), 0); });
      // cechy władcy działają od pierwszej chwili (także po wczytaniu zapisu)
      this.players.forEach((_, t) => this.applyMods(t));
    }
    this.ai.next = Math.max(210, this.peaceUntil);
    this.players.forEach((p, t) => { if (p.bot) { const b = new SkirmishAI(t, p.bot, seed); b.delay(this.peaceUntil); this.bots.push(b); } });
    if (withNations) this.nations = new Nations(seed);
    if (opts.mode !== 'bitwa') this.places = new Places(seed, n);
    if (opts.mode !== 'bitwa' && this.beasts) this.wilds = new Wilds(seed, n);
    if (opts.mode !== 'bitwa' && (opts.missions !== false || camp >= 0)) this.missions = new Missions(seed, camp);
    if (opts.mode !== 'bitwa') this.legends = new Legends(seed, n);
    if (hasNawia) this.nawia = new Nawia(seed, deadTeam);
    if (opts.war && opts.mode === 'podboj' && !opts.campaign && GreatWar.possible(params.size)) this.war = new GreatWar();
    // lekcja Korony: ziemie, stolica i łańcuch jak w trwałym świecie (przejmowanie ziemi po minucie)
    if (camp >= 0 && CAMPAIGN[camp]?.korona && GreatWar.possible(params.size)) {
      this.war = new GreatWar();
      this.war.rules = { solo: true, share: 0.45, reach: 24, decay: 0.25, claim: 60 };
      // nauka ziem, nie gospodarki: pełny skarbiec i epoka Grodu od razu (warownie)
      const P0 = this.players[0];
      for (const r of RES_LIST) P0.res[r] += 2500;
      if (!P0.techs.includes('epoka1')) P0.techs.push('epoka1');
      this.applyMods(0);
    }
    this.seasons = opts.seasons !== false && opts.mode !== 'bitwa' && opts.campaign === undefined;
    if (withEvents) { this.director = new Director(raidTeam, seed, n); this.names[raidTeam] = this.director.raidersName; }
    // na start sojusznikami są drużyny z tej samej grupy (gracze w Najeździe)
    this.allied = this.players.map(a => this.players.map(b => a.ally === b.ally));
    this.defeated = Array(n).fill(false);
    this.lastAlert = Array(n).fill(-99);
    this.lastRetreatMsg = Array(n).fill(-99);
    this.kings = Array(n).fill(null);
    if (save) this.restore(save);
    else {
      if (opts.mode === 'obrona') this.setupDefence();
      else if (opts.mode === 'najazd') this.setupHorde(humans, this.waves);
      else this.setupMatch(humans + bots);
      if (this.beasts) this.setupLairs();
      if (this.nations) this.nations.setup(this, n0);
      if (this.places) this.places.setup(this, this.beasts);
      if (this.wilds) this.wilds.setup(this);
      if (this.missions) this.missions.setup(this);
      if (this.nawia) this.nawia.setup(this);
      this.active = this.players.map((_, t) => this.units.some(u => u.team === t) || this.buildings.some(b => b.team === t));
    }
    if (save && this.nations && save.nations) { this.nations.load(save.nations); for (const N of this.nations.list) this.names[N.team] = N.name; }
    if (save?.projectiles) this.projectiles = save.projectiles.map(p => ({ ...p }));
    if (save && this.places && save.places) this.places.load(save.places);
    // 0.63: zapis sprzed żup (także trwały świat Korony 0.62): żupy dodane deterministycznie przy wczytaniu
    if (save && this.places && !this.places.s.sites.some(s => s.kind === 'zupa')) this.saltAdded = this.places.addSaltWorks(this);
    if (save && this.wilds && save.wilds) this.wilds.load(save.wilds);
    if (save && this.missions && save.missions) this.missions.load(save.missions);
    if (save && this.legends && save.legends) this.legends.load(save.legends);
    if (save && this.nawia && save.nawia) this.nawia.load(save.nawia);
    if (save?.realmSeen) this.realmSeen = save.realmSeen.map(a => new Set(a));
    if (save) this.chronicle.load(save.chron, this); else this.chronicle.start(this);
    if (save && this.war) { this.war.load(save.war); if (save.war) this.chronicle.session(this, this.war.s.evening, true, []); }
    if (save && this.director && save.director) { this.director.load(save.director); this.players.forEach((_, t) => this.applyMods(t)); }
    this.world.gen.dropCache();
    this.preparing = false; this.dropLabels();
    // wielkie mapy: zgrubna siatka bloków dla dalekich marszów (liczona raz, przy przygotowaniu gry)
    if (this.world.size >= 256) { this.coarse = new Coarse(this.world); this.seaCoarse = new Coarse(this.world, NAVAL); }
    // pora roku od razu (wczytana gra zimą: lód już leży); świat może być wspólny z poprzednią grą
    this.world.frozen = false;
    if (this.seasons) { this.updateSeason(); this.iceBlocks(); }
    // widok liczony tylko dla ludzi; komputer gra uczciwie wyłącznie rozkazami
    this.players.forEach((p, t) => {
      if (p.ai || this.visions[t]) return;
      const v = new Vision(this.world.size);
      if (save?.explored?.[t]) v.loadExplored(save.explored[t]!);
      if (!this.fog) v.revealAll();
      // 0.63: Wielka kartografia: cała mapa odkryta
      if ((p.mods.sitesSeen ?? 0) >= 2) v.exploreAll();
      // 0.63: okolica własnej bliskiej żupy odkryta od początku (żupa widoczna zawsze; bez tego model wisiał w czerni)
      const z = this.places?.s.sites.find(s => s.kind === 'zupa' && s.home === t);
      if (z && (!save?.explored?.[t] || this.saltAdded)) v.exploreDisc(z.x, z.y, 4);
      this.visions[t] = v;
    });
    this.rebuildGrid();
    this.updateVision();
    this.recountPop();
  }

  /** 0.63: ile żup dodano przy wczytaniu starego zapisu (0: zapis już je miał; log serwera Korony). */
  saltAdded = 0;
  /** Baza pierwszego gracza (dla zgodności z trybem jednoosobowym). */
  get spawn(): [number, number] { return this.spawns[0]; }

  /** Sojusz działa, gdy obie strony go chcą. */
  friends(a: number, b: number): boolean {
    if (a === b) return true;
    const N = this.nations && (this.nations.of(a) ?? this.nations.of(b));
    if (N) { const other = N.team === a ? b : a; return !this.nations!.of(other) && this.nations!.friends(N, other); }
    return !!this.allied[a]?.[b] && !!this.allied[b]?.[a];
  }
  isEnemy(a: number, b: number): boolean {
    if (this.friends(a, b)) return false;
    const N = this.nations && (this.nations.of(a) ?? this.nations.of(b));
    if (N) {
      // ludy są neutralne, póki reputacja nie spadnie do wrogości; z bestiami walczą zawsze
      const other = N.team === a ? b : a;
      if (other === this.beastTeam || other === this.deadTeam) return true;
      if (this.nations!.of(other)) return false;
      return this.nations!.hostile(N, other);
    }
    return true;
  }
  /** Czy drużyna a chce sojuszu z b (do wysyłki stanu sojuszy klientom). */
  wantsAlly(a: number, b: number): boolean {
    if (this.nations && (this.nations.of(a) || this.nations.of(b))) return this.friends(a, b);
    return !!this.allied[a]?.[b];
  }
  /** Barwa drużyny w TEAM_COLORS: gracze po kolei, Horda, bestie, ludy niezależne. */
  colorOf(team: number): number {
    const N = this.nations?.of(team);
    if (N) return NATIONS[N.kind].color;
    if (team === this.beastTeam) return 5;
    if (team === this.deadTeam) return 4;
    if (this.director && team === this.director.team) return 4;
    if (team === this.rebel) return 4;
    return this.mode === 'najazd' && this.players[team]?.ai ? 4 : playerColor(team);
  }
  /** Stan relacji zmienił się poza rozkazami (reputacja ludu). */
  relationsChanged() { this.relRev++; }
  relRev = 0;
  /** Maska drużyn, przez których bramy przejdą jednostki tej drużyny. */
  /** Maska przejścia jednostki: statki liczą drogę po wodzie. */
  passOf(u: Unit): number {
    // komputer omija Nawię (póki stoi nekropolia), chyba że to jego własne nieumarłe wojsko
    const avoid = !!this.nawia?.alive && !!this.players[u.team]?.bot;
    return this.passMask(u.team) | (UNITS[u.type].ship ? NAVAL : 0) | (avoid ? AVOID : 0);
  }
  passMask(team: number): number { let m = 0; for (let t = 0; t < this.players.length; t++) if (this.friends(team, t)) m |= 1 << t; return m; }
  /** Zgodność wstecz: numer grupy startowej. */
  allyOf(team: number): number { return this.players[team]?.ally ?? -1; }
  visionFor(team: number): Vision | null { return this.visions[team] ?? null; }
  /** Czy jednostka o tym numerze należy do drużyny (Korona: rozkaz liczy się jako aktywność tylko dla własnego wojska). */
  ownsUnit(team: number, id: number): boolean { return this.unitById.get(id)?.team === team; }
  kingOf(team: number): Unit | undefined { const id = this.kings[team]; return id !== null ? this.unitById.get(id) : undefined; }

  /** Wynik z punktu widzenia drużyny. */
  outcomeFor(team: number): 'win' | 'lose' | null {
    if (this.endless) return this.defeated[team] ? 'lose' : null;
    if (this.winners) return this.winners.includes(team) ? 'win' : 'lose';
    if (this.defeated[team]) return 'lose';
    return null;
  }

  /** Nazwa zwycięzcy do ekranu końca gry. */
  get winnerName(): string | null {
    const w = this.winners;
    if (!w || !w.length) return null;
    if (this.mode === 'najazd') return this.players[w[0]].ai ? 'Horda' : 'Obrońcy';
    return w.map(t => this.names[t]).join(' i ');
  }

  get over(): boolean {
    if (this.endless) return this.humanTeams().every(t => this.defeated[t]);
    return this.winners !== null || this.players.every((p, t) => p.ai || !this.active[t] || this.defeated[t]);
  }

  /** Zmiany obiektów mapy od początku gry (klucz kafelka → obiekt), do wysłania nowym klientom. */
  objectChanges(): [number, number, number][] {
    const out: [number, number, number][] = [];
    for (const [k, o] of this.world.changed) out.push([k % this.world.size, Math.floor(k / this.world.size), o]);
    return out;
  }

  unit(id: number) { return this.unitById.get(id); }
  building(id: number) { return this.bldById.get(id); }

  /** Pozostały surowiec w obiekcie na kafelku. */
  resourceLeft(x: number, y: number): number {
    const def = OBJECT_RES[this.world.obj(x, y)];
    if (!def) return 0;
    return this.resLeft.get(y * this.world.size + x) ?? def.amount;
  }

  // ---------- przygotowanie mapy ----------

  private findSpawn(cx: number, cy: number, maxR: number, half = 4, nawia = false): [number, number] | null {
    const w = this.world, gen = w.gen, dead = !!gen.nawia;
    const good = (x: number, y: number, strict: boolean) => {
      if (x < 10 || y < 10 || x >= w.size - 10 || y >= w.size - 10) return false;
      // Nawia: tylko jej własne budowle; osady, legowiska i miejsca z daleka od niej
      if (dead && !nawia && gen.inNawia(x, y, 12)) return false;
      const h0 = gen.base(x, y).height;
      for (let dy = -half; dy <= half; dy++) for (let dx = -half; dx <= half; dx++) {
        const b = gen.base(x + dx, y + dy);
        if (b.height !== h0 || LAND_BAD.has(b.terrain) || b.terrain === T.SAND) return false;
        if (strict && b.terrain === T.FOREST) return false;
        // mroźna północ: tam nie stawiamy osad, legowisk z artefaktami ani miejsc (ma własną dzicz)
        if (b.terrain === T.SNOWFIELD || b.terrain === T.ICE) return false;
      }
      return true;
    };
    for (const strict of [true, false]) {
      for (let r = 0; r <= maxR; r += 3) {
        const steps = Math.max(1, Math.floor(r / 3) * 8);
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
          if (good(x, y, strict)) return [x, y];
        }
      }
    }
    return null;
  }

  private placeCluster(cx: number, cy: number, obj: number, n: number) {
    const w = this.world;
    let placed = 0;
    for (let r = 0; r <= 5 && placed < n; r++) {
      for (let dy = -r; dy <= r && placed < n; dy++) for (let dx = -r; dx <= r && placed < n; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = cx + dx, y = cy + dy;
        if (!w.inBounds(x, y) || LAND_BAD.has(w.terrain(x, y)) || w.obj(x, y) || w.walkCost(x, y) === 0) continue;
        w.setObj(x, y, obj); placed++;
      }
    }
  }

  private prepareBase(x: number, y: number) {
    const w = this.world;
    for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) if (dx * dx + dy * dy <= 50) w.setObj(x + dx, y + dy, O.NONE);
    const a = this.rnd() * Math.PI * 2;
    const at = (ang: number, d: number): [number, number] => [Math.round(x + Math.cos(ang) * d), Math.round(y + Math.sin(ang) * d)];
    this.placeCluster(...at(a, 10), O.GOLD, 5);
    this.placeCluster(...at(a + 1.6, 10), O.STONE, 5);
    this.placeCluster(...at(a + 3.2, 11), O.IRON, 5);
    this.placeCluster(...at(a + 4.7, 7), O.BUSH, 6);
  }

  /**
   * Spójne obszary lądu (etykiety) do sprawdzania, czy da się dojść z A do B: liczone zalewaniem tylko tam,
   * gdzie ktoś pyta, i tylko w czasie przygotowania gry (potem zwalniane). Zastępuje setki pełnych wyszukiwań drogi.
   */
  private comp: Uint16Array | null = null;
  private compQ: Int32Array | null = null;
  private compN = 0;
  private label(x: number, y: number): number {
    const w = this.world, S = w.size;
    if (!w.inBounds(x, y) || w.walkCost(x, y) <= 0) return 0;
    if (!this.comp) { this.comp = new Uint16Array(S * S); this.compQ = new Int32Array(S * S); }
    const comp = this.comp, q = this.compQ!;
    const i0 = y * S + x;
    if (comp[i0]) return comp[i0];
    const id = this.compN = this.compN >= 65535 ? 65535 : this.compN + 1;
    let head = 0, tail = 0;
    q[tail++] = i0; comp[i0] = id;
    while (head < tail) {
      const i = q[head++], cx = i % S, cy = (i - cx) / S;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
        const j = ny * S + nx;
        if (comp[j] || !w.canStep(cx, cy, nx, ny)) continue;
        // po skosie tylko, gdy oba boki są przejezdne (jak w wyszukiwaniu drogi)
        if (dx && dy && (w.walkCost(cx + dx, cy) <= 0 || w.walkCost(cx, cy + dy) <= 0)) continue;
        comp[j] = id; q[tail++] = j;
      }
    }
    return id;
  }
  /** Etykieta najbliższego przejezdnego kafelka w promieniu r (cel bywa na przeszkodzie albo przy niej). */
  private labelNear(x: number, y: number, r: number): number[] {
    const out = new Set<number>();
    for (let d = 0; d <= r; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
      const l = this.label(x + dx, y + dy);
      if (l) out.add(l);
    }
    return [...out];
  }
  /** Koniec przygotowań: etykiety obszarów zwalniamy (na mapie 2048 to kilkanaście MB). */
  private dropLabels() { this.comp = null; this.compQ = null; this.compN = 0; }

  private reachable(x0: number, y0: number, x1: number, y1: number): boolean {
    if (this.preparing) {
      const a = this.labelNear(Math.floor(x0), Math.floor(y0), 2);
      if (!a.length) return false;
      const b = this.labelNear(Math.floor(x1), Math.floor(y1), 4);
      return b.some(l => a.includes(l));
    }
    // zgrubna siatka: odpowiedź od razu (A* do nieosiągalnego celu przeszukiwało 80 tys. kafelków)
    const r = this.coarse?.reach(Math.floor(x0), Math.floor(y0), Math.floor(x1), Math.floor(y1));
    if (r === true || r === false) return r;
    const p = findPath(this.world, x0, y0, x1, y1, 80000);
    if (!p.length) return false;
    const ex = p[p.length - 2], ey = p[p.length - 1];
    return Math.hypot(ex - x1, ey - y1) <= 4;
  }

  /** Startowa osada albo armia drużyny. */
  private startKit(team: number, x: number, y: number, army: boolean) {
    const uniq = FACTION_UNIQUE[this.players[team].faction];
    const list: [UnitType, number][] = army
      ? [['swordsman', 10], ['crossbowman', 6], ['horseman', 4], [uniq, 3]]
      : [['peasant', 5], ['swordsman', 2], ['crossbowman', 1]];
    if (this.regicide) list.unshift(['king', 1]);
    if (army) {
      for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) this.world.setObj(x + dx, y + dy, O.NONE);
      const g = this.spawnGroup(team, x, y, list);
      if (this.regicide) this.kings[team] = g[0]?.id ?? null;
    } else {
      this.prepareBase(x, y);
      this.addBuilding('townhall', team, x - 1, y - 1, true);
      const g = this.spawnGroup(team, x + 3, y + 3, list);
      if (this.regicide) this.kings[team] = g[0]?.id ?? null;
    }
  }

  private setupDefence() {
    const w = this.world;
    const c = Math.floor(w.size / 2);
    const s = this.findSpawn(c, c, w.size / 2 - 12) ?? this.fallbackSpawn(c, c, [], 0) ?? [c, c];
    this.spawns = [s];
    const [sx, sy] = s;
    this.startKit(HUMAN, sx, sy, false);

    // obóz wroga: w zasięgu marszu, ale z czasem na rozbudowę
    const D0 = Math.max(40, Math.min(100, Math.round(w.size * 0.22)));
    const a0 = this.rnd() * Math.PI * 2;
    outer: for (const [D, half] of [[D0, 4], [D0 * 0.8, 3], [D0 * 1.3, 3], [D0 * 1.7, 3], [D0 * 0.65, 3]]) {
      for (let i = 0; i < 12; i++) {
        const a = a0 + (i / 12) * Math.PI * 2;
        const cx = Math.round(sx + Math.cos(a) * D), cy = Math.round(sy + Math.sin(a) * D);
        const e = this.findSpawn(cx, cy, 15, half);
        if (!e || Math.hypot(e[0] - sx, e[1] - sy) < 32) continue;
        if (!this.reachable(sx + 3, sy + 3, e[0], e[1])) continue;
        this.enemySpawn = e;
        break outer;
      }
    }
    if (this.enemySpawn) {
      const [ex, ey] = this.enemySpawn;
      this.prepareBase(ex, ey);
      this.addBuilding('townhall', ENEMY, ex - 1, ey - 1, true);
      for (const [bx, by] of [[ex + 3, ey - 1], [ex - 5, ey - 1], [ex - 1, ey + 3], [ex - 1, ey - 5]]) {
        if (this.canPlace('barracks', bx, by)) { this.addBuilding('barracks', ENEMY, bx, by, true); break; }
      }
      this.spawnGroup(ENEMY, ex + 2, ey + 3, [['swordsman', 3], ['crossbowman', 2]]);
      this.spawns.push(this.enemySpawn);
    }
  }

  /** Bazy rozstawione na okręgu wokół punktu, wzajemnie osiągalne. */
  private ringSpawns(n: number, R: number, minGap: number): [number, number][] {
    const w = this.world, c = w.size / 2;
    let best: [number, number][] = [];
    // Nawia: osady w podobnej odległości od niej i nie za blisko (wcześniej jedna stała 14 kafelków od brzegu, inna 110)
    const N = w.gen.nawia, fair = !!N && n >= 2;
    const edge = (p: [number, number]) => Math.hypot(p[0] - N!.x, p[1] - N!.y) - N!.r;
    const near = N ? Math.min(40, Math.max(18, w.size * 0.09)) : 0;
    const unfair = (f: [number, number][]) => { const d = f.map(edge); return Math.max(0, near - Math.min(...d)) * 4 + (Math.max(...d) - Math.min(...d)); };
    let bestScore = Infinity;
    // środki okręgu osad: środek mapy, a przy Nawii także jej środek i punkt pośredni (Nawia rzadko leży w środku mapy,
    // więc okrąg wokół środka mapy dawał przy 4–8 stronach odległości od Nawii różne nawet dziesięciokrotnie)
    const S = w.size, centers: [number, number, number][] = [[c, c, R]];
    if (fair) {
      const fit = (x: number, y: number) => Math.min(R, x - 14, y - 14, S - 14 - x, S - 14 - y);
      const rn = fit(N!.x, N!.y), mx = (c + N!.x) / 2, my = (c + N!.y) / 2, rm = fit(mx, my);
      if (rn >= N!.r + near + 8) centers.push([N!.x, N!.y, rn]);
      if (rm >= N!.r + near + 8 - Math.hypot(mx - N!.x, my - N!.y)) centers.push([mx, my, rm]);
    }
    // 0.68: zasobność okolicy osady (turniej frakcji: osada na skrawku lądu bez drzew przegrywała każdą partię, niezależnie
    // od frakcji). Liczymy ląd, drewno, kruszce i żywność w promieniu 22 kafelków (bez Nawii); 0 … 7,5.
    const richC = new Map<number, number>();
    const rich = (p: [number, number]) => {
      const key = p[1] * S + p[0];
      let v = richC.get(key);
      if (v !== undefined) return v;
      let land = 0, wood = 0, food = 0;
      const ore: Record<string, number> = { stone: 0, gold: 0, iron: 0 };
      // tylko ląd połączony z osadą (drzewa się liczą: można je wyrąbać); inne wyspy i zatoki za wodą nie
      const seen = new Set<number>([key]), q = [key];
      for (let h = 0; h < q.length; h++) {
        const k = q[h], x = k % S, y = (k - x) / S;
        const o = w.obj(x, y), r = OBJECT_RES[o];
        if (r && o !== O.FISH) { if (r.res === 'wood') wood++; else if (r.res === 'food') food++; else ore[r.res]++; }
        if (w.walkCost(x, y) > 0 || isTree(o)) land++;
        else if (k !== key) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const X = x + dx, Y = y + dy, K = Y * S + X;
          if (!w.inBounds(X, Y) || seen.has(K) || (X - p[0]) ** 2 + (Y - p[1]) ** 2 > 484 || (N && w.gen.inNawia(X, Y, 6))) continue;
          seen.add(K);
          const oo = w.obj(X, Y);
          // złoże (kamień, kruszec) stoi na lądzie: liczymy je, ale dalej przez nie nie idziemy
          if (w.walkCost(X, Y) > 0 || isTree(oo) || OBJECT_RES[oo]) q.push(K);
        }
      }
      v = Math.min(1, land / 900) * 2 + Math.min(1, wood / 100) * 2 + Math.min(1, ore.gold / 8) + Math.min(1, ore.iron / 8) + Math.min(1, ore.stone / 8) + Math.min(1, food / 10) * 0.5;
      richC.set(key, v);
      return v;
    };
    // mapy 128 (do 191): promień 22 to już jedna trzecia mapy, a miejsca na osady mało — bez tej poprawki
    const weigh = n >= 2 && S >= 192;
    for (let attempt = 0; attempt < (fair ? 12 * centers.length : 8) && (fair || best.length < n || bestScore >= w.size * 0.03); attempt++) {
      const rot = this.rnd() * Math.PI * 2;
      const [cx, cy, R0] = centers[attempt % centers.length];
      const k = Math.floor(attempt / centers.length);
      const r = fair ? Math.max(N!.r + near + 6 - Math.hypot(cx - N!.x, cy - N!.y), R0 * [1, 0.85, 0.7, 0.58][k % 4]) : R0 * (k % 8 < 4 ? 1 : 0.75);
      const found: [number, number][] = [];
      for (let i = 0; i < n; i++) {
        const a = rot + (i / n) * Math.PI * 2;
        // przy okręgu wokół Nawii odstęp między osadami dopasowany do okręgu (80% cięciwy), nie mniejszy niż 40% zwykłego
        const gap = fair ? Math.min(minGap, Math.max(minGap * 0.4, 1.6 * r * Math.sin(Math.PI / n))) : minGap;
        // 0.68: oprócz miejsca na okręgu cztery sąsiednie (bliżej, dalej, w bok); z nich najzasobniejsze
        // (tylko gdy miejsce na okręgu jest ubogie: dobre mapy zostają jak były)
        let p: [number, number] | null = null;
        const off = weigh ? [[0, 0], [0.22, 0], [-0.22, 0], [0, 0.22], [0, -0.22]] : [[0, 0]];
        for (const [dr, dt] of off) {
          if ((dr || dt) && p && rich(p) >= 5) break;
          const rr = r * (1 + dr), x0 = cx + Math.cos(a) * rr - Math.sin(a) * r * dt, y0 = cy + Math.sin(a) * rr + Math.cos(a) * r * dt;
          const q = this.findSpawn(Math.round(x0), Math.round(y0), Math.round(Math.max(12, R * (dr || dt ? 0.25 : 0.45))), 3);
          if (!q || found.some(f => Math.hypot(f[0] - q[0], f[1] - q[1]) < gap) || ((dr || dt) && N && edge(q) < near * 0.85)) continue;
          // zastępcze miejsce musi być na tym samym lądzie co pierwsza osada (inaczej cały zestaw przepadał)
          if ((dr || dt) && found.length && !this.reachable(found[0][0], found[0][1], q[0], q[1])) continue;
          if (!p || rich(q) > rich(p) + 0.3) p = q;
        }
        if (!p || found.some(f => Math.hypot(f[0] - p[0], f[1] - p[1]) < gap)) break;
        if (found.length && !this.reachable(found[0][0], found[0][1], p[0], p[1])) break;
        found.push(p);
      }
      if (found.length === n) {
        // zasobność nie wchodzi do wyboru zestawu: kara przyciągała mniejsze okręgi (6 rodów na 512 stało ciaśniej i świat
        // Korony z samymi komputerami kończył się podbojem); ubogą osadę poprawiają miejsca zastępcze i przenosiny niżej
        const sc = fair ? unfair(found) : 0;
        if (best.length < n || sc < bestScore) { best = found; bestScore = sc; }
        if (sc < w.size * 0.03) break;
      } else if (found.length > best.length || (weigh && found.length && found.length === best.length && rich(found[0]) > rich(best[0]) + 0.5)) best = found;
    }
    // 0.68: uboga osada (poniżej 5 z 7,5 punktu: mało lądu, drewna albo kruszców) przenosi się w zasobniejsze miejsce w podobnej odległości od Nawii,
    // nie dużo bliżej innych osad i osiągalne pieszo; tylko gdy zyskuje wyraźnie (o 1,5 punktu)
    if (best.length === n && weigh) for (let i = 0; i < n; i++) {
      const p = best[i], q0 = rich(p);
      if (q0 >= 5) continue;
      const others = best.filter((_, j) => j !== i);
      // odstęp: jak dotąd (×0,75), ale nie więcej niż 60% cięciwy okręgu osad (inaczej osada przy krawędzi mapy nie miała dokąd się przenieść)
      const dOld = others.map(o => Math.min(Math.hypot(o[0] - p[0], o[1] - p[1]), 2 * R * Math.sin(Math.PI / n) * 0.6 / 0.85));
      // od Nawii nie bliżej niż inne osady (na 256 Nawia jest mała: wystarczy 60% zwykłego odstępu; na większych bogate żupy
      // leżą tuż za Nawią i osada nie może do nich podejść)
      const eAvg = N ? others.reduce((a, o) => a + edge(o), 0) / others.length : 0;
      let bp: [number, number] | null = null, bq = q0 + 1.5;
      // najpierw w podobnej odległości od Nawii (±6% mapy); gdy tam nic, do ±20% (lepiej dalej od Nawii niż na jałowym skrawku)
      for (const tol of [0.06, 0.2]) if (!bp) for (let y = 14; y < S - 14; y += 8) for (let x = 14; x < S - 14; x += 8) {
        if (others.some((o, j) => Math.hypot(o[0] - x, o[1] - y) < Math.max(minGap, dOld[j] * 0.75))) continue;
        const c = this.findSpawn(x, y, 3, 3);
        if (!c || (N && (edge(c) < near * (S <= 256 ? 0.6 : 1) || Math.abs(edge(c) - eAvg) > S * tol))) continue;
        if (others.some((o, j) => Math.hypot(o[0] - c[0], o[1] - c[1]) < Math.max(minGap, dOld[j] * 0.75))) continue;
        const v = rich(c);
        if (v > bq && this.reachable(others[0][0], others[0][1], c[0], c[1])) { bq = v; bp = c; }
      }
      if (bp) best[i] = bp;
    }
    // brakujące bazy: szukamy po całej mapie suchego, płaskiego miejsca osiągalnego pieszo od pierwszej bazy
    for (let i = best.length; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const ix = c + Math.cos(a) * R * 0.75, iy = c + Math.sin(a) * R * 0.75;
      best.push(this.fallbackSpawn(ix, iy, best, minGap) ?? [Math.round(c + Math.cos(a) * R * 0.5), Math.round(c + Math.sin(a) * R * 0.5)]);
    }
    return best;
  }

  private fallbackSpawn(ix: number, iy: number, taken: [number, number][], minGap: number): [number, number] | null {
    const w = this.world, cand: [number, number, number][] = [];
    for (let y = 12; y < w.size - 12; y += 6) for (let x = 12; x < w.size - 12; x += 6) if (!w.gen.inNawia(x, y, 12)) cand.push([x, y, Math.hypot(x - ix, y - iy)]);
    cand.sort((p, q) => p[2] - q[2]);
    // ląd osiągalny pieszo od pierwszej bazy (drzewa można wyrąbać, więc ich nie liczymy)
    const land = new Uint8Array(w.size * w.size);
    if (taken.length) {
      const n = w.size, q = [taken[0][1] * n + taken[0][0]];
      land[q[0]] = 1;
      for (let h = 0; h < q.length; h++) {
        const k = q[h], x = k % n, y = (k - x) / n;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const X = x + dx, Y = y + dy, K = Y * n + X;
          if (X < 0 || Y < 0 || X >= n || Y >= n || land[K]) continue;
          if (TERRAIN[w.terrain(X, Y)].cost === 0 || Math.abs(w.height(X, Y) - w.height(x, y)) > 1) continue;
          land[K] = 1; q.push(K);
        }
      }
    }
    for (const [gap, half] of [[minGap, 3], [minGap * 0.6, 3], [12, 2], [8, 1]]) {
      for (const [x, y] of cand) {
        if (taken.some(f => Math.hypot(f[0] - x, f[1] - y) < gap)) continue;
        const p = this.findSpawn(x, y, 3, half);
        if (!p || taken.some(f => Math.hypot(f[0] - p[0], f[1] - p[1]) < gap)) continue;
        if (taken.length && !land[p[1] * w.size + p[0]]) continue;
        return p;
      }
    }
    return null;
  }

  /** Mecz wieloosobowy: każdy na każdego. */
  private setupMatch(n: number) {
    const w = this.world;
    const R = Math.max(28, Math.min(w.size / 2 - 16, w.size * 0.36));
    this.spawns = this.ringSpawns(n, R, Math.max(28, w.size * 0.2));
    this.spawns.forEach(([x, y], team) => this.startKit(team, x, y, this.mode === 'bitwa'));
    for (const p of this.players) if (p.bot === 'trudny') for (const r of RES_LIST) p.res[r] += 100;
    // Bitwa: same armie, więc wszyscy od razu w ostatniej epoce
    // bitwa: wszystkie epoki; jednostki elitarne odblokowane bez badań (unitUnlocked), więc bez darmowych zbroi
    if (this.mode === 'bitwa') this.players.forEach((p, t) => { if (this.contender(t)) { p.techs.push(...ERA_TECHS); this.applyMods(t); } });
  }

  /** Najazd Hord: osady graczy blisko siebie w środku mapy, Horda nadchodzi z daleka. */
  private setupHorde(humans: number, waves: number) {
    const w = this.world;
    const R = humans === 1 ? 0 : Math.max(13, Math.min(24, w.size * 0.08));
    this.spawns = humans === 1 ? [this.findSpawn(w.size / 2, w.size / 2, w.size / 2 - 12) ?? this.fallbackSpawn(w.size / 2, w.size / 2, [], 0) ?? [w.size / 2, w.size / 2]] : this.ringSpawns(humans, R, 14);
    this.spawns.forEach(([x, y], team) => {
      this.startKit(team, x, y, false);
      // obrońcy dostają więcej kamienia na mury
      this.players[team].res.stone += 150; this.players[team].res.wood += 100;
    });
    const team = humans;
    this.horde.team = team; this.horde.total = Math.max(1, waves); this.horde.next = Math.max(150, this.peaceUntil);
    const cx = this.spawns.reduce((s, p) => s + p[0], 0) / humans, cy = this.spawns.reduce((s, p) => s + p[1], 0) / humans;
    const D = Math.max(55, Math.min(120, w.size * 0.42));
    const a0 = this.rnd() * Math.PI * 2;
    // Horda nadchodzi z daleka: co najmniej 45 kafelków od każdej osady i z różnych stron
    const farFromBases = (p: [number, number]) => this.spawns.every(sp => Math.hypot(sp[0] - p[0], sp[1] - p[1]) >= 45);
    for (const k of [1, 0.85, 0.7]) {
      for (let i = 0; i < 12 && this.horde.spawns.length < 6; i++) {
        const a = a0 + (i / 12) * Math.PI * 2;
        const p = this.findSpawn(Math.round(cx + Math.cos(a) * D * k), Math.round(cy + Math.sin(a) * D * k), 10, 2);
        if (!p || !farFromBases(p) || this.horde.spawns.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 30)) continue;
        // miejsce nadejścia: koniec trasy od obrońców (na pewno połączony z ich osadą)
        const path = findPath(this.world, this.spawns[0][0] + 3, this.spawns[0][1] + 3, p[0], p[1], 80000);
        if (path.length < 2) continue;
        const ex = path[path.length - 2], ey = path[path.length - 1];
        if (Math.hypot(ex - p[0], ey - p[1]) > 4) continue;
        this.horde.spawns.push([ex, ey]);
      }
      if (this.horde.spawns.length >= 3) break;
    }
    if (!this.horde.spawns.length) this.horde.spawns.push([Math.round(cx + D * 0.5), Math.round(cy)]);
    this.enemySpawn = this.horde.spawns[0];
  }

  createUnit(type: UnitType, team: number, tx: number, ty: number): Unit {
    const u: Unit = {
      id: this.nextId++, type, team, x: tx + 0.5, y: ty + 0.5, z: this.world.surface(tx + 0.5, ty + 0.5),
      path: [], pathIndex: 0, pathWait: false, dir: 2, walk: 0, moving: false, working: false,
      hp: UNITS[type].hp, cd: 0, order: IDLE, carry: null, carryN: 0, timer: 0, think: this.rnd() * 0.4, goal: -1,
      stuck: 0, blocked: 0, lastX: tx + 0.5, lastY: ty + 0.5,
      maxHp: UNITS[type].hp, xp: 0, rank: 0, age: 0, stock: UNITS[type].animal?.meat ?? 0, trickle: 0, home: -1, hx: tx, hy: ty,
      lvl: UNITS[type].hero ? 1 : 0, mana: UNITS[type].caster ? 40 : 0, items: [], scd: [0, 0, 0, 0], bAtk: 0, bSlow: 0, bHaste: 0, life: 0, charge: false,
    };
    if (u.lvl) { u.mana = this.maxManaOf(u); u.bt = this.time; }
    u.maxHp = this.maxHpOf(u); u.hp = u.maxHp;
    if (UNITS[type].animal) u.stock = Math.round(UNITS[type].animal!.meat * this.players[team].mods.animalYield);
    this.units.push(u);
    this.unitById.set(u.id, u);
    return u;
  }

  private spawnGroup(team: number, ax: number, ay: number, list: [UnitType, number][]): Unit[] {
    const total = list.reduce((s, [, n]) => s + n, 0);
    const spots = reachableTilesAround(this.world, ax, ay, total, 14, this.passMask(team));
    const out: Unit[] = [];
    let i = 0;
    for (const [type, n] of list) for (let k = 0; k < n && i < spots.length; k++, i++) {
      const u = this.createUnit(type, team, spots[i][0], spots[i][1]);
      u.dir = team ? 6 : 2;
      out.push(u);
    }
    return out;
  }

  addBuilding(kind: BuildingKind, team: number, x: number, y: number, done: boolean): Building {
    const def = BUILDINGS[kind];
    const maxHp = bldMaxHp(kind, this.players[team]?.faction);
    const b: Building = {
      id: this.nextId++, kind, team, x, y, size: def.size, maxHp, hp: done ? maxHp : Math.ceil(maxHp * 0.1),
      progress: done ? 1 : 0, done, queue: [], qt: 0, rally: null, stalled: false, research: null, rt: 0,
    };
    if (def.wall || def.gate) { b.maxHp = Math.round(b.maxHp * this.players[team].mods.wallHp); b.hp = done ? b.maxHp : Math.ceil(b.maxHp * 0.1); }
    else if (FORTS.has(kind) && this.players[team]?.mods.fortHp !== 1) { b.maxHp = Math.round(b.maxHp * this.players[team].mods.fortHp); b.hp = done ? b.maxHp : Math.ceil(b.maxHp * 0.1); }
    if (kind === 'biblioteka' && this.players[team]?.techs.includes('uniwersytet')) this.raiseUni(b);
    const block: boolean | number = def.gate ? team : true;
    if (!def.walkable) for (let dy = 0; dy < def.size; dy++) for (let dx = 0; dx < def.size; dx++) this.world.setBlock(x + dx, y + dy, block);
    if (kind === 'pen') this.markPen(b, true);
    this.buildings.push(b);
    this.bldById.set(b.id, b);
    this.gridAddBuilding(b);
    return b;
  }

  private removeBuilding(b: Building) {
    this.bldById.delete(b.id);
    if (!BUILDINGS[b.kind].walkable) for (let dy = 0; dy < b.size; dy++) for (let dx = 0; dx < b.size; dx++) this.world.setBlock(b.x + dx, b.y + dy, false);
    if (b.kind === 'pen') this.markPen(b, false);
    for (const k of this.bucketsOf(b)) {
      const a = this.bgrid.get(k);
      if (a) { const i = a.indexOf(b); if (i >= 0) a.splice(i, 1); }
    }
  }

  /** 0.69.1: kafelki zagrody w świecie (droga ludzi i wojska je omija, gdy nie idą do środka). */
  private markPen(b: Building, on: boolean) {
    for (let dy = 0; dy < b.size; dy++) for (let dx = 0; dx < b.size; dx++) this.world.setPen(b.x + dx, b.y + dy, on);
  }

  /**
   * 0.69.1: zwierzę z zagrody zostaje w środku, z dala od płotu (rozpychanie wypychało je za płot albo pod sam płot).
   * Tylko gdy pasie się samo (bezczynne albo spaceruje po zagrodzie) i stoi przy niej; wyprowadzone przez gracza idzie, gdzie kazano.
   */
  private keepInPens() {
    const M = 0.5;
    for (const u of this.units) {
      if (u.home < 0 || u.hp <= 0 || !UNITS[u.type].animal) continue;
      const pen = this.bldById.get(u.home);
      if (!pen || pen.kind !== 'pen') continue;
      const o = u.order, x0 = pen.x, y0 = pen.y, x1 = pen.x + pen.size, y1 = pen.y + pen.size;
      if (o.k !== 'idle' && !(o.k === 'move' && o.x >= x0 && o.y >= y0 && o.x < x1 && o.y < y1)) continue;
      if (u.x < x0 - 1 || u.y < y0 - 1 || u.x > x1 + 1 || u.y > y1 + 1) continue;
      u.x = Math.max(x0 + M, Math.min(x1 - M, u.x));
      u.y = Math.max(y0 + M, Math.min(y1 - M, u.y));
    }
  }

  canPlace(kind: BuildingKind, x: number, y: number, team = 0): boolean {
    return canPlaceAt(this.world, this.buildings, this.units, kind, x, y, team, this.places?.s.sites);
  }

  // ---------- siatka przestrzenna ----------

  private bucket(x: number, y: number) { return Math.floor(y / CELL) * this.gridCols + Math.floor(x / CELL); }

  private bucketsOf(b: Building): number[] {
    const out: number[] = [];
    for (let by = Math.floor(b.y / CELL); by <= Math.floor((b.y + b.size - 1) / CELL); by++)
      for (let bx = Math.floor(b.x / CELL); bx <= Math.floor((b.x + b.size - 1) / CELL); bx++) out.push(by * this.gridCols + bx);
    return out;
  }

  private gridAddBuilding(b: Building) {
    for (const k of this.bucketsOf(b)) { const a = this.bgrid.get(k); if (a) a.push(b); else this.bgrid.set(k, [b]); }
  }

  private rebuildGrid() {
    for (const a of this.ugrid.values()) a.length = 0;
    for (const u of this.units) {
      const k = this.bucket(u.x, u.y);
      const a = this.ugrid.get(k); if (a) a.push(u); else this.ugrid.set(k, [u]);
    }
  }

  /** Jednostki w promieniu r od punktu (przybliżone kubełkami, dokładny dystans liczy wołający). */
  unitsNear(x: number, y: number, r: number): Unit[] {
    const c = this.gridCols, out = this.nearBuf;
    out.length = 0;
    for (let by = Math.max(0, Math.floor((y - r) / CELL)); by <= Math.min(c - 1, Math.floor((y + r) / CELL)); by++)
      for (let bx = Math.max(0, Math.floor((x - r) / CELL)); bx <= Math.min(c - 1, Math.floor((x + r) / CELL)); bx++) {
        const a = this.ugrid.get(by * c + bx);
        if (a) for (let i = 0; i < a.length; i++) out.push(a[i]);
      }
    return out;
  }
  private nearBuf: Unit[] = [];

  *buildingsNear(x: number, y: number, r: number): Generator<Building> {
    const c = this.gridCols, seen = new Set<number>();
    for (let by = Math.max(0, Math.floor((y - r) / CELL)); by <= Math.min(c - 1, Math.floor((y + r) / CELL)); by++)
      for (let bx = Math.max(0, Math.floor((x - r) / CELL)); bx <= Math.min(c - 1, Math.floor((x + r) / CELL)); bx++) {
        const a = this.bgrid.get(by * c + bx);
        if (a) for (const b of a) if (!seen.has(b.id)) { seen.add(b.id); yield b; }
      }
  }

  // ---------- komunikaty i ekonomia ----------

  msg(team: number, text: string, kind: GameMessage['kind'] = 'info', at?: [number, number]) {
    if (this.messages.some(m => m.team === team && m.text === text && this.time - m.t < 2)) return;
    this.messages.push({ text, t: this.time, kind, team, x: at?.[0], y: at?.[1] });
    if (kind === 'story' && !this.chronicle.posting) this.chronicle.news(this, team, text, at);
    if (this.messages.length > 300) this.messages.splice(0, this.messages.length - 150);
  }

  private afford(team: number, c: TechCost, quiet = false): boolean {
    const p = this.players[team];
    for (const r of RES_LIST) if ((c[r] || 0) > p.res[r]) {
      if (!quiet) this.msg(team, `Za mało ${RES_GENITIVE[r]}: potrzeba ${costText(c)}`, 'warn');
      return false;
    }
    for (const r of RARE_LIST) if ((c[r] || 0) > p.rare[r]) {
      if (!quiet) this.msg(team, `Za mało ${RARE_GENITIVE[r]}: potrzeba ${costText(c)}`, 'warn');
      return false;
    }
    return true;
  }

  private pay(team: number, c: TechCost, sign = 1) {
    const p = this.players[team];
    for (const r of RES_LIST) p.res[r] -= sign * (c[r] || 0);
    for (const r of RARE_LIST) if (c[r]) p.rare[r] -= sign * c[r]!;
  }

  /** 0.62: koszt budynku dla drużyny: odbudowa Biblioteki za pół ceny. */
  buildCost(team: number, kind: BuildingKind): Cost {
    const c = BUILDINGS[kind].cost;
    if (kind !== 'biblioteka' || !((this.players[team]?.libs ?? 0) > 0)) return c;
    const out: Cost = {};
    for (const [r, v] of Object.entries(c) as [Res, number][]) out[r] = Math.ceil(v / 2);
    return out;
  }

  private recountPop() {
    const pop = this.players.map(() => 0), cap = this.players.map(() => 0);
    for (const u of this.units) {
      if (!UNITS[u.type].animal && u.life <= 0) pop[u.team]++;
      if (u.cargo) pop[u.team] += u.cargo.length;
    }
    for (const b of this.buildings) if (b.crew) pop[b.team] += b.crew.length;
    for (const b of this.buildings) if (b.done) cap[b.team] += BUILDINGS[b.kind].pop;
    this.players.forEach((p, t) => { if (cap[t] > 0) cap[t] += p.mods.pop; });
    this.players.forEach((p, t) => { p.pop = pop[t]; p.popCap = Math.min(POP_LIMIT, cap[t]); });
  }

  // ---------- komendy ----------

  command(team: number, c: Command) {
    // po zwycięstwie: zwycięzca może grać dalej na spokojnie
    if (c.t === 'continue') {
      if (this.winners?.includes(team) && !this.endless && this.mode !== 'najazd' && !this.missions?.mission) {
        this.endless = true;
        this.msg(-1, 'Gra toczy się dalej bez rywali: zwiedzaj krainy, oczyść Nawię, poluj na bestie i potwory, rozbudowuj królestwo. Zapis działa jak zwykle.', 'story');
      }
      return;
    }
    if (this.over || team < 0 || team >= this.players.length || this.defeated[team]) return;
    // uciekający w rozsypce nie słuchają rozkazów
    const own = (ids: number[]) => ids.map(id => this.unitById.get(id)).filter((u): u is Unit => !!u && u.team === team && !(u.flee && u.flee > this.time));
    switch (c.t) {
      case 'move': case 'amove': this.groupMove(own(c.ids), c.x, c.y, c.t, c.form); break;
      case 'stop': for (const u of own(c.ids)) this.setOrder(u, IDLE); break;
      case 'garrison': {
        const b = this.bldById.get(c.bld);
        if (!b || b.team !== team || !b.done || !this.crewCap(b)) break;
        for (const u of own(c.ids)) if (this.canCrew(u, b)) this.setOrder(u, { k: 'garrison', bld: b.id });
        break;
      }
      case 'scribe': {
        const b = this.bldById.get(c.bld);
        if (!b || b.team !== team || !b.done || b.kind !== 'biblioteka') break;
        const cap = this.crewCap(b);
        if (this.scribesTaken(b) >= cap) { this.msg(team, `Biblioteka: wszystkie miejsca dla skrybów zajęte (${cap})`, 'warn'); break; }
        if (!this.sendScribe(b)) this.msg(team, 'Biblioteka: nie ma wolnego chłopa, który mógłby zostać skrybą', 'warn');
        break;
      }
      case 'unscribe': {
        // 0.62 (runda 12): wypuszcza jednego skrybę (ostatniego, który wszedł)
        const b = this.bldById.get(c.bld);
        if (!b || b.team !== team || b.kind !== 'biblioteka' || !b.crew?.length) break;
        this.releaseCrew(b, 1);
        break;
      }
      case 'ungarrison': {
        const b = this.bldById.get(c.bld);
        if (b && b.team === team) this.releaseCrew(b);
        break;
      }
      case 'evening': {
        // koniec wieczoru Wielkiej Wojny: raport do kroniki (zapis i pauzę robi serwer albo klient)
        if (!this.war || this.over) break;
        this.war.update(this);
        this.chronicle.session(this, this.war.s.evening, false, this.war.report(this));
        this.war.s.evening++;
        break;
      }
      case 'sortie': {
        const b = this.bldById.get(c.bld);
        if (b && b.team === team && b.crew?.length && BUILDINGS[b.kind].fort) this.sortie(b);
        break;
      }
      case 'seatrade': {
        const port = this.bldById.get(c.bld);
        const who = port && tradePartner(this, team, port);
        if (!port || !who) { this.msg(team, 'Tu nie można handlować: potrzebny port ludu, który nie jest wrogi, albo przystań sojusznika', 'warn'); break; }
        for (const u of own(c.ids)) {
          if (UNITS[u.type].capacity === undefined) continue;
          if (u.cargo?.length) { this.msg(team, `${UNITS[u.type].name}: najpierw wysadź wojsko, potem handluj`, 'warn'); continue; }
          const home = this.tradeHome(u);
          if (!home) { this.msg(team, 'Handel: potrzebna własna przystań (niezablokowana), z której koga będzie kursować', 'warn'); continue; }
          const dock = this.dockFor(port, u);
          if (!dock) { this.msg(team, `Handel: koga nie dopłynie do portu (${who.name})`, 'warn'); continue; }
          this.setOrder(u, { k: 'trade', port: port.id, home: home.id, leg: 0, dx: dock[0], dy: dock[1], trips: 0, earned: 0 });
          this.pathTo(u, dock[0], dock[1]);
        }
        break;
      }
      case 'board': {
        const ship = this.unitById.get(c.ship);
        if (!ship || ship.team !== team || !UNITS[ship.type].capacity) break;
        for (const u of own(c.ids)) if (!UNITS[u.type].ship && !UNITS[u.type].animal && u !== ship) this.setOrder(u, { k: 'board', ship: ship.id });
        break;
      }
      case 'unload':
        for (const u of own(c.ids)) if (UNITS[u.type].capacity) {
          if (c.x < 0) { this.unload(u); continue; }
          // ci, co jeszcze idą na pokład, zostają na brzegu
          for (const v of this.units) if (v.order.k === 'board' && v.order.ship === u.id) this.setOrder(v, IDLE);
          const spot = this.landingSpot(u.team, c.x, c.y, u);
          if (!spot) { if (!this.players[team].ai) this.msg(team, `${UNITS[u.type].name}: nie dopłynie do brzegu w tym miejscu (inne morze albo jezioro)`, 'warn', [c.x, c.y]); continue; }
          const [x, y] = spot;
          this.setOrder(u, { k: 'unload', x, y });
          this.pathTo(u, x, y);
        }
        break;
      case 'attack': {
        const tu = c.unit !== undefined ? this.unitById.get(c.unit) : undefined;
        const tb = c.bld !== undefined ? this.bldById.get(c.bld) : undefined;
        if ((tu && !this.isEnemy(tu.team, team)) || (tb && !this.isEnemy(tb.team, team)) || (!tu && !tb)) break;
        if (this.truce(team, (tu ?? tb)!.team)) { this.truceNote(team, (tu ?? tb)!.team); break; }
        for (const u of own(c.ids)) if (!UNITS[u.type].civil) this.setOrder(u, { k: 'attack', unit: c.unit, bld: c.bld, auto: false });
        break;
      }
      case 'assign': if (RES_LIST.includes(c.res) && Number.isFinite(c.n)) assign(this, team, c.res, Math.max(-50, Math.min(50, Math.round(c.n)))); break;
      case 'retreat': this.players[team].retreat = !!c.on; break;
      case 'rumour': this.legends?.buy(this, team); break;
      case 'crusade': if (Number.isFinite(c.target)) this.legends?.proclaim(this, team, Math.round(c.target)); break;
      case 'pilgrim': if ((c.kind === 's' || c.kind === 't') && Number.isFinite(c.dest)) this.legends?.sendPilgrims(this, team, c.kind, Math.round(c.dest)); break;
      case 'learn': {
        const u = this.unitById.get(c.id), ch = u ? HERO_CHOICE[u.type] : undefined;
        if (!u || u.team !== team || !ch || !ch.includes(c.spell) || u.learn || u.lvl < HERO_CHOICE_LEVEL) break;
        u.learn = c.spell;
        this.msg(team, `${UNITS[u.type].name} poznaje czar: ${SPELLS[c.spell].name}`, 'info', [Math.floor(u.x), Math.floor(u.y)]);
        break;
      }
      case 'rune': {
        const b = this.bldById.get(c.bld), rn = RUNES[c.rune], P = this.players[team];
        if (!b || b.team !== team || b.kind !== 'wieza' || !b.done || !rn) break;
        if (!P.techs.includes('runy')) { this.msg(team, 'Runy: najpierw zbadaj je w wieży magów', 'warn'); break; }
        const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
        const us = this.unitsNear(cx, cy, RUNE_RADIUS + 1).filter(u => u.team === team && u.hp > 0 && u.rune !== c.rune && !UNITS[u.type].gatherer && !UNITS[u.type].civil && !UNITS[u.type].animal
          && !UNITS[u.type].caster && u.life <= 0 && Math.hypot(u.x - cx, u.y - cy) <= RUNE_RADIUS);
        if (!us.length) { this.msg(team, `${rn.name}: przyprowadź żołnierzy pod wieżę (do ${RUNE_RADIUS} kafelków)`, 'warn'); break; }
        let n = 0;
        // 0.63: Runy mistrzowskie: koszt × runeCost
        const rc: Cost = Object.fromEntries(Object.entries(rn.cost).map(([r, v]) => [r, Math.ceil(v! * P.mods.runeCost)]));
        for (const u of us) {
          if (!this.afford(team, rc, true)) break;
          this.pay(team, rc); u.rune = c.rune; n++;
          this.fx(EFFECT.runa, u.x, u.y, 0.6);
        }
        if (n) this.msg(team, `${rn.name} na broni: ${n} ${n === 1 ? 'żołnierz' : 'żołnierzy'}${n < us.length ? ` (na resztę zabrakło surowców: ${costText(rc)} za każdego)` : ''}`, 'info');
        else this.msg(team, `${rn.name}: za mało surowców (${costText(rc)} za każdego żołnierza)`, 'warn');
        break;
      }
      case 'useitem': {
        const u = this.unitById.get(c.id);
        if (!u || u.team !== team || !u.lvl || u.hp <= 0) break;
        const it = u.items[c.slot];
        if (!it || !ITEMS[it].use) break;
        u.items.splice(c.slot, 1);
        if (it === 'mikstura') { u.hp = Math.min(this.maxHpOf(u), u.hp + 350); this.fx(EFFECT.leczenie, u.x, u.y, 1); }
        else if (it === 'eliksir') { u.mana = Math.min(this.maxManaOf(u), u.mana + 100); this.fx(EFFECT.poziom, u.x, u.y, 1); }
        else if (it === 'zwoj') {
          for (const v of this.unitsNear(u.x, u.y, 4.5)) if (v.hp > 0 && this.isEnemy(v.team, team) && !UNITS[v.type].animal && Math.hypot(v.x - u.x, v.y - u.y) <= 3.5) { this.hitUnit(v, damage(90, this.armorOf(v)), u); this.stun(v, 2); }
          this.fx(EFFECT.grom, u.x, u.y, 3.5);
        }
        this.heroStats(u);
        break;
      }
      case 'steward': {
        const want = {} as Record<Res, number>;
        for (const r of RES_LIST) want[r] = Math.max(0, Math.min(500, Math.round(Number(c.want?.[r]) || 0)));
        this.players[team].steward = { on: !!c.on, want, rest: c.rest && RES_LIST.includes(c.rest) ? c.rest : null };
        break;
      }
      case 'capture': {
        const tb = this.bldById.get(c.bld);
        if (!tb || !this.isEnemy(tb.team, team)) break;
        if (this.truce(team, tb.team)) { this.truceNote(team, tb.team); break; }
        if (!this.capturable(tb, team)) { this.msg(team, tb.done ? 'Tego budynku nie da się przejąć' : 'Budowy nie da się przejąć, tylko zburzyć', 'warn'); break; }
        const us = own(c.ids).filter(u => canCapture(u.type));
        if (!us.length) { this.msg(team, 'Budynki przejmuje wojsko (nie chłopi, mnisi ani zwierzęta)', 'warn'); break; }
        for (const u of us) this.setOrder(u, { k: 'attack', bld: tb.id, auto: false, cap: true });
        break;
      }
      case 'gather': {
        const us = own(c.ids);
        // ryby łowią łodzie, wszystko inne chłopi
        const fish = this.world.obj(c.x, c.y) === O.FISH;
        const gatherers = us.filter(u => fish ? UNITS[u.type].fisher : UNITS[u.type].gatherer);
        const others = us.filter(u => !gatherers.includes(u));
        const an = c.animal !== undefined ? this.unitById.get(c.animal) : undefined;
        if (an && (an.team === team || (an.team === this.beastTeam && an.team >= 0)) && UNITS[an.type].animal) {
          if (an.age < UNITS[an.type].animal!.grow) { this.msg(team, `${UNITS[an.type].name} jeszcze nie dorosła`, 'warn'); break; }
          for (const u of gatherers) this.setOrder(u, { k: 'gather', x: Math.floor(an.x), y: Math.floor(an.y), res: 'food', animal: an.id, phase: 'go' });
          break;
        }
        const farm = this.buildings.find(b => b.kind === 'farm' && b.team === team && b.done && c.x >= b.x && c.y >= b.y && c.x < b.x + 3 && c.y < b.y + 3);
        const def = OBJECT_RES[this.world.obj(c.x, c.y)];
        for (const u of gatherers) {
          if (farm) this.setOrder(u, { k: 'gather', x: farm.x + 1, y: farm.y + 1, res: 'food', farm: farm.id, phase: 'go' });
          else if (def) this.setOrder(u, { k: 'gather', x: c.x, y: c.y, res: def.res, phase: 'go' });
        }
        if (others.length) this.groupMove(others, c.x, c.y, 'move');
        break;
      }
      case 'build': {
        const workers = own(c.ids).filter(u => UNITS[u.type].gatherer);
        if (!workers.length || !BUILDINGS[c.kind] || BUILDINGS[c.kind].wall) break;
        const def = BUILDINGS[c.kind];
        if (def.nation) break;
        if (!this.epochOk(team, def.epoch)) { this.msg(team, `${def.name}: potrzebna epoka ${EPOCHS[def.epoch!].name}`, 'warn'); break; }
        if (def.limit && this.buildings.filter(o => o.team === team && o.kind === c.kind).length >= def.limit) { this.msg(team, `Masz już: ${def.name}`, 'warn'); break; }
        if (!this.canPlace(c.kind, c.x, c.y, team)) { this.msg(team, 'Nie można tu budować', 'warn'); break; }
        const bc = this.buildCost(team, c.kind);
        if (!this.afford(team, bc)) break;
        this.pay(team, bc);
        // brama w miejscu własnego muru zastępuje odcinek
        if (def.gate) {
          const wall = this.buildings.find(b => b.kind === 'wall' && b.team === team && b.x === c.x && b.y === c.y);
          if (wall) { wall.hp = 0; this.removeBuilding(wall); this.buildings = this.buildings.filter(b => b !== wall); }
        }
        const b = this.addBuilding(c.kind, team, c.x, c.y, false);
        for (const u of workers) this.setOrder(u, { k: 'build', bld: b.id });
        break;
      }
      case 'wall': {
        const workers = own(c.ids).filter(u => UNITS[u.type].gatherer);
        if (!workers.length) break;
        const cost = BUILDINGS.wall.cost;
        const placed: Building[] = [];
        let poor = false;
        for (const [x, y] of wallLine(c.x0, c.y0, c.x1, c.y1)) {
          if (!this.canPlace('wall', x, y, team)) continue;
          if (!this.afford(team, cost, true)) { poor = true; break; }
          this.pay(team, cost);
          placed.push(this.addBuilding('wall', team, x, y, false));
        }
        if (poor) this.msg(team, `Za mało kamienia na cały mur: postawiono ${placed.length} odcinków`, 'warn');
        else if (!placed.length) { this.msg(team, 'Nie można tu postawić muru', 'warn'); break; }
        // każdy chłop zaczyna od najbliższego odcinka, potem sam przechodzi do następnych
        for (const u of workers) {
          let best = placed[0], bd = Infinity;
          for (const b of placed) { const d = (b.x - u.x) ** 2 + (b.y - u.y) ** 2; if (d < bd) { bd = d; best = b; } }
          if (best) this.setOrder(u, { k: 'build', bld: best.id });
        }
        break;
      }
      case 'help': {
        const b = this.bldById.get(c.bld);
        if (!b || b.team !== team) break;
        if (b.done && b.hp >= b.maxHp && !b.fire) break;
        for (const u of own(c.ids)) if (UNITS[u.type].gatherer) this.setOrder(u, { k: 'build', bld: b.id, rep: b.done });
        break;
      }
      case 'train': {
        const b = this.bldById.get(c.bld);
        if (!b || b.team !== team || !b.done || !BUILDINGS[b.kind].trains?.includes(c.unit)) break;
        const faithUnit = b.kind === 'swiatynia' && this.players[team].faith && FAITHS[this.players[team].faith!].unit === c.unit;
        if (!faithUnit && !canTrain(c.unit, this.players[team].faction) && !(b.fac && canTrain(c.unit, b.fac))) break;
        if (!this.epochOk(team, UNITS[c.unit].epoch)) { this.msg(team, `${UNITS[c.unit].name}: potrzebna epoka ${EPOCHS[UNITS[c.unit].epoch!].name}`, 'warn'); break; }
        if (UNITS[c.unit].hero && this.hasHero(team)) { this.msg(team, 'Możesz mieć tylko jednego bohatera naraz', 'warn'); break; }
        if (b.queue.length >= QUEUE_LIMIT) { this.msg(team, 'Kolejka jest pełna', 'warn'); break; }
        if (!this.unitUnlocked(team, c.unit)) { this.msg(team, `${UNITS[c.unit].name}: najpierw zbadaj ${TECHS[UNITS[c.unit].tech!].name}`, 'warn'); break; }
        const uc = unitCost(c.unit, this.players[team].mods);
        if (!this.afford(team, uc)) break;
        this.pay(team, uc);
        // zapłacony koszt: anulowanie zwraca tyle, ile pobrano (premie mogły się zmienić w międzyczasie)
        if (!b.qc || b.qc.length !== b.queue.length) b.qc = b.queue.map(t => unitCost(t, this.players[team].mods));
        b.qc.push(uc);
        b.queue.push(c.unit);
        break;
      }
      case 'cancel': {
        const b = this.bldById.get(c.bld);
        if (!b || b.team !== team || !b.queue.length) break;
        const paid = b.qc && b.qc.length === b.queue.length ? b.qc.pop()! : null;
        const ut = b.queue.pop()!;
        this.pay(team, paid ?? unitCost(ut, this.players[team].mods), -1);
        if (!b.queue.length) b.qt = 0;
        break;
      }
      case 'rally': {
        const b = this.bldById.get(c.bld);
        if (b && b.team === team) b.rally = [c.x, c.y];
        break;
      }
      case 'research': {
        const b = this.bldById.get(c.bld), tech = TECHS[c.tech];
        const P = this.players[team];
        if (!b || b.team !== team || !b.done || !tech || !BUILDINGS[b.kind].research?.includes(c.tech) || b.research) break;
        if (P.techs.includes(c.tech) || this.buildings.some(o => o.team === team && o.research === c.tech)) break;
        if (tech.req && !P.techs.includes(tech.req)) { this.msg(team, `Najpierw: ${TECHS[tech.req].name}`, 'warn'); break; }
        if (tech.faith && P.faith !== tech.faith) break;
        if (tech.faction && P.faction !== tech.faction) break;
        // doktryna albo wybór albo–albo: jedna z grupy na całą grę (także gdy inna z grupy jest właśnie badana)
        if (tech.group) {
          const other = P.techs.find(x => TECHS[x].group === tech.group) ?? this.buildings.find(o => o.team === team && o.research && TECHS[o.research].group === tech.group)?.research;
          if (other) { this.msg(team, tech.group.startsWith('w_') ? `${tech.name}: wybrano już ${TECHS[other].name} (albo–albo)` : `${tech.name}: doktrynę z tej epoki już wybrano`, 'warn'); break; }
        }
        if (!this.epochOk(team, tech.epoch)) { this.msg(team, `${tech.name}: potrzebna epoka ${EPOCHS[tech.epoch!].name}`, 'warn'); break; }
        {
          const tn = techNeeds(this, team, c.tech).filter(n => !n.ok);
          if (tn.length) { this.msg(team, `${tech.name}: jeszcze nie: ${tn.map(n => n.text).join('; ')}`, 'warn'); break; }
        }
        if (tech.era) {
          if (tech.era !== epochOf(P) + 1) break;
          const miss = eraNeeds(this, team, tech.era).filter(n => !n.ok);
          if (miss.length) { this.msg(team, `Jeszcze nie: ${miss.map(n => n.text).join('; ')}`, 'warn'); break; }
        }
        if (!this.afford(team, tech.cost)) break;
        this.pay(team, tech.cost);
        b.research = c.tech; b.rt = 0;
        break;
      }
      case 'unresearch': {
        const b = this.bldById.get(c.bld);
        if (!b || b.team !== team || !b.research) break;
        this.pay(team, TECHS[b.research].cost, -1);
        b.research = null; b.rt = 0;
        break;
      }
      case 'diplo': {
        // dyplomacja tylko między ludźmi w trybach każdy na każdego
        if (this.mode !== 'podboj' && this.mode !== 'bitwa') break;
        const to = c.to;
        if (to === team || !this.players[to] || this.defeated[to]) break;
        if (this.players[to].bot) { if (c.ally) this.msg(team, `${this.names[to]} nie zawiera sojuszy`, 'warn'); break; }
        if (this.players[to].ai) break;
        const before = this.friends(team, to);
        this.allied[team][to] = !!c.ally;
        const after = this.friends(team, to);
        if (c.ally && !after) {
          this.msg(to, `${this.names[team]} proponuje sojusz (Dyplomacja: odpowiedz „Sojusz”)`, 'info');
          this.msg(team, `Zaproponowano sojusz: ${this.names[to]}`);
        } else if (!before && after) this.msg(-1, `Sojusz: ${this.names[team]} i ${this.names[to]}`, 'info');
        else if (before && !after) { this.allied[to][team] = false; this.msg(-1, `${this.names[team]} zrywa sojusz z ${this.names[to]}!`, 'alert'); this.legends?.allianceBroken(this, team, to); }
        this.updateVision();
        this.checkVictory();
        break;
      }
      case 'tribute': {
        const to = c.to, amount = Math.floor(Number(c.amount));
        const N = this.nations?.of(to);
        if (to === team || !this.players[to] || (!N && !this.contender(to)) || this.defeated[to] || !RES_LIST.includes(c.res) || !(amount > 0)) break;
        const P = this.players[team];
        const give = Math.min(amount, Math.floor(P.res[c.res]));
        if (give <= 0) { this.msg(team, `Za mało ${RES_GENITIVE[c.res]}`, 'warn'); break; }
        if (N) { if (N.gone) break; P.res[c.res] -= give; this.nations!.gift(this, N, team, c.res, give); break; }
        P.res[c.res] -= give; this.players[to].res[c.res] += give;
        if (give >= 100) this.deed(team, 'handel', 1);
        this.msg(to, `${this.names[team]} przysyła trybut: ${give} ${RES_GENITIVE[c.res]}`, 'info');
        this.msg(team, `Wysłano trybut: ${give} ${RES_GENITIVE[c.res]} dla ${this.names[to]}`);
        break;
      }
      case 'cast': {
        // z kilku zaznaczonych czarodziejów rzuca ten, kto ma manę i czar gotowy
        let u = this.unitById.get(c.id);
        if (c.ids?.length) {
          const tx = Number(c.x ?? u?.x ?? 0), ty = Number(c.y ?? u?.y ?? 0);
          const ok = c.ids.map(id => this.unitById.get(id)).filter((v): v is Unit => !!v && v.team === team && v.hp > 0 && this.spellsOf(v).includes(c.spell))
            .filter(v => v.mana >= SPELLS[c.spell].mana && v.scd[this.spellsOf(v).indexOf(c.spell)] <= 0)
            .sort((a, b) => Math.hypot(a.x - tx, a.y - ty) - Math.hypot(b.x - tx, b.y - ty));
          if (ok[0]) u = ok[0];
        }
        const spells = u && u.team === team ? this.spellsOf(u) : undefined;
        const idx = spells ? spells.indexOf(c.spell) : -1;
        if (!u || idx < 0) break;
        const sp = SPELLS[c.spell];
        if (u.scd[idx] > 0) { this.msg(team, `${sp.name}: odnowi się za ${Math.ceil(u.scd[idx])} s`, 'warn'); break; }
        if (u.mana < sp.mana) { this.msg(team, `Za mało many: ${sp.name} kosztuje ${sp.mana}`, 'warn'); break; }
        if (sp.target === 'self') { this.castNow(u, c.spell, u.x, u.y); break; }
        if (sp.target === 'unit') {
          const t = c.unit !== undefined ? this.unitById.get(c.unit) : undefined;
          if (!t || t.hp <= 0 || !this.isEnemy(t.team, team) || UNITS[t.type].animal) { this.msg(team, `${sp.name}: wskaż wroga`, 'warn'); break; }
          this.setOrder(u, { k: 'cast', spell: c.spell, x: Math.floor(t.x), y: Math.floor(t.y), unit: t.id });
          break;
        }
        const x = Math.floor(Number(c.x)), y = Math.floor(Number(c.y));
        if (!this.world.inBounds(x, y)) break;
        this.setOrder(u, { k: 'cast', spell: c.spell, x, y });
        break;
      }
      case 'trade': {
        const b = this.bldById.get(c.bld), P = this.players[team];
        if (!b || b.team !== team || b.kind !== 'market' || !b.done || !TRADE_RES.includes(c.res)) break;
        const price = this.market[c.res];
        if (c.buy) {
          const cost = this.quote(team, price).buy;
          if (P.res.gold < cost) { this.msg(team, `Za mało złota: ${TRADE_LOT} ${RES_GENITIVE[c.res]} kosztuje ${cost}`, 'warn'); break; }
          P.res.gold -= cost; P.res[c.res] += TRADE_LOT;
          this.market[c.res] = Math.min(500, price * 1.06);
        } else {
          if (P.res[c.res] < TRADE_LOT) { this.msg(team, `Za mało ${RES_GENITIVE[c.res]} na sprzedaż (potrzeba ${TRADE_LOT})`, 'warn'); break; }
          P.res[c.res] -= TRADE_LOT; P.res.gold += this.quote(team, price).sell;
          this.market[c.res] = Math.max(25, price / 1.06);
        }
        this.deed(team, 'handel', 1);
        break;
      }
      case 'buyitem': {
        const b = this.bldById.get(c.bld), it = ITEMS[c.item];
        const shop = b && (b.kind === 'market' ? MARKET_ITEMS : b.kind === 'wieza' ? TOWER_ITEMS : []);
        if (!b || b.team !== team || !b.done || !it || !shop?.includes(c.item)) break;
        const h = this.heroOf(team);
        if (!h) { this.msg(team, 'Przedmiot może nosić tylko bohater: wyszkol go w zamku', 'warn'); break; }
        if (h.items.length >= HERO_SLOTS) { this.msg(team, `Bohater ma już ${HERO_SLOTS} przedmioty`, 'warn'); break; }
        const price = this.itemCost(c.item);
        if (!this.afford(team, price)) break;
        this.pay(team, price);
        this.giveItem(h, c.item);
        break;
      }
      case 'choose': {
        if (this.nations && this.contender(team)) this.nations.choose(this, team, c.nation, c.option);
        break;
      }
      case 'decide': {
        if (this.director && this.contender(team)) this.director.decide(this, team, c.id, c.option);
        break;
      }
      case 'path': {
        const P = this.players[team], i = PATH_LIST.indexOf(c.path);
        if (i < 0 || P.dev.pts <= 0 || P.dev.lv[i] >= pathCap(epochOf(P))) break;
        P.dev.pts--; P.dev.lv[i]++;
        this.applyMods(team);
        this.recountPop();
        if (!P.bot) this.msg(team, `${PATHS[c.path].name}: poziom ${P.dev.lv[i]}`);
        break;
      }
      case 'tournament': if (this.contender(team) && this.places && epochOf(this.players[team]) >= 1) this.places.tourney(this, team); break;
      case 'buymap': if (this.contender(team) && this.places) this.places.buyMap(this, team); break;
      case 'expedition': if (this.contender(team) && this.places) this.places.expedition(this, team, c.id, c.dest, c.ids ?? []); break;
      case 'scholars': if (this.places && typeof c.trophy === 'string') this.places.scholarsGo(this, team, c.trophy); break;
      case 'faith': if (this.contender(team) && this.buildings.some(b => b.team === team && b.kind === 'swiatynia' && b.done)) chooseFaith(this, team, c.f); break;
      case 'patron': this.choosePatron(team, c.id); break;
      case 'pray': this.pray(team, Number(c.x), Number(c.y)); break;
      case 'marry': if (this.contender(team)) marry(this, team, c.nation); break;
      case 'heir': {
        const d = this.players[team].dyn;
        if (!d || d.heir === c.id || !d.kids.some(k => k.id === c.id)) break;
        d.heir = c.id; d.heirSince = this.time;
        if (!this.players[team].bot) this.msg(team, `Dziedzic: ${d.kids.find(k => k.id === c.id)!.name}. Przygotowanie do rządów potrwa 3 minuty.`);
        break;
      }
      case 'volley': {
        const P = this.players[team];
        if (!P.mods.volley || this.time < (P.volleyAt ?? 0)) break;
        const archers = own(c.ids).filter(u => volleyable(u.type));
        if (!archers.length) break;
        for (const u of archers) { u.bAtk = Math.max(u.bAtk, VOLLEY_TIME); u.cd = 0; }
        P.volleyAt = this.time + VOLLEY_CD;
        this.fx(EFFECT.okrzyk, archers[0].x, archers[0].y, 0);
        break;
      }
      case 'stance': {
        const s = c.s === 1 || c.s === 2 ? c.s : 0;
        for (const u of own(c.ids)) { u.stance = s; u.ax = Math.floor(u.x); u.ay = Math.floor(u.y); }
        break;
      }
      case 'patrol': {
        for (const u of own(c.ids)) if (!UNITS[u.type].civil && !UNITS[u.type].gatherer) {
          this.setOrder(u, { k: 'patrol', x: c.x, y: c.y, bx: Math.floor(u.x), by: Math.floor(u.y) });
        }
        break;
      }
      case 'guard': {
        const tu = c.unit !== undefined ? this.unitById.get(c.unit) : undefined;
        const tb = c.bld !== undefined ? this.bldById.get(c.bld) : undefined;
        if ((!tu && !tb) || (tu && !this.friends(tu.team, team)) || (tb && !this.friends(tb.team, team))) break;
        for (const u of own(c.ids)) if (!UNITS[u.type].civil && !UNITS[u.type].gatherer && u.id !== c.unit) this.setOrder(u, { k: 'guard', unit: c.unit, bld: c.bld });
        break;
      }
      case 'war': {
        const N = this.nations?.of(c.nation);
        if (N && !N.gone && this.contender(team) && !this.nations!.hostile(N, team)) this.nations!.declareWar(this, N, team);
        break;
      }
      case 'dropitem': {
        const u = this.unitById.get(c.id);
        if (!u || u.team !== team || !UNITS[u.type].hero || !u.items[c.slot]) break;
        const [kind] = u.items.splice(c.slot, 1);
        this.loot.push({ id: this.nextId++, kind, x: Math.floor(u.x), y: Math.floor(u.y) });
        this.heroStats(u);
        break;
      }
    }
  }

  // ---------- reżyser i wydarzenia: pomocnicy ----------

  newId(): number { return this.nextId++; }
  canAfford(team: number, c: Cost): boolean { const P = this.players[team]; return RES_LIST.every(r => (c[r] ?? 0) <= P.res[r]); }
  /** Jarmark: kupno taniej, sprzedaż drożej, przedmioty o 30% tańsze. */
  /** Ceny targu dla drużyny (jarmark i premia handlowa, bez zarobku na kupnie i sprzedaży w kółko). */
  quote(team: number, price: number) { return tradeQuote(price, !!this.director?.active('jarmark', this.time), this.players[team]?.mods.trade ?? 0); }
  fairBuy(team = -1) { return (this.director?.active('jarmark', this.time) ? 0.85 : 1) * (1 - (this.players[team]?.mods.trade ?? 0)); }
  fairSell(team = -1) { return (this.director?.active('jarmark', this.time) ? 1.15 : 1) * (1 + (this.players[team]?.mods.trade ?? 0)); }
  /** Czy drużyna jest już w epoce wymaganej przez budynek, jednostkę albo badanie (obóz, Horda i bestie bez ograniczeń). */
  epochOk(team: number, need: number | undefined): boolean {
    const P = this.players[team];
    return !need || (P.ai && !P.bot) || epochOf(P) >= need;
  }
  /** Czyn w ścieżce rozwoju (tylko gracze i komputerowi rywale). */
  deed(team: number, path: PathId, amount: number) {
    const P = this.players[team];
    if (!P || !this.contender(team)) return;
    if (path === 'wiara' && P.dyn?.ruler.traits.includes('pobozny')) amount *= 1.5;
    amount *= P.mods.deeds ?? 1;
    if (addDeed(P.dev, path, amount) && !P.bot) this.msg(team, `Czyny: ${PATHS[path].name} daje punkt rozwoju (do rozdania: ${P.dev.pts}). Okno „Rozwój”.`, 'info');
  }
  /** Epoka drużyny. */
  eraOf(team: number): number { return this.players[team] ? epochOf(this.players[team]) : 0; }
  /** Płaci koszt, gdy stać drużynę (z komunikatem o brakach); false, gdy nie stać. */
  payIf(team: number, c: TechCost): boolean { if (!this.afford(team, c)) return false; this.pay(team, c); return true; }
  /** 0.63: mnożnik soli z żup i kog (tempo rozwoju; brak `salt`: jak księgi). */
  saltPace(): number { return this.techPace.salt ?? this.techPace.rare; }
  /** 0.63: trofeum dla drużyny (raz; false, gdy już je ma albo nie jest rywalem). Nie jest zużywane. */
  giveTrophy(team: number, id: TrophyId, how: string): boolean {
    const P = this.players[team];
    if (!P || !this.contender(team) || (P.trophies ??= []).includes(id)) return false;
    P.trophies.push(id);
    const T = TROPHIES[id], tech = TECHS[T.tech], home = techHome(T.tech);
    this.story(team, `Trofeum: ${T.name} (${how})! Odblokowuje badanie: ${tech.name} (${home ? BUILDINGS[home].name + ', ' : ''}epoka Korona).`, -1, 'story');
    this.deed(team, 'wojna', 3);
    return true;
  }
  itemCost(item: ItemId): Cost {
    const c = ITEMS[item].cost ?? {}, k = this.director?.active('jarmark', this.time) ? 0.7 : 1;
    return Object.fromEntries(Object.entries(c).map(([r, v]) => [r, Math.round(v! * k)]));
  }
  /** Bohater dostaje poziomy według zebranego doświadczenia (wędrowny bohater przychodzi doświadczony). */
  levelHero(u: Unit) {
    while (u.lvl < HERO_MAX_LEVEL && u.xp >= HERO_XP[u.lvl]) u.lvl++;
    this.heroStats(u); u.hp = u.maxHp; u.mana = this.maxManaOf(u);
  }

  // ---------- ludy niezależne: pomocnicy ----------

  /** Wpis kroniki (opowieść) dla gracza (−1: dla wszystkich). */
  story(team: number, text: string, nation: number, kind: GameMessage['kind'] = 'story', at?: [number, number]) {
    this.messages.push({ text, t: this.time, kind: kind === 'info' ? 'story' : kind, team, x: at?.[0], y: at?.[1], n: nation });
    if (!this.chronicle.posting && (kind === 'story' || kind === 'info')) this.chronicle.news(this, team, text, at);
    if (this.messages.length > 300) this.messages.splice(0, this.messages.length - 150);
  }
  spawnUnits(team: number, x: number, y: number, list: [UnitType, number][]): Unit[] { const us = this.spawnGroup(team, x, y, list); this.recountPop(); return us; }
  vanish(u: Unit) { this.vanished.add(u.id); u.hp = 0; }
  transfer(u: Unit, team: number) {
    u.team = team; u.hx = Math.floor(u.x); u.hy = Math.floor(u.y);
    this.setOrder(u, IDLE);
    this.recountPop();
  }
  /** Płaskie miejsce na ląd w pobliżu (x, y) albo null. */
  spotFor(x: number, y: number, half = 2): [number, number] | null { return this.findSpawn(x, y, 6, half); }
  /** Miejsce w Nawii (dla jej budowli). */
  /** Efekt powstania z martwych. */
  raise(x: number, y: number) { this.fx(EFFECT.przyzwanie, x, y, 1); }
  placeRelic(kind: ArtifactId, x: number, y: number) { this.relics.push({ id: this.nextId++, kind, x, y }); }
  nawiaSpot(x: number, y: number, maxR: number, half: number): [number, number] | null { return this.findSpawn(x, y, maxR, half, true); }
  reachableFrom(a: [number, number], b: [number, number]): boolean { return this.reachable(a[0], a[1], b[0], b[1]); }
  /** Blokada przystani: wrogi okręt wojenny (galera, okręt z katapultą) w promieniu 9 kafelków. */
  blockaded(b: Building): boolean {
    const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
    return this.unitsNear(cx, cy, 9).some(v => v.hp > 0 && UNITS[v.type].ship && UNITS[v.type].ranged && this.isEnemy(v.team, b.team) && Math.hypot(v.x - cx, v.y - cy) <= 9);
  }
  /** Otwarte morze w odległości r0..r1 od punktu, połączone wodą z brzegiem przy punkcie (dla piratów). */
  seaSpotNear(x: number, y: number, r0: number, r1: number): [number, number] | null {
    const w = this.world, home = freeTilesAround(w, x, y, 1, 8, NAVAL)[0];
    if (!home) return null;
    for (let tries = 0; tries < 30; tries++) {
      const a = this.rnd() * Math.PI * 2, r = r0 + this.rnd() * (r1 - r0);
      const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r);
      let open = true;
      for (let dy = -1; dy <= 1 && open; dy++) for (let dx = -1; dx <= 1 && open; dx++) open = w.sailCost(px + dx, py + dy) > 0;
      if (!open) continue;
      const p = findPath(w, px, py, home[0], home[1], 20000, NAVAL);
      if (p.length && Math.hypot(p[p.length - 2] - home[0], p[p.length - 1] - home[1]) < 2) return [px, py];
    }
    return null;
  }
  /** Czy da się dojść lądem (zgrubna siatka, gdy jest; inaczej A*). */
  landReach(a: [number, number], b: [number, number]): boolean {
    const r = this.coarse?.reach(Math.floor(a[0]), Math.floor(a[1]), Math.floor(b[0]), Math.floor(b[1]));
    return r === undefined || r === null ? this.reachable(Math.floor(a[0]), Math.floor(a[1]), Math.floor(b[0]), Math.floor(b[1])) : r;
  }
  /** Usuwa drzewa i kamienie wokół miejsca (oprócz złota). */
  clearAround(x: number, y: number, r: number) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (OBJECT_RES[this.world.obj(x + dx, y + dy)]?.res !== 'gold') this.world.setObj(x + dx, y + dy, O.NONE);
  }
  dropItem(kind: ItemId, x: number, y: number) { this.loot.push({ id: this.nextId++, kind, x, y }); }
  /** Uroczystość przy zamku (efekt na ekranie). */
  festive(team: number) {
    const th = this.buildings.find(b => b.team === team && b.kind === 'townhall' && b.done);
    if (th) this.fx(EFFECT.poziom, th.x + 1.5 + (this.rnd() - 0.5) * 4, th.y + 1.5 + (this.rnd() - 0.5) * 4, 1);
  }
  /** Awans o jeden stopień (turniej). */
  promote(u: Unit) {
    if (u.rank >= 3) return;
    u.rank++; u.xp = Math.max(u.xp, RANKS[u.rank].kills);
    const nm = this.maxHpOf(u); u.hp += nm - u.maxHp; u.maxHp = nm;
  }
  /** Powrót z wyprawy: jednostki stają przy zamku. */
  welcomeBack(team: number, us: Unit[]) {
    const home = this.homeOf(team) ?? this.spawns[team] ?? [this.world.size / 2, this.world.size / 2];
    const spots = reachableTilesAround(this.world, Math.floor(home[0]) + 3, Math.floor(home[1]) + 3, us.length, 12, this.passMask(team));
    us.forEach((u, i) => {
      const [x, y] = spots[i] ?? [Math.floor(home[0]), Math.floor(home[1])];
      u.x = x + 0.5; u.y = y + 0.5; u.z = this.world.surface(u.x, u.y); u.lastX = u.x; u.lastY = u.y;
      u.order = IDLE; u.path = []; u.pathIndex = 0; u.goal = -1; u.stuck = 0; u.blocked = 0;
      if (u.lvl) { while (u.lvl < HERO_MAX_LEVEL && u.xp >= HERO_XP[u.lvl]) u.lvl++; this.heroStats(u); }
      this.units.push(u); this.unitById.set(u.id, u);
    });
    this.recountPop();
  }
  /**
   * Tarcza nieobecnych (Korona): budowle drużyn, których władcy od dawna są poza grą, dostają tylko część obrażeń
   * i rzadziej się zapalają. Ustawia serwer świata; nie trafia do zapisu.
   */
  wards = new Set<number>();
  /** Kiedy (czas gry) wróg ostatnio uderzył w budowle drużyny: tarcza nie włącza się w trakcie walki. */
  hurtAt: number[] = [];
  /** Nacisk innych rodów: obrażenia przy siedzibie i budowlach, wygasające (połowa po ok. minucie): [wartość, czas]. */
  press: [number, number][] = [];
  /** Dodaje obrażenia do nacisku drużyny. */
  pressOn(team: number, dmg: number) { this.press[team] = [this.pressOf(team) + dmg, this.time]; }
  /** Bieżący nacisk (wygasa wykładniczo, stała 90 s). */
  pressOf(team: number): number { const p = this.press[team]; return p ? p[0] * Math.exp(-(this.time - p[1]) / 90) : 0; }
  /**
   * Ród naprawdę atakowany: co najmniej ok. 150 obrażeń od innych rodów w ostatnich minutach przy siedzibie albo budowlach.
   * Jedna rana chłopa w polu nie wystarcza (wcześniej blokowała rozejm nowych władców i wyprawy).
   */
  underAttack(team: number): boolean { return this.pressOf(team) >= PRESS_SIEGE; }
  shieldUntil: number[] = [];
  /** Kto ostatnio uderzył w budowle drużyny i kiedy (komputer mści się na nim w pierwszej kolejności). */
  raidedBy: ([number, number] | undefined)[] = [];
  /** Namiestnicy rozłączonych graczy (gra sieciowa; nie trafiają do zapisu). */
  keepers = new Map<number, SkirmishAI>();
  /** lord: pełny przeciwnik komputerowy (Korona: ród bez władcy), nie tylko namiestnik, który się broni. */
  setKeeper(team: number, on: boolean, lord = false) {
    const cur = this.keepers.get(team);
    if (!on || (cur && cur.keeper === lord)) this.keepers.delete(team);
    if (!on) return;
    if (this.keepers.has(team) || !this.players[team] || this.players[team].bot || this.defeated[team]) return;
    const k = new SkirmishAI(team, 'sredni', (this.world.gen.seedNum ^ Math.floor(this.time * 1000)) >>> 0);
    k.keeper = !lord;
    k.delay(lord ? Math.max(this.peaceUntil, this.time + 240) : 1e9);
    this.keepers.set(team, k);
  }
  /** Drużyna buntowników przy sporze o tron (wroga wszystkim). */
  rebel = -1;
  rebelTeam(): number { return this.rebel >= 0 ? this.rebel : this.beastTeam; }
  /** Jednostka przechodzi na stronę innej drużyny (bunt). */
  convert(u: Unit, team: number) {
    u.team = team; u.order = IDLE; u.path = []; u.pathIndex = 0; u.moving = false; u.stance = 0;
    u.maxHp = this.maxHpOf(u); u.hp = Math.min(u.hp, u.maxHp);
    this.recountPop();
  }

  homeOf(team: number): [number, number] | null {
    const th = this.buildings.find(b => b.team === team && b.kind === 'townhall');
    if (th) return [th.x + 1, th.y + th.size + 1];
    const u = this.units.find(v => v.team === team);
    return u ? [Math.floor(u.x), Math.floor(u.y)] : this.spawns[team] ?? null;
  }
  tryPay(team: number, c: Cost): boolean { if (!this.afford(team, c)) return false; this.pay(team, c); return true; }
  grantTech(team: number, tech: TechId) {
    const P = this.players[team];
    if (P.techs.includes(tech)) return;
    P.techs.push(tech); this.applyMods(team);
  }
  giveItemTo(team: number, item: ItemId) {
    const h = this.heroOf(team);
    if (h && h.items.length < HERO_SLOTS) { this.giveItem(h, item); return; }
    const home = this.homeOf(team);
    if (home) { this.loot.push({ id: this.nextId++, kind: item, x: home[0], y: home[1] }); this.msg(team, `${ITEMS[item].name} czeka przed zamkiem na bohatera`, 'info', home); }
  }
  /** Odsłania legowiska artefaktów (mapa z kroniki albo od beduinów). */
  revealRelics(team: number) {
    const v = this.visions[team];
    for (const r of this.relics) {
      if (v) v.exploreDisc(r.x, r.y, 6);
      this.story(team, `Na mapie: ${ARTIFACTS[r.kind].name} (${r.x}, ${r.y})`, -1, 'story', [r.x, r.y]);
    }
  }
  /** Czary jednostki: bohater (trzy własne i czwarty z wyboru), czarodziej (zbadane w wieży magów). */
  spellsOf(u: Unit): SpellId[] {
    const d = UNITS[u.type];
    if (d.hero) return u.learn ? [...d.hero, u.learn] : d.hero;
    if (d.caster) { const T = this.players[u.team].techs; return TOWER_SPELLS.filter(([t]) => T.includes(t)).map(([, sp]) => sp); }
    return [];
  }
  /** Ogłuszenie albo kamień; bossy otrząsają się trzy razy szybciej. */
  stun(v: Unit, s: number) {
    if (UNITS[v.type].boss) s /= 3;
    v.bStun = Math.max(v.bStun ?? 0, s); v.moving = false; v.path = []; v.pathIndex = 0;
  }
  /** Czarodziej sam rzuca czar, gdy jest okazja (leczenie rannych, ogień w skupisko, kamień na silnego wroga). */
  private autoCast(u: Unit) {
    const o = u.order;
    if (o.k === 'move' || o.k === 'cast' || u.bStun) return;
    const spells = this.spellsOf(u);
    if (!spells.length) return;
    const ready = (sp: SpellId) => u.mana >= SPELLS[sp].mana && u.scd[spells.indexOf(sp)] <= 0;
    const near = this.unitsNear(u.x, u.y, 9).filter(v => v.hp > 0 && !UNITS[v.type].animal);
    const foes = near.filter(v => this.isEnemy(v.team, u.team) && !(this.time < this.peaceUntil && this.contender(v.team) && this.contender(u.team)));
    const pick = (sp: SpellId): [number, number, number?] | null => {
      const S = SPELLS[sp], inR = (v: Unit) => Math.hypot(v.x - u.x, v.y - u.y) <= S.range;
      if (sp === 'leczenie') {
        const hurt = near.filter(v => this.friends(v.team, u.team) && v.hp < v.maxHp * 0.6 && inR(v));
        let best: Unit | null = null, bn = 0;
        for (const v of hurt) { const n = hurt.filter(w => Math.hypot(w.x - v.x, w.y - v.y) <= S.radius).length; if (n > bn) { bn = n; best = v; } }
        return best && (bn >= 2 || (best.lvl > 0 && best.hp < best.maxHp * 0.4)) ? [best.x, best.y] : null;
      }
      if (sp === 'kula' || sp === 'burza') {
        let best: Unit | null = null, bn = 0;
        for (const v of foes) { if (!inR(v)) continue; const n = foes.filter(w => Math.hypot(w.x - v.x, w.y - v.y) <= S.radius).length; if (n > bn) { bn = n; best = v; } }
        return best && bn >= 3 ? [best.x, best.y] : null;
      }
      if (sp === 'kamien') {
        const t = foes.filter(v => inR(v) && !v.bStun && !v.air && (v.maxHp >= 300 || v.lvl > 0)).sort((a, b) => b.maxHp - a.maxHp)[0];
        return t ? [t.x, t.y, t.id] : null;
      }
      return null;
    };
    for (const sp of ['leczenie', 'kamien', 'burza', 'kula'] as SpellId[]) {
      if (!spells.includes(sp) || !ready(sp)) continue;
      const t = pick(sp);
      if (!t) continue;
      const prev = o;
      this.castNow(u, sp, t[0], t[1], t[2]);
      // po czarze wraca do tego, co robił (marsz z atakiem, patrol, straż)
      if (prev.k !== 'idle' && prev.k !== 'attack') this.setOrder(u, prev);
      return;
    }
  }

  /** Miejsca odpoczynku: zamek, koszary, stajnia i świątynia (leczą stojących w pobliżu). */
  static readonly REST = new Set<BuildingKind>(['townhall', 'barracks', 'stable', 'swiatynia']);
  /** Odwrót rannych: poniżej 30% zdrowia żołnierz wraca do najbliższego miejsca odpoczynku i czeka do 85%. */
  private updateRetreat() {
    if (this.steps % 30 !== 11) return;
    for (const u of this.units) {
      if (u.hp <= 0) continue;
      const P = this.players[u.team], d = UNITS[u.type];
      if (u.ret) {
        if (u.hp >= u.maxHp * 0.85 || !P.retreat) u.ret = 0;
        continue;
      }
      if (!P.retreat || d.gatherer || d.civil || d.animal || d.beast || u.life > 0 || u.hp >= u.maxHp * 0.3) continue;
      if (u.order.k !== 'attack' && u.order.k !== 'amove' && u.order.k !== 'patrol' && u.order.k !== 'guard') continue;
      let best: Building | null = null, bd = Infinity;
      for (const b of this.buildings) {
        if (b.team !== u.team || !b.done || !Game.REST.has(b.kind)) continue;
        const dd = Math.hypot(b.x - u.x, b.y - u.y);
        if (dd < bd) { bd = dd; best = b; }
      }
      if (!best || bd < 4) continue;
      u.ret = 1;
      this.groupMove([u], best.x + Math.floor(best.size / 2), best.y + best.size + 1, 'move');
      if (this.time - this.lastRetreatMsg[u.team] > 20) { this.lastRetreatMsg[u.team] = this.time; this.msg(u.team, `Ranny ${d.name.toLowerCase()} wycofuje się na odpoczynek`, 'info', [Math.floor(u.x), Math.floor(u.y)]); }
    }
  }
  private lastRetreatMsg: number[] = [];

  /** Czy u może zaatakować v: w lecącego smoka trafiają tylko strzelcy. */
  /** Komputerowy gracz drużyny (stan ataku: dla pogłosek). */
  botOf(team: number): { target: number; attackAt: number } | undefined { const b = this.bots.find(x => x.team === team); return b ? { target: b.targetTeam, attackAt: b.nextAttack } : undefined; }
  canHit(u: Unit, v: Unit): boolean {
    const d = UNITS[u.type];
    // statek dosięgną tylko strzelcy i inne statki; okręt nie walczy wręcz na lądzie
    return !d.siegeOnly && (!v.air || !!d.ranged) && (!UNITS[v.type].ship || !!d.ranged || !!d.ship);
  }
  /** Najdalsza epoka wśród władców (siła dziczy rośnie razem z nimi). */
  maxEpoch(): number { return Math.max(0, ...this.players.filter((_, t) => this.contender(t)).map(p => epochOf(p))); }
  /** Cel dla ognia smoka: najbliższy wrogi budynek, a gdy go brak, jednostka. */
  flameTarget(u: Unit, r: number): [number, number] | null {
    let best: [number, number] | null = null, bd = r;
    for (const b of this.buildingsNear(u.x, u.y, r)) {
      if (!this.isEnemy(b.team, u.team) || b.hp <= 0) continue;
      const d = distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size);
      if (d < bd) { bd = d; best = [b.x + b.size / 2, b.y + b.size / 2]; }
    }
    if (best) return best;
    for (const v of this.unitsNear(u.x, u.y, r)) {
      if (v.hp <= 0 || !this.isEnemy(v.team, u.team) || UNITS[v.type].animal) continue;
      const d = Math.hypot(v.x - u.x, v.y - u.y);
      if (d < bd) { bd = d; best = [v.x, v.y]; }
    }
    return best;
  }
  /** Ognisty oddech smoka w punkt (obrażenia obszarowe, pali budynki). */
  breathe(u: Unit, tx: number, ty: number) {
    const d = UNITS[u.type], dist = Math.hypot(tx - u.x, ty - u.y);
    this.projectiles.push({ sx: u.x, sy: u.y, sz: u.z + 2.5, tx, ty, tz: this.world.surface(tx, ty), dmg: d.atk, t: 0, dur: 0.2 + dist / 9, team: u.team, from: u.id, kind: 1, splash: d.splash ?? 1.5 });
  }

  /** Wolne, osiągalne miejsce w pierścieniu wokół punktu. */
  spotNear(x: number, y: number, r0: number, r1: number): [number, number] | null {
    for (let tries = 0; tries < 40; tries++) {
      const a = this.rnd() * Math.PI * 2, r = r0 + this.rnd() * (r1 - r0);
      const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r);
      if (px < 4 || py < 4 || px >= this.world.size - 4 || py >= this.world.size - 4) continue;
      const p = this.findSpawn(px, py, 4, 1);
      if (p && this.reachable(x, y, p[0], p[1])) return p;
    }
    return null;
  }
  /** Miejsce przy skraju lądu, skąd przyjeżdżają karawany: od brzegu mapy w stronę środka do pierwszego lądu. */
  edgeSpot(r: number): [number, number] | null {
    const S = this.world.size, c = S / 2, a = r * Math.PI * 2;
    const ex = c + Math.cos(a) * (S / 2 - 12), ey = c + Math.sin(a) * (S / 2 - 12);
    for (let k = 0; k < 14; k++) {
      const f = k / 14, x = Math.round(ex + (c - ex) * f), y = Math.round(ey + (c - ey) * f);
      const p = this.findSpawn(x, y, 6, 1);
      // na wielkich mapach zgrubna siatka (pełne A* przez pół mapy trwało nawet setki ms)
      if (p && (!this.spawns[0] || this.landReach([this.spawns[0][0] + 3, this.spawns[0][1] + 3], p))) return p;
    }
    return null;
  }
  /** Miejsce na osadę ludu: z dala od baz, legowisk i innych osad. */
  findSettlement(taken: [number, number][]): [number, number] | null {
    const w = this.world;
    for (let tries = 0; tries < 400; tries++) {
      const x = 16 + Math.floor(this.rnd() * (w.size - 32)), y = 16 + Math.floor(this.rnd() * (w.size - 32));
      const p = this.findSpawn(x, y, 12, tries < 200 ? 5 : 4);
      if (!p) continue;
      const bases = [...this.spawns, ...(this.enemySpawn ? [this.enemySpawn] : []), ...this.horde.spawns];
      const far = Math.max(28, Math.min(44, w.size * 0.15));
      if (bases.some(b => Math.hypot(b[0] - p[0], b[1] - p[1]) < far)) continue;
      if (this.relics.some(r => Math.hypot(r.x - p[0], r.y - p[1]) < 18) || taken.some(t => Math.hypot(t[0] - p[0], t[1] - p[1]) < 30)) continue;
      if (this.spawns[0] && !this.reachable(this.spawns[0][0] + 3, this.spawns[0][1] + 3, p[0], p[1] + 4)) continue;
      return p;
    }
    return null;
  }
  clearArea(x: number, y: number, n: number) {
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) if (this.world.inBounds(x + dx, y + dy)) this.world.setObj(x + dx, y + dy, O.NONE);
  }

  // ---------- bohaterowie ----------

  heroOf(team: number): Unit | undefined { return this.units.find(u => u.team === team && UNITS[u.type].hero && u.hp > 0); }
  private hasHero(team: number): boolean {
    return !!this.heroOf(team) || this.buildings.some(b => b.team === team && b.queue.some(q => UNITS[q].hero)) || !!this.places?.awayOf(team);
  }
  maxManaOf(u: Unit): number {
    return 100 + 10 * (u.lvl - 1) + u.items.reduce((s, i) => s + (ITEMS[i].mana ?? 0), 0);
  }
  /** Po zmianie poziomu albo przedmiotów: nowe maksymalne zdrowie i mana. */
  private heroStats(u: Unit) {
    const nm = this.maxHpOf(u);
    u.hp = Math.max(1, Math.min(nm, u.hp + nm - u.maxHp)); u.maxHp = nm;
    u.mana = Math.min(u.mana, this.maxManaOf(u));
  }
  private giveItem(u: Unit, kind: ItemId) {
    u.items.push(kind);
    this.heroStats(u);
    if (!this.players[u.team].ai) this.msg(u.team, `${UNITS[u.type].name} ma nowy przedmiot: ${ITEMS[kind].name} (${ITEMS[kind].info})`, 'info', [Math.floor(u.x), Math.floor(u.y)]);
  }
  private fx(k: number, x: number, y: number, r = 1) { this.effects.push({ k, x, y, r, t: this.time }); }

  /** Rzucenie czaru (bohater jest już w zasięgu). */
  private castNow(u: Unit, spell: SpellId, tx: number, ty: number, unit?: number) {
    const spells = this.spellsOf(u), idx = spells.indexOf(spell), sp = SPELLS[spell];
    if (idx < 0 || u.scd[idx] > 0 || u.mana < sp.mana) { this.setOrder(u, IDLE); return; }
    u.mana -= sp.mana; u.scd[idx] = sp.cd;
    u.dir = screenDir(tx - u.x, ty - u.y); u.working = true; u.cd = Math.max(u.cd, 0.6);
    const lv = Math.max(0, u.lvl - 1);
    // czarodzieje z wieży rzucają te same czary co bohater, ale słabsze (bohater jeden, czarodziejów wielu)
    const pw = UNITS[u.type].hero ? 1 : 0.5 * (this.players[u.team]?.mods.spell ?? 1);
    const enemiesAt = (x: number, y: number, r: number) => this.unitsNear(x, y, r + 1).filter(v => v.hp > 0 && this.isEnemy(v.team, u.team) && !UNITS[v.type].animal && Math.hypot(v.x - x, v.y - y) <= r).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
    const bolt = (t: Unit, dmg: number, kind = 0, delay = 0) => {
      const d = Math.hypot(t.x - u.x, t.y - u.y);
      this.projectiles.push({ sx: u.x, sy: u.y, sz: u.z, unit: t.id, tx: t.x, ty: t.y, tz: t.z, dmg, t: -delay, dur: 0.12 + d / 12, team: u.team, from: u.id, kind });
    };
    let next: Order = IDLE;
    switch (spell) {
      case 'okrzyk':
        for (const v of this.unitsNear(u.x, u.y, sp.radius + 1)) if (v.hp > 0 && this.friends(v.team, u.team) && !UNITS[v.type].animal && Math.hypot(v.x - u.x, v.y - u.y) <= sp.radius) v.bAtk = 12;
        this.fx(EFFECT.okrzyk, u.x, u.y, sp.radius);
        break;
      case 'wir': {
        const a = this.atkOf(u) * 2;
        for (const v of enemiesAt(u.x, u.y, sp.radius)) this.hitUnit(v, damage(a, this.armorOf(v)), u);
        this.fx(EFFECT.wir, u.x, u.y, sp.radius);
        break;
      }
      case 'szarza':
        u.bHaste = 3; u.charge = true;
        this.fx(EFFECT.szarza, u.x, u.y, 1);
        if (unit !== undefined) next = { k: 'attack', unit, auto: false };
        break;
      case 'kula': {
        const d = Math.hypot(tx - u.x, ty - u.y);
        this.projectiles.push({ sx: u.x, sy: u.y, sz: u.z, tx, ty, tz: this.world.surface(tx, ty), dmg: Math.round((70 + 5 * lv) * pw), t: 0, dur: 0.15 + d / 7, team: u.team, from: u.id, kind: 1, splash: sp.radius, spell: true });
        break;
      }
      case 'leczenie':
        for (const v of this.unitsNear(tx, ty, sp.radius + 1)) if (v.hp > 0 && this.friends(v.team, u.team) && !UNITS[v.type].animal && Math.hypot(v.x - tx, v.y - ty) <= sp.radius) v.hp = Math.min(v.maxHp, v.hp + Math.round((90 + 5 * lv) * pw));
        this.fx(EFFECT.leczenie, tx, ty, sp.radius);
        break;
      case 'burza':
        for (const v of enemiesAt(tx, ty, sp.radius)) { this.hitUnit(v, damage(Math.round((45 + 5 * lv) * pw), this.armorOf(v)), u); v.bSlow = 6; }
        this.fx(EFFECT.burza, tx, ty, sp.radius);
        break;
      case 'salwa': {
        const es = enemiesAt(tx, ty, sp.radius).slice(0, 8);
        if (es.length) for (let i = 0; i < 8; i++) { const t = es[i % es.length]; bolt(t, damage(28 + 2 * lv, this.armorOf(t)), 0, i * 0.07); }
        break;
      }
      case 'celny': {
        const t = unit !== undefined ? this.unitById.get(unit) : undefined;
        if (t) bolt(t, damage(110 + 10 * lv, this.armorOf(t)));
        break;
      }
      case 'tarcza':
        for (const v of this.unitsNear(u.x, u.y, sp.radius + 1)) if (v.hp > 0 && this.friends(v.team, u.team) && !UNITS[v.type].animal && Math.hypot(v.x - u.x, v.y - u.y) <= sp.radius) v.bArm = 15;
        this.fx(EFFECT.tarcza, u.x, u.y, sp.radius);
        break;
      case 'grom':
        for (const v of enemiesAt(tx, ty, sp.radius)) { this.hitUnit(v, damage(110 + 5 * lv, this.armorOf(v)), u); this.stun(v, 3); }
        for (const b of this.buildingsNear(tx, ty, sp.radius + 1)) if (this.isEnemy(b.team, u.team) && b.hp > 0 && distRect(tx, ty, b.x, b.y, b.x + b.size, b.y + b.size) <= sp.radius) this.hitBuilding(b, 60, u);
        this.fx(EFFECT.grom, tx, ty, sp.radius);
        break;
      case 'kamien': {
        const t = unit !== undefined ? this.unitById.get(unit) : undefined;
        if (t) { this.stun(t, 8); this.fx(EFFECT.kamien, t.x, t.y, 0.8); }
        break;
      }
      case 'golem': {
        const [x, y] = freeTilesAround(this.world, Math.floor(u.x), Math.floor(u.y), 1, 4, this.passOf(u))[0] ?? [Math.floor(u.x), Math.floor(u.y)];
        const gl = this.createUnit('golem', u.team, x, y);
        gl.life = 40; gl.home = u.id;
        this.fx(EFFECT.przyzwanie, x + 0.5, y + 0.5, 1.5);
        this.recountPop();
        break;
      }
      case 'sidla':
        for (const v of enemiesAt(tx, ty, sp.radius)) this.stun(v, 4);
        this.fx(EFFECT.sidla, tx, ty, sp.radius);
        break;
      case 'deszcz': {
        const es = enemiesAt(tx, ty, sp.radius).slice(0, 16);
        if (es.length) for (let i = 0; i < 16; i++) { const t = es[i % es.length]; bolt(t, damage(24 + 2 * lv, this.armorOf(t)), 0, i * 0.05); }
        break;
      }
      case 'wilki': {
        const spots = freeTilesAround(this.world, Math.floor(u.x), Math.floor(u.y), 2, 4, this.passOf(u));
        for (const [x, y] of spots) {
          const w = this.createUnit('wolf', u.team, x, y);
          w.life = 45; w.home = u.id;
        }
        this.fx(EFFECT.przyzwanie, u.x, u.y, 1.5);
        break;
      }
    }
    this.setOrder(u, next);
    u.working = true;
  }

  private updateCast(u: Unit, o: Extract<Order, { k: 'cast' }>, dt: number) {
    const sp = SPELLS[o.spell];
    let tx = o.x + 0.5, ty = o.y + 0.5;
    if (o.unit !== undefined) {
      const t = this.unitById.get(o.unit);
      if (!t || t.hp <= 0) { this.setOrder(u, IDLE); return; }
      tx = t.x; ty = t.y;
    }
    if (Math.hypot(tx - u.x, ty - u.y) <= sp.range + 0.3) {
      u.path = []; u.pathIndex = 0; u.pathWait = false; u.moving = false;
      this.castNow(u, o.spell, tx, ty, o.unit);
      return;
    }
    if (u.think <= 0 || (u.pathIndex >= u.path.length && !u.pathWait)) { u.think = 0.6; this.pathTo(u, Math.floor(tx), Math.floor(ty)); }
    this.follow(u, dt);
  }

  /** Rozkaz z zewnątrz symulacji (zarządca gospodarki). */
  setOrderOf(u: Unit, o: Order) { this.setOrder(u, o); }
  private setOrder(u: Unit, o: Order, path = true) {
    u.order = o;
    if (u.form && (o.k === 'gather' || o.k === 'build')) u.form = undefined;
    u.path = []; u.pathIndex = 0; u.pathWait = false; u.goal = -1; u.timer = 0; u.think = 0; u.working = false; u.blocked = 0;
    if (path && (o.k === 'move' || o.k === 'amove' || o.k === 'patrol')) this.pathTo(u, o.x, o.y);
  }

  /** Koniec trasy przy marszu: jeśli to była trasa wspólna, ostatni kawałek do własnego celu. */
  private arrived(u: Unit, o: { x: number; y: number }): boolean {
    // ścieżka skończyła się przed celem: liczymy dalej (na wielkich mapach marsz idzie od punktu do punktu trasy)
    // (kolejny odcinek tylko wtedy, gdy poprzedni coś dał: inaczej cel jest nieosiągalny i szkoda liczyć)
    const far = Math.hypot(o.x + 0.5 - u.x, o.y + 0.5 - u.y) > 1.5;
    const gain = u.timer < 1 || (!!this.coarse && u.timer < 40 && Math.hypot(u.x - (u.rx ?? -99), u.y - (u.ry ?? -99)) > 6);
    if (far && gain) {
      u.timer++; u.goal = -1; u.rx = u.x; u.ry = u.y;
      this.pathTo(u, o.x, o.y);
      return false;
    }
    return true;
  }

  /** Straż: trzyma się pilnowanej jednostki albo budynku i bije wrogów, którzy podejdą. */
  private updateGuard(u: Unit, o: Extract<Order, { k: 'guard' }>, dt: number) {
    const gu = o.unit !== undefined ? this.unitById.get(o.unit) : undefined;
    const gb = o.bld !== undefined ? this.bldById.get(o.bld) : undefined;
    if ((o.unit !== undefined && (!gu || gu.hp <= 0)) || (o.bld !== undefined && (!gb || gb.hp <= 0)) || (!gu && !gb)) { this.setOrder(u, IDLE); return; }
    const cx = gu ? gu.x : gb!.x + gb!.size / 2, cy = gu ? gu.y : gb!.y + gb!.size / 2;
    const near = gb ? gb.size / 2 + 1.6 : 2;
    const d = Math.hypot(cx - u.x, cy - u.y);
    if (u.think <= 0) {
      u.think = 0.4;
      const e = this.findEnemy(u, UNITS[u.type].sight * this.sightK, this.players[u.team].ai);
      if (e) {
        const eu = e.unit !== undefined ? this.unitById.get(e.unit) : undefined, eb = e.bld !== undefined ? this.bldById.get(e.bld) : undefined;
        const ex = eu ? eu.x : eb ? eb.x + eb.size / 2 : cx, ey = eu ? eu.y : eb ? eb.y + eb.size / 2 : cy;
        if (Math.hypot(ex - cx, ey - cy) <= 8) { this.setOrder(u, { k: 'attack', ...e, auto: true, resume: { ...o } }); return; }
      }
      if (d > near + 1.2) this.pathTo(u, Math.floor(cx), Math.floor(cy));
    }
    if (d <= near) { u.path = []; u.pathIndex = 0; u.moving = false; return; }
    this.follow(u, dt);
  }

  /** Miejsca w szyku: najpierw pierwszy szereg (najbliżej celu), dalej kolejne. */
  private formationSlots(us: Unit[], tx: number, ty: number, form: Formation): [number, number][] {
    const n = us.length;
    const cx = us.reduce((s, u) => s + u.x, 0) / n, cy = us.reduce((s, u) => s + u.y, 0) / n;
    let dx = tx + 0.5 - cx, dy = ty + 0.5 - cy;
    const L = Math.hypot(dx, dy);
    if (L < 1) { dx = 1; dy = 0; } else { dx /= L; dy /= L; }
    const px = -dy, py = dx;
    const off: [number, number][] = [];
    if (form === 'klin') {
      for (let r = 0; off.length < n; r++) for (let k = -r; k <= r && off.length < n; k++) off.push([-r * 1.3, k * 1.25]);
    } else if (form === 'czworobok') {
      // zwarty kwadrat: strzelcy w środku (kolejność: najpierw obwód z piechotą, potem wnętrze)
      const k = Math.max(2, Math.ceil(Math.sqrt(n)));
      const cells: [number, number][] = [];
      for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) cells.push([-(i - (k - 1) / 2) * 1.15, (j - (k - 1) / 2) * 1.15]);
      const ring = (c: [number, number]) => Math.max(Math.abs(c[0]), Math.abs(c[1]));
      cells.sort((a, b) => ring(b) - ring(a));
      off.push(...cells.slice(0, n));
    } else if (form === 'luzem') {
      const w = Math.min(n, Math.max(3, Math.ceil(Math.sqrt(n * 2))));
      for (let i = 0; i < n; i++) { const row = Math.floor(i / w), col = i % w; off.push([-row * 2.4, (col - (w - 1) / 2) * 2.3 + (row % 2) * 1.1]); }
    } else {
      const w = form === 'kolumna' ? Math.min(n, 2) : Math.min(n, Math.max(4, Math.ceil(Math.sqrt(n * 3))));
      for (let i = 0; i < n; i++) { const row = Math.floor(i / w), col = i % w; off.push([-row * 1.3, (col - (w - 1) / 2) * 1.25]); }
    }
    return off.map(([a, s]) => [Math.floor(tx + 0.5 + dx * a + px * s), Math.floor(ty + 0.5 + dy * a + py * s)]);
  }

  private groupMove(us: Unit[], tx: number, ty: number, k: 'move' | 'amove', form?: Formation) {
    if (!us.length) return;
    // statki i piechota osobno: każde po swojemu (woda / ląd)
    const ships = us.filter(u => UNITS[u.type].ship);
    if (ships.length && ships.length < us.length) {
      this.groupMove(us.filter(u => !UNITS[u.type].ship), tx, ty, k, form);
      this.groupMove(ships, tx, ty, k);
      return;
    }
    const ally = this.passOf(us[0]);
    const targets = reachableTilesAround(this.world, tx, ty, us.length, Math.max(12, Math.ceil(Math.sqrt(us.length)) + 4), ally);
    const free = us.slice();
    const assigned: [Unit, number, number][] = [];
    for (const u of us) { u.form = form && us.length >= 3 && !UNITS[u.type].civil && !UNITS[u.type].gatherer ? form : undefined; u.fok = false; }
    if (form && us.length >= 2 && FORMS.includes(form)) {
      // szyk: z przodu ciężka piechota i jazda wręcz, z tyłu strzelcy; miejsca na wodzie albo w lesie zastępują najbliższe wolne
      const rank = (u: Unit) => { const d = UNITS[u.type]; return d.ranged ? 2 : d.hero ? 1 : 0; };
      const order = us.slice().sort((a, b) => rank(a) - rank(b) || this.armorOf(b) - this.armorOf(a) || a.id - b.id);
      const slots = this.formationSlots(order, tx, ty, form);
      const used = new Set<number>();
      order.forEach((u, i) => {
        let [gx, gy] = slots[i];
        if (this.world.walkCost(gx, gy, ally) === 0 || used.has(gy * this.world.size + gx)) {
          const alt = targets.find(([x, y]) => !used.has(y * this.world.size + x));
          if (alt) [gx, gy] = alt;
        }
        used.add(gy * this.world.size + gx);
        assigned.push([u, gx, gy]);
      });
      free.length = 0;
    }
    for (const [gx, gy] of free.length ? targets : []) {
      let bi = 0, bd = Infinity;
      for (let i = 0; i < free.length; i++) {
        const d = (free[i].x - gx) ** 2 + (free[i].y - gy) ** 2;
        if (d < bd) { bd = d; bi = i; }
      }
      assigned.push([free.splice(bi, 1)[0], gx, gy]);
      if (!free.length) break;
    }
    for (const u of free) assigned.push([u, tx, ty]);
    // wspólne trasy: jednostki stojące blisko siebie idą drogą jednego przywódcy (zamiast liczyć setki tras A*);
    // do jego trasy dochodzą krótkim odcinkiem, a na końcu rozchodzą się na swoje miejsca
    const leaders: Unit[] = [];
    const w = this.world;
    for (const [u, gx, gy] of assigned) {
      this.setOrder(u, { k, x: gx, y: gy }, false);
      const L = leaders.find(l => Math.hypot(l.x - u.x, l.y - u.y) < 7);
      if (!L) {
        // pierwszy przywódca od razu, kolejni w miarę budżetu tras (rozproszona armia: kilka długich A* w jednym kroku)
        this.pathTo(u, gx, gy, !leaders.length);
        if (u.path.length > 16) leaders.push(u);
        continue;
      }
      const lp = L.path, j = Math.min(lp.length - 2, 8);
      const conn = findPath(w, Math.floor(u.x), Math.floor(u.y), lp[j], lp[j + 1], 400, ally);
      if (conn.length >= 2 && conn[conn.length - 2] === lp[j] && conn[conn.length - 1] === lp[j + 1]) {
        u.path = conn.concat(lp.slice(j + 2)); u.pathIndex = 0;
        u.goal = lp[lp.length - 1] * w.size + lp[lp.length - 2];
      } else this.pathTo(u, gx, gy);
    }
  }

  // ---------- ruch ----------

  private pathTo(u: Unit, tx: number, ty: number, force = false, budget = 30000) {
    const key = ty * this.world.size + tx;
    if (u.goal === key && (u.pathIndex < u.path.length || u.pathWait)) return;
    u.goal = key;
    u.path = []; u.pathIndex = 0;
    if (this.pathBudget <= 0 && !force) { u.pathWait = true; return; }
    u.pathWait = false;
    const before = pathStats.expanded;
    const sx = Math.floor(u.x), sy = Math.floor(u.y);
    let gx = tx, gy = ty;
    // daleki marsz na wielkiej mapie: najpierw do punktu na trasie po blokach (dookoła jezior i gór), potem dalej
    const C = UNITS[u.type].ship ? this.seaCoarse : this.coarse;
    const far = !!C && Math.abs(tx - sx) + Math.abs(ty - sy) > (this.world.size >= 512 ? 140 : 70);
    if (far) {
      // cel na innym lądzie: nie przeszukujemy pół mapy, idziemy nad brzeg najbliżej celu (krótkie A*)
      if (C!.reach(sx, sy, tx, ty) === false) budget = 4000;
      else {
        const wp = C!.waypoint(sx, sy, tx, ty);
        if (wp) { gx = wp[0]; gy = wp[1]; }
      }
    } else {
      budget = Math.min(budget, 4000 + ((tx - sx) ** 2 + (ty - sy) ** 2) * 30);
      // bliski cel za wodą albo urwiskiem: A* przeszukiwało do 30 tys. kafelków przy każdej próbie
      if (budget > 4000 && C?.reach(sx, sy, tx, ty) === false) budget = 4000;
    }
    // do punktu trasy wystarczy mniejszy budżet: leży ok. 90 kafelków dalej, a płaty gwarantują przejście
    let nodes = gx === tx && gy === ty ? budget : Math.min(budget, 12000);
    // 0.64: jedno wyszukiwanie nie przekracza reszty budżetu kroku o 30 tys. węzłów (najmniej 2000)
    this.pathCut = false;
    // (także wymuszone: pierwszy przywódca grupy; dalszy odcinek policzy `arrived`, gdy ścieżka skończy się przed celem)
    if (nodes > Math.max(2000, this.pathBudget)) { nodes = Math.max(2000, this.pathBudget); this.pathCut = true; }
    // 0.69.1: ludzie i wojsko obchodzą zagrody (chyba że idą do środka: ubój, budowa); zwierzęta chodzą po swojej
    const pens = this.world.pens, def = UNITS[u.type];
    const avoidPens = pens !== null && !def.animal && !def.ship && !pens[ty * this.world.size + tx];
    u.path = findPath(this.world, sx, sy, gx, gy, nodes, this.passOf(u) | (avoidPens ? PENS : 0));
    pathCounter.n++;
    this.pathBudget -= Math.max(50, pathStats.expanded - before);
  }

  // ---------- umocnienia ----------

  /** Kto może wejść do załogi: piechota, strzelcy i jazda (nie chłopi, nie machiny, nie statki, nie bohaterowie). */
  canCrew(u: Unit, b?: Building): boolean {
    const d = UNITS[u.type];
    // 0.62: Biblioteka: skrybami są chłopi, kapłani i mnisi
    if (b?.kind === 'biblioteka') return (u.type === 'peasant' || u.type === 'kaplan' || u.type === 'mnich') && u.life <= 0;
    return !d.gatherer && !d.civil && !d.animal && !d.ship && !d.siegeOnly && !d.hero && !d.boss && !d.beast && u.type !== 'katapulta' && u.type !== 'trebusz' && u.life <= 0;
  }

  /** Miejsca załogi (umocnienia) albo skrybów (Biblioteka: 2, Uniwersytet 4). */
  crewCap(b: Building): number {
    const def = BUILDINGS[b.kind];
    if (def.crew) return def.crew + (def.fort ? this.players[b.team]?.mods.crew ?? 0 : 0);
    return def.scribes ? def.scribes + (this.players[b.team]?.mods.scribes ?? 0) : 0;
  }
  /** 0.62: skrybowie w Bibliotece i chłopi, którzy już do niej idą. */
  scribesTaken(b: Building): number {
    return (b.crew?.length ?? 0) + this.units.filter(u => u.team === b.team && u.order.k === 'garrison' && u.order.bld === b.id).length;
  }
  /** 0.62: najbliższy wolny chłop (nie buduje, nie idzie do załogi, nie ucieka) idzie do Biblioteki pisać księgi. */
  private sendScribe(b: Building): boolean {
    const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
    let best: Unit | null = null, bd = Infinity;
    for (const u of this.units) {
      if (u.team !== b.team || u.type !== 'peasant' || u.hp <= 0 || u.life > 0 || u.order.k === 'build' || u.order.k === 'garrison') continue;
      if (u.flee && u.flee > this.time) continue;
      const d = (u.x - cx) ** 2 + (u.y - cy) ** 2;
      if (d < bd || (d === bd && best && u.id < best.id)) { bd = d; best = u; }
    }
    if (!best) return false;
    this.setOrder(best, { k: 'garrison', bld: b.id });
    return true;
  }
  /** Jednostka wchodzi do środka budynku (załoga albo skryba): znika z mapy, ale liczy się do ludności. */
  private enterCrew(u: Unit, b: Building) {
    (b.crew ??= []).push(u);
    u.order = IDLE; u.path = []; u.pathIndex = 0; u.moving = false; u.form = undefined; u.sortie = undefined;
    if (u.carry) { u.carry = null; u.carryN = 0; }
    this.units = this.units.filter(v => v !== u);
    this.unitById.delete(u.id);
    this.recountPop();
  }

  private updateGarrison(u: Unit, o: Extract<Order, { k: 'garrison' }>, dt: number) {
    const b = this.bldById.get(o.bld);
    if (!b || b.hp <= 0 || b.team !== u.team || !b.done || !this.canCrew(u, b)) { this.setOrder(u, IDLE); return; }
    const cap = this.crewCap(b);
    if ((b.crew?.length ?? 0) >= cap) {
      this.setOrder(u, IDLE);
      if (!this.players[u.team].ai) this.msg(u.team, b.kind === 'biblioteka' ? `Biblioteka: wszystkie miejsca dla skrybów zajęte (${cap})` : `${BUILDINGS[b.kind].name}: załoga pełna (${cap})`, 'warn');
      return;
    }
    if (distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size) <= 1.4) { this.enterCrew(u, b); return; }
    if (u.pathIndex >= u.path.length && !u.pathWait && u.think <= 0) { u.think = 0.5; u.goal = -1; this.pathNear(u, b.x, b.y, b.x + b.size, b.y + b.size); }
    this.follow(u, dt);
  }

  // ---------- handel morski ----------

  /** Własna przystań, z której koga kursuje: najbliższa niezablokowana. */
  private tradeHome(u: Unit): Building | null {
    let best: Building | null = null, bd = Infinity;
    for (const b of this.buildings) {
      if (b.team !== u.team || b.kind !== 'przystan' || !b.done || this.blockaded(b)) continue;
      const d = (b.x + 1 - u.x) ** 2 + (b.y + 1 - u.y) ** 2;
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  /** Kafelek wody przy budynku, do którego statek dopłynie. */
  private dockFor(b: Building, ship: Unit): [number, number] | null {
    const C = this.seaCoarse, sx = Math.floor(ship.x), sy = Math.floor(ship.y);
    for (const [wx, wy] of freeTilesAround(this.world, b.x + Math.floor(b.size / 2), b.y + Math.floor(b.size / 2), 60, 7, NAVAL)) {
      if (distRect(wx + 0.5, wy + 0.5, b.x, b.y, b.x + b.size, b.y + b.size) > 3) continue;
      if (C && C.reach(sx, sy, wx, wy) === false) continue;
      if (!C && !findPath(this.world, sx, sy, wx, wy, 20000, NAVAL).length && (sx !== wx || sy !== wy)) continue;
      return [wx, wy];
    }
    return null;
  }
  private updateTrade(u: Unit, o: Extract<Order, { k: 'trade' }>, dt: number) {
    const port = this.bldById.get(o.port), home = this.bldById.get(o.home);
    const ai = this.players[u.team].ai;
    const stop = (why: string) => { this.setOrder(u, IDLE); if (!ai) this.msg(u.team, why, 'warn', [Math.floor(u.x), Math.floor(u.y)]); };
    if (!home || home.hp <= 0 || home.team !== u.team) {
      const h = this.tradeHome(u);
      if (!h) { stop(`${UNITS[u.type].name}: handel przerwany, nie ma własnej przystani`); return; }
      o.home = h.id;
      if (o.leg === 1) { const d = this.dockFor(h, u); if (!d) { stop(`${UNITS[u.type].name}: handel przerwany, nie da się dopłynąć do przystani`); return; } o.dx = d[0]; o.dy = d[1]; u.goal = -1; }
      return;
    }
    const who = port && tradePartner(this, u.team, port);
    if (!port || !who) { stop(`${UNITS[u.type].name}: handel przerwany (port zniknął albo lud stał się wrogi)`); return; }
    const target = o.leg === 0 ? port : home;
    if (distRect(u.x, u.y, target.x, target.y, target.x + target.size, target.y + target.size) <= 3.4) {
      if (o.leg === 0) {
        // w porcie: sprzedaż za złoto (im dalej, tym więcej) i towar ludu na drogę powrotną
        const pay = tradeLoad(who.kind, Math.hypot(port.x - home.x, port.y - home.y));
        if (pay.gold) pay.gold = Math.round(pay.gold * (this.players[u.team]?.mods.tradeGold ?? 1));
        o.pay = pay;
        if (this.rnd() < RARE_CHANCE) o.item = TRADE_GOODS[who.kind].item;
        const N = this.nations?.of(port.team);
        if (N && (N.rep[u.team] ?? 0) < TRADE_REP_CAP) this.nations!.change(this, N, u.team, 1, 'udany kurs kupiecki', true);
        o.rk = o.trips % this.rareEvery() === 0 ? TRADE_GOODS[who.kind]?.rare?.ksiegi ?? 0 : 0;
        // 0.63: sól z faktorii kupców (ułamkowa: × Szlak solny × tempo soli)
        const Pt = this.players[u.team];
        o.rs = (TRADE_GOODS[who.kind]?.rare?.sol ?? 0) * Pt.mods.salt * this.saltPace() || undefined;
        o.leg = 1;
        const d = this.dockFor(home, u);
        if (!d) { stop(`${UNITS[u.type].name}: nie ma drogi powrotnej do przystani`); return; }
        o.dx = d[0]; o.dy = d[1]; u.goal = -1; u.path = []; u.pathIndex = 0;
      } else {
        // w domu: ładunek do skarbca, potem znów w drogę
        const P = this.players[u.team];
        let sum = 0;
        for (const r of RES_LIST) if (o.pay?.[r]) { P.res[r] += o.pay[r]!; sum += o.pay[r]!; }
        if (o.item) { this.giveItemTo(u.team, o.item); if (!ai) this.msg(u.team, `Koga przywiozła rzadkość: ${ITEMS[o.item].name} (${who.name})`, 'info', [home.x, home.y]); }
        if (o.rk) { P.rare.ksiegi += o.rk; o.rk = 0; }
        if (o.rs) { P.rare.sol += o.rs; o.rs = undefined; }
        if (o.trips === 0) this.chronicle.trade(this, u.team, port, who.name);
        o.trips++; o.earned += sum; o.pay = undefined; o.item = undefined;
        if (!ai && o.trips === 1) this.msg(u.team, `Pierwszy kurs do portu (${who.name}): +${sum} surowców. Koga pływa dalej sama.`, 'info', [home.x, home.y]);
        if (this.blockaded(home)) { stop(`${UNITS[u.type].name}: przystań zablokowana, handel wstrzymany`); return; }
        o.leg = 0;
        const d = this.dockFor(port, u);
        if (!d) { stop(`${UNITS[u.type].name}: nie da się dopłynąć do portu (${who.name})`); return; }
        o.dx = d[0]; o.dy = d[1]; u.goal = -1; u.path = []; u.pathIndex = 0;
      }
      return;
    }
    if (u.pathIndex >= u.path.length && !u.pathWait) {
      if (u.think > 0) { u.think -= dt; return; }
      u.think = 1;
      this.pathTo(u, o.dx, o.dy);
    }
    this.follow(u, dt);
  }

  // ---------- pory roku ----------

  private seasonWarn = '';
  /** Co sekundę: pokrywa śnieżna, lód na wodach (zamarzanie i odwilż) i ostrzeżenia dla graczy. */
  private ice: number[] | null = null;
  /** Bloki siatki z wodą, która zamarza zimą (liczone raz, przy przygotowaniu gry). */
  private iceBlocks(): number[] {
    if (this.ice) return this.ice;
    const w = this.world, S = w.size, blocks = new Set<number>();
    if (this.coarse) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (w.freezes(w.terrain(x, y), x, y)) blocks.add(this.coarse.blockOf(x, y));
    return this.ice = [...blocks];
  }
  updateSeason() {
    const s = seasonAt(this.time);
    this.snow = s.snow;
    const warn = (key: string, text: string) => { if (this.seasonWarn === key) return; this.seasonWarn = key; for (const t of this.humanTeams()) this.msg(t, text, 'alert'); };
    if (s.kind === 'jesien' && s.left <= 60) warn(`${s.year}:zima`, 'Nadciąga zima: za minutę rzeki i płycizny zamarzną. Po lodzie przejdzie wojsko (także wroga), a statki staną.');
    if (s.kind === 'zima' && s.left <= FREEZE_LAG + 30 && s.left > FREEZE_LAG) warn(`${s.year}:odwilz`, 'Odwilż: za pół minuty lód na rzekach pęknie. Zejdź wojskiem z lodu!');
    if (s.frozen === this.world.frozen) return;
    this.world.frozen = s.frozen;
    // przeliczamy tylko bloki siatek z wodą, która zamarza (cała mapa naraz to setki ms przycięcia)
    const ice = this.iceBlocks(), w = this.world;
    this.coarse?.resetBlocks(ice); this.seaCoarse?.resetBlocks(ice);
    // trasy: przy odwilży tylko te, które biegną po lodzie; przy mrozie stare trasy dalej są dobre
    for (const u of this.units) {
      if (!u.path.length || s.frozen) continue;
      let wet = false;
      for (let i = u.pathIndex; i + 1 < u.path.length && !wet; i += 2) wet = w.freezes(w.terrain(u.path[i], u.path[i + 1]), u.path[i], u.path[i + 1]);
      if (wet) { u.goal = -1; u.path = []; u.pathIndex = 0; }
    }
    if (s.frozen) { for (const t of this.humanTeams()) this.msg(t, 'Zima skuła wody lodem: rzeki i płycizny można przejść pieszo, statki stoją do odwilży.', 'info'); return; }
    // odwilż: kto stoi na pękającym lodzie, ratuje się na najbliższy brzeg
    let saved = 0;
    for (const u of this.units) {
      const d = UNITS[u.type];
      if (d.ship || d.flier || u.hp <= 0) continue;
      const tx = Math.floor(u.x), ty = Math.floor(u.y);
      if (this.world.walkCost(tx, ty, this.passOf(u)) > 0) continue;
      const spot = freeTilesAround(this.world, tx, ty, 1, 40, this.passOf(u))[0];
      if (spot) { u.x = spot[0] + 0.5; u.y = spot[1] + 0.5; u.z = this.world.surface(u.x, u.y); u.lastX = u.x; u.lastY = u.y; saved++; }
      else u.hp = 0;
    }
    for (const t of this.humanTeams()) this.msg(t, `Odwilż: lód puścił, rzeki znów płyną.${saved ? ' Wojsko z lodu wyszło na brzeg.' : ''}`, 'info');
  }

  // ---------- ogień ----------

  /** Budynek zaczyna płonąć (albo pożar przybiera na sile). */
  ignite(b: Building, by: number) {
    if (b.hp <= 0 || !flammable(b.kind) || this.blessed(b.team, 'florian')) return;
    const fresh = !b.fire;
    b.fire = Math.min(1, (b.fire ?? 0) + 0.25);
    if (by >= 0) b.by = by;
    if (fresh && !this.players[b.team]?.ai && this.time - (this.lastFire[b.team] ?? -99) > 8) {
      this.lastFire[b.team] = this.time;
      this.msg(b.team, `Pożar: płonie ${BUILDINGS[b.kind].name.toLowerCase()}! Chłopi w pobliżu gaszą (PPM chłopami na budynek)`, 'alert', [b.x + 1, b.y + 1]);
    }
  }
  private lastFire: number[] = [];
  /** Co pół sekundy: pożary rosną i niszczą, przerzucają się na sąsiadów; deszcz i chłopi je gaszą. */
  private updateFires(dt: number) {
    const w = weatherAt(this.time, this.world.gen.seedNum, this.seasons), rain = w.kind === 'deszcz' ? w.k : 0;
    for (const b of this.buildings) {
      if (!b.fire || b.hp <= 0) continue;
      const fl = flammable(b.kind);
      // gaszą chłopi właściciela stojący przy budynku z rozkazem naprawy
      let crew = 0;
      for (const u of this.unitsNear(b.x + b.size / 2, b.y + b.size / 2, b.size / 2 + 2)) {
        if (u.team !== b.team || u.hp <= 0 || u.order.k !== 'build' || u.order.bld !== b.id || !u.working) continue;
        crew++;
      }
      b.fire += (0.05 * fl * (this.players[b.team]?.mods.fireRes ?? 1) - 0.08 * crew - 0.06 * rain) * dt * 2;
      if (b.fire <= 0) {
        b.fire = undefined;
        if (!this.players[b.team]?.ai) this.msg(b.team, `Ugaszono pożar: ${BUILDINGS[b.kind].name.toLowerCase()}`, 'info', [b.x + 1, b.y + 1]);
        continue;
      }
      b.fire = Math.min(1, b.fire);
      b.hp -= b.maxHp * 0.02 * b.fire * dt;
      // silny pożar przerzuca się na sąsiednie budynki
      if (b.fire > 0.5) for (const n of this.buildingsNear(b.x + b.size / 2, b.y + b.size / 2, b.size / 2 + 3)) {
        if (n === b || n.fire || !n.done || n.hp <= 0) continue;
        if (distRect(b.x + b.size / 2, b.y + b.size / 2, n.x, n.y, n.x + n.size, n.y + n.size) > b.size / 2 + 1.6) continue;
        if (this.rnd() < 0.04 * b.fire * flammable(n.kind) * dt * 2) this.ignite(n, b.by ?? -1);
      }
      // wolni chłopi w pobliżu sami biegną gasić
      if (this.steps % 60 === 4) {
        let n = 0;
        for (const u of this.unitsNear(b.x + b.size / 2, b.y + b.size / 2, 10)) {
          if (n >= 3 || u.team !== b.team || !UNITS[u.type].gatherer || u.hp <= 0 || u.order.k !== 'idle') continue;
          this.setOrder(u, { k: 'build', bld: b.id, rep: true }); n++;
        }
      }
    }
  }

  // ---------- wycieczki z umocnień ----------

  /** Załoga wychodzi z umocnienia, bije wrogów w pobliżu i sama wraca (po 40 s, gdy wróg zniknie albo gdy jest ciężko ranna). */
  sortie(b: Building): number {
    const crew = [...(b.crew ?? [])];
    if (!crew.length) return 0;
    const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
    const foe = this.nearestFoe(b.team, cx, cy, 14);
    if (!foe) { if (!this.players[b.team].ai) this.msg(b.team, `${BUILDINGS[b.kind].name}: brak wroga w pobliżu, załoga zostaje w środku`, 'warn'); return 0; }
    this.releaseCrew(b);
    for (const u of crew) {
      if (!this.unitById.has(u.id)) continue;
      u.sortie = b.id; u.sortieEnd = this.time + 40;
      this.setOrder(u, { k: 'amove', x: Math.floor(foe.x), y: Math.floor(foe.y) });
    }
    return crew.length;
  }
  private nearestFoe(team: number, x: number, y: number, r: number): Unit | null {
    let best: Unit | null = null, bd = r * r;
    for (const v of this.unitsNear(x, y, r)) {
      if (v.hp <= 0 || !this.isEnemy(v.team, team) || UNITS[v.type].animal) continue;
      const d = (v.x - x) ** 2 + (v.y - y) ** 2;
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }
  private updateSorties() {
    for (const u of this.units) {
      if (u.sortie === undefined || u.hp <= 0) continue;
      const b = this.bldById.get(u.sortie);
      if (!b || b.hp <= 0 || b.team !== u.team) { u.sortie = undefined; continue; }
      if (u.order.k === 'garrison') continue;
      const foe = this.nearestFoe(u.team, b.x + b.size / 2, b.y + b.size / 2, 14);
      if (this.time > (u.sortieEnd ?? 0) || !foe || u.hp < u.maxHp * 0.35) this.setOrder(u, { k: 'garrison', bld: b.id });
      else if (u.order.k === 'idle') this.setOrder(u, { k: 'amove', x: Math.floor(foe.x), y: Math.floor(foe.y) });
    }
  }

  /** Załoga wychodzi na wolne kafelki wokół umocnienia (przy zburzeniu i przejęciu też). */
  /**
   * Załoga albo skrybowie wychodzą na wolne pola przy budynku. max: najwyżej tylu (0.62: „Wypuść” po jednym, ostatni,
   * który wszedł). force (budynek zburzony): szukają dalej, a w ostateczności wychodzą na miejscu budynku — nikt nie znika.
   */
  releaseCrew(b: Building, max = Infinity, force = false) {
    const crew = b.crew ?? [];
    if (!crew.length) return;
    const want = Math.min(crew.length, max), mask = this.passMask(b.team);
    const ox = b.x + Math.floor(b.size / 2), oy = b.y + b.size;
    let spots = freeTilesAround(this.world, ox, oy, want, 6, mask);
    if (force && spots.length < want) spots = freeTilesAround(this.world, ox, oy, want, 40, mask);
    const out = want >= crew.length ? crew.splice(0) : crew.splice(crew.length - want, want).reverse();
    let n = 0;
    for (const u of out) {
      const at = spots[n++] ?? (force ? [b.x + Math.floor(b.size / 2), b.y + Math.floor(b.size / 2)] : null);
      if (!at) { crew.push(u); continue; }
      const [x, y] = at;
      u.x = x + 0.5; u.y = y + 0.5; u.z = this.world.surface(u.x, u.y); u.lastX = u.x; u.lastY = u.y;
      u.order = IDLE; u.path = []; u.pathIndex = 0; u.goal = -1;
      this.units.push(u); this.unitById.set(u.id, u);
    }
    b.crew = crew.length ? crew : undefined;
    this.recountPop();
  }

  /** Salwy umocnień: strzały w najbliższych wrogów w zasięgu (załoga dokłada strzał); forteca co trzecią salwę rzuca głaz. */
  private updateForts(dt: number) {
    for (const b of this.buildings) {
      const f = BUILDINGS[b.kind].fort;
      if (!f || !b.done || b.hp <= 0) continue;
      // załoga w środku: leczy się
      if (b.crew && this.steps % 30 === b.id % 30) for (const u of b.crew) u.hp = Math.min(u.maxHp, u.hp + 2);
      b.fcd = (b.fcd ?? 0) - dt;
      if (b.fcd > 0) continue;
      const cx = b.x + b.size / 2, cy = b.y + b.size / 2, R = f.range + (this.players[b.team]?.mods.fortRange ?? 0) + b.size / 2;
      const foes = this.unitsNear(cx, cy, R + 1).filter(v => v.hp > 0 && this.isEnemy(v.team, b.team) && !this.truce(v.team, b.team) && !UNITS[v.type].animal && Math.hypot(v.x - cx, v.y - cy) <= R && (!this.fog || !this.visions[b.team] || this.visions[b.team]!.visible(v.x, v.y)));
      if (!foes.length) { b.fcd = 0.5; continue; }
      b.fcd = f.cd;
      b.volley = (b.volley ?? 0) + 1;
      const crew = b.crew ?? [];
      const shots = f.shots + this.players[b.team].mods.fortShots + crew.filter(u => UNITS[u.type].ranged).length + Math.floor(crew.filter(u => !UNITS[u.type].ranged).length / 2);
      const P = this.players[b.team], atk = f.atk + P.mods.rangedAtk + P.mods.fortAtk;
      foes.sort((a, c) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(c.x - cx, c.y - cy));
      const sz = this.world.footprint(b.x, b.y, b.size).h + 3;
      for (let i = 0; i < shots; i++) {
        const t = foes[i % foes.length], dist = Math.hypot(t.x - cx, t.y - cy);
        this.projectiles.push({ sx: cx + (this.rnd() - 0.5) * b.size * 0.6, sy: cy + (this.rnd() - 0.5) * b.size * 0.6, sz, unit: t.id, tx: t.x, ty: t.y, tz: t.z, dmg: damage(atk, this.armorOf(t)), t: -i * 0.12, dur: 0.15 + dist / 10, team: b.team, from: -1, kind: 2 });
      }
      if (f.stone && b.volley % 3 === 0) {
        // głaz w największe skupisko
        const t = foes.reduce((best, v) => { const n = foes.filter(w => Math.hypot(w.x - v.x, w.y - v.y) < 1.6).length; return n > best[1] ? [v, n] as [Unit, number] : best; }, [foes[0], 0] as [Unit, number])[0];
        this.projectiles.push({ sx: cx, sy: cy, sz, tx: t.x, ty: t.y, tz: t.z, dmg: 34, t: 0, dur: 0.3 + Math.hypot(t.x - cx, t.y - cy) / 5, team: b.team, from: -1, kind: 3, splash: 1.4 });
      }
    }
  }

  // ---------- transport ----------

  /** Wsiadanie: oddział idzie na brzeg przy statku; kto jest dość blisko, wchodzi na pokład (gdy jest miejsce). */
  private updateBoard(u: Unit, o: Extract<Order, { k: 'board' }>, dt: number) {
    const s = this.unitById.get(o.ship);
    if (!s || s.hp <= 0 || s.team !== u.team) { this.setOrder(u, IDLE); return; }
    const cap = this.capOf(s), load = s.cargo?.length ?? 0;
    if (load >= cap) { this.setOrder(u, IDLE); if (!this.players[u.team].ai) this.msg(u.team, `${UNITS[s.type].name}: brak miejsca na pokładzie (${cap})`, 'warn'); return; }
    if (Math.hypot(s.x - u.x, s.y - u.y) <= 3.2) {
      (s.cargo ??= []).push(u);
      u.order = IDLE; u.path = []; u.pathIndex = 0; u.moving = false; u.form = undefined;
      this.units = this.units.filter(v => v !== u);
      this.unitById.delete(u.id);
      this.recountPop();
      return;
    }
    if (u.think <= 0 || (u.pathIndex >= u.path.length && !u.pathWait)) {
      u.think = 0.6; u.goal = -1;
      // statek stoi daleko od brzegu: podpływa do najbliższego lądu, gdzie czeka oddział
      // (0.51: do 30 kafelków; przy 9 oddział komputera stał na plaży, a koga czekała dalej w zatoce)
      if (s.order.k === 'idle' && !s.moving && u.pathIndex >= u.path.length && Math.hypot(s.x - u.x, s.y - u.y) < 30) {
        const spot = this.landingSpot(s.team, Math.floor(u.x), Math.floor(u.y), s);
        if (spot && Math.hypot(spot[0] - s.x, spot[1] - s.y) > 1) this.setOrder(s, { k: 'move', x: spot[0], y: spot[1] });
      }
      this.pathTo(u, Math.floor(s.x), Math.floor(s.y));
    }
    this.follow(u, dt);
  }

  /** Miejsce lądowania: kafelek wody najbliżej (x, y), przy którym jest wolny ląd (do 2 kafelków). */
  private landingSpot(team: number, x: number, y: number, ship?: Unit): [number, number] | null {
    const w = this.world, pass = this.passMask(team), C = this.seaCoarse;
    let tries = 0;
    // brzeg najbliżej celu, do którego statek dopłynie (jeziora i odcięte zatoczki pomijamy); szukamy do 60 kafelków
    for (const [wx, wy] of freeTilesAround(w, x, y, 6000, 60, NAVAL)) {
      let shore = false;
      for (let dy = -2; dy <= 2 && !shore; dy++) for (let dx = -2; dx <= 2; dx++) if (w.walkCost(wx + dx, wy + dy, pass) > 0) { shore = true; break; }
      if (!shore) continue;
      if (ship && C) {
        if (tries++ > 300) return null;
        if (C.reach(Math.floor(ship.x), Math.floor(ship.y), wx, wy) === false) continue;
      }
      return [wx, wy];
    }
    return null;
  }

  /** Wysadzenie: jednostki z pokładu na najbliższe wolne kafelki lądu (do 3 kafelków od statku). */
  unload(s: Unit): number {
    const cargo = s.cargo ?? [];
    if (!cargo.length) return 0;
    const spots = freeTilesAround(this.world, Math.floor(s.x), Math.floor(s.y), cargo.length, 3, this.passMask(s.team));
    let n = 0;
    while (cargo.length && n < spots.length) {
      const u = cargo.shift()!, [x, y] = spots[n++];
      u.x = x + 0.5; u.y = y + 0.5; u.z = this.world.surface(u.x, u.y); u.lastX = u.x; u.lastY = u.y;
      u.order = IDLE; u.path = []; u.pathIndex = 0; u.goal = -1;
      // wikingowie: wojsko prosto z łodzi wpada w szał (+30% ataku przez 12 s)
      if (FACTION_MUL[this.players[s.team]?.faction]?.raid) u.bAtk = Math.max(u.bAtk, 12);
      this.units.push(u); this.unitById.set(u.id, u);
    }
    if (n) this.recountPop();
    if (!n && !this.players[s.team].ai) this.msg(s.team, `${UNITS[s.type].name}: za daleko od brzegu, żeby wysadzić wojsko`, 'warn', [Math.floor(s.x), Math.floor(s.y)]);
    return n;
  }

  /** Ścieżka do najbliższego wolnego kafelka przy prostokącie (budynek, drzewo, złoże). */
  private pathNear(u: Unit, x0: number, y0: number, x1: number, y1: number) {
    const w = this.world, ally = this.passOf(u);
    let best: [number, number] | null = null, bd = Infinity;
    for (let y = y0 - 1; y <= y1; y++) for (let x = x0 - 1; x <= x1; x++) {
      if (x >= x0 && x < x1 && y >= y0 && y < y1) continue;
      if (w.walkCost(x, y, ally) === 0) continue;
      const d = (x + 0.5 - u.x) ** 2 + (y + 0.5 - u.y) ** 2;
      if (d < bd) { bd = d; best = [x, y]; }
    }
    if (best) this.pathTo(u, best[0], best[1]);
    else this.pathTo(u, Math.floor((x0 + x1) / 2), Math.floor((y0 + y1) / 2));
  }

  /** Idzie po ścieżce; zwraca true, gdy dotarł do końca. */
  private follow(u: Unit, dt: number): boolean {
    if (u.pathWait) {
      // trasa czeka w kolejce: spróbuj, jeśli zostało trochę budżetu
      if (this.pathBudget <= 0) { u.moving = false; return false; }
      const g = u.goal; u.goal = -1;
      this.pathTo(u, g % this.world.size, Math.floor(g / this.world.size));
      if (u.pathWait) { u.moving = false; return false; }
    }
    if (u.pathIndex >= u.path.length) { u.moving = false; u.stuck = 0; return true; }
    u.moving = true;
    const def = UNITS[u.type];
    // zablokowany przez innych: po chwili przeskakuje punkt trasy albo wyznacza ją od nowa
    const moved = Math.hypot(u.x - u.lastX, u.y - u.lastY);
    u.lastX = u.x; u.lastY = u.y;
    u.stuck = moved < def.speed * dt * 0.2 ? u.stuck + dt : Math.max(0, u.stuck - dt);
    if (u.stuck > 1.2) {
      u.stuck = 0;
      // przeskok punktu trasy tylko wtedy, gdy prosta droga do następnego nie przecina wody ani skał
      const nx = u.path[u.pathIndex + 2], ny = u.path[u.pathIndex + 3];
      if (u.path.length - u.pathIndex > 2 && this.straightWalk(u.x, u.y, nx + 0.5, ny + 0.5, this.passOf(u))) u.pathIndex += 2;
      else { u.path = []; u.pathIndex = 0; u.goal = -1; u.moving = false; return true; }
    }
    const tx = u.path[u.pathIndex] + 0.5, ty = u.path[u.pathIndex + 1] + 0.5;
    const dx = tx - u.x, dy = ty - u.y;
    const dist = Math.hypot(dx, dy);
    const cost = this.world.walkCost(Math.floor(u.x), Math.floor(u.y), this.passOf(u) & ~AVOID) || 1;
    const spd = this.speedOf(u);
    const step = (cost < 1 ? spd / cost : spd / Math.max(1, cost * 0.8)) * dt;
    if (dist > 1e-4) u.dir = screenDir(dx, dy);
    if (dist <= step) {
      u.x = tx; u.y = ty; u.pathIndex += 2;
      // coś stanęło na drodze (np. nowy budynek): wyznacz trasę od nowa
      if (u.pathIndex < u.path.length && this.world.walkCost(u.path[u.pathIndex], u.path[u.pathIndex + 1], this.passOf(u)) === 0) {
        u.path = []; u.pathIndex = 0; u.goal = -1;
      }
    } else {
      u.x += (dx / dist) * step; u.y += (dy / dist) * step;
    }
    u.walk += dt * spd * 2.2;
    return u.pathIndex >= u.path.length;
  }

  /** Ostatni kawałek drogi: prosto do najbliższego punktu prostokąta (gdy ścieżka już się skończyła). */
  private approach(u: Unit, x0: number, y0: number, x1: number, y1: number, dt: number) {
    const px = Math.max(x0, Math.min(x1, u.x)), py = Math.max(y0, Math.min(y1, u.y));
    const dx = px - u.x, dy = py - u.y, d = Math.hypot(dx, dy);
    if (d < 1e-3) return;
    const step = Math.min(d, UNITS[u.type].speed * dt);
    u.dir = screenDir(dx, dy);
    u.moving = true; u.walk += dt * UNITS[u.type].speed * 2.2;
    this.nudge(u, (dx / d) * step, (dy / d) * step);
  }

  // ---------- szukanie celów ----------

  /** Najbliższy wróg w zasięgu. Mury i bramy atakuje sam z siebie tylko komputer (gdy coś go blokuje). */
  private findEnemy(u: Unit, r: number, walls = false): { unit?: number; bld?: number } | null {
    if (UNITS[u.type].civil) return null;
    // czas pokoju: gracze i komputerowi rywale nie zaczepiają się sami (tylko na wyraźny rozkaz)
    const peace = this.time < this.peaceUntil && this.contender(u.team);
    const calm = (team: number) => peace && this.contender(team);
    let best: Unit | null = null, bd = r * r;
    const minR = UNITS[u.type].minRange ?? 0;
    for (const v of this.unitsNear(u.x, u.y, r)) {
      if (v.hp <= 0 || !this.isEnemy(v.team, u.team) || UNITS[v.type].animal || calm(v.team) || !this.canHit(u, v)) continue;
      const d = (v.x - u.x) ** 2 + (v.y - u.y) ** 2;
      if (d < minR * minR) continue;
      if (d < bd) { bd = d; best = v; }
    }
    if (best) return { unit: best.id };
    let bb: Building | null = null, bbd = r;
    for (const b of this.buildingsNear(u.x, u.y, r)) {
      if (!this.isEnemy(b.team, u.team) || b.hp <= 0 || calm(b.team)) continue;
      const isWall = BUILDINGS[b.kind].wall || BUILDINGS[b.kind].gate;
      if (isWall && !walls) continue;
      const d = distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size);
      if (d < bbd) { bbd = d; bb = b; }
    }
    return bb ? { bld: bb.id } : null;
  }

  private findResource(res: Res, x: number, y: number, r: number, fish = false, skip?: number[], team = -1, avoid?: (x: number, y: number) => boolean): [number, number] | null {
    const w = this.world;
    for (let rr = 1; rr <= r; rr++) {
      let best: [number, number] | null = null, bd = Infinity;
      for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== rr) continue;
        const ob = w.obj(x + dx, y + dy), def = OBJECT_RES[ob];
        if (def && def.res === res && (ob === O.FISH) === fish) {
          const d = dx * dx + dy * dy;
          if (d < bd && !(skip && nearSkip(skip, x + dx, y + dy, w.size)) && !(team >= 0 && this.oreBlocked(team, x + dx, y + dy)) && !avoid?.(x + dx, y + dy)) { bd = d; best = [x + dx, y + dy]; }
        }
      }
      if (best) return best;
    }
    return null;
  }

  /**
   * 0.64: czy chłopi drużyny nie doszli niedawno do tego złoża. Tylko ten kafelek: złoże w środku żyły bywa niedostępne,
   * póki nie wybierze się zewnętrznych, a sąsiednie są osiągalne (blokowanie całej żyły odcinało komputer od żelaza).
   */
  oreBlocked(team: number, x: number, y: number): boolean {
    const m = this.unreach.get(team);
    if (!m || !m.size) return false;
    const k = y * this.world.size + x, until = m.get(k);
    if (until === undefined) return false;
    if (until > this.time) return true;
    m.delete(k);
    return false;
  }
  /** 0.64: złoże nieosiągalne dla drużyny przez `sec` sekund (komputer i namiestnik wybiorą inne). */
  markUnreach(team: number, x: number, y: number, sec = 600) {
    let m = this.unreach.get(team);
    if (!m) this.unreach.set(team, m = new Map());
    m.set(y * this.world.size + x, this.time + sec);
    if (m.size > 64) m.delete(m.keys().next().value!);
  }
  /** 0.64: komputer wybiera złoże: nie to, do którego chłopi nie doszli, ani na innym lądzie (zgrubna siatka; bez A*). */
  oreReach(team: number, fx: number, fy: number, x: number, y: number): boolean {
    if (this.oreBlocked(team, x, y)) return false;
    if (this.coarse?.reach(Math.floor(fx), Math.floor(fy), x, y) === false) { this.markUnreach(team, x, y); return false; }
    return true;
  }

  /**
   * 0.64: chłop nie ma drogi do złoża (pusta ścieżka, wyszukiwanie nie przycięte budżetem kroku). Po pierwszej próbie
   * czeka 2 s, po drugiej złoże trafia do pominiętych (rozkaz i pamięć drużyny) i chłop szuka innego w pobliżu; bez innego
   * staje (z ładunkiem: najpierw go oddaje), a człowiek dostaje jedną wiadomość. Wcześniej ponawiał A* co 0,3 s bez końca.
   */
  private gatherNoPath(u: Unit, o: Extract<Order, { k: 'gather' }>) {
    o.fail = (o.fail ?? 0) + 1;
    if (o.fail < 2) { u.think = 2; return; }
    o.fail = undefined;
    const skip = o.skip ??= [];
    skip.push(o.y * this.world.size + o.x);
    this.markUnreach(u.team, o.x, o.y);
    const n = skip.length < 6 ? this.findResource(o.res, o.x, o.y, 10, !!UNITS[u.type].fisher, skip, u.team) : null;
    u.goal = -1; u.path = []; u.pathIndex = 0; u.pathWait = false;
    if (n) { o.x = n[0]; o.y = n[1]; u.think = 0; return; }
    if (!this.players[u.team].ai && this.time - (this.noPathMsg[u.team] ?? -1e9) > 30) {
      this.noPathMsg[u.team] = this.time;
      this.msg(u.team, `${UNITS[u.type].ship ? 'Łodzie' : 'Chłopi'} nie dojdą do ${o.res === 'wood' ? 'drzew' : o.res === 'food' ? 'pożywienia' : 'złoża ' + RES_GENITIVE[o.res]}: droga zamknięta. Wskaż inne miejsce.`, 'warn', [o.x, o.y]);
    }
    if (u.carryN > 0) o.phase = 'return'; else this.setOrder(u, IDLE);
  }
  private noPathMsg: number[] = [];

  private nearestDropoff(u: Unit): Building | null {
    let best: Building | null = null, bd = Infinity;
    for (const b of this.buildings) {
      if (b.team !== u.team || !b.done || !BUILDINGS[b.kind].dropoff) continue;
      if (UNITS[u.type].ship && (b.kind !== 'przystan' || this.blockaded(b))) continue;
      const d = distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  // ---------- krok symulacji ----------

  step(dt: number) {
    if (this.over) return;
    this.time += dt;
    this.steps++;
    this.wfx = weatherFx(weatherAt(this.time, this.world.gen.seedNum, this.seasons));
    this.sightK = (this.director?.active('zacmienie', this.time) ? Math.min(0.55, sightMul(this.time)) : sightMul(this.time)) * this.wfx.sight;
    if (this.effects.length && this.time - this.effects[0].t > 2) this.effects = this.effects.filter(e => this.time - e.t <= 2);
    // targ: cena dąży do poziomu wynikającego z podaży (zapasy wszystkich królestw)
    if (this.steps % 30 === 0) for (const r of TRADE_RES) this.market[r] += (marketTarget(this, r) - this.market[r]) * 0.01;
    this.pathBudget = PATH_BUDGET;
    // spójne składowe siatek liczone po kawałku (pytania „czy dojdę” bez przeszukiwania mapy)
    if (this.coarse?.warm(40) === false) this.seaCoarse?.warm(40);
    this.rebuildGrid();
    for (const b of this.buildings) this.updateProduction(b, dt);
    this.updateForts(dt);
    for (const u of this.units) this.updateUnit(u, dt);
    this.updateCapture(dt);
    if (this.steps % 45 === 7) this.travel();
    if (this.steps % 10 === 3) this.updateRanks();
    if (this.steps % 15 === 8) this.updateMorale();
    for (let t = 0; t < this.players.length; t++) { const st = this.players[t]?.strike; if (st && this.time >= st[2]) this.thunder(t); }
    if (this.steps % 60 === 41) this.chronicle.update(this);
    if (this.steps % 15 === 4) this.updateFires(0.5);
    if (this.steps % 30 === 17) this.updateWallRegen();
    if (this.steps % 30 === 19) this.updateSorties();
    if (this.war && this.steps % 300 === 77) this.war.update(this);
    if (this.seasons && this.steps % 30 === 23) this.updateSeason();
    updateStewards(this);
    this.updateRetreat();
    this.separate(dt);
    this.keepInPens();
    this.updateProjectiles(dt);
    this.updateAI();
    for (const b of this.bots) if (!this.defeated[b.team] && this.active[b.team]) b.tick(this);
    for (const k of this.keepers.values()) if (!this.defeated[k.team]) k.tick(this);
    this.nations?.update(this);
    this.director?.update(this);
    this.updateHorde();
    this.updateRelics();
    this.updateLoot();
    this.updateIncome();
    updateDynasty(this);
    this.places?.update(this);
    this.missions?.update(this);
    this.legends?.update(this);
    this.wilds?.update(this, dt);
    if (this.nawia && this.steps % 30 === 11) this.nawia.update(this);
    this.cleanup();
    if (this.over) this.chronicle.update(this);
    if (this.steps % 6 === 0) this.updateVision();
  }

  /** Przelicza mgłę wojny graczy: widzą to, co ich jednostki i budynki oraz sojusznicy; nocą wzrok słabnie. */
  updateVision() {
    if (!this.fog) return;
    const night = this.sightK;
    this.visions.forEach((v, team) => {
      if (!v) return;
      const src: SightSource[] = [];
      for (const u of this.units) if (this.friends(team, u.team)) src.push({ x: u.x, y: u.y, r: Math.max(2, (UNITS[u.type].sight + (this.players[u.team]?.mods.uSight[u.type] ?? 0)) * night) });
      for (const b of this.buildings) if (this.friends(team, b.team)) src.push({ x: b.x + b.size / 2, y: b.y + b.size / 2, r: b.done ? 4 + b.size : 2 });
      // turniej: widzowie i rycerze widzą szranki
      for (const t of this.places?.s.tourneys ?? []) if (t.x !== undefined && this.friends(team, t.team)) { src.push({ x: t.x - 4, y: t.y!, r: 6 }); src.push({ x: t.x + 4, y: t.y!, r: 6 }); }
      v.update(src);
      for (const b of this.buildings) if (!this.friends(team, b.team) && v.visibleRect(b.x, b.y, b.size)) v.seenBuildings.add(b.id);
    });
  }

  private updateProduction(b: Building, dt: number) {
    if (!b.done) return;
    const p = this.players[b.team];
    if (b.research) {
      // tryb Korona (techPace): epoki i badania od Księstwa trwają dłużej
      const T = TECHS[b.research], k = T.era ? this.techPace.era : (T.epoch ?? 0) >= 2 ? this.techPace.time : 1;
      b.rt += dt * p.mods.work * p.mods.research / k;
      if (b.rt >= TECHS[b.research].time) {
        const id = b.research;
        b.research = null; b.rt = 0;
        const fresh = !p.techs.includes(id);
        if (fresh) p.techs.push(id);
        const era = TECHS[id].era;
        // 0.63: jednorazowe punkty ścieżek (Sejm, Filozofia), Uniwersytet (Biblioteka 2× wytrzymalsza), Wielka kartografia
        if (fresh && TECHS[id].pts) { p.dev.pts += TECHS[id].pts!; if (!p.ai) this.msg(b.team, `+${TECHS[id].pts} punkty ścieżek (okno Rozwój)`, 'info'); }
        if (fresh && id === 'uniwersytet') for (const L of this.buildings) if (L.team === b.team && L.kind === 'biblioteka') this.raiseUni(L);
        if (fresh && id === 'kartografia2') this.visions[b.team]?.exploreAll();
        if (era) {
          p.dev.pts += ERA_POINTS;
          if (this.contender(b.team)) {
            this.chronicle.epoch(this, b.team, era);
            this.chronicle.posting = true;
            this.story(b.team, `Nastaje nowa epoka: ${EPOCHS[era].name}! Odblokowano: ${EPOCHS[era].info}. Masz ${p.dev.pts} punkty ścieżek do rozdania (okno „Rozwój”).`, -1);
            this.chronicle.posting = false;
            for (const t of this.contenders()) if (t !== b.team && !this.players[t].bot) this.msg(t, `${this.names[b.team]} wchodzi w epokę: ${EPOCHS[era].name}`, 'info');
            // 0.62 (runda 12): podpowiedź o Bibliotece (żadna lekcja jej nie uczy), gdy gracz jej jeszcze nie ma
            if (era === 1 && !p.ai && !this.buildings.some(o => o.team === b.team && o.kind === 'biblioteka'))
              this.msg(b.team, 'Postaw Bibliotekę (menu chłopa): pisze księgi, bez których nie wejdziesz do Księstwa. Dwóch chłopów od razu zostanie w niej skrybami', 'info');
          }
        } else {
          this.msg(b.team, `Zbadano: ${TECHS[id].name}`);
          this.deed(b.team, 'wiedza', 1);
        }
        this.applyMods(b.team);
        // limit ludności mógł urosnąć (Korona gospodarna): odświeżony od razu, nie dopiero po stracie
        this.recountPop();
      }
    }
    if (b.kind === 'biblioteka') this.updateLibrary(b, dt);
    if (!b.queue.length) return;
    // zwierzęta nie wliczają się do ludności, ale zagroda ma ograniczone miejsce
    if (isAnimal(b.queue[0])) {
      const penCap = PEN_CAPACITY + p.mods.penCap;
      if (this.units.filter(u => u.home === b.id).length >= penCap) {
        if (!b.stalled) this.msg(b.team, `Zagroda jest pełna (${penCap} zwierząt)`, 'warn');
        b.stalled = true;
        return;
      }
    } else if (b.kind === 'przystan' && this.blockaded(b)) {
      // blokada: wrogi okręt pod przystanią, nic nie zejdzie na wodę
      if (!b.stalled) this.msg(b.team, 'Przystań zablokowana: wrogi okręt stoi u wejścia. Odpędź go galerami albo strzelcami z brzegu.', 'alert', [b.x + 1, b.y + 1]);
      b.stalled = true;
      return;
    } else if (p.pop >= p.popCap) {
      if (!b.stalled) this.msg(b.team, p.popCap >= POP_LIMIT ? `Osiągnięto limit ${POP_LIMIT} jednostek` : 'Osiągnięto limit ludności: zbuduj dom', 'warn');
      b.stalled = true;
      return;
    }
    b.stalled = false;
    b.qt += dt * FACTION_MUL[p.faction].train * p.mods.work * (b.kind === 'barracks' ? p.mods.drill : b.kind === 'stable' ? p.mods.stableDrill : 1);
    const type = b.queue[0];
    if (b.qt < UNITS[type].time) return;
    if (b.qc && b.qc.length === b.queue.length) b.qc.shift();
    b.queue.shift(); b.qt = 0;
    const [ax, ay] = b.rally ?? [b.x + b.size, b.y + b.size];
    const animal = isAnimal(type);
    const ship = !!UNITS[type].ship;
    const spot = animal ? [b.x + 1, b.y + 1] : freeTilesAround(this.world, Math.max(b.x - 1, Math.min(b.x + b.size, ax)), Math.max(b.y - 1, Math.min(b.y + b.size, ay)), 1, ship ? 8 : 6, this.passMask(b.team) | (ship ? NAVAL : 0))[0];
    if (!spot) return;
    const u = this.createUnit(type, b.team, spot[0], spot[1]);
    if (animal) { u.home = b.id; return; }
    p.pop++;
    // 0.63: Szkoła weteranów: nowi żołnierze z koszar, stajni i fortecy od razu ze stopniem
    if (p.mods.startRank > u.rank && (b.kind === 'barracks' || b.kind === 'stable' || b.kind === 'forteca') && soldierLike(type)) {
      u.rank = Math.min(RANKS.length - 1, p.mods.startRank);
      u.maxHp = this.maxHpOf(u); u.hp = u.maxHp;
    }
    if (b.rally) {
      const [rx, ry] = b.rally;
      if (UNITS[type].fisher && this.world.obj(rx, ry) === O.FISH) this.command(b.team, { t: 'gather', ids: [u.id], x: rx, y: ry });
      else if (UNITS[type].gatherer && (OBJECT_RES[this.world.obj(rx, ry)] || this.buildings.some(f => f.kind === 'farm' && f.team === b.team && rx >= f.x && ry >= f.y && rx < f.x + 3 && ry < f.y + 3))) {
        this.command(b.team, { t: 'gather', ids: [u.id], x: rx, y: ry });
      } else this.setOrder(u, { k: 'move', x: rx, y: ry });
    }
  }

  /** 0.63: Biblioteka staje się Uniwersytetem: poziom 1 (wygląd) i dwa razy więcej wytrzymałości (także odbudowana). */
  raiseUni(b: Building) {
    if ((b.lv ?? 0) >= 1) return;
    b.lv = 1;
    const nm = 2 * bldMaxHp('biblioteka', this.players[b.team]?.faction);
    b.hp = (b.hp * nm) / b.maxHp; b.maxHp = nm;
  }
  /** 0.62: tempo pisania ksiąg w Bibliotece (księgi na sekundę). */
  bookRateOf(b: Building): number {
    const P = this.players[b.team];
    const w = (b.crew ?? []).reduce((s, u) => s + scribeWeight(u.type, P.techs), 0);
    return (1 / LIB_BASE + w / LIB_SCRIBE) * P.mods.books * this.techPace.rare;
  }
  /** Ukończona Biblioteka drużyny (albo null). */
  libraryOf(team: number): Building | null {
    return this.buildings.find(b => b.team === team && b.kind === 'biblioteka' && b.done && b.hp > 0) ?? null;
  }
  /** Księgi na sekundę dla drużyny (0 bez Biblioteki). */
  bookRate(team: number): number { const b = this.libraryOf(team); return b ? this.bookRateOf(b) : 0; }
  /**
   * 0.62 (runda 12): okresowe źródła ksiąg z mapy (miejsca mocy, klasztor, kursy kogi) w tempie rozwoju: co ile okresów
   * przychodzi księga (rare 0,25 w Koronie: co czwarty; to samo co mnożenie przez techPace.rare, ale w całych księgach).
   * Jednorazowe łupy (ruiny, wyprawy, krypty, nekropolia) bez zmian.
   */
  rareEvery(): number { return Math.max(1, Math.round(1 / this.techPace.rare)); }
  private updateLibrary(b: Building, dt: number) {
    // 0.62 (runda 12): wolne miejsce dla skryby przez 2 minuty: jedna podpowiedź (do zapełnienia Biblioteki)
    const cap = this.crewCap(b);
    if ((b.crew?.length ?? 0) >= cap) { b.fr = undefined; b.frm = undefined; }
    else if (b.fr === undefined) b.fr = this.time;
    else if (!b.frm && this.time - b.fr >= 120) {
      b.frm = true;
      if (!this.players[b.team].ai) this.msg(b.team, `Biblioteka ma wolne miejsca dla skrybów (${b.crew?.length ?? 0}/${cap}): każdy skryba to szybsze księgi (Skryba + w Bibliotece)`, 'info', [b.x, b.y]);
    }
    b.bk = (b.bk ?? 0) + dt * this.bookRateOf(b);
    if (b.bk >= 1) { const n = Math.floor(b.bk); b.bk -= n; this.players[b.team].rare.ksiegi += n; }
  }

  private updateUnit(u: Unit, dt: number) {
    const def = UNITS[u.type];
    u.cd = Math.max(0, u.cd - dt);
    u.think -= dt;
    u.working = false;
    const o = u.order;
    const ai = this.players[u.team].ai;
    if (def.animal) { this.updateAnimal(u, dt); return; }
    if (u.bAtk > 0) u.bAtk = Math.max(0, u.bAtk - dt);
    if (u.bSlow > 0) u.bSlow = Math.max(0, u.bSlow - dt);
    if (u.bHaste > 0) u.bHaste = Math.max(0, u.bHaste - dt);
    if (u.air) return;
    if (u.bArm) u.bArm = Math.max(0, u.bArm - dt);
    if (u.bStun) {
      // kamień: stoi jak posąg
      u.bStun = Math.max(0, u.bStun - dt); u.moving = false; u.working = false;
      return;
    }
    if (def.caster) {
      u.mana = Math.min(100, u.mana + dt * 1.2 * this.players[u.team].mods.mana);
      for (let i = 0; i < u.scd.length; i++) if (u.scd[i] > 0) u.scd[i] = Math.max(0, u.scd[i] - dt);
      if ((this.steps + u.id) % 15 === 0) this.autoCast(u);
    }
    if (u.lvl && !u.learn && u.lvl >= HERO_CHOICE_LEVEL && (this.players[u.team].bot || this.players[u.team].ai)) {
      const ch = HERO_CHOICE[u.type];
      if (ch) u.learn = ch[(u.id + this.world.gen.seedNum) % 2];
    }
    if (u.lvl) {
      const regen = 1 + u.items.reduce((s, i) => s + (ITEMS[i].regen ?? 0), 0);
      u.mana = Math.min(this.maxManaOf(u), u.mana + dt * regen * this.players[u.team].mods.mana);
      for (let i = 0; i < u.scd.length; i++) if (u.scd[i] > 0) u.scd[i] = Math.max(0, u.scd[i] - dt);
    }
    if (u.life > 0) {
      // przywołany wilk: znika po czasie, trzyma się bohatera
      u.life -= dt;
      if (u.life <= 0) { u.hp = 0; return; }
      if (o.k === 'idle' && u.think <= 0) {
        const m = this.unitById.get(u.home);
        if (m && Math.hypot(m.x - u.x, m.y - u.y) > 4) { u.think = 1; this.setOrder(u, { k: 'move', x: Math.floor(m.x), y: Math.floor(m.y) }); return; }
      }
    } else if (def.beast && this.updateBeast(u)) return;
    switch (o.k) {
      case 'idle':
        u.moving = false;
        if (!def.gatherer && u.think <= 0) {
          u.think = 0.4 + this.rnd() * 0.2;
          // postawa „stój w miejscu”: tylko to, co już w zasięgu broni
          const e = this.findEnemy(u, u.stance === 2 ? this.rangeOf(u) + 0.5 : def.sight * this.sightK, ai);
          if (e) { u.ax = Math.floor(u.x); u.ay = Math.floor(u.y); this.setOrder(u, { k: 'attack', ...e, auto: true, resume: IDLE }); }
        }
        break;
      case 'patrol':
        if (u.think <= 0) {
          u.think = 0.4;
          const e = this.findEnemy(u, def.sight * this.sightK, ai);
          if (e) { this.setOrder(u, { k: 'attack', ...e, auto: true, resume: { ...o } }); break; }
        }
        if (this.follow(u, dt) && this.arrived(u, o)) this.setOrder(u, { k: 'patrol', x: o.bx, y: o.by, bx: o.x, by: o.y });
        break;
      case 'guard': this.updateGuard(u, o, dt); break;
      case 'move':
        if (this.follow(u, dt) && this.arrived(u, o)) this.setOrder(u, IDLE);
        break;
      case 'amove':
        if (u.think <= 0) {
          u.think = 0.4;
          const e = this.findEnemy(u, def.sight * this.sightK, ai && u.blocked > 0);
          if (e) { this.setOrder(u, { k: 'attack', ...e, auto: true, resume: { ...o } }); break; }
        }
        if (this.follow(u, dt) && this.arrived(u, o)) {
          // komputer zatrzymany przed celem (np. murem) rozbija to, co mu przeszkadza
          if (ai && Math.hypot(o.x + 0.5 - u.x, o.y + 0.5 - u.y) > 3) {
            const e = this.findEnemy(u, 4, true);
            if (e) { this.setOrder(u, { k: 'attack', ...e, auto: true, resume: { ...o } }); break; }
          }
          this.setOrder(u, IDLE);
        }
        break;
      case 'attack': this.updateAttack(u, o, dt); break;
      case 'gather': this.updateGather(u, o, dt); break;
      case 'board': this.updateBoard(u, o, dt); break;
      case 'garrison': this.updateGarrison(u, o, dt); break;
      case 'trade': this.updateTrade(u, o, dt); break;
      case 'unload':
        if (this.follow(u, dt)) {
          // koniec odcinka dalekiego rejsu (punkt trasy po siatce morskiej): płynie dalej, wysadza dopiero u celu
          if (!this.arrived(u, o)) break;
          this.unload(u); this.setOrder(u, IDLE);
        }
        break;
      case 'build': this.updateBuild(u, o, dt); break;
      case 'cast': this.updateCast(u, o, dt); break;
    }
    // leczenie: medycyna poza walką, Królestwo Natury przy drzewach
    if (u.hp > 0 && u.hp < u.maxHp && this.steps % 30 === (u.id % 30)) {
      const p = this.players[u.team];
      let heal = o.k !== 'attack' ? p.mods.heal : 0;
      if (FACTION_MUL[p.faction].forestHeal && this.nearTrees(u.x, u.y)) heal += 1 + p.mods.forestHeal;
      if (def.beast && o.k === 'idle' && u.life <= 0) heal += 6;
      if (u.items.includes('pierscien')) heal += 2;
      if (u.type === 'woj') heal += p.mods.wojRegen;
      if (heal) u.hp = Math.min(u.maxHp, u.hp + heal);
    }
    if (def.heals && this.steps % 30 === (u.id % 30)) {
      // mnich: leczy rannych sojuszników i (u ludu niezależnego) wszystkich, którzy nie są wrogami
      for (const v of this.unitsNear(u.x, u.y, 5)) {
        if (v === u || v.hp <= 0 || v.hp >= v.maxHp || UNITS[v.type].animal || this.isEnemy(v.team, u.team)) continue;
        const N = this.nations?.of(u.team);
        if (N && !this.nations!.of(v.team) && (N.rep[v.team] ?? 0) < 0) continue;
        if (Math.hypot(v.x - u.x, v.y - u.y) > 4.5) continue;
        v.hp = Math.min(v.maxHp, v.hp + def.heals * this.players[u.team].mods.templeHeal); u.working = true;
      }
    }
    const h = this.world.surface(u.x, u.y);
    u.z += (h - u.z) * Math.min(1, dt * 12);
  }

  private nearTrees(x: number, y: number): boolean {
    const cx = Math.floor(x), cy = Math.floor(y);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const o = this.world.obj(cx + dx, cy + dy);
      if (isTree(o)) return true;
    }
    return false;
  }

  /** Zwierzę: dorasta, daje dochód i spaceruje po swojej zagrodzie. */
  private updateAnimal(u: Unit, dt: number) {
    const a = UNITS[u.type].animal!, p = this.players[u.team];
    u.age += dt * p.mods.animalGrow;
    if (u.age >= a.grow && a.trickle) {
      u.trickle += dt;
      if (u.trickle >= a.trickle[1]) { u.trickle = 0; p.res[a.trickle[0]] += 1; }
    }
    // dzikie stado: pasie się szerzej, a kiedy chłopi na nie polują, stoi
    const wild = u.team === this.beastTeam;
    if (wild && u.stock < (a.meat ?? 0) && u.order.k === 'move') this.setOrder(u, IDLE);
    if (u.order.k === 'move') { if (this.follow(u, dt)) this.setOrder(u, IDLE); }
    else {
      u.moving = false;
      if (u.think <= 0 && !(wild && u.stock < a.meat)) {
        u.think = 3 + this.rnd() * 5;
        const pen = u.home >= 0 ? this.bldById.get(u.home) : undefined;
        const [x0, y0, n] = pen ? [pen.x, pen.y, pen.size] : wild ? [u.hx - 3, u.hy - 3, 7] : [u.hx - 1, u.hy - 1, 3];
        const tx = x0 + Math.floor(this.rnd() * n), ty = y0 + Math.floor(this.rnd() * n);
        if (this.world.walkCost(tx, ty) > 0) this.setOrder(u, { k: 'move', x: tx, y: ty });
      }
    }
    const h = this.world.surface(u.x, u.y);
    u.z += (h - u.z) * Math.min(1, dt * 12);
  }

  /** Bestia: pilnuje legowiska; za daleko od niego wraca i się leczy. Zwraca true, gdy przejęła sterowanie. */
  private updateBeast(u: Unit): boolean {
    const d = Math.hypot(u.x - u.hx - 0.5, u.y - u.hy - 0.5);
    if (u.order.k === 'attack' && d > 13) { this.setOrder(u, { k: 'move', x: u.hx, y: u.hy }); return true; }
    if (u.order.k === 'idle' && d > 3 && u.think <= 0) { u.think = 1; this.setOrder(u, { k: 'move', x: u.hx, y: u.hy }); return true; }
    if (u.order.k === 'move' && d > 3) return false;
    return false;
  }

  private updateAttack(u: Unit, o: Extract<Order, { k: 'attack' }>, dt: number) {
    const def = UNITS[u.type];
    const ai = this.players[u.team].ai;
    const t = o.unit !== undefined ? this.unitById.get(o.unit) : undefined;
    const b = o.bld !== undefined ? this.bldById.get(o.bld) : undefined;
    if ((o.unit !== undefined && (!t || t.hp <= 0 || !this.canHit(u, t))) || (o.bld !== undefined && (!b || b.hp <= 0))) {
      const next = o.auto || o.resume?.k === 'amove' ? this.findEnemy(u, def.sight, ai) : null;
      if (next) this.setOrder(u, { k: 'attack', ...next, auto: o.auto, resume: o.resume });
      else this.setOrder(u, o.resume ?? IDLE);
      return;
    }
    let tx: number, ty: number, dist: number, inRange: boolean;
    if (t) {
      tx = t.x; ty = t.y; dist = Math.hypot(t.x - u.x, t.y - u.y);
      inRange = dist <= this.rangeOf(u) + 0.45;
    } else {
      const bb = b!;
      tx = bb.x + bb.size / 2; ty = bb.y + bb.size / 2;
      dist = distRect(u.x, u.y, bb.x, bb.y, bb.x + bb.size, bb.y + bb.size);
      inRange = dist <= this.rangeOf(u) + 0.25;
    }
    if (o.auto && dist > def.sight * 1.6) { this.setOrder(u, o.resume ?? IDLE); return; }
    // katapulta nie strzela do kogoś tuż obok: szuka innego celu albo czeka
    if (t && def.minRange && dist < def.minRange) {
      const next = this.findEnemy(u, def.sight, ai);
      this.setOrder(u, next ? { k: 'attack', ...next, auto: true, resume: o.resume } : (o.resume ?? IDLE));
      return;
    }
    if (o.auto && !inRange && u.stance === 2) { this.setOrder(u, o.resume ?? IDLE); return; }
    // postawa obronna: nie goni dalej niż 7 kafelków od miejsca, którego broni
    if (o.auto && u.stance === 1 && u.ax !== undefined && Math.hypot(u.x - u.ax - 0.5, u.y - u.ay! - 0.5) > 7) {
      this.setOrder(u, o.resume && o.resume.k !== 'idle' ? o.resume : { k: 'move', x: u.ax, y: u.ay! });
      return;
    }
    // przejmowanie: gdy budynek jest już osłabiony, wszyscy podchodzą pod same mury
    const capping = !!(o.cap && b && b.hp <= b.maxHp * CAPTURE_HP + 0.5 && this.capturable(b, u.team));
    if (o.cap && b && !this.capturable(b, u.team)) { this.setOrder(u, IDLE); return; }
    if (capping) inRange = dist <= 1.3;
    if (capping && inRange) {
      u.path = []; u.pathIndex = 0; u.pathWait = false; u.goal = -1; u.moving = false; u.working = true; u.blocked = 0;
      u.dir = screenDir(tx - u.x, ty - u.y);
      let by = this.capturers.get(b!.id);
      if (!by) this.capturers.set(b!.id, by = new Map());
      by.set(u.team, (by.get(u.team) ?? 0) + 1);
    } else if (u.kite !== undefined && this.time < u.kite) {
      // odskok konnego łucznika: jedzie dalej po wyznaczonej drodze, potem znów strzela
      this.follow(u, dt);
    } else if (inRange && def.mounted && def.ranged && t && !UNITS[t.type].ranged && dist < 2.2 && u.cd > 0.3 && this.runAway(u, t)) {
      this.follow(u, dt);
    } else if (inRange) {
      u.path = []; u.pathIndex = 0; u.pathWait = false; u.goal = -1; u.moving = false; u.working = true; u.blocked = 0;
      u.dir = screenDir(tx - u.x, ty - u.y);
      if (u.cd <= 0) {
        u.cd = def.cooldown;
        const armor = t ? UNITS[t.type].armor : BUILDINGS[b!.kind].armor;
        const arm = t ? this.armorOf(t) : armor;
        let dmg = damage(this.atkOf(u, t ? t.team : b!.team), arm, { rangedVsBuilding: !!def.ranged && !!b, mountedVsRanged: !!def.mounted && !!t && !!UNITS[t.type].ranged });
        if (b && def.siege) dmg = Math.round(dmg * def.siege);
        if (t && def.vsMounted && UNITS[t.type].mounted) dmg = Math.round(dmg * def.vsMounted);
        if (u.charge && t) { dmg *= 2; u.charge = false; }
        if (def.ranged) {
          this.projectiles.push({
            sx: u.x, sy: u.y, sz: u.z, unit: t?.id, bld: b?.id, tx, ty, tz: t ? t.z : this.world.footprint(b!.x, b!.y, b!.size).h,
            dmg, t: 0, dur: 0.12 + dist / (def.proj === 3 ? 5 : def.splash ? 7 : 10), team: u.team, from: u.id, kind: def.proj ?? (def.splash ? 1 : 0),
            splash: def.splash && def.proj === 3 ? def.splash * (this.players[u.team]?.mods.siegeSplash ?? 1) : def.splash,
            ...(def.proj === 3 ? { sg: def.siege, bo: def.siegeOnly || undefined } : {}),
          });
        } else if (t) this.hitUnit(t, dmg, u);
        else this.hitBuilding(b!, dmg, u);
      }
    } else {
      // nowa trasa co pół sekundy albo od razu po dojściu do końca poprzedniej (pusta trasa: cel nieosiągalny, czekamy)
      if (u.think <= 0 || (u.pathIndex >= u.path.length && !u.pathWait && u.path.length > 0)) {
        u.think = 0.5;
        // cel za przeszkodą: komputer po chwili atakuje to, co go blokuje (mur, bramę)
        if (u.pathIndex >= u.path.length && !u.moving) u.blocked += 0.5; else u.blocked = Math.max(0, u.blocked - 0.25);
        if (ai && u.blocked > 2 && !(b && (BUILDINGS[b.kind].wall || BUILDINGS[b.kind].gate))) {
          const w = this.findEnemy(u, 4, true);
          if (w?.bld !== undefined && w.bld !== o.bld) { this.setOrder(u, { k: 'attack', ...w, auto: true, resume: o.resume }); return; }
        }
        // pościg: budżet A* rośnie z odległością (cel tuż za urwiskiem nie przeszukuje pół mapy)
        if (t) this.pathTo(u, Math.floor(t.x), Math.floor(t.y), false, Math.min(30000, 2500 + dist * dist * 30));
        else { const bb = b!; this.pathNear(u, bb.x, bb.y, bb.x + bb.size, bb.y + bb.size); }
      }
      this.follow(u, dt);
    }
  }

  /** Odskok od wroga o kilka kafelków (konny łucznik); false, gdy nie ma dokąd. */
  private runAway(u: Unit, from: Unit): boolean {
    const dx = u.x - from.x, dy = u.y - from.y, d = Math.hypot(dx, dy) || 1;
    for (const ang of [0, 0.6, -0.6, 1.2, -1.2]) {
      const c = Math.cos(ang), s = Math.sin(ang);
      const fx = Math.floor(u.x + ((dx * c - dy * s) / d) * 3.5), fy = Math.floor(u.y + ((dx * s + dy * c) / d) * 3.5);
      if (!this.world.inBounds(fx, fy) || this.world.walkCost(fx, fy) <= 0) continue;
      this.pathTo(u, fx, fy);
      if (!u.path.length && !u.pathWait) continue;
      u.kite = this.time + 0.9; u.working = false;
      return true;
    }
    return false;
  }

  private alert(team: number, x: number, y: number) {
    if (this.players[team].ai || this.time - this.lastAlert[team] < 20) return;
    this.lastAlert[team] = this.time;
    this.msg(team, 'Jesteśmy atakowani!', 'alert', [Math.floor(x), Math.floor(y)]);
  }

  /** Taktyka: cios z boku i od tyłu, premie i kary szyków. splash: odłamek albo czar obszarowy. */
  tactical(t: Unit, dmg: number, from: Unit, splash = false): number {
    const fd = UNITS[from.type], td = UNITS[t.type];
    if (td.animal || td.flier || fd.siegeOnly) return dmg;
    const ranged = !!fd.ranged || splash;
    const tf = t.fok ? t.form : undefined, ff = from.fok ? from.form : undefined;
    let mul = 1;
    // strona ciosu względem kierunku patrzenia celu: przód (±60°), bok albo tył
    const ax = from.x - t.x, ay = from.y - t.y, L = Math.hypot(ax, ay);
    let side = 0;
    if (L > 0.05 && !splash) {
      const [fx, fy] = FACE[t.dir & 7], dot = (fx * ax + fy * ay) / L;
      side = dot > 0.5 ? 0 : dot < -0.5 ? 2 : 1;
    }
    if (side && tf !== 'czworobok' && !td.boss) {
      const k = (side === 2 ? REAR_MUL : FLANK_MUL) + (this.players[from.team]?.mods.flank ?? 0);
      this.shake(t, side === 2 ? 6 : 3);
      mul *= ranged ? 1 + (k - 1) / 2 : k;
      if (this.time - (t.fl ?? -9) > 1.2) { t.fl = this.time; this.fx(EFFECT.flanka, t.x, t.y, side); }
    }
    const fm = this.players[from.team]?.mods, tm = this.players[t.team]?.mods;
    if (ff === 'klin' && !ranged) mul *= fd.mounted && fm?.wedge ? 1.35 : 1.2;
    if (tf === 'linia' && side === 0 && !ranged) mul *= 0.8;
    if (ff === 'luzem' && !ranged) mul *= 0.9;
    if (ff === 'czworobok' && td.mounted) mul *= 1.5;
    if (tf === 'luzem') mul *= splash ? 0.5 : ranged ? 0.8 : 1;
    let d = dmg * mul;
    if (tf === 'linia' && side === 0 && ranged) d -= 2;
    if (tf === 'klin' && !(td.mounted && tm?.wedge)) d += 1;
    if (tf === 'kolumna') d += 2;
    return Math.max(1, Math.round(d));
  }

  // ---------- morale ----------

  /** Czy jednostka ma morale (wojsko z krwi i kości; nieumarli, bestie, machiny, statki, bohaterowie i król nie). */
  hasMorale(u: Unit): boolean {
    const d = UNITS[u.type];
    return !d.gatherer && !d.civil && !d.animal && !d.beast && !d.horde && !d.boss && !d.ship && !d.siegeOnly && !d.flier && !d.hero && u.lvl === 0 && u.type !== 'king' && u.type !== 'katapulta' && u.type !== 'trebusz' && u.type !== 'berserker' && u.life <= 0;
  }
  /** Spadek morale (w zasięgu chorągwi o połowę mniejszy). */
  shake(u: Unit, amt: number) {
    if (!this.hasMorale(u) || u.flee) return;
    u.mor = Math.max(0, (u.mor ?? 100) - amt * (u.insp ? 0.5 : 1) * (this.players[u.team]?.mods.morale ?? 1));
  }
  private lastRout: number[] = [];
  /** Co pół sekundy: chorągwie, odzyskiwanie ducha, przewaga wroga i rozsypka (ucieczka na 6 s). */
  private updateMorale() {
    const t = this.time, n = this.players.length, c = this.gridCols;
    // liczebność walczących w komórkach siatki (po drużynach): tanie przybliżenie „ilu nas, ilu ich” w promieniu ~6
    const cnt = new Map<number, Int16Array>();
    for (const [k, a] of this.ugrid) {
      let row: Int16Array | undefined;
      for (const v of a) {
        const d = UNITS[v.type];
        if (v.hp <= 0 || d.civil || d.animal || v.team >= n) continue;
        (row ??= new Int16Array(n))[v.team]++;
      }
      if (row) cnt.set(k, row);
    }
    // rywale w czasie pokoju nie odbierają sobie ducha (i tak nie mogą się zranić)
    const enemy = this.players.map((_, a) => this.players.map((__, b) => a !== b && this.isEnemy(a, b) && !this.truce(a, b)));
    // kto podtrzymuje ducha: chorążowie, król, bohaterowie (7 kafelków), umocnienia i ratusz (6 od murów)
    const aura: [number, number, number, number, number][][] = this.players.map(() => []);
    for (const v of this.units) if (v.hp > 0 && v.team < n && (UNITS[v.type].banner || v.type === 'king' || v.lvl > 0)) aura[v.team].push([v.x, v.y, v.x, v.y, 7 + (UNITS[v.type].banner ? this.players[v.team].mods.bannerR : 0)]);
    for (const b of this.buildings) if (b.done && b.team < n && (BUILDINGS[b.kind].fort || b.kind === 'townhall')) aura[b.team].push([b.x, b.y, b.x + b.size, b.y + b.size, 6]);
    for (const u of this.units) {
      if (!this.hasMorale(u)) continue;
      if (u.flee) {
        if (t < u.flee) continue;
        u.flee = undefined; u.mor = 45; this.setOrder(u, IDLE);
      }
      let foes = 0, mates = -1;
      const x0 = Math.max(0, Math.floor((u.x - 4) / CELL)), x1 = Math.min(c - 1, Math.floor((u.x + 4) / CELL));
      const y0 = Math.max(0, Math.floor((u.y - 4) / CELL)), y1 = Math.min(c - 1, Math.floor((u.y + 4) / CELL));
      const en = enemy[u.team];
      for (let by = y0; by <= y1; by++) for (let bx = x0; bx <= x1; bx++) {
        const row = cnt.get(by * c + bx);
        if (!row) continue;
        mates += row[u.team];
        for (let k = 0; k < n; k++) if (en?.[k]) foes += row[k];
      }
      let insp = false;
      for (const [ax, ay, bx, by, r] of aura[u.team] ?? []) if (distRect(u.x, u.y, ax, ay, bx, by) <= r) { insp = true; break; }
      u.insp = insp;
      const m = u.mor ?? 100;
      if (!foes) { if (m < 100) u.mor = Math.min(100, m + (insp ? 4 : 2)); continue; }
      if (foes > mates * 1.5 + 1) this.shake(u, 1.5);
      if ((u.mor ?? 100) >= 30) continue;
      // rozsypka: ucieka od wroga na kilka sekund, nie słucha rozkazów
      let fx = 0, fy = 0, nf = 0;
      for (const v of this.unitsNear(u.x, u.y, 7)) if (v.hp > 0 && v.team !== u.team && this.isEnemy(v.team, u.team) && !UNITS[v.type].animal) { fx += v.x; fy += v.y; nf++; }
      if (!nf) continue;
      const ex = fx / nf, ey = fy / nf, L = Math.hypot(u.x - ex, u.y - ey) || 1;
      const [gx, gy] = freeTilesAround(this.world, Math.floor(u.x + ((u.x - ex) / L) * 9), Math.floor(u.y + ((u.y - ey) / L) * 9), 1, 4, this.passOf(u))[0] ?? [Math.floor(u.x), Math.floor(u.y)];
      this.setOrder(u, { k: 'move', x: gx, y: gy });
      u.flee = t + 6;
      if (!this.players[u.team].ai && t - (this.lastRout[u.team] ?? -99) > 20) {
        this.lastRout[u.team] = t;
        this.msg(u.team, 'Wojsko w rozsypce! Żołnierze uciekają z pola walki. Chorąży, król, bohater albo umocnienie w pobliżu podtrzymują ducha.', 'alert', [Math.floor(u.x), Math.floor(u.y)]);
      }
    }
  }

  /** Kto trzyma szereg: żołnierz w szyku z co najmniej dwoma sąsiadami z tego samego szyku w promieniu 2,3 kafelka. */
  private updateRanks() {
    for (const u of this.units) {
      if (!u.form) { u.fok = false; continue; }
      let n = 0;
      for (const v of this.unitsNear(u.x, u.y, 2.3)) if (v !== u && v.team === u.team && v.form === u.form && v.hp > 0 && (v.x - u.x) ** 2 + (v.y - u.y) ** 2 <= 2.3 * 2.3 && ++n >= 2) break;
      u.fok = n >= 2;
    }
  }

  /**
   * Pokój na starcie (traktat): gracze i komputerowi rywale nie mogą się ranić aż do końca pokoju — ani zaczepiać,
   * ani atakować na rozkaz (wcześniej rozkaz ataku działał, a zaatakowany komputer stał bezczynnie).
   */
  truce(a: number, b: number): boolean {
    if (a === b || !this.contender(a) || !this.contender(b) || this.friends(a, b)) return false;
    return this.time < this.peaceUntil || (this.shieldUntil[a] ?? -1) > this.time || (this.shieldUntil[b] ?? -1) > this.time || !!this.legends?.nawiaAllies(a, b, this.time);
  }
  /**
   * Korona: nowy władca rodu (gracz obejmuje ród po komputerze albo ród się odradza) ma rozejm ze wszystkimi
   * rodami przez `sec` sekund (wcześniej wchodził w środek oblężenia i po kilku minutach był pokonany).
   */
  shield(team: number, sec: number) { this.shieldUntil[team] = Math.max(this.shieldUntil[team] ?? -1, this.time + sec); }
  /** Do kiedy drużyna ma rozejm ze wszystkimi (−1: nie ma). */
  shieldOf(team: number): number { return (this.shieldUntil[team] ?? -1) > this.time ? this.shieldUntil[team]! : -1; }
  private truceNote(team: number, other = -1) {
    const until = Math.max(this.peaceUntil, this.shieldOf(team), other >= 0 ? this.shieldOf(other) : -1);
    const why = this.time < this.peaceUntil ? 'Trwa pokój' : other >= 0 && this.shieldOf(other) > this.time ? `${this.names[other]} ma rozejm nowego władcy` : 'Masz rozejm nowego władcy';
    if (!this.players[team]?.ai) this.msg(team, `${why} jeszcze ${Math.max(1, Math.ceil((until - this.time) / 60))} min: rywali nie można atakować (bestie, Nawię i najeźdźców tak)`, 'warn');
  }

  private hitUnit(t: Unit, dmg: number, from: Unit | null, splash = false) {
    if (from && this.truce(from.team, t.team)) return;
    if (from && dmg > 0 && t !== from) {
      dmg = this.tactical(t, dmg, from, splash);
      // św. Jerzy: wojsko bije bestie, potwory i nieumarłych mocniej
      // (0.42: także +30% przeciw ludziom, wcześniej w wojnie z rodami moc nic nie dawała)
      if (this.blessed(from.team, 'jerzy')) dmg *= UNITS[t.type].beast || UNITS[t.type].boss || t.team === this.deadTeam || UNITS[t.type].horde ? 1.45 : 1.3;
      // berserker: im bardziej ranny, tym mocniej bije (do +50%)
      if (from.type === 'berserker') dmg *= 1 + 0.5 * Math.max(0, 1 - from.hp / Math.max(1, from.maxHp));
      // morale: zniechęceni biją słabiej, natchnieni chorągwią mocniej
      if (from.mor !== undefined && from.mor < 50) dmg *= 0.85;
      else if (from.insp && (from.mor ?? 100) > 90 && this.hasMorale(from)) dmg *= 1.05;
    }
    const was = t.hp;
    t.hp -= dmg;
    // morale: rany bolą bardziej wręcz niż od strzał; jazda w szarży trzyma się lepiej
    if (t.hp > 0 && dmg > 0) this.shake(t, (dmg / Math.max(1, t.maxHp)) * 42 * (from && UNITS[from.type].range > 2 ? 0.6 : 1) * (UNITS[t.type].mounted ? 0.7 : 1));
    if (from) {
      this.alert(t.team, t.x, t.y);
      // nacisk innego rodu (nie bestii ani Nawii) tylko przy siedzibie: rana chłopa na dalekim polu nie jest oblężeniem
      if (dmg > 0 && from.team !== t.team && this.contender(from.team) && this.contender(t.team) && this.isEnemy(from.team, t.team)) {
        const home = this.spawns[t.team];
        if (home && (t.x - home[0]) ** 2 + (t.y - home[1]) ** 2 <= PRESS_NEAR ** 2) this.pressOn(t.team, dmg);
      }
      // kto zadał cios (także ostatni): rabunek karawany, pogromca smoka
      if (this.nations?.of(t.team)) this.nations.hit(t.id, from.team);
      if (t.type === 'smok') this.director?.hit(t, from.team);
      if (t.type === 'eenhedver') this.wilds?.hit(t, from.team);
      t.by = from.team;
      const sh = UNITS[from.type].slowHit ?? (from.rune === 'lod' ? 1.5 : 0);
      if (sh && t.hp > 0) t.bSlow = Math.max(t.bSlow, sh);
      // runa krwi: żołnierz pije siłę z ran wroga
      if (from.rune === 'krew' && from.hp > 0) from.hp = Math.min(from.maxHp, from.hp + dmg * 0.2);
    }
    if (from && was > 0 && t.hp <= 0) this.gainXp(from, t);
    if (!from || t.hp <= 0) return;
    // obrona: żołnierz zajęty czymś spokojnym odpowiada na atak
    const busy = t.order.k === 'attack' || t.order.k === 'move';
    if (!UNITS[t.type].gatherer && !UNITS[t.type].civil && !busy && this.isEnemy(from.team, t.team)) this.setOrder(t, { k: 'attack', unit: from.id, auto: true, resume: t.order.k === 'amove' ? t.order : IDLE });
  }

  private hitBuilding(b: Building, dmg: number, from: Unit | null, fire = false) {
    if (from && this.truce(from.team, b.team)) return;
    if (from?.rune === 'ogien') dmg *= 1.5;
    const ward = this.wards.has(b.team);
    if (ward) dmg *= WARD_MUL;
    // podpalenie: kula ognia, runa ognia, płonące strzały, głazy z machin
    if (from && b.hp > 0 && b.done) {
      const d = UNITS[from.type];
      const chance = fire ? 0.7 : d.proj === 3 && this.players[from.team]?.mods.siegeFire ? 1 : from.rune === 'ogien' ? 0.25 : d.range > 2 && !d.siegeOnly && this.players[from.team]?.techs.includes('plonace') ? 0.12 : d.siege || d.siegeOnly ? 0.06 : 0;
      if (chance && this.rnd() < chance * flammable(b.kind) * (ward ? WARD_MUL : 1)) this.ignite(b, from.team);
    }
    // przejmujący nie burzą: zbijają życie najwyżej do progu przejęcia
    const floor = from && from.order.k === 'attack' && from.order.cap && from.order.bld === b.id ? b.maxHp * CAPTURE_HP : -Infinity;
    b.hp = b.hp - dmg >= floor ? b.hp - dmg : Math.min(b.hp, floor);
    if (from) { b.by = from.team; if (this.isEnemy(from.team, b.team)) { this.hurtAt[b.team] = this.time; this.raidedBy[b.team] = [from.team, this.time]; if (this.contender(from.team)) this.pressOn(b.team, dmg); } }
    if (from?.type === 'grambuar') this.wilds?.plunder(this, from, b.team);
    if (from && this.nations?.of(b.team)) this.nations.hit(b.id, from.team);
    if (from && this.nawia) this.nawia.hit(b, from.team);
    if (from) this.alert(b.team, b.x + b.size / 2, b.y + b.size / 2);
  }

  private updateGather(u: Unit, o: Extract<Order, { k: 'gather' }>, dt: number) {
    const w = this.world;
    if (o.phase === 'return') {
      if (!u.carry || u.carryN <= 0) { o.phase = 'go'; return; }
      const d = this.nearestDropoff(u);
      if (!d) {
        u.moving = false;
        if (u.think <= 0) { u.think = 4; this.msg(u.team, UNITS[u.type].ship ? 'Łodzie nie mają gdzie oddać ryb: zbuduj przystań' : 'Chłopi nie mają gdzie oddać surowców: zbuduj magazyn', 'warn'); }
        return;
      }
      if (distRect(u.x, u.y, d.x, d.y, d.x + d.size, d.y + d.size) <= 1.25) {
        const P = this.players[u.team];
        P.res[u.carry] += u.carryN;
        (P.got ??= { food: 0, wood: 0, gold: 0, stone: 0, iron: 0 })[u.carry] += u.carryN;
        if (u.carry === 'food') this.deed(u.team, 'ziemia', u.carryN / 100);
        u.carryN = 0; o.phase = 'go'; u.goal = -1; u.path = []; u.pathIndex = 0; u.pathWait = false;
        return;
      }
      if (u.pathIndex >= u.path.length && !u.pathWait) {
        if (distRect(u.x, u.y, d.x, d.y, d.x + d.size, d.y + d.size) < 2.5) this.approach(u, d.x, d.y, d.x + d.size, d.y + d.size, dt);
        else if (u.think <= 0) {
          u.think = 0.4; u.goal = -1; this.pathNear(u, d.x, d.y, d.x + d.size, d.y + d.size);
          // 0.64: bez drogi do magazynu: kolejne próby coraz rzadziej (2 s, potem 6 s), zamiast co 0,4 s
          if (!u.pathWait && !u.path.length && !this.pathCut) { o.fail = (o.fail ?? 0) + 1; u.think = o.fail < 2 ? 2 : 6; }
          else if (u.path.length) o.fail = undefined;
        }
      }
      this.follow(u, dt);
      return;
    }
    if (o.animal !== undefined) { this.updateSlaughter(u, o, dt); return; }
    const farm = o.farm !== undefined ? this.bldById.get(o.farm) : undefined;
    const def = OBJECT_RES[w.obj(o.x, o.y)];
    const exists = o.farm !== undefined ? !!farm && farm.done && farm.hp > 0 : !!def && def.res === o.res;
    if (!exists) {
      if (o.farm === undefined) {
        // 0.68: chłop komputera nie szuka następnego złoża w Nawii ani przy świeżym miejscu śmierci
        const bot = this.players[u.team].bot ? this.bots.find(b => b.team === u.team) : undefined;
        const n = this.findResource(o.res, o.x, o.y, 10, !!UNITS[u.type].fisher, o.skip, -1, bot ? (x, y) => bot.unsafe(this, x, y) : undefined);
        if (n) { o.x = n[0]; o.y = n[1]; o.phase = 'go'; u.goal = -1; u.path = []; u.pathIndex = 0; u.pathWait = false; return; }
      }
      if (u.carryN > 0) { o.phase = 'return'; u.goal = -1; u.path = []; u.pathIndex = 0; u.pathWait = false; }
      else this.setOrder(u, IDLE);
      return;
    }
    if (u.carry !== o.res) { u.carry = o.res; u.carryN = 0; }
    if (u.carryN >= (UNITS[u.type].carry ?? CARRY + this.players[u.team].mods.carry)) { o.phase = 'return'; u.goal = -1; u.path = []; u.pathIndex = 0; u.pathWait = false; return; }
    const blocks = !farm && objectBlocks(w.obj(o.x, o.y));
    const near = blocks ? distRect(u.x, u.y, o.x, o.y, o.x + 1, o.y + 1) <= 1.25 : distRect(u.x, u.y, o.x, o.y, o.x + 1, o.y + 1) <= 0.15;
    if (near) {
      o.phase = 'work';
      u.moving = false; u.working = true;
      u.path = []; u.pathIndex = 0; u.pathWait = false;
      if (blocks) u.dir = screenDir(o.x + 0.5 - u.x, o.y + 0.5 - u.y);
      const P = this.players[u.team];
      const F = FACTION_MUL[P.faction];
      const bl = P.bless && P.bless[1] > this.time ? P.bless[0] : null;
      const holy = (bl === 'mokosza' && o.res === 'food') || (bl === 'kinga' && (o.res === 'stone' || o.res === 'gold' || o.res === 'iron')) ? 1.3 : 1;
      const M = P.mods, ore = o.res === 'stone' ? M.stoneGather : o.res === 'gold' ? M.goldGather : o.res === 'iron' ? M.ironGather : 1;
      const food = farm ? M.farmYield : w.obj(o.x, o.y) === O.FISH ? M.fishGather : 1;
      u.timer += dt * F.gather * M.gather * holy * (o.res === 'wood' ? F.wood * M.woodGather : o.res === 'food' ? this.wfx.food * M.foodGather * food : F.mine * M.mineGather * ore);
      if (u.timer >= GATHER_TIME[o.res]) {
        u.timer = 0;
        if (!farm) {
          const key = o.y * w.size + o.x;
          const left = (this.resLeft.get(key) ?? def!.amount) - P.mods.deplete;
          if (left <= 0) { this.resLeft.delete(key); w.setObj(o.x, o.y, O.NONE); }
          else this.resLeft.set(key, left);
        }
        u.carryN++;
      }
    } else {
      o.phase = 'go';
      if (u.pathIndex >= u.path.length && !u.pathWait) {
        if (distRect(u.x, u.y, o.x, o.y, o.x + 1, o.y + 1) < 2) this.approach(u, o.x + 0.2, o.y + 0.2, o.x + 0.8, o.y + 0.8, dt);
        else if (u.think <= 0) {
          u.think = 0.3; u.goal = -1;
          if (blocks) this.pathNear(u, o.x, o.y, o.x + 1, o.y + 1); else this.pathTo(u, o.x, o.y);
          if (!u.pathWait && !u.path.length && !this.pathCut) { this.gatherNoPath(u, o); if (u.order !== o || o.phase !== 'go') return; }
          else if (u.path.length) o.fail = undefined;
        }
      }
      this.follow(u, dt);
    }
  }

  /** Ubój zwierzęcia z zagrody: chłop podchodzi, zwierzę stoi, mięso trafia do magazynu jak każdy surowiec. */
  private updateSlaughter(u: Unit, o: Extract<Order, { k: 'gather' }>, dt: number) {
    const a = this.unitById.get(o.animal!);
    if (!a || a.hp <= 0 || a.stock <= 0) {
      if (u.carryN > 0) { o.phase = 'return'; o.animal = undefined; o.farm = undefined; u.goal = -1; u.path = []; u.pathIndex = 0; }
      else this.setOrder(u, IDLE);
      // kiedy zwierzę się skończy, chłop wraca z ładunkiem, a potem staje
      if (o.phase === 'return') this.setOrder(u, { k: 'gather', x: Math.floor(u.x), y: Math.floor(u.y), res: 'food', phase: 'return' });
      return;
    }
    if (u.carry !== 'food') { u.carry = 'food'; u.carryN = 0; }
    if (u.carryN >= CARRY + this.players[u.team].mods.carry) {
      // oddaj i wróć do tego samego zwierzęcia
      const d = this.nearestDropoff(u);
      if (!d) { u.moving = false; return; }
      if (distRect(u.x, u.y, d.x, d.y, d.x + d.size, d.y + d.size) <= 1.25) { this.players[u.team].res.food += u.carryN; this.deed(u.team, 'ziemia', u.carryN / 100); u.carryN = 0; u.goal = -1; u.path = []; u.pathIndex = 0; return; }
      if (u.pathIndex >= u.path.length && !u.pathWait && u.think <= 0) { u.think = 0.4; u.goal = -1; this.pathNear(u, d.x, d.y, d.x + d.size, d.y + d.size); }
      this.follow(u, dt);
      return;
    }
    const dist = Math.hypot(a.x - u.x, a.y - u.y);
    // przy dużym zwierzęciu zmieści się kilku chłopów naraz
    if (dist <= 0.95 + (UNITS[a.type].radius ?? 0.55)) {
      u.moving = false; u.working = true; u.path = []; u.pathIndex = 0;
      u.dir = screenDir(a.x - u.x, a.y - u.y);
      a.order = IDLE; a.think = 2; a.moving = false;
      u.timer += dt;
      if (u.timer >= GATHER_TIME.food) {
        u.timer = 0; a.stock--; u.carryN++;
        if (a.stock <= 0) a.hp = 0;
      }
    } else {
      if (dist < 2.5) this.approach(u, a.x - 0.3, a.y - 0.3, a.x + 0.3, a.y + 0.3, dt);
      else {
        if (u.think <= 0) { u.think = 0.5; u.goal = -1; this.pathTo(u, Math.floor(a.x), Math.floor(a.y)); }
        this.follow(u, dt);
      }
    }
  }

  // ---------- statystyki z technologii, artefaktów i awansów ----------

  /** Przelicza modyfikatory drużyny i dopasowuje zdrowie jednostek oraz murów. */
  applyMods(team: number) {
    const p = this.players[team];
    const m: Mods = newMods();
    for (const t of p.techs) TECHS[t].apply(m);
    for (const r of p.relics) ARTIFACTS[r].apply(m);
    applyPathMods(m, p.dev);
    applyFaithMods(m, p.faith ?? null);
    applyDynMods(m, p.dyn);
    if (this.director) { const f = this.director.fxFor(team, this.time); m.atkMul *= f.atk; m.gather *= f.gather; }
    const oldWall = p.mods.wallHp, oldFort = p.mods.fortHp;
    p.mods = m;
    for (const u of this.units) if (u.team === team) {
      const nm = this.maxHpOf(u);
      if (nm !== u.maxHp) { u.hp = Math.min(nm, u.hp * nm / u.maxHp); u.maxHp = nm; }
    }
    if (m.wallHp !== oldWall) for (const b of this.buildings) if (b.team === team && (BUILDINGS[b.kind].wall || BUILDINGS[b.kind].gate)) {
      const nm = Math.round(bldMaxHp(b.kind, p.faction) * m.wallHp);
      b.hp = b.hp * nm / b.maxHp; b.maxHp = nm;
    }
    if (m.fortHp !== oldFort) for (const b of this.buildings) if (b.team === team && FORTS.has(b.kind)) {
      const nm = Math.round(bldMaxHp(b.kind, p.faction) * m.fortHp);
      b.hp = b.hp * nm / b.maxHp; b.maxHp = nm;
    }
  }

  /** Pojemność statku transportowego (taktyka desantu dokłada miejsc). */
  /** Czy drużyna może szkolić tę jednostkę (badanie odblokowujące; w Bitwie wszystko od razu). */
  unitUnlocked(team: number, type: UnitType): boolean { const t = UNITS[type].tech; return !t || this.mode === 'bitwa' || this.players[team].techs.includes(t); }
  capOf(s: Unit): number { const c = UNITS[s.type].capacity ?? 0; return c ? c + (this.players[s.team]?.mods.shipCap ?? 0) : 0; }

  maxHpOf(u: Unit): number {
    const md = this.players[u.team].mods;
    // hartowanie ciała: każdy stopień daje dodatkowo zdrowia
    let hp = modHp(u.type, this.players[u.team].faction, md) * (RANKS[u.rank].mul + u.rank * md.rankHp);
    if (u.lvl) hp = hp * heroMul(u.lvl) * (md.heroHp ?? 1) + u.items.reduce((s, i) => s + (ITEMS[i].hp ?? 0), 0);
    return Math.round(hp);
  }

  /** Atak jednostki; foe: drużyna celu (zapał krucjaty działa tylko przeciw jej celowi). */
  atkOf(u: Unit, foe = -1): number {
    const d = UNITS[u.type], m = this.players[u.team].mods;
    let a = modAtk(u.type, this.players[u.team].faction, m);
    if (u.rank >= 1) a += m.rankAtk; // bohaterstwo
    if (u.type === 'taran' || u.type === 'katapulta' || u.type === 'trebusz') a *= m.siegeAtk; // inżynieria
    a *= RANKS[u.rank].mul;
    if (u.lvl) a = a * heroMul(u.lvl) + u.items.reduce((s, i) => s + (ITEMS[i].atk ?? 0), 0);
    if (u.bAtk > 0) a *= 1.3;
    if (u.team === this.deadTeam) a *= nightMul(this.time);
    if (u.rune === 'ogien') a += 2;
    // krucjata: zapał wojska
    if (this.legends && !d.civil && !d.gatherer) a *= this.legends.atkMul(u.team, foe, this.deadTeam);
    return Math.round(a);
  }

  armorOf(u: Unit): number {
    const d = UNITS[u.type];
    const md = this.players[u.team].mods;
    // mur tarcz (doktryna piesza): +1 pancerza piechocie wręcz w szyku zwartym albo czworoboku, póki trzyma szereg
    const wall = md.shieldwall && u.fok && (u.form === 'linia' || u.form === 'czworobok') && !d.mounted && !d.ranged && soldierLike(u.type) ? 1 : 0;
    return wall + modArmor(u.type, this.players[u.team].faction, md) + RANKS[u.rank].armor + (u.lvl ? u.items.reduce((s, i) => s + (ITEMS[i].armor ?? 0), 0) : 0) + ((u.bArm ?? 0) > 0 ? 3 : 0) + (!d.gatherer && !d.animal && this.blessed(u.team, 'swarog') ? 2 : 0);
  }

  rangeOf(u: Unit): number {
    const d = UNITS[u.type];
    const m = this.players[u.team].mods;
    return d.ranged ? (d.range + m.range + (m.uRange[u.type] ?? 0)) * this.wfx.range : d.range;
  }

  speedOf(u: Unit): number {
    const d = UNITS[u.type], m = this.players[u.team].mods;
    let s = d.speed * m.speed * (d.mounted ? m.cavSpeed : 1) * this.wfx.speed;
    if (u.bSlow > 0) s *= 0.6;
    if (u.bHaste > 0) s *= 2.2;
    const wall = m.shieldwall && !d.mounted && !d.ranged && soldierLike(u.type);
    if (u.fok) s *= u.form === 'linia' ? (wall ? 1 : 0.9) : u.form === 'kolumna' ? 1.15 : u.form === 'czworobok' ? (wall ? 0.8 : 0.6) : 1;
    if (u.lvl) s *= 1 + u.items.reduce((a, i) => a + (ITEMS[i].speed ?? 0), 0);
    if (d.ship) s *= (FACTION_MUL[this.players[u.team]?.faction]?.ship ?? 1) * m.shipSpeed;
    if (u.type === FACTION_UNIQUE[this.players[u.team].faction]) s *= m.uniqSpeed;
    s *= m.uSpeed?.[u.type] ?? 1;
    // zimowy śnieg: marsz wolniejszy poza traktami (statki i latające bez zmian)
    if (this.snow > 0 && !d.ship && !d.flier && !(d.mounted && m.shod) && this.world.terrain(Math.floor(u.x), Math.floor(u.y)) !== T.ROAD) s *= 1 - 0.15 * this.snow;
    return s;
  }

  /** Zabity wróg: doświadczenie i awans na kolejny stopień. */
  private gainXp(u: Unit, victim: Unit) {
    const d = UNITS[u.type];
    if (!UNITS[victim.type].animal && !UNITS[victim.type].civil && victim.team !== u.team) this.deed(u.team, 'wojna', UNITS[victim.type].hero || UNITS[victim.type].beast ? 3 : 1);
    if (d.gatherer || d.animal || UNITS[victim.type].animal) return;
    if (victim.team !== u.team) { u.kl = (u.kl ?? 0) + 1; if (UNITS[victim.type].beast || UNITS[victim.type].boss) u.bk = (u.bk ?? 0) + 1; }
    if (u.lvl) {
      u.xp += (UNITS[victim.type].beast ? 4 : UNITS[victim.type].hero ? 6 : 1) * this.players[u.team].mods.heroXp;
      let up = false;
      while (u.lvl < HERO_MAX_LEVEL && u.xp >= HERO_XP[u.lvl]) { u.lvl++; up = true; }
      if (!up) return;
      this.heroStats(u);
      u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.25); u.mana = Math.min(this.maxManaOf(u), u.mana + 25);
      this.fx(EFFECT.poziom, u.x, u.y, 1);
      if (!this.players[u.team].ai) this.msg(u.team, `${d.name} osiąga poziom ${u.lvl}!`, 'info', [Math.floor(u.x), Math.floor(u.y)]);
      return;
    }
    u.xp++;
    const next = RANKS[u.rank + 1];
    if (!next || u.xp < Math.max(1, Math.round(next.kills * this.players[u.team].mods.xpMul))) return;
    u.rank++;
    const nm = this.maxHpOf(u);
    u.hp += nm - u.maxHp; u.maxHp = nm;
    if (!this.players[u.team].ai) this.msg(u.team, u.rank === 2 ? `${d.name} awansuje: ${RANKS[u.rank].name}! Od dziś zwą go ${this.nameOf(u)}` : `${d.name} awansuje: ${RANKS[u.rank].name}!`, 'info', [Math.floor(u.x), Math.floor(u.y)]);
    if (u.rank === 2) this.chronicle.veteran(this, u);
  }

  /** 0.61: imię bohatera albo weterana (Elita i wyżej); pozostali bez imienia. */
  nameOf(u: Unit): string | null {
    if (UNITS[u.type].hero) return personName(this.world.gen.seedNum, u.id, this.players[u.team]?.faction ?? 'europa');
    return u.rank >= 2 ? veteranName(this.world.gen.seedNum, u.id, this.players[u.team]?.faction ?? 'europa', u.type) : null;
  }

  private updateBuild(u: Unit, o: Extract<Order, { k: 'build' }>, dt: number) {
    const b = this.bldById.get(o.bld);
    if (!b || b.hp <= 0) { this.setOrder(u, IDLE); return; }
    if (o.rep && b.done && (b.hp < b.maxHp || b.fire) && b.team === u.team) { this.updateRepair(u, b, dt); return; }
    if (b.done) {
      if (b.kind === 'farm') { this.setOrder(u, { k: 'gather', x: b.x + 1, y: b.y + 1, res: 'food', farm: b.id, phase: 'go' }); return; }
      let next: Building | null = null, nd = 10;
      for (const c of this.buildingsNear(u.x, u.y, 10)) {
        if (c.team !== u.team || c.done) continue;
        const d = distRect(u.x, u.y, c.x, c.y, c.x + c.size, c.y + c.size);
        if (d < nd) { nd = d; next = c; }
      }
      this.setOrder(u, next ? { k: 'build', bld: next.id } : IDLE);
      return;
    }
    const def = BUILDINGS[b.kind];
    if (distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size) <= 1.25) {
      u.moving = false; u.working = true; u.path = []; u.pathIndex = 0; u.pathWait = false;
      u.dir = screenDir(b.x + b.size / 2 - u.x, b.y + b.size / 2 - u.y);
      const bm = this.players[u.team].mods.build;
      b.progress += dt * bm / def.buildTime;
      b.hp = Math.min(b.maxHp, b.hp + (b.maxHp * 0.9 * dt * bm) / def.buildTime);
      if (b.progress >= 1) {
        b.progress = 1; b.done = true;
        this.recountPop();
        if (!def.wall) this.msg(b.team, `Ukończono: ${def.name}`);
        this.chronicle.built1(this, b);
        if (b.kind === 'biblioteka') {
          const P = this.players[b.team];
          P.libs = (P.libs ?? 0) + 1;
          // dwóch pierwszych skrybów wchodzi samych: budowniczy, który kończy Bibliotekę, i najbliższy wolny chłop
          // (runda 12: bierny gracz czekał na księgi przed Królestwem do 37 minut z jednym skrybą)
          if (!b.crew?.length && u.team === b.team && this.canCrew(u, b)) this.enterCrew(u, b);
          const want = Math.min(2, this.crewCap(b));
          let n = this.scribesTaken(b);
          while (n < want && this.sendScribe(b)) n++;
          if (!P.ai && n) this.msg(b.team, n >= 2 ? 'Biblioteka gotowa. Dwóch chłopów zostało skrybami i pisze księgi (Skryba +: kolejni, Wypuść: po jednym)' : 'Biblioteka gotowa. Jeden chłop został skrybą (Skryba +: kolejni)', 'info', [b.x, b.y]);
        }
      }
    } else {
      if (u.pathIndex >= u.path.length && !u.pathWait) {
        if (distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size) < 2.5) this.approach(u, b.x, b.y, b.x + b.size, b.y + b.size, dt);
        else if (u.think <= 0) {
          u.think = 0.4; u.goal = -1; this.pathNear(u, b.x, b.y, b.x + b.size, b.y + b.size);
          // 0.64: bez drogi do budowy (plac za murem, na innym lądzie): po pierwszej próbie 2 s przerwy, po trzeciej chłop
          // odchodzi od budowy (wcześniej A* co 0,4 s bez końca, jak przy złożach)
          if (!u.pathWait && !u.path.length && !this.pathCut) {
            o.fail = (o.fail ?? 0) + 1;
            u.think = 2;
            if (o.fail >= 3) {
              if (!this.players[u.team].ai && this.time - (this.noPathMsg[u.team] ?? -1e9) > 30) {
                this.noPathMsg[u.team] = this.time;
                this.msg(u.team, `Chłopi nie dojdą do budowy (${BUILDINGS[b.kind].name}): droga zamknięta.`, 'warn', [b.x, b.y]);
              }
              this.setOrder(u, IDLE);
              return;
            }
          } else if (u.path.length) o.fail = undefined;
        }
      }
      this.follow(u, dt);
    }
  }

  /** Naprawa: chłop przy budynku przywraca życie; pełna naprawa kosztuje 40% ceny budowy (bez żywności), płacone co 10%. */
  private updateRepair(u: Unit, b: Building, dt: number) {
    const def = BUILDINGS[b.kind];
    if (distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size) > 1.25) {
      if (u.pathIndex >= u.path.length && !u.pathWait) {
        if (distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size) < 2.5) this.approach(u, b.x, b.y, b.x + b.size, b.y + b.size, dt);
        else if (u.think <= 0) { u.think = 0.4; u.goal = -1; this.pathNear(u, b.x, b.y, b.x + b.size, b.y + b.size); }
      }
      this.follow(u, dt);
      return;
    }
    u.moving = false; u.path = []; u.pathIndex = 0; u.pathWait = false;
    u.dir = screenDir(b.x + b.size / 2 - u.x, b.y + b.size / 2 - u.y);
    // płonący budynek: najpierw gaszenie (liczone w updateFires), naprawa dopiero po ugaszeniu
    if (b.fire) { u.working = true; return; }
    const add = Math.min(b.maxHp - b.hp, (b.maxHp * REPAIR_SPEED * dt) / def.buildTime * this.players[u.team].mods.work * this.players[u.team].mods.build);
    if ((b.rc ?? 0) < add) {
      const cost = repairCost(b);
      if (!this.afford(u.team, cost, true)) {
        u.working = false;
        if (u.think <= 0) { u.think = 6; this.msg(u.team, `Brak surowców na naprawę (${def.name}): potrzeba ${costText(cost)}`, 'warn', [b.x, b.y]); }
        return;
      }
      this.pay(u.team, cost);
      b.rc = (b.rc ?? 0) + b.maxHp * 0.1;
    }
    u.working = true;
    b.hp += add; b.rc = Math.max(0, (b.rc ?? 0) - add);
    if (b.hp >= b.maxHp - 0.01) { b.hp = b.maxHp; this.msg(u.team, `Naprawiono: ${def.name}`); }
  }

  /** Czy drużyna może przejąć ten budynek (gotowy, nie mur ani brama, nie siedziba ludu). */
  capturable(b: Building, team: number): boolean {
    const def = BUILDINGS[b.kind];
    return b.done && !def.wall && !def.gate && !def.nation && b.kind !== 'biblioteka' && this.contender(team) && this.isEnemy(b.team, team) && !this.nations?.of(b.team);
  }

  /** Postęp przejmowania: liczy przejmujących przy budynku i obrońców w pobliżu. */
  private capturers = new Map<number, Map<number, number>>();
  private updateCapture(dt: number) {
    for (const b of this.buildings) {
      const by = this.capturers.get(b.id);
      if (!by && !b.cap) continue;
      let team = -1, n = 0;
      if (by) for (const [t, k] of by) if (k > n) { n = k; team = t; }
      if (team < 0 || b.hp <= 0) { b.cap = Math.max(0, (b.cap ?? 0) - dt * 0.1); if (!b.cap) { b.cap = undefined; b.capTeam = undefined; } continue; }
      if (b.capTeam !== team) { b.cap = 0; b.capTeam = team; this.msg(b.team, `Wróg przejmuje: ${BUILDINGS[b.kind].name}!`, 'alert', [b.x, b.y]); }
      const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
      const guarded = this.unitsNear(cx, cy, CAPTURE_GUARD + b.size / 2).some(v => v.hp > 0 && this.friends(v.team, b.team) && canCapture(v.type)
        && Math.hypot(v.x - cx, v.y - cy) <= CAPTURE_GUARD + b.size / 2);
      if (guarded) { b.cap = Math.max(0, (b.cap ?? 0) - dt * 0.15); continue; }
      b.cap = (b.cap ?? 0) + (dt * Math.min(n, 5)) / (CAPTURE_TIME * Math.max(1, b.size / 2));
      if (b.cap >= 1) this.captureBuilding(b, team);
    }
    this.capturers.clear();
  }

  /** 0.62 (runda 12): utracony budynek z badaniem w toku: księgi z kosztu badania wracają do skarbca (surowce przepadają jak dotąd). */
  private refundBooks(b: Building) {
    const books = b.research ? TECHS[b.research].cost.ksiegi ?? 0 : 0;
    const P = this.players[b.team];
    if (!books || !P || this.defeated[b.team]) return;
    P.rare.ksiegi += books;
    if (!P.ai) this.msg(b.team, `${BUILDINGS[b.kind].name}: przerwane badanie ${TECHS[b.research!].name} (zwrot: ${booksText(books)})`, 'warn', [b.x, b.y]);
  }

  /** Budynek przechodzi na drużynę zdobywców. */
  captureBuilding(b: Building, team: number) {
    const old = b.team, def = BUILDINGS[b.kind];
    this.refundBooks(b);
    b.queue = []; b.qt = 0; b.research = null; b.rt = 0; b.rally = null; b.stalled = false;
    b.cap = undefined; b.capTeam = undefined; b.rc = 0;
    const of = b.fac ?? this.players[old]?.faction;
    b.fac = of && of !== this.players[team].faction ? of : undefined;
    b.team = team; b.heldAt = this.time;
    b.hp = Math.max(b.hp, Math.round(b.maxHp * 0.2));
    for (const u of this.units) {
      // zwierzęta z zagrody przechodzą razem z nią; rozkazy dotyczące budynku wygasają
      if (u.home === b.id && u.team === old) this.convert(u, team);
      const o = u.order;
      if ((o.k === 'attack' && o.bld === b.id) || (o.k === 'build' && o.bld === b.id) || (o.k === 'guard' && o.bld === b.id) || (o.k === 'gather' && o.farm === b.id && u.team !== team)) this.setOrder(u, IDLE);
    }
    this.recountPop();
    this.msg(team, `Zdobyto: ${def.name}${b.fac ? ` (szkoli jednostki: ${FACTIONS[b.fac].name})` : ''}`, 'info', [b.x, b.y]);
    this.msg(old, `Utracono: ${def.name}, przejęty przez: ${this.names[team]}`, 'alert', [b.x, b.y]);
    this.deed(team, 'wojna', 2 + b.size);
  }

  /** Rozpychanie: jednostki nie stoją jedna w drugiej. Siatka kafelków jako tablica mieszająca z listami (bez alokacji). */
  private sepHead = new Int32Array(SEP_TABLE);
  private sepNext = new Int32Array(0);
  private separate(dt: number) {
    const size = this.world.size, units = this.units, n = units.length;
    if (this.sepNext.length < n) this.sepNext = new Int32Array(n * 2);
    const head = this.sepHead, next = this.sepNext;
    head.fill(-1);
    for (let i = 0; i < n; i++) {
      const u = units[i];
      const h = (Math.floor(u.y) * size + Math.floor(u.x)) & (SEP_TABLE - 1);
      next[i] = head[h]; head[h] = i;
    }
    const k = Math.min(1, dt * 10);
    const weight = (a: Unit) => a.moving ? 0.15 : a.working || a.order.k !== 'idle' ? 0.25 : 1;
    for (let i = 0; i < n; i++) {
      const u = units[i];
      const ux = Math.floor(u.x), uy = Math.floor(u.y);
      const ru = (UNITS[u.type].radius ?? 0.55) / 2;
      for (let gy = uy - 1; gy <= uy + 1; gy++) for (let gx = ux - 1; gx <= ux + 1; gx++) {
        for (let j = head[(gy * size + gx) & (SEP_TABLE - 1)]; j >= 0; j = next[j]) {
          if (j <= i) continue;
          const v = units[j];
          if (u.air || v.air || !UNITS[u.type].ship !== !UNITS[v.type].ship) continue;
          if (Math.floor(v.x) !== gx || Math.floor(v.y) !== gy) continue;
          if (u.moving && v.moving) continue;
          const R = ru + (UNITS[v.type].radius ?? 0.55) / 2;
          let dx = v.x - u.x, dy = v.y - u.y;
          if (dx > R || dx < -R || dy > R || dy < -R) continue;
          let d = Math.hypot(dx, dy);
          if (d >= R) continue;
          if (d < 1e-3) { dx = this.rnd() - 0.5; dy = this.rnd() - 0.5; d = Math.hypot(dx, dy); }
          const push = (R - d) * 0.5 * k;
          // kto idzie, przechodzi obok stojących; kto pracuje albo walczy, ustępuje mniej
          const wu = weight(u), wv = weight(v), s = wu + wv;
          const nx = dx / d, ny = dy / d;
          this.nudge(u, -nx * push * (2 * wu / s), -ny * push * (2 * wu / s));
          this.nudge(v, nx * push * (2 * wv / s), ny * push * (2 * wv / s));
        }
      }
    }
  }

  /** Czy prosta od (x0, y0) do (x1, y1) biegnie tylko po przechodnich kafelkach (próbki co ćwierć kafelka). */
  private straightWalk(x0: number, y0: number, x1: number, y1: number, pass: number): boolean {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 4));
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      if (this.world.walkCost(Math.floor(x0 + (x1 - x0) * f), Math.floor(y0 + (y1 - y0) * f), pass) === 0) return false;
    }
    return true;
  }

  private nudge(u: Unit, dx: number, dy: number) {
    const nx = u.x + dx, ny = u.y + dy;
    const ox = Math.floor(u.x), oy = Math.floor(u.y), tx = Math.floor(nx), ty = Math.floor(ny);
    if (tx !== ox || ty !== oy) {
      const ally = this.passOf(u), w = this.world;
      if (!w.canStep(ox, oy, tx, ty, ally)) return;
      // po skosie tylko, gdy obie sąsiednie drogi są wolne (nie przez szczelinę w murze)
      if (tx !== ox && ty !== oy && (!w.canStep(ox, oy, tx, oy, ally) || !w.canStep(ox, oy, ox, ty, ally))) return;
    }
    u.x = nx; u.y = ny;
  }

  private updateProjectiles(dt: number) {
    for (const p of this.projectiles) {
      p.t += dt;
      if (p.t < 0) continue;
      const tu = p.unit !== undefined ? this.unitById.get(p.unit) : undefined;
      if (tu && tu.hp > 0) { p.tx = tu.x; p.ty = tu.y; p.tz = tu.z; }
      if (p.t >= p.dur) {
        const from = this.unitById.get(p.from) ?? null;
        if (tu && tu.hp > 0) this.hitUnit(tu, p.dmg, from);
        const tb = p.bld !== undefined ? this.bldById.get(p.bld) : undefined;
        if (tb && tb.hp > 0) this.hitBuilding(tb, p.dmg, from, !!p.spell);
        if (p.splash) {
          // czar rani też innych wrogów wokół celu (kula ognia bohatera: pełne obrażenia); trebusz: tylko budowle
          if (!p.bo) for (const v of this.unitsNear(p.tx, p.ty, p.splash + 1).slice()) {
            if (v === tu || v.hp <= 0 || !this.isEnemy(v.team, p.team) || this.truce(v.team, p.team) || UNITS[v.type].animal) continue;
            // głaz z katapulty wymierzony w budynek: odłamki ranią jak zwykły cios (bez mnożnika oblężniczego)
            const base = p.kind === 3 && tb ? p.dmg / (p.sg ?? UNITS.katapulta.siege ?? 1) : p.dmg;
            if (Math.hypot(v.x - p.tx, v.y - p.ty) <= p.splash) {
              let dm = p.spell ? damage(p.dmg, this.armorOf(v)) : Math.max(1, Math.round(base * 0.6));
              // rozproszony szyk: odłamki o połowę słabsze (także bez sprawcy)
              if (!p.spell && v.fok && v.form === 'luzem') dm = Math.max(1, Math.round(dm * 0.5));
              this.hitUnit(v, dm, p.spell ? from : null, true);
            }
          }
          // trebusz: odłamki kruszą sąsiednie budowle (rozprysk tylko na budynki)
          if (p.bo && tb) for (const ob of this.buildingsNear(p.tx, p.ty, p.splash + 2)) {
            if (ob === tb || ob.hp <= 0 || !this.isEnemy(ob.team, p.team) || distRect(p.tx, p.ty, ob.x, ob.y, ob.x + ob.size, ob.y + ob.size) > p.splash) continue;
            this.hitBuilding(ob, Math.max(1, Math.round(p.dmg * 0.4)), from);
          }
          if (p.spell || p.kind === 3) this.fx(EFFECT.wybuch, p.tx, p.ty, p.kind === 3 ? 0.8 : p.splash);
        }
      }
    }
    this.projectiles = this.projectiles.filter(p => p.t < p.dur);
  }

  private updateAI() {
    if (this.mode !== 'obrona' || !this.enemySpawn || this.pace === 'brak') return;
    const home = this.buildings.find(b => b.team === ENEMY && b.kind === 'barracks') ?? this.buildings.find(b => b.team === ENEMY);
    if (!home) return;
    // bez zegara na ekranie: zwiadowcy ostrzegają pół minuty wcześniej
    if (!this.ai.warned && this.time >= this.ai.next - 30) {
      this.ai.warned = true;
      this.msg(HUMAN, 'Zwiadowcy: w obozie wroga zbiera się wojsko. Za pół minuty ruszy na twoją osadę!', 'alert', [home.x, home.y]);
    }
    if (this.time < this.ai.next) return;
    this.ai.wave++;
    this.ai.warned = false;
    // spokojne tempo: wyprawa co 6–9 minut, umiarkowane: co 3,5–5 minut
    this.ai.next = this.time + (this.pace === 'umiarkowane' ? 210 + this.rnd() * 90 : 360 + this.rnd() * 180);
    const n = 1 + Math.round(this.ai.wave * (this.pace === 'umiarkowane' ? 2 : 1.5));
    const archers = Math.floor(n / 3);
    const group = this.spawnGroup(ENEMY, home.x + home.size, home.y + home.size, [['swordsman', n - archers], ['crossbowman', archers]]);
    const target = this.buildings.find(b => b.team === HUMAN && b.kind === 'townhall') ?? this.buildings.find(b => b.team === HUMAN);
    const hu = this.units.find(u => u.team === HUMAN);
    const goal = target ? [target.x + 1, target.y + target.size] : hu ? [Math.floor(hu.x), Math.floor(hu.y)] : null;
    if (goal) this.groupMove(group, goal[0], goal[1], 'amove');
    this.recountPop();
    this.msg(HUMAN, `Nadciąga fala wroga: ${group.length} żołnierzy!`, 'alert', [home.x, home.y]);
  }

  /** Cel Hordy: najbliższy budynek obrońców, a gdy ich brak, najbliższa jednostka. */
  private hordeTarget(x: number, y: number): [number, number] | null {
    let best: [number, number] | null = null, bd = Infinity;
    for (const b of this.buildings) {
      if (this.players[b.team].ai) continue;
      const w = b.kind === 'townhall' ? 0.6 : BUILDINGS[b.kind].wall ? 1.5 : 1;
      const d = Math.hypot(b.x - x, b.y - y) * w;
      if (d < bd) { bd = d; best = [b.x + Math.floor(b.size / 2), b.y + b.size]; }
    }
    if (best) return best;
    for (const u of this.units) {
      if (this.players[u.team].ai) continue;
      const d = Math.hypot(u.x - x, u.y - y);
      if (d < bd) { bd = d; best = [Math.floor(u.x), Math.floor(u.y)]; }
    }
    return best;
  }

  private updateHorde() {
    const h = this.horde;
    if (this.mode !== 'najazd' || h.team < 0) return;
    // zwiadowcy uprzedzają o fali na pół minuty przed nią
    if (h.wave < h.total && !h.warned && this.time >= h.next - 30 && h.wave > 0) {
      h.warned = true;
      this.msg(-1, `Zwiadowcy: Horda zbiera się do ${h.wave + 1}. natarcia, uderzy za pół minuty!`, 'alert');
    }
    if (h.wave < h.total && this.time >= h.next) {
      h.wave++;
      // reżyser: bogata i słabo broniona osada przyciąga Hordę szybciej, silna daje więcej oddechu (±30%, z losem)
      let lure = 0, k = 0;
      if (this.director) for (const t of this.humanTeams()) { lure += this.director.measure(this, t).lure; k++; }
      // w Najeździe słabość nie przyspiesza fal (to tryb obrony), liczy się tylko pokusa
      const tempo = k ? Math.max(0.75, Math.min(1.3, 1.15 - (lure / k) * 0.15 + (this.rnd() - 0.5) * 0.3)) : 1;
      h.next = this.time + (h.wave % 5 === 4 ? 120 : 100) * tempo * (this.pace === 'umiarkowane' ? 1 : 1.4);
      h.warned = false;
      const humans = this.players.filter(p => !p.ai).length;
      const n = Math.round((4 + h.wave * 2.5) * (0.7 + 0.3 * humans));
      const comp: [UnitType, number][] = [];
      const giants = h.wave % 5 === 0 ? Math.max(1, Math.floor(h.wave / 5)) : 0;
      const mages = h.wave >= 5 ? Math.round(n * 0.1) : 0;
      const rogues = h.wave >= 3 ? Math.round(n * 0.15) : 0;
      const warriors = h.wave >= 2 ? Math.round(n * 0.25) : 0;
      comp.push(['skeleton', Math.max(1, n - mages - rogues - warriors)], ['skwarrior', warriors], ['skrogue', rogues], ['skmage', mages], ['skgiant', giants]);
      // z kilku kierunków naraz w późniejszych falach
      const dirs = Math.min(h.spawns.length, 1 + Math.floor(h.wave / 4));
      const start = Math.floor(this.rnd() * h.spawns.length);
      for (let d = 0; d < dirs; d++) {
        const [sx, sy] = h.spawns[(start + d) % h.spawns.length];
        const part = comp.map(([t, c]) => [t, Math.ceil(c / dirs)] as [UnitType, number]).filter(([, c]) => c > 0);
        const group = this.spawnGroup(h.team, sx, sy, part);
        const goal = this.hordeTarget(sx, sy);
        if (goal) this.groupMove(group, goal[0], goal[1], 'amove');
        this.msg(-1, d === 0 ? `Fala ${h.wave}/${h.total}: nadciąga Horda${giants && d === 0 ? ' z olbrzymem' : ''}!` : 'Horda nadciąga także z innej strony!', 'alert', [sx, sy]);
      }
      if (h.wave === h.total) this.msg(-1, 'To ostatnia fala! Wytrzymajcie!', 'alert');
      this.recountPop();
    }
    // bezczynna Horda rusza na najbliższą osadę
    if (this.steps % 60 === 0) {
      for (const u of this.units) {
        if (u.team !== h.team || u.order.k !== 'idle') continue;
        const goal = this.hordeTarget(u.x, u.y);
        if (goal) this.setOrder(u, { k: 'amove', x: goal[0], y: goal[1] });
      }
    }
    if (h.wave >= h.total && !this.units.some(u => u.team === h.team) && this.winners === null) {
      this.winners = this.humanTeams().filter(t => !this.defeated[t]);
      this.msg(-1, 'Horda rozbita! Obrońcy zwyciężyli.', 'info');
    }
  }

  /** Sekundy do następnej fali (dla interfejsu). */
  get nextWaveIn(): number | null {
    if (this.mode === 'najazd') return this.horde.wave < this.horde.total ? Math.max(0, this.horde.next - this.time) : null;
    if (this.mode !== 'obrona' || !this.enemySpawn || !this.buildings.some(b => b.team === ENEMY)) return null;
    return Math.max(0, this.ai.next - this.time);
  }

  /** Numer fali i ich liczba (Najazd Hord). */
  get waveInfo(): [number, number] | null {
    return this.mode === 'najazd' ? [this.horde.wave, this.horde.total] : this.mode === 'obrona' ? [this.ai.wave, 0] : null;
  }

  private defeat(t: number, why: string) {
    if (this.defeated[t]) return;
    this.defeated[t] = true;
    this.msg(-1, `${this.names[t]}: ${why}`, 'alert');
    if (this.contender(t)) this.chronicle.defeat(this, t, why);
    // pokonany znika z mapy: jego wojsko i budynki padają
    for (const u of this.units) if (u.team === t) u.hp = 0;
    for (const b of this.buildings) if (b.team === t) b.hp = 0;
  }

  private cleanup() {
    let changed = false;
    if (this.units.some(u => u.hp <= 0)) {
      for (const u of this.units) if (u.hp <= 0) {
        this.unitById.delete(u.id);
        if (this.vanished.delete(u.id)) continue;
        this.corpses.push({ x: u.x, y: u.y, z: u.z, type: u.type, team: u.team, dir: u.dir, t: this.time });
        this.dropLoot(u);
        // 0.63: Sagi skaldów: złoto za każdego zabitego żołnierza wroga
        if (u.by !== undefined && u.by !== u.team && soldierLike(u.type) && this.contender(u.by) && this.players[u.by].mods.bounty) this.players[u.by].res.gold += this.players[u.by].mods.bounty;
        this.nations?.unitDied(this, u);
        this.director?.unitDied(this, u);
        this.wilds?.unitDied(this, u, u.by ?? -1);
        this.legends?.unitDied(this, u);
        this.nawia?.unitDied(this, u);
        // 0.68: komputer zapamiętuje, gdzie neutralni zabili mu chłopa
        for (const b of this.bots) if (b.team === u.team) b.lost(this, u);
        this.chronicle.unitDied(this, u);
        // 0.61: kurhan dla poległego weterana (Elita i wyżej) albo bohatera
        if ((u.rank >= 2 || UNITS[u.type].hero) && this.contender(u.team)) {
          this.barrows.push({ x: Math.round(u.x * 10) / 10, y: Math.round(u.y * 10) / 10, team: u.team, name: this.nameOf(u) ?? UNITS[u.type].name, type: u.type, kills: u.kl ?? u.xp, t: Math.floor(this.time) });
          if (this.barrows.length > 200) this.barrows.shift();
        }
        if (this.hasMorale(u)) for (const v of this.unitsNear(u.x, u.y, 4.5)) if (v.team === u.team && v.hp > 0 && (v.x - u.x) ** 2 + (v.y - u.y) ** 2 < 20) this.shake(v, 7);
        if (u.cargo?.length) { if (!this.players[u.team].ai) this.msg(u.team, `Zatonęła ${UNITS[u.type].name.toLowerCase()}: na dno poszło ${u.cargo.length} jednostek`, 'alert', [Math.floor(u.x), Math.floor(u.y)]); u.cargo = []; }
        if (u.type === 'king' && this.regicide && this.kings[u.team] === u.id && !this.defeated[u.team]) {
          this.kings[u.team] = null;
          this.defeat(u.team, 'król poległ – koniec panowania');
        } else if (!this.defeated[u.team] && !this.players[u.team].ai && !UNITS[u.type].animal) this.msg(u.team, `Poległ ${UNITS[u.type].name.toLowerCase()}`, 'warn');
      }
      // drugi przebieg: jednostki zabite przez defeat() w tej samej turze
      for (const u of this.units) if (u.hp <= 0 && this.unitById.has(u.id)) {
        this.corpses.push({ x: u.x, y: u.y, z: u.z, type: u.type, team: u.team, dir: u.dir, t: this.time });
        this.unitById.delete(u.id);
      }
      this.units = this.units.filter(u => u.hp > 0);
      changed = true;
    }
    if (this.buildings.some(b => b.hp <= 0)) {
      for (const b of this.buildings) if (b.hp <= 0) {
        this.chronicle.buildingDown(this, b, b.by ?? -1);
        this.removeBuilding(b);
        // 0.62 (runda 12): załoga i skrybowie wychodzą zawsze (wcześniej bez wolnego pola przy budynku znikali z gry)
        if (b.crew?.length) this.releaseCrew(b, Infinity, true);
        // badanie w toku przepada razem z budynkiem, ale księgi wracają (są rzadkie: Uniwersytet to 25 ksiąg)
        this.refundBooks(b);
        this.nations?.buildingDestroyed(this, b);
        this.legends?.buildingDestroyed(this, b);
        this.nawia?.buildingDestroyed(this, b);
        if (!this.defeated[b.team] && !BUILDINGS[b.kind].wall) this.msg(b.team, `Stracono: ${BUILDINGS[b.kind].name}`, 'alert', [b.x, b.y]);
      }
      this.buildings = this.buildings.filter(b => b.hp > 0);
      changed = true;
    }
    if (this.corpses.length && this.time - this.corpses[0].t > 3) this.corpses = this.corpses.filter(c => this.time - c.t <= 3);
    if (changed) {
      this.recountPop();
      const alive = (t: number) => this.units.some(u => u.team === t && !UNITS[u.type].animal) || this.buildings.some(b => b.team === t && !BUILDINGS[b.kind].wall && !BUILDINGS[b.kind].gate);
      for (let t = 0; t < this.players.length; t++) {
        if (!this.active[t] || this.defeated[t] || !this.contender(t) || alive(t)) continue;
        this.defeat(t, 'koniec – brak wojska i budynków');
      }
      this.checkVictory();
    }
  }

  // ---------- patroni ----------

  /** Wybór patrona: raz na grę, zgodny z wiarą, przy gotowej świątyni. */
  choosePatron(team: number, id: PatronId) {
    const P = this.players[team], d = PATRONS[id];
    if (!d || !P || !this.contender(team) || P.patron || P.faith !== d.faith) return;
    if (!this.buildings.some(b => b.team === team && b.kind === 'swiatynia' && b.done)) return;
    P.patron = id; P.patronAt = this.time + 60;
    if (!P.ai) this.msg(team, `Patron: ${d.name}. Moc „${d.power}” (${d.info}) będzie gotowa za minutę, potem co ${PATRON_CD / 60} minut.`, 'info');
    this.deed(team, 'wiara', 2);
  }
  /** Trwające błogosławieństwo patrona drużyny. */
  blessed(team: number, id: PatronId): boolean { const b = this.players[team]?.bless; return !!b && b[0] === id && b[1] > this.time; }

  /** Moc patrona. Moce wskazujące miejsce działają tylko tam, gdzie drużyna widzi (nie strzela się na ślepo przez mgłę). */
  pray(team: number, x: number, y: number) {
    const P = this.players[team], id = P?.patron;
    if (!id || this.time < (P.patronAt ?? 0)) return;
    const d = PATRONS[id];
    const say = (t: string) => { if (!P.ai) this.msg(team, t, 'warn'); };
    if (d.target) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !this.world.inBounds(x, y)) return;
      const v = this.visions[team];
      if (this.fog && v && !v.visible(x + 0.5, y + 0.5)) return say(`${d.power}: wskaż miejsce, które widzisz`);
    }
    const R = d.radius ?? 0, cx = x + 0.5, cy = y + 0.5;
    const foe = (t: number) => this.isEnemy(t, team) && !this.truce(t, team);
    let hit = 0;
    if (id === 'perun') {
      // zapowiedź: cień chmury, a piorun sekundę później (przeciwnik ma chwilę na rozbicie szyku)
      if (P.strike) return;
      P.strike = [x, y, this.time + PERUN_DELAY];
      P.patronAt = this.time + PATRON_CD * (this.places?.cdMul(this, team) ?? 1) * P.mods.patronCd;
      this.fx(EFFECT.chmura, cx, cy, R);
      this.deed(team, 'wiara', 3);
      return;
    } else if (id === 'weles') {
      // poza zasięgiem chorągwi duch upada do 20; chorąży w pobliżu łagodzi strach (−45)
      for (const u of this.unitsNear(cx, cy, R + 1)) if (u.hp > 0 && foe(u.team) && this.hasMorale(u) && Math.hypot(u.x - cx, u.y - cy) <= R) { u.mor = u.insp ? Math.max(0, (u.mor ?? 100) - 45) : Math.min(u.mor ?? 100, 20); hit++; }
      this.fx(EFFECT.okrzyk, cx, cy, R);
    } else if (id === 'wojciech') {
      for (const u of this.unitsNear(cx, cy, R + 1)) if (u.hp > 0 && this.friends(u.team, team) && !UNITS[u.type].animal && Math.hypot(u.x - cx, u.y - cy) <= R && (u.hp < u.maxHp || (u.mor ?? 100) < 100)) { u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.7); if (u.mor !== undefined) u.mor = 100; u.flee = undefined; hit++; }
      this.fx(EFFECT.leczenie, cx, cy, R);
    } else if (id === 'florian') {
      for (const b of this.buildings) if (b.team === team && b.hp > 0) { if (b.fire) { b.fire = undefined; hit++; } if (b.done) b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.4); }
      const th = this.homeOf(team); if (th) this.fx(EFFECT.tarcza, th[0], th[1], 4);
    } else if (id === 'mokosza' || id === 'kinga') {
      // dar od razu (wcześniej sama premia do zbierania ledwie było widać) i do tego szybsze zbieranie
      // namiestnik (Korona, gracza nie ma) bierze połowę daru: nieobecność nie może się opłacać
      const gift = PATRON_GIFT[id] ?? {}, part = this.keepers.get(team)?.keeper ? 0.5 : 1;
      for (const r of Object.keys(gift) as Res[]) P.res[r] += Math.round(gift[r]! * part);
      const th = this.homeOf(team); if (th) this.fx(EFFECT.poziom, th[0], th[1], 3);
    }
    // moc wskazująca miejsce, która nikogo nie dosięgła, nie przepada (pomyłka palcem nie kosztuje 12 minut)
    if (d.target && !hit) return say(`${d.power}: nikogo tam nie ma; moc czeka`);
    if (d.dur) P.bless = [id, this.time + d.dur];
    P.patronAt = this.time + PATRON_CD * (this.places?.cdMul(this, team) ?? 1) * P.mods.patronCd;
    this.deed(team, 'wiara', 3);
    if (!P.ai) this.msg(team, `${d.power}${d.target ? ` (trafionych: ${hit})` : ''}. Następna za ${PATRON_CD / 60} minut.`, 'info', d.target ? [x, y] : undefined);
  }

  /** Uderzenie zapowiedzianego gromu: najbliżsi środka (najwyżej dziesięciu) dostają 50 obrażeń i chwilę ogłuszenia. */
  private thunder(team: number) {
    const P = this.players[team], st = P.strike!;
    P.strike = undefined;
    const d = PATRONS.perun, R = d.radius ?? 2, cx = st[0] + 0.5, cy = st[1] + 0.5;
    const foe = (t: number) => this.isEnemy(t, team) && !this.truce(t, team);
    const near = this.unitsNear(cx, cy, R + 1).filter(u => u.hp > 0 && foe(u.team) && Math.hypot(u.x - cx, u.y - cy) <= R)
      .sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy) || a.id - b.id).slice(0, PERUN_MAX);
    let hit = 0;
    for (const u of near) { u.by = team; u.hp -= damage(PERUN_DMG, this.armorOf(u)); this.stun(u, 1); this.shake(u, 15); hit++; }
    for (const b of this.buildingsNear(st[0], st[1], R + 2)) if (b.hp > 0 && foe(b.team) && distRect(cx, cy, b.x, b.y, b.x + b.size, b.y + b.size) <= R) {
      const ward = this.wards.has(b.team), dmg = 40 * (ward ? WARD_MUL : 1);
      b.hp -= dmg; b.by = team; this.hurtAt[b.team] = this.time; this.raidedBy[b.team] = [team, this.time]; this.pressOn(b.team, dmg);
      if (this.rnd() < 0.4 * flammable(b.kind) * (ward ? WARD_MUL : 1)) this.ignite(b, team); hit++;
    }
    this.fx(EFFECT.grom, cx, cy, R);
    // pusty grom (wszyscy uciekli): moc wraca po minucie (nie przepada na 12 minut, ale nie jest też darmowym straszakiem)
    if (!hit) P.patronAt = this.time + PERUN_MISS_CD;
    if (!P.ai) this.msg(team, `${d.power}: ${hit ? `trafionych ${hit}` : 'wrogowie zdążyli uciec (moc wróci za minutę)'}.`, 'info', [st[0], st[1]]);
  }

  /**
   * Odrodzenie pokonanego rodu (Korona): nowy gród z kilkoma chłopami i strażą z dala od cudzych budowli.
   * Technologie i rozwój zostają, zasoby jak na starcie. false: brak miejsca albo ród nie jest pokonany.
   */
  revive(team: number): boolean {
    if (!this.defeated[team] || this.winners || !this.players[team]) return false;
    const w = this.world, far = Math.max(40, Math.min(70, w.size * 0.06));
    const foes = this.buildings.filter(b => b.team !== team && b.team >= 0);
    let spot: [number, number] | null = null;
    // coraz łagodniej: najpierw daleko od wszystkich i na szerokim płaskim terenie, na koniec byle jakie wolne miejsce
    for (let tries = 0; tries < 500 && !spot; tries++) {
      const x = 20 + Math.floor(this.rnd() * (w.size - 40)), y = 20 + Math.floor(this.rnd() * (w.size - 40));
      const p = this.findSpawn(x, y, 12, tries < 150 ? 5 : tries < 350 ? 4 : 3);
      if (!p) continue;
      const d = tries < 200 ? far : tries < 350 ? far * 0.6 : far * 0.35;
      if (foes.some(b => Math.hypot(b.x - p[0], b.y - p[1]) < d)) continue;
      if (tries < 350 && this.units.some(u => u.team !== team && this.isEnemy(u.team, team) && Math.hypot(u.x - p[0], u.y - p[1]) < d * 0.5)) continue;
      spot = p;
    }
    if (!spot) return false;
    this.defeated[team] = false;
    this.active[team] = true;
    this.players[team].res = { ...START_RES };
    this.spawns[team] = spot;
    this.startKit(team, spot[0], spot[1], false);
    this.recountPop();
    this.msg(-1, `${this.names[team]} odradza się: nowy gród stanął w innym miejscu`, 'story', spot);
    this.msg(team, 'Twój ród się odrodził: nowy gród, kilku chłopów i straż. Technologie i rozwój zostały.', 'info', spot);
    return true;
  }

  humanTeams(): number[] { return this.players.map((_, t) => t).filter(t => !this.players[t].ai && this.active[t]); }
  /** Uczestnik walki o zwycięstwo: człowiek albo komputerowy przeciwnik. */
  contender(t: number): boolean { const p = this.players[t]; return !!p && (!p.ai || !!p.bot); }
  /** Zwycięstwo z celu innego niż podbój (Wielka Wojna): wygrani i komunikat. */
  crown(winners: number[], text: string) {
    if (this.winners || !winners.length) return;
    this.winners = winners;
    this.msg(-1, text, 'story');
  }
  contenders(): number[] { return this.players.map((_, t) => t).filter(t => this.contender(t) && this.active[t]); }

  private checkVictory() {
    if (this.winners !== null) return;
    // kampania: zwycięstwo i porażkę ogłaszają cele scenariusza
    if (this.missions?.mission) return;
    const humansLeft = this.humanTeams().filter(t => !this.defeated[t]);
    if (this.mode === 'najazd' || this.mode === 'obrona') {
      const enemy = this.mode === 'najazd' ? this.horde.team : ENEMY;
      if (!humansLeft.length) this.winners = [enemy];
      else if (this.mode === 'obrona' && this.enemySpawn && !this.units.some(u => u.team === ENEMY) && !this.buildings.some(b => b.team === ENEMY)) this.winners = [0];
      return;
    }
    // wygrywa ostatni gracz albo sojusz, w którym wszyscy pozostali są ze sobą sprzymierzeni
    // (ktoś musiał przegrać: sam sojusz wszystkich graczy nie kończy gry)
    const all = this.contenders(), left = all.filter(t => !this.defeated[t]);
    if (all.length > 1 && left.length < all.length && left.every(a => left.every(b => this.friends(a, b)))) this.winners = left;
    // wszyscy ludzie pokonani: wygrywają pozostali (komputer)
    else if (all.length > 1 && !humansLeft.length && this.humanTeams().length) this.winners = left;
  }

  // ---------- bestie i artefakty ----------

  /** Legowiska z bestiami i artefaktami, z dala od baz graczy. */
  private setupLairs() {
    const w = this.world, B = this.beastTeam;
    const want = Math.max(2, Math.min(12, Math.round(w.size / 85)));
    const lairs: [number, number][] = [];
    for (let tries = 0; tries < want * 30 && lairs.length < want; tries++) {
      const x = 14 + Math.floor(this.rnd() * (w.size - 28)), y = 14 + Math.floor(this.rnd() * (w.size - 28));
      const p = this.findSpawn(x, y, 6, 2);
      if (!p) continue;
      const bases = [...this.spawns, ...(this.enemySpawn ? [this.enemySpawn] : []), ...this.horde.spawns];
      if (bases.some(b => Math.hypot(b[0] - p[0], b[1] - p[1]) < 34) || lairs.some(l => Math.hypot(l[0] - p[0], l[1] - p[1]) < 30)) continue;
      if (this.spawns[0] && !this.reachable(this.spawns[0][0] + 3, this.spawns[0][1] + 3, p[0], p[1])) continue;
      lairs.push(p);
    }
    lairs.forEach(([x, y], i) => {
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (OBJECT_RES[w.obj(x + dx, y + dy)]?.res !== 'gold') w.setObj(x + dx, y + dy, O.NONE);
      const kind = ARTIFACT_LIST[i % ARTIFACT_LIST.length];
      this.relics.push({ id: this.nextId++, kind, x, y });
      // strażnicy: golem, wataha wilków albo niedźwiedzie z wilkami
      const guard: [UnitType, number][] = [[['golem', 1]], [['wolf', 4]], [['bear', 2], ['wolf', 1]]][i % 3] as [UnitType, number][];
      for (const u of this.spawnGroup(B, x + 1, y + 1, guard)) { u.hx = x; u.hy = y; u.dir = Math.floor(this.rnd() * 8); }
    });
  }

  /** Bohater gubi przedmioty, bestia czasem zostawia łup (golem zawsze). */
  private dropLoot(u: Unit) {
    const drops: ItemId[] = [...u.items];
    const d = UNITS[u.type];
    if (d.beast && u.life <= 0 && u.home < 0) {
      const chance = u.type === 'golem' ? 1 : u.type === 'bear' ? 0.5 : 0.15;
      if (this.rnd() < chance) drops.push(ITEM_LIST[Math.floor(this.rnd() * ITEM_LIST.length)]);
    }
    drops.forEach((kind, i) => this.loot.push({ id: this.nextId++, kind, x: Math.floor(u.x) + (i % 2), y: Math.floor(u.y) + (i >> 1) }));
  }

  /** Bohater podnosi przedmiot, przy którym stanie (gdy ma wolne miejsce). */
  private updateLoot() {
    if (!this.loot.length || this.steps % 15) return;
    for (const l of this.loot.slice()) {
      const h = this.unitsNear(l.x + 0.5, l.y + 0.5, 2).find(u => u.lvl > 0 && u.hp > 0 && u.items.length < HERO_SLOTS && Math.hypot(u.x - l.x - 0.5, u.y - l.y - 0.5) < 1.3);
      if (!h) continue;
      this.loot.splice(this.loot.indexOf(l), 1);
      this.giveItem(h, l.kind);
    }
  }

  /** Artefakt przechodzi na drużynę, której jednostka stoi przy nim, gdy w pobliżu nie ma już bestii. */
  private updateRelics() {
    if (!this.relics.length || this.steps % 15) return;
    for (const r of this.relics.slice()) {
      const near = this.unitsNear(r.x + 0.5, r.y + 0.5, 7);
      if (near.some(u => u.team === this.beastTeam && u.hp > 0 && Math.hypot(u.x - r.x - 0.5, u.y - r.y - 0.5) < 7)) continue;
      const taker = near.find(u => u.team !== this.beastTeam && !UNITS[u.type].animal && this.contender(u.team) && Math.hypot(u.x - r.x - 0.5, u.y - r.y - 0.5) < 1.6);
      if (!taker) continue;
      this.relics.splice(this.relics.indexOf(r), 1);
      const p = this.players[taker.team];
      p.relics.push(r.kind);
      this.applyMods(taker.team);
      this.msg(-1, `${this.names[taker.team]} zdobywa artefakt: ${ARTIFACTS[r.kind].name} (${ARTIFACTS[r.kind].info})`, 'info', [r.x, r.y]);
    }
  }

  /** 0.63 (Mury Olbrzymów): mury, bramy i umocnienia same się odbudowują (co sekundę, ukończone i niepłonące). */
  private updateWallRegen() {
    if (!this.players.some(p => p.mods.wallRegen)) return;
    for (const b of this.buildings) {
      if (!b.done || b.fire || b.hp <= 0 || b.hp >= b.maxHp) continue;
      const r = this.players[b.team]?.mods.wallRegen;
      if (!r) continue;
      const d = BUILDINGS[b.kind];
      if (d.wall || d.gate || FORTS.has(b.kind)) b.hp = Math.min(b.maxHp, b.hp + r);
    }
  }

  /** Dochód z artefaktów (co sekundę). */
  private updateIncome() {
    if (this.steps % 30) return;
    for (const p of this.players) for (const r of RES_LIST) { const v = p.mods.income[r]; if (v) p.res[r] += v; }
    // 0.63: Podymne (złoto od domów) i Młyn wodny (żywność od farm), na sekundę za ukończony budynek
    if (this.players.some(p => p.mods.houseTax || p.mods.farmIncome)) for (const b of this.buildings) {
      if (!b.done || (b.kind !== 'house' && b.kind !== 'farm')) continue;
      const m = this.players[b.team]?.mods;
      if (!m) continue;
      if (b.kind === 'house' && m.houseTax) this.players[b.team].res.gold += m.houseTax;
      if (b.kind === 'farm' && m.farmIncome) this.players[b.team].res.food += m.farmIncome;
    }
    // odpoczynek: stojący przy zamku, koszarach i stajni powoli wracają do zdrowia
    for (const b of this.buildings) {
      if (!b.done || (b.kind !== 'townhall' && b.kind !== 'barracks' && b.kind !== 'stable')) continue;
      const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
      for (const u of this.unitsNear(cx, cy, b.size / 2 + 4)) {
        if (u.team !== b.team || u.hp <= 0 || u.hp >= u.maxHp || u.moving || u.order.k === 'attack' || UNITS[u.type].animal) continue;
        u.hp = Math.min(u.maxHp, u.hp + (u.ret ? 3 : 1.5));
      }
    }
    // świątynie: modlitwy (czyny Wiary) i leczenie jednostek w pobliżu
    for (const b of this.buildings) {
      if (b.kind !== 'swiatynia' || !b.done) continue;
      this.deed(b.team, 'wiara', 1 / 60);
      const lv = this.players[b.team].dev.lv[2], cx = b.x + 1, cy = b.y + 1;
      for (const u of this.unitsNear(cx, cy, 5)) {
        if (u.hp <= 0 || u.hp >= u.maxHp || !this.friends(u.team, b.team) || UNITS[u.type].animal) continue;
        u.hp = Math.min(u.maxHp, u.hp + (1.5 + lv) * this.players[b.team].mods.templeHeal);
      }
    }
    this.updateUnity();
  }

  /** Zwycięstwo przez zjednoczenie: większość ludów po twojej stronie i przewaga ziem, utrzymane przez UNITY_TIME. */
  private updateUnity() {
    if (this.mode !== 'podboj' || !this.nations || this.winners !== null || this.steps % 60) return;
    const glory = this.unityGlory;
    let cand = -1;
    for (const t of this.contenders()) if (!this.defeated[t] && !(glory && this.unified.includes(t)) && unityFor(this, t).ok) { cand = t; break; }
    const u = this.unity;
    if (cand < 0) {
      if (u) { for (const t of this.humanTeams()) this.msg(t, `${this.names[u.team]} traci poparcie ludów: zjednoczenie przerwane`, 'info'); this.unity = null; }
      return;
    }
    if (!u || u.team !== cand) {
      this.unity = { team: cand, since: this.time };
      for (const t of this.contenders()) if (!this.players[t].bot) {
        this.story(t, glory
          ? (t === cand
            ? `Ludy krainy stają po twojej stronie! Utrzymaj ich poparcie i przewagę ziem przez ${UNITY_TIME / 60} minuty, a ród zdobędzie chwałę zjednoczyciela (sezonu to nie kończy).`
            : `${this.names[cand]} jednoczy ludy krainy! Za ${UNITY_TIME / 60} minuty zdobędzie chwałę zjednoczyciela, chyba że odbierzesz mu poparcie ludów albo przewagę ziem.`)
          : (t === cand
            ? `Ludy krainy stają po twojej stronie! Utrzymaj ich poparcie i przewagę ziem przez ${UNITY_TIME / 60} minuty, a zjednoczysz krainę pod swoją koroną.`
            : `${this.names[cand]} jednoczy ludy krainy! Za ${UNITY_TIME / 60} minuty zwycięży, chyba że odbierzesz mu poparcie ludów albo przewagę ziem.`), -1);
      }
      return;
    }
    if (this.time - u.since >= UNITY_TIME && glory) {
      // Korona: chwała zamiast końca gry; ród już nie kandyduje w tym sezonie, inne rody mogą zjednoczyć ludy po nim
      this.unified.push(u.team);
      this.unity = null;
      this.chronicle.unity(this, u.team, this.unified.length);
      for (const t of this.humanTeams()) this.story(t, t === u.team
        ? `Twój ród jednoczy ludy krainy! Kronika zapisze to imię, a ród zdobywa chwałę zjednoczyciela. O koronie dalej rozstrzygają ziemie.`
        : `${this.names[u.team]} jednoczy ludy krainy i zdobywa chwałę zjednoczyciela. O koronie dalej rozstrzygają ziemie.`, -1);
      return;
    }
    if (this.time - u.since >= UNITY_TIME) {
      this.winners = this.contenders().filter(t => !this.defeated[t] && this.friends(t, u.team));
      for (const t of this.humanTeams()) this.story(t, `${this.names[u.team]} jednoczy wszystkie ludy krainy pod jedną koroną!`, -1);
    }
  }

  // ---------- zapis i wczytanie ----------

  /** Stan gry jako zwykły obiekt (JSON): po wczytaniu gra toczy się dokładnie tak samo. */
  toSave(): SaveData {
    const w = this.world;
    return {
      v: SAVE_VERSION, rev: SAVE_REV, gv: GAME_VERSION, params: this.params,
      opts: { mode: this.mode, players: this.humanTeamsAll().length, names: this.names, factions: this.players.map(p => p.faction), regicide: this.regicide, fog: this.fog, waves: this.waves, beasts: this.beasts, bots: this.bots.length, difficulty: this.bots[0]?.diff, nations: !!this.nations, events: !!this.director, pace: this.pace, missions: !!this.missions, campaign: this.missions?.mission ? this.missions.s.camp : undefined, war: this.war ? true : undefined, seasons: this.seasons ? undefined : false },
      time: this.time, steps: this.steps, nextId: this.nextId, rng: this.rng.state, techPace: { ...this.techPace },
      players: this.players.map(p => ({ res: { ...p.res }, rare: { ...p.rare }, libs: p.libs, techs: [...p.techs], relics: [...p.relics], dev: JSON.parse(JSON.stringify(p.dev)), faith: p.faith ?? null, dyn: p.dyn ? JSON.parse(JSON.stringify(p.dyn)) : undefined, steward: p.steward ? JSON.parse(JSON.stringify(p.steward)) : undefined, retreat: p.retreat || undefined, patron: p.patron, patronAt: p.patronAt, volleyAt: p.volleyAt, bless: p.bless ? [...p.bless] as [PatronId, number] : undefined, strike: p.strike ? [...p.strike] as [number, number, number] : undefined, trophies: p.trophies?.length ? [...p.trophies] : undefined, saltDole: p.saltDole || undefined })),
      unity: this.unity ? { ...this.unity } : null, unified: this.unified.length ? [...this.unified] : undefined,
      allied: this.allied.map(r => [...r]), active: [...this.active], defeated: [...this.defeated], winners: this.winners, endless: this.endless || undefined,
      unreach: this.unreach.size ? [...this.unreach].flatMap(([t, m]) => [...m].map(([k, until]) => [t, k, until] as [number, number, number])) : undefined,
      hurtAt: this.hurtAt.length ? [...this.hurtAt] : undefined, press: this.press.length ? this.press.map(p => p ? [...p] as [number, number] : null) : undefined, shieldUntil: this.shieldUntil.length ? [...this.shieldUntil] : undefined,
      spawns: this.spawns, enemySpawn: this.enemySpawn, horde: { ...this.horde, spawns: this.horde.spawns }, ai: { ...this.ai },
      kings: [...this.kings], relics: this.relics.map(r => ({ ...r })),
      units: this.units.map(u => ({ ...u, path: [...u.path] })),
      buildings: this.buildings.map(b => ({ ...b, queue: [...b.queue], qc: b.qc?.map(c => ({ ...c })) })),
      objs: [...w.changed].map(([k, o]) => [k, o]), resLeft: [...this.resLeft],
      explored: this.visions.map(v => (v ? v.exportExplored() : null)),
      messages: this.messages.slice(-20), lastAlert: [...this.lastAlert],
      loot: this.loot.map(l => ({ ...l })), barrows: this.barrows.map(b => ({ ...b })), market: { ...this.market }, bots: this.bots.map(b => b.save()),
      nations: this.nations ? JSON.parse(JSON.stringify(this.nations.save())) : undefined,
      director: this.director ? this.director.save() : undefined,
      places: this.places ? this.places.save() : undefined,
      wilds: this.wilds ? this.wilds.save() : undefined,
      missions: this.missions ? this.missions.save() : undefined,
      legends: this.legends ? this.legends.save() : undefined,
      nawia: this.nawia ? this.nawia.save() : undefined,
      realmSeen: this.realmSeen.length ? this.realmSeen.map(s => [...s]) : undefined,
      chron: this.chronicle.save(),
      war: this.war ? this.war.save() : undefined,
      projectiles: this.projectiles.map(p => ({ ...p })),
    };
  }

  /** Krainy odwiedzone przez drużyny ludzi: wejście w nową krainę ogłasza jej nazwę i charakter. */
  realmSeen: Set<number>[] = [];
  /** Powtórka: skąd gra wystartowała i rozkazy graczy (krok, drużyna, komenda). */
  replayBase: { save: SaveData } | { params: MapParams; opts: GameOptions };
  replayCmds: [number, number, Command][] = [];
  /** Zapis rozkazów do powtórki (Korona go wyłącza: świat żyje tygodniami, a powtórki nie ma). */
  recordReplay = true;
  /** Rozkaz gracza z zewnątrz (interfejs, sieć): zapisany do powtórki, potem wykonany. */
  external(team: number, c: Command) {
    if (this.recordReplay && this.replayCmds.length < 200000) this.replayCmds.push([this.steps, team, JSON.parse(JSON.stringify(c))]);
    this.command(team, c);
  }
  /** Powtórka do pliku: odtworzenie daje tę samą grę, bo symulacja jest deterministyczna. */
  toReplay(): ReplayData {
    return { kind: 'korona-powtorka', v: REPLAY_VERSION, ver: GAME_VERSION, base: this.replayBase, cmds: this.replayCmds, end: this.steps, names: [...this.names], time: Math.round(this.time) };
  }
  /** Kronika królestwa: ważne chwile gry jako dane (zapisywana razem z grą). */
  readonly chronicle = new Chronicle();
  private travel() {
    if (this.world.size < REALM_FROM || this.mode === 'bitwa') return;
    const R = this.world.gen.realm;
    for (let t = 0; t < this.players.length; t++) {
      const P = this.players[t];
      if (P.ai || this.defeated[t]) continue;
      let seen = this.realmSeen[t];
      if (!seen) {
        seen = this.realmSeen[t] = new Set();
        const sp = this.spawns[t];
        if (sp) { const r = R.regionAt(sp[0], sp[1]); seen.add(r.id); this.msg(t, `Twoja osada leży w krainie ${r.name} (${kindLabel(r)}). Trakty prowadzą do sąsiednich ziem: marsz po nich jest szybszy.`, 'info', sp); }
      }
      for (const u of this.units) {
        if (u.team !== t || UNITS[u.type].animal) continue;
        const r = R.regionAt(Math.floor(u.x), Math.floor(u.y));
        if (seen.has(r.id)) continue;
        seen.add(r.id);
        if (r.land) this.msg(t, `Wkraczasz w nowe ziemie: ${r.name} (${kindLabel(r)}). Poznane krainy: ${seen.size} z ${R.regions.filter(q => q.land).length}.`, 'info', [Math.floor(u.x), Math.floor(u.y)]);
      }
    }
  }

  private humanTeamsAll(): number[] { return this.players.map((_, t) => t).filter(t => !this.players[t].ai); }

  private restore(d: SaveData) {
    this.time = d.time; this.steps = d.steps; this.nextId = d.nextId; this.rng.state = d.rng >>> 0;
    if (d.techPace) this.techPace = { ...d.techPace };
    d.players.forEach((p, t) => {
      if (!this.players[t]) return;
      // stare zapisy przechodzą najpierw łańcuch migracji (migrate.ts); tu tylko siatka bezpieczeństwa dla brakujących pól
      this.players[t].rare = { ksiegi: 0, sol: 0, ...p.rare }; this.players[t].libs = p.libs;
      this.players[t].trophies = [...(p.trophies ?? [])]; if (p.saltDole) this.players[t].saltDole = true;
      this.players[t].res = { ...START_RES, ...p.res }; this.players[t].techs = p.techs; this.players[t].relics = p.relics; this.players[t].dev = p.dev ?? newDev(); this.players[t].faith = p.faith ?? null; if (p.dyn) this.players[t].dyn = p.dyn; if (p.steward) this.players[t].steward = p.steward; if (p.retreat) this.players[t].retreat = true; if (p.volleyAt) this.players[t].volleyAt = p.volleyAt; if (p.patron) { this.players[t].patron = p.patron; this.players[t].patronAt = p.patronAt; this.players[t].bless = p.bless; this.players[t].strike = p.strike; }
    });
    this.unity = d.unity ?? null; this.unified = [...(d.unified ?? [])];
    this.allied = d.allied; this.active = d.active; this.defeated = d.defeated; this.winners = d.winners; this.endless = !!d.endless;
    for (const [t, k, until] of d.unreach ?? []) { let m = this.unreach.get(t); if (!m) this.unreach.set(t, m = new Map()); m.set(k, until); }
    this.hurtAt = (d.hurtAt ?? []).map(v => v ?? -1e9); this.press = (d.press ?? []).map(p => p ?? [0, 0]); this.shieldUntil = (d.shieldUntil ?? []).map(v => v ?? -1);
    this.spawns = d.spawns; this.enemySpawn = d.enemySpawn;
    Object.assign(this.horde, d.horde); Object.assign(this.ai, d.ai);
    this.kings = d.kings; this.relics = d.relics;
    for (const [k, o] of d.objs) this.world.setObj(k % this.world.size, Math.floor(k / this.world.size), o);
    this.resLeft = new Map(d.resLeft);
    this.players.forEach((_, t) => this.applyMods(t));
    for (const b of d.buildings) {
      const def = BUILDINGS[b.kind];
      const block: boolean | number = def.gate ? b.team : true;
      if (!def.walkable) for (let dy = 0; dy < def.size; dy++) for (let dx = 0; dx < def.size; dx++) this.world.setBlock(b.x + dx, b.y + dy, block);
      if (b.kind === 'pen') this.markPen(b, true);
      this.buildings.push(b); this.bldById.set(b.id, b); this.gridAddBuilding(b);
      // 0.63: zapisy sprzed Uniwersytetu jako poziomu Biblioteki
      if (b.kind === 'biblioteka' && this.players[b.team]?.techs.includes('uniwersytet')) this.raiseUni(b);
    }
    for (const u of d.units) {
      // zapisy z wersji 1: bez pól bohaterów i czarów
      const fresh = { lvl: 0, mana: 0, items: [], scd: [0, 0, 0], bAtk: 0, bSlow: 0, bHaste: 0, life: 0, charge: false };
      Object.assign(u, { ...fresh, ...u });
      this.units.push(u); this.unitById.set(u.id, u);
    }
    if (d.loot) this.loot = d.loot;
    if (d.barrows) this.barrows = d.barrows;
    if (d.market) Object.assign(this.market, d.market);
    d.bots?.forEach((st, i) => this.bots[i]?.load(st));
    this.messages = d.messages;
    if (d.lastAlert) this.lastAlert = d.lastAlert;
  }
}

/** Licznik wywołań A* (diagnostyka wydajności). */
export const pathCounter = { n: 0 };
/** Złoże pominięte w rozkazie (chłop nie znalazł do niego drogi). */
function nearSkip(skip: number[], x: number, y: number, size: number): boolean { return skip.includes(y * size + x); }

export const SAVE_VERSION = 2;
/** 0.64: zapis Korony w sesjach (SaveData z polem `korona`). */
export const KORONA_SAVE_VERSION = 3;
/** 0.64: 4 (chłopi bez drogi do złoża szukają innego: stare powtórki rozjechałyby się).
 *  0.68: 5 (komputer omija miejsca, gdzie bestie, Nawia albo najeźdźcy zabili mu chłopa).
 *  0.69.1: 6 (ludzie i wojsko obchodzą zagrody, zwierzęta zostają w środku zagrody). */
export const REPLAY_VERSION = 6;
export interface ReplayData {
  kind: 'korona-powtorka';
  v: number;
  /** 0.66: wersja gry, która nagrała powtórkę (do komunikatu, gdy symulacja się zmieni). */
  ver?: string;
  base: { save: SaveData } | { params: MapParams; opts: GameOptions };
  cmds: [number, number, Command][];
  /** Ostatni krok i czas gry w chwili zapisu powtórki. */
  end: number;
  time: number;
  names: string[];
}
/** Gra z powtórki (stan z kroku 0; komendy podaje odtwarzacz). */
export function replayGame(r: ReplayData, world?: World): Game {
  // 0.66: powtórka z inną symulacją (inny REPLAY_VERSION) daje jasny komunikat z wersją, z której pochodzi
  checkReplay(r);
  return 'save' in r.base ? loadGame(r.base.save, world) : new Game(r.base.params, r.base.opts, undefined, world);
}

/** Tempo najazdów: brak (tylko rywale i Horda), spokojne (domyślnie), umiarkowane. */
export type Pace = 'brak' | 'spokojne' | 'umiarkowane';
export const PACE_LIST: Pace[] = ['brak', 'spokojne', 'umiarkowane'];
export const PACE_NAMES: Record<Pace, string> = { brak: 'Bez najazdów', spokojne: 'Spokojne', umiarkowane: 'Umiarkowane' };
/** Czas pokoju na start (s): wcześniej nie atakuje nikt (obóz wroga, najeźdźcy, komputerowi rywale). */
export function peaceTime(mode: Mode, pace: Pace): number {
  if (mode === 'bitwa') return 0;
  if (mode === 'najazd') return pace === 'umiarkowane' ? 150 : 300;
  return pace === 'umiarkowane' ? 480 : pace === 'brak' ? 1200 : 900;
}
/** Zapis gry: wszystko, czego potrzeba, by wznowić ją w tym samym miejscu (także na innym urządzeniu). */
export interface SaveData {
  v: number;
  /** 0.66: rewizja układu danych (łańcuch migracji w migrate.ts; brak: zapis sprzed 0.66). */
  rev?: number;
  /** 0.66: wersja gry, która zrobiła zapis. */
  gv?: string;
  params: MapParams;
  opts: GameOptions;
  time: number; steps: number; nextId: number; rng: number;
  /** 0.62: tempo rozwoju (brak w starszych zapisach: z rozmiaru mapy). */
  techPace?: TechPace;
  players: { res: Record<Res, number>; rare?: Record<Rare, number>; libs?: number; techs: TechId[]; relics: ArtifactId[]; dev?: DevState; faith?: FaithId | null; dyn?: DynState; steward?: Steward; retreat?: boolean; patron?: PatronId; patronAt?: number; volleyAt?: number; bless?: [PatronId, number]; strike?: [number, number, number]; /** 0.63 */ trophies?: TrophyId[]; saltDole?: boolean }[];
  unity?: UnityState | null;
  /** 0.65, Korona: rody, które zjednoczyły ludy (zjednoczenie daje chwałę, nie kończy gry). */
  unified?: number[];
  allied: boolean[][]; active: boolean[]; defeated: boolean[]; winners: number[] | null; endless?: boolean;
  /** Korona: kiedy wróg ostatnio uderzył w budowle drużyny; do kiedy nowy władca rodu ma rozejm ze wszystkimi. */
  hurtAt?: (number | null)[]; press?: ([number, number] | null)[]; shieldUntil?: (number | null)[];
  /** 0.64: złoża, do których chłopi drużyny nie doszli: [drużyna, klucz, do kiedy]. */
  unreach?: [number, number, number][];
  spawns: [number, number][]; enemySpawn: [number, number] | null;
  horde: { wave: number; total: number; next: number; team: number; spawns: [number, number][]; warned?: boolean };
  ai: { next: number; wave: number };
  kings: (number | null)[]; relics: Relic[];
  units: Unit[]; buildings: Building[];
  objs: number[][]; resLeft: [number, number][];
  explored: (string | null)[];
  messages: GameMessage[];
  lastAlert?: number[];
  loot?: Loot[];
  barrows?: Barrow[];
  market?: Record<TradeRes, number>;
  bots?: BotState[];
  nations?: { list: Nation[]; rng: number };
  director?: DirectorState;
  places?: PlacesState;
  wilds?: WildsState;
  missions?: MissionsState;
  legends?: LegendsState;
  /** Krainy odwiedzone przez każdą drużynę ludzi (wielkie mapy). */
  realmSeen?: number[][];
  /** Kronika królestwa (od wersji 0.30). */
  chron?: ChronicleSave;
  /** Wielka Wojna: właściciele krain, przewaga, numer wieczoru (od 0.34). */
  war?: WarState;
  nawia?: NawiaState;
  /** Pociski w locie (od wersji 0.9). */
  projectiles?: Projectile[];
  /** 0.64: Korona w sesjach (zapis v3): rody, chwała, wieczory. */
  korona?: KoronaSesSave;
}

/** Wczytanie zapisu: ta sama mapa z seeda, potem stan z zapisu. */
export function loadGame(d: SaveData, world?: World): Game {
  // v3: Korona w sesjach (0.64): zwykły zapis gry z polem `korona` (starsze wersje gry go odmówią, zamiast zgubić pole)
  // 0.66: zapis z dowolnej starszej wersji przechodzi łańcuch migracji; zapis z nowszej gry: SaveError z jasnym komunikatem
  migrateSave(d);
  return new Game(d.params, d.opts, d, world);
}
