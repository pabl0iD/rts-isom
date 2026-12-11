// Zasady gry: wszystkie liczby balansu w jednym miejscu. Pięć surowców, trzy frakcje jak w Tzarze i Horda.
import { O } from './terrain';

export type Res = 'food' | 'wood' | 'stone' | 'gold' | 'iron';
export const RES_LIST: Res[] = ['food', 'wood', 'stone', 'gold', 'iron'];
export const RES_NAMES: Record<Res, string> = { food: 'Żywność', wood: 'Drewno', stone: 'Kamień', gold: 'Złoto', iron: 'Żelazo' };
export const RES_GENITIVE: Record<Res, string> = { food: 'żywności', wood: 'drewna', stone: 'kamienia', gold: 'złota', iron: 'żelaza' };
export type Cost = Partial<Record<Res, number>>;

// ---------- frakcje ----------

export type FactionId = 'europa' | 'azja' | 'arabia' | 'natura';
export const FACTION_LIST: FactionId[] = ['europa', 'azja', 'arabia', 'natura'];
export interface FactionDef { name: string; adj: string; bonus: string; }
export const FACTIONS: Record<FactionId, FactionDef> = {
  europa: { name: 'Europejczycy', adj: 'europejska', bonus: 'Rycerze; budynki o 25% wytrzymalsze' },
  azja: { name: 'Azjaci', adj: 'azjatycka', bonus: 'Ninja; chłopi zbierają o 20% szybciej' },
  arabia: { name: 'Arabowie', adj: 'arabska', bonus: 'Czarownicy; szkolenie o 20% szybsze' },
  natura: { name: 'Królestwo Natury', adj: 'leśna', bonus: 'Drzewce; jednostki leczą się przy drzewach, drewno o 25% szybciej' },
};
/** Bonusy frakcji jako liczby (żeby symulacja nie sprawdzała nazw). */
export const FACTION_MUL: Record<FactionId, { bldHp: number; gather: number; train: number; wood: number; forestHeal: boolean }> = {
  europa: { bldHp: 1.25, gather: 1, train: 1, wood: 1, forestHeal: false },
  azja: { bldHp: 1, gather: 1.2, train: 1, wood: 1, forestHeal: false },
  arabia: { bldHp: 1, gather: 1, train: 1.2, wood: 1, forestHeal: false },
  natura: { bldHp: 1, gather: 1, train: 1, wood: 1.25, forestHeal: true },
};

// ---------- jednostki ----------

export type UnitType =
  | 'peasant' | 'swordsman' | 'crossbowman' | 'horseman' | 'knight' | 'ninja' | 'sorcerer' | 'treant' | 'king'
  | 'skeleton' | 'skwarrior' | 'skrogue' | 'skmage' | 'skgiant'
  | 'cow' | 'pig' | 'sheep'
  | 'wolf' | 'bear' | 'golem';

/** Zwierzę hodowlane: czas dorastania (s), mięso po uboju, stały dochód dorosłego zwierzęcia [surowiec, co ile sekund]. */
export interface AnimalDef { grow: number; meat: number; trickle?: [Res, number]; }

export interface UnitDef {
  name: string;
  hp: number;
  atk: number;
  armor: number;
  /** Zasięg ataku w kafelkach. */
  range: number;
  cooldown: number;
  speed: number;
  /** Zasięg wzroku: tu jednostka sama zauważa wroga i tyle widzi we mgle wojny. */
  sight: number;
  cost: Cost;
  time: number;
  gatherer?: boolean;
  ranged?: boolean;
  /** Na koniu: szybki, groźny dla strzelców. */
  mounted?: boolean;
  /** Obrażenia obszarowe (promień w kafelkach). */
  splash?: number;
  /** Tylko dla tej frakcji. */
  faction?: FactionId;
  /** Jednostka Hordy (tylko komputer). */
  horde?: boolean;
  /** Promień rozpychania (koń i olbrzym zajmują więcej miejsca). */
  radius?: number;
  /** Mnożnik obrażeń przeciw budynkom (drzewiec rozbija mury). */
  siege?: number;
  /** Zwierzę hodowlane (z zagrody). */
  animal?: AnimalDef;
  /** Bestia strzegąca artefaktu (neutralna, wroga wszystkim). */
  beast?: boolean;
  info?: string;
}

export const UNITS: Record<UnitType, UnitDef> = {
  peasant: { name: 'Chłop', hp: 40, atk: 3, armor: 0, range: 0.95, cooldown: 1.3, speed: 2.2, sight: 5, cost: { food: 50 }, time: 10, gatherer: true, info: 'Zbiera surowce i buduje' },
  swordsman: { name: 'Miecznik', hp: 95, atk: 9, armor: 2, range: 0.95, cooldown: 1.1, speed: 1.9, sight: 6, cost: { food: 60, iron: 25 }, time: 14, info: 'Solidna piechota' },
  crossbowman: { name: 'Kusznik', hp: 55, atk: 8, armor: 0, range: 5.5, cooldown: 2.0, speed: 2.0, sight: 7, cost: { wood: 45, iron: 20 }, time: 13, ranged: true, info: 'Strzela z daleka, słaby wręcz' },
  horseman: { name: 'Jeździec', hp: 125, atk: 8, armor: 1, range: 1.0, cooldown: 1.0, speed: 3.4, sight: 8, cost: { food: 80, gold: 40, iron: 20 }, time: 18, mounted: true, radius: 0.7, info: 'Szybki, groźny dla strzelców' },
  knight: { name: 'Rycerz', hp: 210, atk: 14, armor: 4, range: 1.0, cooldown: 1.15, speed: 2.9, sight: 7, cost: { food: 100, gold: 60, iron: 50 }, time: 24, mounted: true, radius: 0.7, faction: 'europa', info: 'Ciężka jazda Europejczyków' },
  ninja: { name: 'Ninja', hp: 75, atk: 15, armor: 0, range: 0.95, cooldown: 0.8, speed: 3.0, sight: 8, cost: { food: 70, gold: 50 }, time: 15, faction: 'azja', info: 'Szybki zabójca Azjatów' },
  sorcerer: { name: 'Czarownik', hp: 50, atk: 11, armor: 0, range: 6, cooldown: 2.6, speed: 1.8, sight: 8, cost: { food: 50, gold: 90 }, time: 20, ranged: true, splash: 1.3, faction: 'arabia', info: 'Czar rani wszystkich w pobliżu celu' },
  treant: { name: 'Drzewiec', hp: 520, atk: 20, armor: 3, range: 1.1, cooldown: 1.7, speed: 1.4, sight: 7, cost: { food: 120, wood: 200, gold: 80 }, time: 30, faction: 'natura', radius: 0.85, siege: 2.5, info: 'Żywe drzewo Królestwa Natury: wolny, potężny, kruszy budynki' },
  king: { name: 'Król', hp: 400, atk: 16, armor: 4, range: 1.0, cooldown: 1.2, speed: 2.0, sight: 9, cost: {}, time: 0, info: 'Gdy zginie przy królobójstwie, przegrywasz' },
  skeleton: { name: 'Szkielet', hp: 45, atk: 6, armor: 0, range: 0.95, cooldown: 1.2, speed: 2.1, sight: 7, cost: {}, time: 0, horde: true },
  skwarrior: { name: 'Kościany wojownik', hp: 115, atk: 11, armor: 2, range: 0.95, cooldown: 1.2, speed: 1.8, sight: 7, cost: {}, time: 0, horde: true },
  skrogue: { name: 'Kościany kusznik', hp: 50, atk: 7, armor: 0, range: 5, cooldown: 2.1, speed: 2.0, sight: 7, cost: {}, time: 0, ranged: true, horde: true },
  skmage: { name: 'Nekromanta', hp: 70, atk: 11, armor: 0, range: 6, cooldown: 2.8, speed: 1.7, sight: 8, cost: {}, time: 0, ranged: true, splash: 1.2, horde: true },
  skgiant: { name: 'Kościany olbrzym', hp: 900, atk: 30, armor: 5, range: 1.3, cooldown: 1.6, speed: 1.5, sight: 8, cost: {}, time: 0, horde: true, radius: 0.9, siege: 1.5 },
  cow: { name: 'Krowa', hp: 70, atk: 0, armor: 0, range: 0, cooldown: 1, speed: 0.8, sight: 3, cost: { food: 60 }, time: 25, radius: 0.7, animal: { grow: 90, meat: 200, trickle: ['food', 4] }, info: 'Dorosła daje mleko (+1 żywności co 4 s); chłop może ją ubić (200 żywności)' },
  pig: { name: 'Świnia', hp: 50, atk: 0, armor: 0, range: 0, cooldown: 1, speed: 0.9, sight: 3, cost: { food: 40 }, time: 20, radius: 0.6, animal: { grow: 60, meat: 150 }, info: 'Szybko rośnie; chłop może ją ubić (150 żywności)' },
  sheep: { name: 'Owca', hp: 50, atk: 0, armor: 0, range: 0, cooldown: 1, speed: 0.8, sight: 3, cost: { food: 50 }, time: 25, radius: 0.6, animal: { grow: 70, meat: 100, trickle: ['gold', 8] }, info: 'Dorosła daje wełnę na sprzedaż (+1 złota co 8 s); ubój: 100 żywności' },
  wolf: { name: 'Wilk', hp: 90, atk: 9, armor: 0, range: 0.95, cooldown: 0.9, speed: 3.0, sight: 6, cost: {}, time: 0, beast: true, radius: 0.6 },
  bear: { name: 'Niedźwiedź', hp: 280, atk: 18, armor: 2, range: 1.0, cooldown: 1.3, speed: 2.2, sight: 6, cost: {}, time: 0, beast: true, radius: 0.8 },
  golem: { name: 'Golem kamienny', hp: 1200, atk: 34, armor: 6, range: 1.2, cooldown: 1.8, speed: 1.3, sight: 6, cost: {}, time: 0, beast: true, radius: 0.95, siege: 2 },
};

export const UNIT_TYPE_LIST = Object.keys(UNITS) as UnitType[];

// ---------- budynki ----------

export type BuildingKind = 'townhall' | 'house' | 'storehouse' | 'farm' | 'barracks' | 'stable' | 'forge' | 'pen' | 'wall' | 'gate';

export interface BuildingDef {
  name: string;
  size: number;
  hp: number;
  armor: number;
  cost: Cost;
  buildTime: number;
  pop: number;
  dropoff?: boolean;
  trains?: UnitType[];
  /** Po polu farmy można chodzić. */
  walkable?: boolean;
  /** Brama: przechodzą tylko właściciel i sojusznicy. */
  gate?: boolean;
  /** Mur stawiany odcinkami 1×1, przeciąganiem. */
  wall?: boolean;
  /** Technologie badane w tym budynku. */
  research?: TechId[];
  info: string;
}

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  house: { name: 'Dom', size: 2, hp: 350, armor: 1, cost: { wood: 60 }, buildTime: 18, pop: 10, info: '+10 do limitu ludności' },
  storehouse: { name: 'Magazyn', size: 2, hp: 500, armor: 1, cost: { wood: 80 }, buildTime: 20, pop: 0, dropoff: true, info: 'Chłopi oddają tu surowce' },
  farm: { name: 'Farma', size: 3, hp: 200, armor: 0, cost: { wood: 60 }, buildTime: 14, pop: 0, walkable: true, info: 'Niewyczerpana żywność dla jednego chłopa' },
  barracks: { name: 'Koszary', size: 3, hp: 1000, armor: 2, cost: { wood: 150, stone: 50 }, buildTime: 35, pop: 0, trains: ['swordsman', 'crossbowman', 'ninja', 'sorcerer', 'treant'], research: ['gwardia'], info: 'Szkoli piechotę i kuszników' },
  stable: { name: 'Stajnia', size: 3, hp: 900, armor: 2, cost: { wood: 175, stone: 60 }, buildTime: 40, pop: 0, trains: ['horseman', 'knight'], research: ['ciezkajazda', 'podkowy'], info: 'Szkoli jazdę' },
  forge: { name: 'Kuźnia', size: 2, hp: 700, armor: 2, cost: { wood: 120, stone: 80 }, buildTime: 30, pop: 0, research: ['ostrza1', 'ostrza2', 'pancerz1', 'pancerz2', 'belty'], info: 'Badania: lepsza broń i zbroje' },
  pen: { name: 'Zagroda', size: 3, hp: 400, armor: 1, cost: { wood: 100 }, buildTime: 20, pop: 0, walkable: true, trains: ['cow', 'pig', 'sheep'], research: ['hodowla'], info: 'Hodowla krów, świń i owiec (do 6 zwierząt); PPM chłopami na dorosłe zwierzę: ubój' },
  townhall: { name: 'Zamek', size: 3, hp: 1800, armor: 3, cost: { wood: 300, stone: 250 }, buildTime: 60, pop: 20, dropoff: true, trains: ['peasant'], research: ['narzedzia', 'taczki', 'murarstwo', 'medycyna'], info: 'Szkoli chłopów, przyjmuje surowce, +20 ludności' },
  wall: { name: 'Mur', size: 1, hp: 500, armor: 6, cost: { stone: 5 }, buildTime: 3, pop: 0, wall: true, info: 'Przeciągnij, żeby postawić linię muru' },
  gate: { name: 'Brama', size: 1, hp: 800, armor: 6, cost: { stone: 25, wood: 15 }, buildTime: 10, pop: 0, gate: true, info: 'Przepuszcza tylko twoje i sojusznicze wojska; można ją postawić na murze' },
};

export const BUILDING_LIST = Object.keys(BUILDINGS) as BuildingKind[];
export const BUILD_MENU: BuildingKind[] = ['house', 'farm', 'storehouse', 'pen', 'barracks', 'stable', 'forge', 'townhall', 'wall', 'gate'];
/** Zwierząt w jednej zagrodzie. */
export const PEN_CAPACITY = 6;

// ---------- technologie ----------

export type TechId = 'ostrza1' | 'ostrza2' | 'pancerz1' | 'pancerz2' | 'belty' | 'podkowy' | 'ciezkajazda' | 'gwardia'
  | 'narzedzia' | 'taczki' | 'murarstwo' | 'medycyna' | 'hodowla';

/** Modyfikatory drużyny z technologii i artefaktów (jedno miejsce, z którego czyta cała symulacja). */
export interface Mods {
  meleeAtk: number; rangedAtk: number; range: number; armor: number;
  swordHp: number; swordAtk: number; cavHp: number; cavSpeed: number; speed: number;
  gather: number; carry: number; wallHp: number; heal: number; animalGrow: number; animalYield: number; work: number;
  /** Dochód z artefaktów: surowiec na sekundę. */
  income: Partial<Record<Res, number>>;
}
export const BASE_MODS: Mods = {
  meleeAtk: 0, rangedAtk: 0, range: 0, armor: 0, swordHp: 1, swordAtk: 0, cavHp: 1, cavSpeed: 1, speed: 1,
  gather: 1, carry: 0, wallHp: 1, heal: 0, animalGrow: 1, animalYield: 1, work: 1, income: {},
};

export interface TechDef { name: string; info: string; cost: Cost; time: number; req?: TechId; apply(m: Mods): void; }
export const TECHS: Record<TechId, TechDef> = {
  ostrza1: { name: 'Hartowane ostrza', info: '+2 do ataku wręcz', cost: { iron: 100, gold: 50 }, time: 40, apply: m => { m.meleeAtk += 2; } },
  ostrza2: { name: 'Stal damasceńska', info: 'kolejne +2 do ataku wręcz', cost: { iron: 200, gold: 150 }, time: 60, req: 'ostrza1', apply: m => { m.meleeAtk += 2; } },
  pancerz1: { name: 'Kolczugi', info: '+1 pancerza dla wojska', cost: { iron: 120, gold: 60 }, time: 45, apply: m => { m.armor += 1; } },
  pancerz2: { name: 'Zbroje płytowe', info: 'kolejne +2 pancerza', cost: { iron: 250, gold: 150 }, time: 70, req: 'pancerz1', apply: m => { m.armor += 2; } },
  belty: { name: 'Stalowe bełty', info: '+2 do ataku z dystansu, +0,5 zasięgu', cost: { iron: 120, wood: 80 }, time: 45, apply: m => { m.rangedAtk += 2; m.range += 0.5; } },
  podkowy: { name: 'Podkowy', info: 'jazda o 15% szybsza', cost: { iron: 100, gold: 50 }, time: 35, apply: m => { m.cavSpeed *= 1.15; } },
  ciezkajazda: { name: 'Ciężka jazda', info: 'jazda ma o 25% więcej zdrowia', cost: { food: 200, gold: 200 }, time: 60, apply: m => { m.cavHp *= 1.25; } },
  gwardia: { name: 'Gwardia', info: 'miecznicy: +25% zdrowia i +2 ataku', cost: { food: 200, gold: 150 }, time: 55, apply: m => { m.swordHp *= 1.25; m.swordAtk += 2; } },
  narzedzia: { name: 'Lepsze narzędzia', info: 'zbieranie surowców o 15% szybsze', cost: { wood: 150, iron: 50 }, time: 40, apply: m => { m.gather *= 1.15; } },
  taczki: { name: 'Taczki', info: 'chłop niesie 15 zamiast 10', cost: { wood: 200, gold: 50 }, time: 45, req: 'narzedzia', apply: m => { m.carry += 5; } },
  murarstwo: { name: 'Murarstwo', info: 'mury i bramy o 50% wytrzymalsze', cost: { stone: 200, gold: 100 }, time: 50, apply: m => { m.wallHp *= 1.5; } },
  medycyna: { name: 'Medycyna', info: 'ranni powoli wracają do zdrowia poza walką', cost: { gold: 200, food: 100 }, time: 60, apply: m => { m.heal += 0.5; } },
  hodowla: { name: 'Selekcja hodowlana', info: 'zwierzęta rosną dwa razy szybciej i dają o 25% więcej', cost: { food: 100, gold: 100 }, time: 40, apply: m => { m.animalGrow *= 2; m.animalYield *= 1.25; } },
};
export const TECH_LIST = Object.keys(TECHS) as TechId[];

// ---------- artefakty ----------

export type ArtifactId = 'wicher' | 'zaranie' | 'przodkowie' | 'obfitosc' | 'medrcy';
export interface ArtifactDef { name: string; info: string; color: string; apply(m: Mods): void; }
export const ARTIFACTS: Record<ArtifactId, ArtifactDef> = {
  wicher: { name: 'Korona Wichrów', info: 'wszystkie jednostki o 15% szybsze', color: '#8fe3ff', apply: m => { m.speed *= 1.15; } },
  zaranie: { name: 'Miecz Zarania', info: '+2 do ataku wszystkich jednostek', color: '#ffb347', apply: m => { m.meleeAtk += 2; m.rangedAtk += 2; } },
  przodkowie: { name: 'Tarcza Przodków', info: '+1 pancerza dla wszystkich', color: '#b9c4ff', apply: m => { m.armor += 1; } },
  obfitosc: { name: 'Róg Obfitości', info: '+30 żywności i +15 złota na minutę', color: '#9dff7a', apply: m => { m.income.food = (m.income.food ?? 0) + 0.5; m.income.gold = (m.income.gold ?? 0) + 0.25; } },
  medrcy: { name: 'Kamień Mędrców', info: 'badania i szkolenie o 25% szybsze', color: '#e08bff', apply: m => { m.work *= 1.25; } },
};
export const ARTIFACT_LIST = Object.keys(ARTIFACTS) as ArtifactId[];

/** Stopnie weteranów: zabici wrogowie potrzebni do awansu i premie (atak i zdrowie ×, pancerz +). */
export const RANKS = [
  { name: 'Rekrut', kills: 0, mul: 1, armor: 0 },
  { name: 'Weteran', kills: 2, mul: 1.12, armor: 0 },
  { name: 'Elita', kills: 5, mul: 1.25, armor: 1 },
  { name: 'Bohater', kills: 10, mul: 1.4, armor: 2 },
];

/** Cykl dobowy: długość doby w sekundach gry i jasność 0 (noc) … 1 (dzień). */
export const DAY_LENGTH = 480;
export function daylight(time: number): number {
  const t = ((time % DAY_LENGTH) + DAY_LENGTH) % DAY_LENGTH / DAY_LENGTH;
  // dzień 0–0,6, zmierzch 0,6–0,72, noc 0,72–0,92, świt 0,92–1
  if (t < 0.6) return 1;
  if (t < 0.72) return 1 - (t - 0.6) / 0.12;
  if (t < 0.92) return 0;
  return (t - 0.92) / 0.08;
}
/** W nocy wzrok jednostek słabnie. */
export const sightMul = (time: number) => 0.65 + 0.35 * daylight(time);

/** Maksymalna wytrzymałość budynku danej frakcji. */
export function bldMaxHp(kind: BuildingKind, faction: FactionId | undefined): number {
  return Math.round(BUILDINGS[kind].hp * (faction ? FACTION_MUL[faction].bldHp : 1));
}

/** Czy frakcja może szkolić jednostkę. */
export function canTrain(type: UnitType, faction: FactionId | undefined): boolean {
  const d = UNITS[type], f = d.faction;
  return !d.horde && !d.beast && type !== 'king' && (!f || f === faction);
}

export const isMounted = (t: UnitType) => !!UNITS[t].mounted;
export const isAnimal = (t: UnitType) => !!UNITS[t].animal;

/** Surowiec w obiekcie mapy i jego początkowa ilość. */
export const OBJECT_RES: Record<number, { res: Res; amount: number }> = {
  [O.OAK]: { res: 'wood', amount: 100 },
  [O.PINE]: { res: 'wood', amount: 100 },
  [O.BUSH]: { res: 'food', amount: 120 },
  [O.STONE]: { res: 'stone', amount: 250 },
  [O.GOLD]: { res: 'gold', amount: 250 },
  [O.IRON]: { res: 'iron', amount: 250 },
};

export const CARRY = 10;
export const GATHER_TIME: Record<Res, number> = { food: 0.9, wood: 1.0, stone: 1.3, gold: 1.4, iron: 1.4 };
export const START_RES: Record<Res, number> = { food: 200, wood: 250, stone: 150, gold: 100, iron: 100 };
export const POP_LIMIT = 1000;
export const QUEUE_LIMIT = 5;

/** Obrażenia: łucznicy i czary słabo radzą sobie z budynkami, jazda rozbija strzelców. */
export function damage(atk: number, armor: number, opts: { rangedVsBuilding?: boolean; mountedVsRanged?: boolean } = {}): number {
  let d = Math.max(1, atk - armor);
  if (opts.mountedVsRanged) d = Math.round(d * 1.5);
  return opts.rangedVsBuilding ? Math.max(1, Math.round(d / 3)) : d;
}

export function costText(c: Cost, genitive = true): string {
  return (Object.keys(c) as Res[]).map(r => `${c[r]} ${genitive ? RES_GENITIVE[r] : RES_NAMES[r]}`).join(', ');
}
