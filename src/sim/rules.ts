// Zasady gry: wszystkie liczby balansu w jednym miejscu. Pięć surowców, sześć frakcji ludzi i Horda.
import { O } from './terrain';

export type Res = 'food' | 'wood' | 'stone' | 'gold' | 'iron';
export const RES_LIST: Res[] = ['food', 'wood', 'stone', 'gold', 'iron'];
export const RES_NAMES: Record<Res, string> = { food: 'Żywność', wood: 'Drewno', stone: 'Kamień', gold: 'Złoto', iron: 'Żelazo' };
export const RES_GENITIVE: Record<Res, string> = { food: 'żywności', wood: 'drewna', stone: 'kamienia', gold: 'złota', iron: 'żelaza' };
export type Cost = Partial<Record<Res, number>>;
/** 0.62: rzadkie surowce (osobny licznik gracza `P.rare`, nie ma ich na targu). Księgi od 0.62, sól od 0.63. */
export type Rare = 'ksiegi' | 'sol';
export const RARE_LIST: Rare[] = ['ksiegi', 'sol'];
export const RARE_NAMES: Record<Rare, string> = { ksiegi: 'Księgi', sol: 'Sól' };
export const RARE_GENITIVE: Record<Rare, string> = { ksiegi: 'ksiąg', sol: 'soli' };
/** Koszt badania: zwykłe surowce i rzadkie (tylko badania; koszt jednostek i budynków to zwykły `Cost`). */
export type TechCost = Cost & Partial<Record<Rare, number>>;

// ---------- frakcje ----------

export type FactionId = 'europa' | 'azja' | 'arabia' | 'natura' | 'krasnoludy' | 'wikingowie';
export const FACTION_LIST: FactionId[] = ['europa', 'azja', 'arabia', 'natura', 'krasnoludy', 'wikingowie'];
export interface FactionDef { name: string; adj: string; bonus: string; }
export const FACTIONS: Record<FactionId, FactionDef> = {
  europa: { name: 'Europejczycy', adj: 'europejska', bonus: 'Rycerze; budynki o 25% wytrzymalsze' },
  azja: { name: 'Azjaci', adj: 'azjatycka', bonus: 'Ninja; chłopi zbierają o 15% szybciej' },
  arabia: { name: 'Arabowie', adj: 'arabska', bonus: 'Czarownicy; szkolenie o 20% szybsze' },
  natura: { name: 'Królestwo Natury', adj: 'leśna', bonus: 'Drzewce; jednostki leczą się przy drzewach, drewno o 25% szybciej' },
  krasnoludy: { name: 'Krasnoludy', adj: 'krasnoludzka', bonus: 'Topornicy; kamień, złoto i żelazo wydobywają o 25% szybciej' },
  wikingowie: { name: 'Wikingowie', adj: 'wikińska', bonus: 'Berserkerzy i drakkary; drewno o 15% szybciej, statki o 20% szybsze, wojsko po desancie wpada w szał' },
};
/** Bonusy frakcji jako liczby (żeby symulacja nie sprawdzała nazw). */
export const FACTION_MUL: Record<FactionId, { bldHp: number; gather: number; train: number; wood: number; mine: number; forestHeal: boolean; ship?: number; raid?: boolean }> = {
  europa: { bldHp: 1.25, gather: 1, train: 1, wood: 1, mine: 1, forestHeal: false },
  azja: { bldHp: 1, gather: 1.15, train: 1, wood: 1, mine: 1, forestHeal: false },
  arabia: { bldHp: 1, gather: 1, train: 1.2, wood: 1, mine: 1, forestHeal: false },
  natura: { bldHp: 1, gather: 1, train: 1, wood: 1.25, mine: 1, forestHeal: true },
  krasnoludy: { bldHp: 1, gather: 1, train: 1, wood: 1, mine: 1.25, forestHeal: false },
  wikingowie: { bldHp: 1, gather: 1, train: 1, wood: 1.15, mine: 1, forestHeal: false, ship: 1.2, raid: true },
};
/** 0.68: leczenie Królestwa Natury przy drzewach (zdrowie na sekundę; Żywica i Serce puszczy mnożą je przez 2 i 3). */
export const FOREST_HEAL = 0.5;
/** Jednostka wyjątkowa każdej frakcji. */
export const FACTION_UNIQUE: Record<FactionId, UnitType> = { europa: 'knight', azja: 'ninja', arabia: 'sorcerer', natura: 'treant', krasnoludy: 'axeman', wikingowie: 'berserker' };

// ---------- jednostki ----------

export type UnitType =
  | 'peasant' | 'swordsman' | 'crossbowman' | 'horseman' | 'knight' | 'ninja' | 'sorcerer' | 'treant' | 'axeman' | 'king'
  | 'hwarrior' | 'hmage' | 'hhunter'
  | 'woj' | 'kniaz' | 'beduin' | 'szejk' | 'mnich' | 'karawana' | 'smok'
  | 'skeleton' | 'skwarrior' | 'skrogue' | 'skmage' | 'skgiant'
  | 'cow' | 'pig' | 'sheep'
  | 'wolf' | 'bear' | 'golem'
  | 'snowwolf' | 'renifer' | 'golembl' | 'lisciec' | 'grambuar' | 'eenhedver'
  | 'czarodziej'
  | 'spearman' | 'archer' | 'horsearcher' | 'kaplan' | 'taran' | 'katapulta'
  | 'pielgrzym'
  | 'licz' | 'waz'
  | 'lodz' | 'kog' | 'galera' | 'okret'
  | 'chorazy'
  | 'berserker' | 'drakkar'
  | 'trebusz';

/** Zwierzę hodowlane: czas dorastania (s), mięso po uboju, stały dochód dorosłego zwierzęcia [surowiec, co ile sekund]. */
export interface AnimalDef { grow: number; meat: number; trickle?: [Res, number]; }

export interface UnitDef {
  name: string;
  /** 0.59: badanie wymagane do szkolenia (jednostki elitarne, jak w Tzarze: zbroja płytowa → rycerze). */
  tech?: TechId;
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
  /** Najmniejsza odległość strzału do jednostek (katapulta nie trafi kogoś tuż obok). */
  minRange?: number;
  /** Mnożnik obrażeń przeciw jeźdźcom (włócznia). */
  vsMounted?: number;
  /** Machina oblężnicza: atakuje tylko budynki (taran). */
  siegeOnly?: boolean;
  /** Rodzaj pocisku: 0 bełt (domyślnie), 2 strzała, 3 kamień z katapulty. */
  proj?: number;
  /** Zwierzę hodowlane (z zagrody). */
  animal?: AnimalDef;
  /** Bestia strzegąca artefaktu (neutralna, wroga wszystkim). */
  beast?: boolean;
  /** Jednostka ludu niezależnego (nie do wyszkolenia, ale może przejść na służbę gracza). */
  nation?: boolean;
  /** Cywil: nie atakuje (wóz kupiecki, mnich). */
  civil?: boolean;
  /** Lata: w powietrzu sięgają go tylko strzelcy i czary. */
  flier?: boolean;
  /** Statek: pływa tylko po wodzie; wręcz go nie dosięgną. */
  ship?: boolean;
  /** Łódź rybacka: łowi ryby z ławic i oddaje je w przystani. */
  fisher?: boolean;
  /** Ile jednostek zabierze na pokład (transportowiec). */
  capacity?: number;
  /** Ile niesie naraz (zamiast zwykłego CARRY). */
  carry?: number;
  /** Chorąży: podtrzymuje morale wojska wokół siebie. */
  banner?: boolean;
  /** Cios spowalnia trafionego (s). */
  slowHit?: number;
  /** Samoleczenie (zdrowie na sekundę) w swoim żywiole: las, woda, legowisko. */
  regen?: number;
  /** Potwór legendarny: pasek zdrowia u góry ekranu i wielka nagroda. */
  boss?: boolean;
  /** Rzuca czary zbadane w wieży magów (sam, gdy jest okazja). */
  caster?: boolean;
  /** Leczy pobliskich sojuszników (hp/s). */
  heals?: number;
  /** Bohater: poziomy, mana, czary i przedmioty (jeden naraz na gracza). */
  hero?: SpellId[];
  /** Od której epoki można szkolić (0 Osada … 4 Korona). */
  epoch?: number;
  info?: string;
}

export const UNITS: Record<UnitType, UnitDef> = {
  peasant: { name: 'Chłop', hp: 40, atk: 3, armor: 0, range: 0.95, cooldown: 1.3, speed: 2.2, sight: 5, cost: { food: 50 }, time: 10, gatherer: true, info: 'Zbiera surowce i buduje' },
  swordsman: { name: 'Miecznik', hp: 95, atk: 9, armor: 2, range: 0.95, cooldown: 1.25, speed: 1.9, sight: 6, cost: { food: 60, iron: 25 }, time: 14, info: 'Solidna piechota' },
  crossbowman: { name: 'Kusznik', hp: 55, atk: 9, armor: 0, range: 5.5, cooldown: 2.0, speed: 2.0, sight: 7, cost: { wood: 40, iron: 20 }, time: 13, ranged: true, info: 'Strzela z daleka, słaby wręcz' },
  horseman: { name: 'Jeździec', epoch: 1, hp: 125, atk: 8, armor: 1, range: 1.0, cooldown: 1.0, speed: 3.4, sight: 8, cost: { food: 80, gold: 30, iron: 20 }, time: 18, mounted: true, radius: 0.7, info: 'Szybki, groźny dla strzelców' },
  knight: { tech: 'kolczuga', name: 'Rycerz', epoch: 2, hp: 210, atk: 14, armor: 4, range: 1.0, cooldown: 1.15, speed: 2.9, sight: 7, cost: { food: 100, gold: 75, iron: 50 }, time: 24, mounted: true, radius: 0.7, faction: 'europa', info: 'Ciężka jazda Europejczyków' },
  ninja: { name: 'Ninja', epoch: 2, hp: 75, atk: 15, armor: 0, range: 0.95, cooldown: 0.8, speed: 3.0, sight: 8, cost: { food: 70, gold: 50 }, time: 15, faction: 'azja', info: 'Szybki zabójca Azjatów' },
  sorcerer: { name: 'Czarownik', epoch: 2, hp: 50, atk: 13, armor: 0, range: 6, cooldown: 2.6, speed: 1.8, sight: 8, cost: { food: 50, gold: 75 }, time: 20, ranged: true, splash: 1.3, faction: 'arabia', info: 'Czar rani wszystkich w pobliżu celu' },
  treant: { name: 'Drzewiec', epoch: 2, hp: 600, atk: 22, armor: 3, range: 1.1, cooldown: 1.7, speed: 1.55, sight: 7, cost: { food: 110, wood: 170, gold: 70 }, time: 30, faction: 'natura', radius: 0.85, siege: 2.5, info: 'Żywe drzewo Królestwa Natury: wolny, potężny, kruszy budynki' },
  axeman: { name: 'Topornik', epoch: 2, hp: 165, atk: 12, armor: 3, range: 0.95, cooldown: 1.3, speed: 1.7, sight: 6, cost: { food: 70, gold: 20, iron: 45 }, time: 18, faction: 'krasnoludy', radius: 0.6, siege: 1.5, info: 'Krępy krasnolud z dwuręcznym toporem: twardy i rąbie budynki' },
  hwarrior: { name: 'Wojownik', epoch: 1, hp: 420, atk: 18, armor: 4, range: 1.0, cooldown: 1.1, speed: 2.2, sight: 8, cost: { food: 200, gold: 150, iron: 50 }, time: 35, radius: 0.6, hero: ['okrzyk', 'wir', 'szarza'], info: 'Bohater walczący w pierwszym szeregu' },
  hmage: { name: 'Mag', epoch: 1, hp: 260, atk: 14, armor: 1, range: 6, cooldown: 2.2, speed: 2.0, sight: 9, cost: { food: 200, gold: 200 }, time: 35, ranged: true, splash: 1.2, hero: ['kula', 'leczenie', 'burza'], info: 'Bohater władający ogniem, lodem i leczeniem' },
  hhunter: { name: 'Łowca', epoch: 1, hp: 300, atk: 15, armor: 2, range: 7, cooldown: 1.4, speed: 2.5, sight: 10, cost: { food: 200, gold: 150, wood: 50 }, time: 35, ranged: true, hero: ['salwa', 'celny', 'wilki'], info: 'Bohater-łucznik, przywołuje wilki' },
  woj: { name: 'Wój', hp: 110, atk: 10, armor: 2, range: 0.95, cooldown: 1.2, speed: 1.9, sight: 7, cost: { food: 70, wood: 20 }, time: 16, nation: true, info: 'Słowiański wojownik z toporkiem i okrągłą tarczą (świątynia Dawnych bogów)' },
  kniaz: { name: 'Kniaź', hp: 420, atk: 16, armor: 4, range: 1.0, cooldown: 1.2, speed: 1.9, sight: 8, cost: {}, time: 0, nation: true, radius: 0.6, info: 'Wódz słowiańskiego plemienia' },
  beduin: { name: 'Jeździec pustyni', hp: 105, atk: 8, armor: 1, range: 5, cooldown: 1.9, speed: 3.2, sight: 8, cost: { food: 60, gold: 40 }, time: 0, nation: true, ranged: true, mounted: true, radius: 0.65, info: 'Konny łucznik z oazy, szybki i nieuchwytny' },
  szejk: { name: 'Szejk', hp: 420, atk: 15, armor: 3, range: 1.0, cooldown: 1.2, speed: 3.0, sight: 8, cost: {}, time: 0, nation: true, mounted: true, radius: 0.7, info: 'Wódz pustynnego plemienia' },
  mnich: { name: 'Mnich', hp: 70, atk: 0, armor: 0, range: 1, cooldown: 2, speed: 1.6, sight: 6, cost: { food: 50, gold: 60 }, time: 20, nation: true, civil: true, heals: 4, info: 'Leczy rannych w pobliżu (świątynia po chrzcie)' },
  karawana: { name: 'Karawana', hp: 320, atk: 0, armor: 2, range: 1, cooldown: 2, speed: 1.35, sight: 5, cost: {}, time: 0, nation: true, civil: true, radius: 0.75, info: 'Wóz kupiecki z bursztynem, solą i srebrem' },
  smok: { name: 'Smok', hp: 3000, atk: 38, armor: 4, range: 3.5, cooldown: 2.4, speed: 2.2, sight: 9, cost: {}, time: 0, beast: true, ranged: true, splash: 1.6, radius: 1.3, siege: 2, flier: true, boss: true, info: 'Legendarny smok: zieje ogniem i pali osady' },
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
  golem: { name: 'Golem kamienny', hp: 1200, atk: 34, armor: 6, range: 1.2, cooldown: 1.8, speed: 1.3, sight: 6, cost: {}, time: 0, beast: true, radius: 0.95, siege: 2, info: 'Strażnik skał i gór: twardy jak granit, rozbija mury' },
  snowwolf: { name: 'Wilk śnieżny', hp: 140, atk: 13, armor: 1, range: 0.95, cooldown: 0.9, speed: 3.1, sight: 7, cost: {}, time: 0, beast: true, radius: 0.62, info: 'Poluje watahą na mroźnej północy; nocą schodzi na południe' },
  renifer: { name: 'Renifer', hp: 80, atk: 0, armor: 0, range: 0, cooldown: 1, speed: 1.3, sight: 5, cost: {}, time: 0, radius: 0.65, animal: { grow: 0, meat: 260 }, info: 'Dzikie stado z północy: chłopi mogą na nie polować (260 żywności)' },
  golembl: { name: 'Golem błotny', hp: 950, atk: 24, armor: 3, range: 1.2, cooldown: 1.7, speed: 1.2, sight: 6, cost: {}, time: 0, beast: true, radius: 0.95, slowHit: 3, regen: 6, info: 'Wyłazi z bagnistych brzegów: jego cios oblepia błotem i spowalnia, przy wodzie się zrasta' },
  lisciec: { name: 'Liściec', hp: 2200, atk: 40, armor: 4, range: 1.4, cooldown: 2.0, speed: 1.15, sight: 7, cost: {}, time: 0, beast: true, radius: 1.1, splash: 1.1, siege: 2, regen: 5, info: 'Ogromny ent, pan puszczy: w lesie się leczy, a mści się na tych, którzy wycinają jego drzewa' },
  grambuar: { name: 'Grambuar', hp: 3200, atk: 52, armor: 5, range: 1.4, cooldown: 1.9, speed: 1.7, sight: 9, cost: {}, time: 0, beast: true, radius: 1.1, splash: 1.3, siege: 3, boss: true, info: 'Ogromny maruder: włóczy się po krainie, łupi spichlerze i karawany, a łup nosi przy sobie' },
  czarodziej: { name: 'Czarodziej', epoch: 1, hp: 65, atk: 7, armor: 0, range: 6, cooldown: 2.2, speed: 1.8, sight: 8, cost: { food: 70, gold: 155 }, time: 28, ranged: true, caster: true, info: 'Uczeń wieży magów: słaby w walce, ale sam rzuca czary zbadane w wieży (kula ognia, burza lodowa, leczenie, petryfikacja), gdy tylko jest okazja' },
  eenhedver: { name: 'Eenhedver', hp: 7000, atk: 58, armor: 6, range: 4, cooldown: 2.6, speed: 2.6, sight: 10, cost: {}, time: 0, beast: true, ranged: true, splash: 2.2, radius: 1.5, siege: 3, flier: true, boss: true, regen: 12, info: 'Czarny Smok z mroźnej północy: śpi na skarbie w swojej jamie i co jakiś czas wylatuje palić osady' },
  // ---------- wersja 0.22: nowe jednostki ----------
  spearman: { name: 'Włócznik', hp: 82, atk: 6, armor: 1, range: 1.2, cooldown: 1.2, speed: 1.9, sight: 6, cost: { food: 45, wood: 20 }, time: 12, vsMounted: 2.5, info: 'Tani; długa włócznia: dwa i pół raza mocniej w jeźdźców' },
  archer: { name: 'Łucznik', hp: 45, atk: 7, armor: 0, range: 6.5, cooldown: 1.5, speed: 2.1, sight: 8, cost: { food: 30, wood: 30 }, time: 11, ranged: true, proj: 2, info: 'Strzela dalej i szybciej niż kusznik, ale słabiej; nie potrzebuje żelaza' },
  horsearcher: { tech: 'sztuka_jazdy', name: 'Konny łucznik', epoch: 1, hp: 105, atk: 8, armor: 1, range: 6, cooldown: 1.7, speed: 3.3, sight: 8, cost: { food: 60, wood: 35, gold: 45 }, time: 18, ranged: true, mounted: true, radius: 0.65, proj: 2, info: 'Szybki strzelec w siodle: nęka i ucieka' },
  kaplan: { name: 'Kapłan', epoch: 1, hp: 60, atk: 0, armor: 0, range: 1, cooldown: 2, speed: 1.8, sight: 7, cost: { food: 40, gold: 80 }, time: 20, civil: true, heals: 5, info: 'Leczy rannych w pobliżu; nie walczy' },
  taran: { name: 'Taran', epoch: 2, hp: 650, atk: 30, armor: 6, range: 0.95, cooldown: 2.4, speed: 1.3, sight: 5, cost: { wood: 220, iron: 60 }, time: 30, siege: 4, siegeOnly: true, radius: 0.8, info: 'Kruszy bramy, mury i budynki; nie atakuje ludzi, odporny na strzały' },
  katapulta: { tech: 'inzynieria', name: 'Katapulta', epoch: 3, hp: 260, atk: 30, armor: 2, range: 9, cooldown: 4.5, speed: 1.1, sight: 9, cost: { wood: 300, gold: 120, iron: 80 }, time: 36, ranged: true, splash: 1.4, siege: 3, radius: 0.8, proj: 3, minRange: 3, info: 'Miota głazy z daleka: burzy budynki i rani skupiska wojska' },
  pielgrzym: { name: 'Pielgrzym', hp: 45, atk: 0, armor: 0, range: 1, cooldown: 2, speed: 1.7, sight: 5, cost: {}, time: 0, nation: true, civil: true, info: 'Wędruje do świątyni z darami; bezbronny' },
  // ---------- wersja 0.26: Nawia ----------
  waz: { name: 'Wąż błotny', hp: 85, atk: 10, armor: 1, range: 1.15, cooldown: 1.4, speed: 2.4, sight: 6, cost: {}, time: 0, horde: true, slowHit: 1.5, radius: 0.55, info: 'Czai się w polach zgnilizny Nawii: jadowite ukąszenie spowalnia, w mazi szybko się leczy' },
  licz: { name: 'Licz, władca Nawii', hp: 2200, atk: 28, armor: 4, range: 6, cooldown: 2.4, speed: 1.6, sight: 9, cost: {}, time: 0, horde: true, ranged: true, splash: 1.6, boss: true, regen: 6, radius: 0.7, info: 'Nieumarły czarnoksiężnik z nekropolii: ciska zarazą i podnosi poległych jako szkielety' },
  // ---------- wersja 0.27: flota ----------
  lodz: { name: 'Łódź rybacka', hp: 110, atk: 0, armor: 0, range: 1, cooldown: 2, speed: 2.4, sight: 7, cost: { wood: 60 }, time: 15, ship: true, fisher: true, civil: true, carry: 25, radius: 0.8, info: 'Łowi ryby z ławic (niewyczerpana żywność blisko brzegu) i oddaje je w przystani' },
  kog: { name: 'Koga', hp: 450, atk: 0, armor: 2, range: 1, cooldown: 2, speed: 2.3, sight: 7, cost: { wood: 140, gold: 30 }, time: 22, ship: true, civil: true, capacity: 10, radius: 1, info: 'Transportowiec: zabiera 10 jednostek i wysadza je na innym brzegu' },
  galera: { name: 'Galera', epoch: 1, hp: 520, atk: 13, armor: 3, range: 6.5, cooldown: 1.8, speed: 2.7, sight: 9, cost: { wood: 160, gold: 60 }, time: 26, ship: true, ranged: true, proj: 2, radius: 1, info: 'Okręt wojenny z łucznikami: walczy z innymi statkami i ostrzeliwuje brzeg' },
  okret: { name: 'Okręt z katapultą', epoch: 2, hp: 620, atk: 34, armor: 3, range: 10, cooldown: 4.6, speed: 2.0, sight: 10, cost: { wood: 260, gold: 120, iron: 60 }, time: 34, ship: true, ranged: true, splash: 1.4, siege: 2.5, proj: 3, minRange: 3, radius: 1.1, info: 'Ciężki okręt: z daleka burzy budowle na brzegu i rani skupiska wojska' },
  // ---------- wersja 0.29: morale ----------
  chorazy: { name: 'Chorąży', epoch: 1, hp: 95, atk: 0, armor: 2, range: 1, cooldown: 2, speed: 2.0, sight: 8, cost: { food: 60, gold: 50 }, time: 18, civil: true, banner: true, info: 'Niesie chorągiew: wojsko w promieniu 7 kafelków traci morale o połowę wolniej, szybciej się zbiera i bije o 5% mocniej; sam nie walczy' },
  // ---------- wersja 0.36: Wikingowie ----------
  berserker: { name: 'Berserker', epoch: 2, hp: 140, atk: 12, armor: 1, range: 0.95, cooldown: 1.0, speed: 2.1, sight: 6, cost: { food: 70, gold: 30, iron: 30 }, time: 18, faction: 'wikingowie', radius: 0.6, info: 'Wojownik w niedźwiedziej skórze: im bardziej ranny, tym mocniej bije (do +50%), nie zna strachu' },
  drakkar: { name: 'Drakkar', hp: 320, atk: 5, armor: 1, range: 5, cooldown: 2, speed: 3.0, sight: 8, cost: { wood: 130, gold: 20 }, time: 20, ship: true, capacity: 8, faction: 'wikingowie', radius: 1, info: 'Długa łódź wikingów: zabiera 8 jednostek, szybka, załoga miota toporki; wojsko po desancie wpada w szał' },
  // ---------- wersja 0.63: trebusz (na końcu: indeksy UNIT_TYPE_LIST w protokole się nie przesuwają) ----------
  trebusz: { tech: 'przeciwwaga', name: 'Trebusz', epoch: 3, hp: 320, atk: 60, armor: 2, range: 13, cooldown: 7, speed: 0.8, sight: 9,
    cost: { wood: 450, gold: 200, iron: 100 }, time: 50, ranged: true, splash: 1.2, siege: 4, siegeOnly: true, radius: 1.0, proj: 3, minRange: 4,
    info: 'Machina z przeciwwagą: z 13 kafelków kruszy mury i budynki; do ludzi nie strzela' },
};

export const UNIT_TYPE_LIST = Object.keys(UNITS) as UnitType[];

// ---------- budynki ----------

export type BuildingKind = 'townhall' | 'house' | 'storehouse' | 'farm' | 'barracks' | 'stable' | 'forge' | 'pen' | 'market' | 'wall' | 'gate' | 'swiatynia' | 'wieza'
  | 'dwor' | 'gontyna' | 'chata' | 'namiot' | 'namiot_szejka' | 'studnia' | 'klasztor' | 'warsztat'
  | 'nekropolia' | 'krypta' | 'przystan'
  | 'baszta' | 'warownia' | 'forteca' | 'akademia'
  | 'biblioteka';

export interface BuildingDef {
  name: string;
  /** krótka etykieta na przycisk menu budowy */
  short?: string;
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
  /** Budynek ludu niezależnego (gracz go nie stawia). */
  nation?: boolean;
  /** Od której epoki można stawiać. */
  epoch?: number;
  /** Umocnienie: strzela do wrogów (strzał na salwę, co ile s); stone: co trzecia salwa to głaz z katapulty. */
  fort?: { atk: number; range: number; cd: number; shots: number; stone?: boolean };
  /** Ilu żołnierzy zmieści załoga (każdy dokłada strzały i jest bezpieczny w środku). */
  crew?: number;
  /** 0.62: najwyżej tyle na gracza (także w budowie). */
  limit?: number;
  /** 0.62: miejsca dla skrybów (Biblioteka; + mods.scribes). */
  scribes?: number;
  info: string;
}

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  house: { name: 'Dom', size: 2, hp: 350, armor: 1, cost: { wood: 60 }, buildTime: 18, pop: 10, info: '+10 do limitu ludności' },
  storehouse: { name: 'Magazyn', size: 2, hp: 500, armor: 1, cost: { wood: 80 }, buildTime: 20, pop: 0, dropoff: true, research: ['narzedzia', 'narzedzia2', 'taczki', 'wozy', 'pila', 'pila2', 'g_kamien', 'g_zloto', 'g_zelazo', 'kolowrot', 'tartak', 'szyb', 'prawo_gornicze'], info: 'Chłopi oddają tu surowce; badania: narzędzia, taczki, piły, górnictwo' },
  farm: { name: 'Farma', size: 3, hp: 200, armor: 0, cost: { wood: 60 }, buildTime: 14, pop: 0, walkable: true, research: ['plodozmian', 'nawadnianie', 'mlyn', 'trojpolowka'], info: 'Niewyczerpana żywność dla jednego chłopa; badania: płodozmian, nawadnianie' },
  barracks: { name: 'Koszary', size: 3, hp: 1000, armor: 2, cost: { wood: 150, stone: 50 }, buildTime: 35, pop: 0, trains: ['swordsman', 'spearman', 'archer', 'crossbowman', 'ninja', 'sorcerer', 'treant', 'axeman', 'berserker', 'chorazy'], research: ['musztra', 'piki', 'gwardia', 'zaciag', 'pospolite', 'pawezy', 'dlugi_luk', 'f_cienie', 'f_alchemia', 'f_korzenie', 'f_kowadlo', 'f_odyn', 'musztra2', 'kusze_korba', 'gwardia_krol', 'choragiew', 'f_serce'], info: 'Szkoli piechotę i kuszników' },
  stable: { epoch: 1, name: 'Stajnia', size: 3, hp: 900, armor: 2, cost: { wood: 175, stone: 60 }, buildTime: 40, pop: 0, trains: ['horseman', 'horsearcher', 'knight'], research: ['podkowy', 'strzemiona', 'sztuka_jazdy', 'hodowla_koni', 'f_kopia', 'ciezkajazda', 'kropierze', 'husaria', 'zwiad', 'stadnina'], info: 'Szkoli jazdę' },
  forge: { epoch: 1, name: 'Kuźnia', size: 2, hp: 700, armor: 2, cost: { wood: 120, stone: 80 }, buildTime: 30, pop: 0, research: ['ostrza1', 'kuta_stal', 'pancerz1', 'kolczuga', 'belty', 'cieciwy', 'plonace', 'ostrza2', 'stal_tyglowa', 'pancerz2', 'zbroja_got', 'groty', 'f_kuznia', 'zbroje_smocze'], info: 'Badania: lepsza broń i zbroje, płonące strzały' },
  pen: { name: 'Zagroda', size: 3, hp: 400, armor: 1, cost: { wood: 100 }, buildTime: 20, pop: 0, walkable: true, trains: ['cow', 'pig', 'sheep'], research: ['hodowla', 'pasterze', 'solenie'], info: 'Hodowla krów, świń i owiec (do 6 zwierząt); PPM chłopami na dorosłe zwierzę: ubój' },
  townhall: { epoch: 2, name: 'Zamek', size: 3, hp: 1800, armor: 3, cost: { wood: 300, stone: 250 }, buildTime: 60, pop: 20, dropoff: true, trains: ['peasant', 'hwarrior', 'hmage', 'hhunter'], research: ['epoka1', 'epoka2', 'epoka3', 'epoka4', 'feudalizm', 'architektura', 'murarstwo', 'mury2', 'gosciniec', 'd_rycerska', 'd_piechota', 'd_strzelcy', 'd_gospodarna', 'd_obronna', 'd_wojenna', 'f_cechy', 'f_tarasy', 'f_karawany', 'f_zywica', 'f_sztolnie', 'f_kadluby', 'sejm', 'mury_olbrz', 'insygnia'], info: 'Szkoli chłopów i bohaterów, przyjmuje surowce, +20 ludności; tu przechodzi się do kolejnej epoki' },
  dwor: { name: 'Dwór kniazia', size: 3, hp: 900, armor: 2, cost: {}, buildTime: 1, pop: 0, nation: true, info: 'Siedziba kniazia: zburzysz ją, a plemię złoży hołd' },
  gontyna: { name: 'Gontyna', size: 2, hp: 500, armor: 1, cost: {}, buildTime: 1, pop: 0, nation: true, info: 'Świątynia z posągiem czterolicego boga' },
  chata: { name: 'Chata', size: 2, hp: 300, armor: 0, cost: {}, buildTime: 1, pop: 0, nation: true, info: 'Kryta strzechą chata z bali' },
  namiot: { name: 'Namiot', size: 2, hp: 220, armor: 0, cost: {}, buildTime: 1, pop: 0, nation: true, info: 'Namiot z wielbłądziej wełny' },
  namiot_szejka: { name: 'Namiot szejka', size: 3, hp: 800, armor: 1, cost: {}, buildTime: 1, pop: 0, nation: true, info: 'Siedziba szejka: zburzysz ją, a plemię złoży hołd' },
  studnia: { name: 'Studnia w oazie', size: 2, hp: 400, armor: 2, cost: {}, buildTime: 1, pop: 0, nation: true, info: 'Serce oazy' },
  klasztor: { name: 'Klasztor', size: 3, hp: 1000, armor: 3, cost: {}, buildTime: 1, pop: 0, nation: true, info: 'Mnisi leczą tu rannych i spisują dzieje krainy' },
  market: { epoch: 1, name: 'Targ', size: 3, hp: 700, armor: 1, cost: { wood: 150, gold: 50 }, buildTime: 35, pop: 0, research: ['kupcy', 'podatki', 'mennica', 'kantor', 'poselstwa', 'szlak_solny'], info: 'Kupno i sprzedaż surowców za złoto (ceny rosną z popytem) oraz przedmioty dla bohatera' },
  wall: { name: 'Mur', size: 1, hp: 500, armor: 6, cost: { stone: 5 }, buildTime: 3, pop: 0, wall: true, info: 'Przeciągnij, żeby postawić linię muru' },
  wieza: { epoch: 1, name: 'Wieża magów', size: 2, hp: 800, armor: 3, cost: { wood: 100, stone: 200, gold: 100 }, buildTime: 40, pop: 0, trains: ['czarodziej'], research: ['cz_ogien', 'cz_lod', 'cz_leczenie', 'cz_kamien', 'runy', 'cz_tarcza', 'studnia_many', 'ksiegi_zaklec', 'runy2', 'cz_grom', 'pieczec'], info: 'Szkoli czarodziejów i bada ich czary; zaklina broń oddziałów runami; sprzedaje mikstury i zwoje bohaterom' },
  swiatynia: { epoch: 1, name: 'Świątynia', size: 2, hp: 700, armor: 2, cost: { wood: 120, stone: 120, gold: 60 }, buildTime: 35, pop: 0, trains: ['kaplan', 'woj', 'mnich'], research: ['kacina', 'druzyna', 'bialykon', 'dziesiecina', 'relikwie', 'skryptorium', 'wiece', 'swietowit', 'katedra', 'kanonizacja'], info: 'Leczy pobliskie jednostki; modlitwy to czyny Wiary; tu wybierasz wiarę i szkolisz jej wojowników' },
  gate: { epoch: 1, name: 'Brama', size: 1, hp: 800, armor: 6, cost: { stone: 25, wood: 15 }, buildTime: 10, pop: 0, gate: true, info: 'Przepuszcza tylko twoje i sojusznicze wojska; można ją postawić na murze' },
  warsztat: { epoch: 2, short: 'Warsztat', name: 'Warsztat oblężniczy', size: 3, hp: 900, armor: 2, cost: { wood: 250, stone: 80, iron: 40 }, buildTime: 40, pop: 0, trains: ['taran', 'katapulta', 'trebusz'], research: ['inzynieria', 'okute_tarany', 'balistyka', 'lawety', 'przeciwwaga', 'ogien_grecki', 'f_proch'], info: 'Buduje tarany (epoka Księstwo), katapulty i trebusze (epoka Królestwo)' },
  nekropolia: { name: 'Nekropolia', size: 4, hp: 4500, armor: 5, cost: {}, buildTime: 1, pop: 0, nation: true, info: 'Serce Nawii: póki stoi, umarli wstają, a pochody szkieletów wychodzą na osady. Zburz ją, a kraina zostanie oczyszczona' },
  krypta: { name: 'Krypta', size: 2, hp: 1100, armor: 4, cost: {}, buildTime: 1, pop: 0, nation: true, info: 'Grobowiec, z którego co jakiś czas wychodzą szkielety. Zburzona daje łup' },
  przystan: { name: 'Przystań', size: 3, hp: 900, armor: 2, cost: { wood: 150 }, buildTime: 30, pop: 0, dropoff: true, trains: ['lodz', 'kog', 'drakkar', 'galera', 'okret'], research: ['sieci', 'wedzarnie', 'stocznia', 'desant', 'kasztele', 'kompas'], info: 'Stawiana na brzegu: buduje łodzie rybackie, kogi (Wikingowie także drakkary) i okręty; tu łodzie oddają ryby' },
  // ---------- wersja 0.28: umocnienia ----------
  baszta: { name: 'Baszta', size: 2, hp: 1000, armor: 6, cost: { wood: 80, stone: 160 }, buildTime: 35, pop: 0, fort: { atk: 11, range: 7.5, cd: 1.8, shots: 1 }, crew: 4, research: ['blanki', 'machikuly', 'strzelnice', 'bastei', 'kasztelanie'], info: 'Kamienna wieża strzelnicza: sama ostrzeliwuje wrogów; załoga (do 4) dokłada strzały i jest bezpieczna w środku' },
  warownia: { epoch: 1, name: 'Warownia', size: 3, hp: 2400, armor: 7, cost: { wood: 160, stone: 380, gold: 60 }, buildTime: 55, pop: 5, fort: { atk: 11, range: 8.5, cd: 2, shots: 2 }, crew: 8, research: ['blanki', 'machikuly', 'strzelnice', 'bastei', 'kasztelanie'], info: 'Umocniony gród z blankami: dwie strzały na salwę, załoga do 8, +5 ludności' },
  forteca: { epoch: 2, name: 'Forteca', size: 4, hp: 4500, armor: 8, cost: { wood: 260, stone: 650, gold: 160, iron: 60 }, buildTime: 80, pop: 10, fort: { atk: 12, range: 9.5, cd: 2, shots: 3, stone: true }, crew: 12, trains: ['swordsman', 'spearman', 'archer', 'crossbowman', 'knight'], research: ['blanki', 'machikuly', 'strzelnice', 'bastei', 'kasztelanie'], info: 'Twierdza z basztami narożnymi: trzy strzały na salwę i co trzecia salwa głaz z katapulty; załoga do 12; szkoli wojsko; +10 ludności' },
  akademia: { epoch: 2, short: 'Akademia', name: 'Akademia wojenna', size: 3, hp: 1400, armor: 3, cost: { wood: 150, stone: 150, gold: 50 }, buildTime: 50, pop: 0, research: ['nauka', 'hart_ciala', 'bohaterstwo', 'taktyka', 'piesni', 'sztab', 'poczet', 'weterani', 'f_zakon', 'f_saga'], info: 'Doświadczenie wojska: szybsze awanse, zdrowie i atak za stopnie (jak Gildia Wojowników w Tzarze)' },
  // ---------- wersja 0.62: budynek nauki (dopisany na końcu: indeksy BUILDING_LIST w protokole się nie przesuwają) ----------
  biblioteka: {
    epoch: 1, short: 'Biblioteka', name: 'Biblioteka', size: 3, hp: 1500, armor: 2, cost: { wood: 175, stone: 100, gold: 75 }, buildTime: 45, pop: 0,
    limit: 1, scribes: 2,
    research: ['pismo', 'kronika', 'geometria', 'medycyna', 'prawo', 'f_astrolabium', 'uniwersytet', 'metalurgia', 'mechanika', 'kartografia', 'destylacja', 'astronomia', 'statut', 'anatomia', 'filozofia', 'drukarnia', 'kartografia2'],
    info: 'Pisze księgi: 1 co 90 s, a każdy skryba dokłada swoją część (chłop 1 na 120 s, kapłan i mnich półtora raza tyle). 2 miejsca, Uniwersytet 4. Badania nauki',
  },
};

export const BUILDING_LIST = Object.keys(BUILDINGS) as BuildingKind[];
export const BUILD_MENU: BuildingKind[] = ['house', 'farm', 'storehouse', 'pen', 'barracks', 'stable', 'forge', 'market', 'swiatynia', 'wieza', 'biblioteka', 'townhall', 'wall', 'gate', 'warsztat', 'przystan', 'baszta', 'warownia', 'forteca', 'akademia'];
/** Zwierząt w jednej zagrodzie. */
export const PEN_CAPACITY = 6;

// ---------- technologie ----------

export type TechId = 'ostrza1' | 'ostrza2' | 'pancerz1' | 'pancerz2' | 'belty' | 'podkowy' | 'ciezkajazda' | 'gwardia'
  | 'narzedzia' | 'taczki' | 'murarstwo' | 'medycyna' | 'hodowla'
  | 'epoka1' | 'epoka2' | 'epoka3' | 'epoka4'
  | 'cz_ogien' | 'cz_lod' | 'cz_leczenie' | 'cz_kamien' | 'runy'
  | 'plonace'
  | 'kacina' | 'druzyna' | 'bialykon' | 'dziesiecina' | 'relikwie' | 'skryptorium'
  | 'd_rycerska' | 'd_piechota' | 'd_strzelcy' | 'd_gospodarna' | 'd_obronna' | 'd_wojenna'
  | 'f_kopia' | 'f_cechy' | 'f_cienie' | 'f_tarasy' | 'f_alchemia' | 'f_karawany' | 'f_korzenie' | 'f_zywica' | 'f_kowadlo' | 'f_sztolnie' | 'f_odyn' | 'f_kadluby'
  | 'pila' | 'pila2' | 'g_kamien' | 'g_zloto' | 'g_zelazo' | 'kolowrot' | 'plodozmian' | 'nawadnianie' | 'feudalizm' | 'architektura'
  | 'kolczuga' | 'musztra' | 'sztuka_jazdy' | 'hodowla_koni' | 'inzynieria' | 'okute_tarany' | 'sieci' | 'desant' | 'machikuly' | 'strzelnice'
  | 'nauka' | 'hart_ciala' | 'bohaterstwo'
  // 0.62: nowe drzewo badań (Biblioteka, łańcuchy kuźni na 4 stopnie, wybory albo–albo)
  | 'mury2' | 'gosciniec' | 'narzedzia2' | 'wozy' | 'tartak' | 'szyb' | 'piki' | 'pawezy' | 'dlugi_luk' | 'zaciag' | 'pospolite' | 'musztra2' | 'kusze_korba'
  | 'gwardia_krol' | 'strzemiona' | 'kropierze' | 'husaria' | 'kuta_stal' | 'stal_tyglowa' | 'zbroja_got' | 'cieciwy' | 'groty' | 'balistyka' | 'wedzarnie'
  | 'stocznia' | 'kasztele' | 'blanki' | 'pismo' | 'kronika' | 'geometria' | 'prawo' | 'f_astrolabium' | 'uniwersytet' | 'metalurgia' | 'mechanika'
  // 0.63: reszta drzewa (52 badania, w tym 4 zwieńczające z trofeum)
  | 'sejm' | 'mury_olbrz' | 'insygnia' | 'prawo_gornicze' | 'mlyn' | 'trojpolowka' | 'pasterze' | 'solenie' | 'choragiew' | 'f_serce' | 'zwiad' | 'stadnina' | 'zbroje_smocze'
  | 'f_kuznia' | 'kupcy' | 'podatki' | 'mennica' | 'kantor' | 'poselstwa' | 'szlak_solny' | 'wiece' | 'swietowit' | 'katedra' | 'kanonizacja' | 'cz_tarcza' | 'studnia_many'
  | 'ksiegi_zaklec' | 'runy2' | 'cz_grom' | 'pieczec' | 'lawety' | 'przeciwwaga' | 'ogien_grecki' | 'f_proch' | 'kompas' | 'bastei' | 'kasztelanie' | 'taktyka' | 'piesni'
  | 'sztab' | 'poczet' | 'weterani' | 'f_zakon' | 'f_saga' | 'kartografia' | 'destylacja' | 'astronomia' | 'statut' | 'anatomia' | 'filozofia' | 'drukarnia' | 'kartografia2';

/** Modyfikatory drużyny z technologii i artefaktów (jedno miejsce, z którego czyta cała symulacja). */
export interface Mods {
  meleeAtk: number; rangedAtk: number; range: number; armor: number;
  swordHp: number; swordAtk: number; cavHp: number; cavSpeed: number; speed: number;
  gather: number; carry: number; wallHp: number; heal: number; animalGrow: number; animalYield: number; work: number;
  /** Mnożnik ataku (wydarzenia: natchnienie, ciemność). */
  atkMul: number;
  /** Płaska premia do ataku wojska (0.51: zamiast +5%, które ginęło przy zaokrąglaniu słabych jednostek). */
  atkAdd: number; meleeAdd: number;
  /** Wytrzymałość baszt, warowni i fortec (murarstwo). */
  fortHp: number;
  /** Jazda nie zwalnia w śniegu i błocie (podkowy). */
  shod: number;
  /** 0.52: premie płaskie dla rodzajów wojska (jazda, piechota wręcz), zdrowie całego wojska, woje, leczenie świątyń i kapłanów. */
  cavAtk: number; cavArmor: number; infArmor: number; milHp: number; wojHp: number; wojAtk: number; templeHeal: number;
  /** 0.53: jednostka wyjątkowa frakcji, zbieranie żywności i wydobycie, leczenie przy drzewach, statki, tempo budowy. */
  uniqHp: number; uniqAtk: number; uniqArmor: number; uniqSpeed: number; foodGather: number; mineGather: number; forestHeal: number; shipHp: number; shipSpeed: number; build: number;
  /** 0.55: atak baszt, warowni i fortec; woje leczą się także w walce. */
  fortAtk: number; wojRegen: number; woodGather: number;
  /** 0.59 (jak w Tzarze): plony pól, wydobycie każdego kruszcu, koszt chłopów i jazdy, musztra, machiny, ryby, statki, forty, doświadczenie. */
  farmYield: number; stoneGather: number; goldGather: number; ironGather: number; peasantCost: number; cavCost: number; drill: number;
  siegeAtk: number; ramHp: number; fishGather: number; shipCap: number; fortShots: number; xpMul: number; rankHp: number; rankAtk: number;
  /** 0.56: mechaniki doktryn: klin jazdy, mur tarcz piechoty, rozkaz salwy strzelców (0/1). */
  wedge: number; shieldwall: number; volley: number;
  /** Tempo badań (ścieżka Wiedzy), dodatkowa ludność (Ziemia), mniejszy narzut na targu (Handel). */
  research: number; pop: number; trade: number;
  /** Dochód z artefaktów: surowiec na sekundę. */
  income: Partial<Record<Res, number>>;
  /** 0.62: tempo pisania ksiąg (mnożnik), dodatkowe miejsca skrybów, mnożnik żelaza w koszcie jednostek. */
  books: number; scribes: number; ironCost: number;
  /** 0.62: premie dla pojedynczych rodzajów jednostek: atak +, pancerz +, zdrowie ×, koszt ×, zasięg +. */
  uAtk: UMap; uArmor: UMap; uHp: UMap; uCost: UMap; uRange: UMap;
  /** 0.63: sól (żupy i kogi), wzrok i prędkość rodzajów jednostek, odporność na ogień, zasięg fortów, machiny (ogień, rozprysk). */
  salt: number; uSight: UMap; uSpeed: UMap; fireRes: number; fortRange: number; siegeFire: number; siegeSplash: number;
  /** 0.63: morale (mnożnik spadku), promień chorągwi, bohater (doświadczenie, zdrowie), mana, czary czarodziejów, koszt run. */
  morale: number; bannerR: number; heroXp: number; heroHp: number; mana: number; spell: number; runeCost: number;
  /** 0.63: podatek od domów i dochód z farm (na sekundę za budynek), miejsca w zagrodzie, odbudowa umocnień (pkt/s). */
  houseTax: number; farmIncome: number; penCap: number; wallRegen: number;
  /** 0.63: złoto z kog, reputacja u ludów, daniny hołdowników, czyny, wyczerpywanie złóż, cios z boku i od tyłu. */
  tradeGold: number; rep: number; tribute: number; deeds: number; deplete: number; flank: number;
  /** 0.63: stopień nowych żołnierzy, dodatkowa załoga fortów, złoto za zabitego żołnierza, odnowienie patrona, miejsca na mapie, szkolenie w stajni. */
  startRank: number; crew: number; bounty: number; patronCd: number; sitesSeen: number; stableDrill: number;
}
/** Premia dla rodzajów jednostek (mapa; brak wpisu: bez premii). */
export type UMap = Partial<Record<UnitType, number>>;
export const addU = (o: UMap, t: UnitType, v: number) => { o[t] = (o[t] ?? 0) + v; };
export const mulU = (o: UMap, t: UnitType, v: number) => { o[t] = (o[t] ?? 1) * v; };
export const BASE_MODS: Mods = {
  meleeAtk: 0, rangedAtk: 0, range: 0, armor: 0, swordHp: 1, swordAtk: 0, cavHp: 1, cavSpeed: 1, speed: 1,
  gather: 1, carry: 0, wallHp: 1, heal: 0, animalGrow: 1, animalYield: 1, work: 1, atkMul: 1, atkAdd: 0, meleeAdd: 0, fortHp: 1, shod: 0, cavAtk: 0, cavArmor: 0, infArmor: 0, milHp: 1, wojHp: 1, wojAtk: 0, templeHeal: 1, uniqHp: 1, uniqAtk: 0, uniqArmor: 0, uniqSpeed: 1, foodGather: 1, mineGather: 1, forestHeal: 0, shipHp: 1, shipSpeed: 1, build: 1, fortAtk: 0, wojRegen: 0, woodGather: 1, farmYield: 1, stoneGather: 1, goldGather: 1, ironGather: 1, peasantCost: 1, cavCost: 1, drill: 1, siegeAtk: 1, ramHp: 1, fishGather: 1, shipCap: 0, fortShots: 0, xpMul: 1, rankHp: 0, rankAtk: 0, wedge: 0, shieldwall: 0, volley: 0, research: 1, pop: 0, trade: 0, income: {},
  books: 1, scribes: 0, ironCost: 1, uAtk: {}, uArmor: {}, uHp: {}, uCost: {}, uRange: {},
  salt: 1, uSight: {}, uSpeed: {}, fireRes: 1, fortRange: 0, siegeFire: 0, siegeSplash: 1, morale: 1, bannerR: 0, heroXp: 1, heroHp: 1, mana: 1, spell: 1, runeCost: 1,
  houseTax: 0, farmIncome: 0, penCap: 0, wallRegen: 0, tradeGold: 1, rep: 1, tribute: 1, deeds: 1, deplete: 1, flank: 0,
  startRank: 0, crew: 0, bounty: 0, patronCd: 1, sitesSeen: 0, stableDrill: 1,
};
/** Jedyne miejsce tworzenia Mods: mapy (income, u*) nie mogą być współdzielone między graczami. */
export const newMods = (): Mods => ({ ...BASE_MODS, income: {}, uAtk: {}, uArmor: {}, uHp: {}, uCost: {}, uRange: {}, uSight: {}, uSpeed: {} });

/** 0.62: Biblioteka pisze 1 księgę co LIB_BASE s, a każdy skryba o wadze 1 dokłada 1 księgę na LIB_SCRIBE s. */
export const LIB_BASE = 90, LIB_SCRIBE = 120;
/** Waga skryby: chłop 1; kapłan i mnich 1,5 (po Skryptorium albo Katedrze 2); inni nie piszą. */
export function scribeWeight(t: UnitType, techs: readonly TechId[]): number {
  return t === 'peasant' ? 1 : t === 'kaplan' || t === 'mnich' ? (techs.includes('skryptorium') || techs.includes('katedra') ? 2 : 1.5) : 0;
}

/** 0.63: trofea z wypraw i mapy (odblokowują badania zwieńczające; nie są zużywane). */
export type TrophyId = 'mapy' | 'kamien' | 'luska' | 'kostur';
/** Kolejność = bity w protokole (SnapshotInfo.tr). */
export const TROPHY_LIST: TrophyId[] = ['mapy', 'kamien', 'luska', 'kostur'];
export interface TrophyDef { name: string; info: string; /** cel wyprawy (DESTS) */ dest: number; tech: TechId; ways: string[]; }
export const TROPHIES: Record<TrophyId, TrophyDef> = {
  mapy: { name: 'Mapy stepowe', dest: 0, tech: 'kartografia2', info: 'Mapy koczowników: cała kraina na jednym pergaminie',
    ways: ['wyprawa bohatera: Dalekie stepy', 'sojusz z plemieniem pustyni albo z kupcami (dar)', 'Wyprawa uczonych (Uniwersytet)'] },
  kamien: { name: 'Kamień Olbrzymów', dest: 1, tech: 'mury_olbrz', info: 'Odłamek muru, który postawili olbrzymi',
    ways: ['wyprawa bohatera: Góry Olbrzymów', 'oczyszczone ruiny', 'Wyprawa uczonych (Uniwersytet)'] },
  luska: { name: 'Smocza łuska', dest: 2, tech: 'zbroje_smocze', info: 'Łuska Żmija, twardsza od stali',
    ways: ['wyprawa bohatera: Kraina Żmija', 'oczyszczona jaskinia albo zgładzony Eenhedver', 'Wyprawa uczonych (Uniwersytet)'] },
  kostur: { name: 'Kostur Welesa', dest: 3, tech: 'pieczec', info: 'Laska strażnika zaświatów',
    ways: ['wyprawa bohatera: Wrota Nawii', 'zburzona krypta albo nekropolia Nawii', 'Wyprawa uczonych (Uniwersytet)'] },
};
/** Krótkie drogi do trofeum (wiersz „Czego brakuje”). */
export const TROPHY_SHORT: Record<TrophyId, string> = { mapy: 'wyprawa: Dalekie stepy; sojusz z pustynią albo kupcami; uczeni', kamien: 'wyprawa: Góry Olbrzymów; ruiny; uczeni', luska: 'wyprawa: Kraina Żmija; jaskinia; uczeni', kostur: 'wyprawa: Wrota Nawii; krypta; uczeni' };

/** 0.62: wymagania krzyżowe badania (sprawdzane tylko przy rozpoczęciu); 0.63: trofeum. */
export interface TechNeeds { techs?: TechId[]; bld?: Partial<Record<BuildingKind, number>>; pop?: number; trophy?: TrophyId; }

/** Technologia. `epoch`: od której epoki można badać; `era`: badanie przenosi do tej epoki. */
export interface TechDef { name: string; info: string; cost: TechCost; time: number; /** 0.62: wymagania krzyżowe */ needs?: TechNeeds; req?: TechId; epoch?: number; era?: number; /** tylko dla tej wiary (badania świątyni) */ faith?: 'dawni' | 'chrzest'; /** tylko dla tej frakcji */ faction?: FactionId; /** wykluczające się doktryny: jedna z grupy */ group?: string; /** krótka etykieta na przycisk (telefon) */ short?: string; /** 0.63: jednorazowe punkty ścieżek przy ukończeniu */ pts?: number; apply(m: Mods): void; }
export const TECHS: Record<TechId, TechDef> = {
  ostrza1: { short: 'Ostrza I', epoch: 1, name: 'Hartowane ostrza', info: '+2 do ataku wręcz', cost: { iron: 100, gold: 50 }, time: 40, apply: m => { m.meleeAtk += 2; } },
  ostrza2: { short: 'Ostrza III', epoch: 3, name: 'Stal damasceńska', info: 'kolejne +1 do ataku wręcz', cost: { iron: 200, gold: 150 }, time: 60, req: 'kuta_stal', apply: m => { m.meleeAtk += 1; } },
  pancerz1: { epoch: 1, short: 'Łuska', name: 'Zbroja łuskowa', info: '+1 pancerza dla wojska', cost: { iron: 120, gold: 60 }, time: 45, apply: m => { m.armor += 1; } },
  kolczuga: { epoch: 2, name: 'Kolczugi', info: 'kolejne +1 pancerza dla wojska; pozwala szkolić rycerzy', cost: { iron: 180, gold: 100 }, time: 50, req: 'pancerz1', apply: m => { m.armor += 1; } },
  pancerz2: { epoch: 3, short: 'Płyty', name: 'Zbroje płytowe', info: 'kolejne +1 pancerza dla wojska', cost: { iron: 250, gold: 150 }, time: 60, req: 'kolczuga', apply: m => { m.armor += 1; } },
  belty: { short: 'Bełty', epoch: 1, name: 'Stalowe bełty', info: '+2 do ataku z dystansu, +0,5 zasięgu', cost: { iron: 120, wood: 80 }, time: 45, apply: m => { m.rangedAtk += 2; m.range += 0.5; } },
  podkowy: { epoch: 1, name: 'Podkowy', info: 'jazda o 10% szybsza i nie zwalnia w śniegu ani w błocie', cost: { iron: 60, gold: 40 }, time: 35, apply: m => { m.cavSpeed *= 1.1; m.shod = 1; } },
  ciezkajazda: { epoch: 3, short: 'Pancerni', name: 'Ciężka jazda', info: 'jazda ma o 25% więcej zdrowia', cost: { food: 150, gold: 150 }, time: 60, apply: m => { m.cavHp *= 1.25; } },
  gwardia: { epoch: 2, name: 'Gwardia', info: 'miecznicy: +25% zdrowia i +2 ataku', cost: { food: 200, gold: 150 }, time: 55, apply: m => { m.swordHp *= 1.25; m.swordAtk += 2; } },
  narzedzia: { short: 'Narzędzia', name: 'Lepsze narzędzia', info: 'zbieranie surowców o 20% szybsze', cost: { wood: 150, iron: 50 }, time: 40, apply: m => { m.gather *= 1.2; } },
  taczki: { epoch: 1, name: 'Taczki', info: 'chłop niesie 15 zamiast 10', cost: { wood: 200, gold: 50 }, time: 45, apply: m => { m.carry += 5; } },
  murarstwo: { epoch: 2, req: 'architektura', name: 'Murarstwo', info: 'mury i bramy o 50% wytrzymalsze, baszty, warownie i fortece o 25%', cost: { stone: 200, gold: 100 }, time: 50, apply: m => { m.wallHp *= 1.5; m.fortHp *= 1.25; } },
  medycyna: { epoch: 2, name: 'Medycyna', info: 'ranni powoli wracają do zdrowia poza walką', cost: { gold: 200, food: 100, ksiegi: 2 }, time: 60, apply: m => { m.heal += 0.5; } },
  cz_ogien: { short: 'Kula ognia', epoch: 1, name: 'Czar: Kula ognia', info: 'czarodzieje rzucają kulę ognia w skupiska wrogów', cost: { gold: 150, wood: 50 }, time: 40, apply: () => {} },
  cz_leczenie: { short: 'Leczenie', epoch: 1, name: 'Czar: Leczenie', info: 'czarodzieje leczą rannych sojuszników', cost: { gold: 150, food: 100 }, time: 40, apply: () => {} },
  cz_lod: { short: 'Burza lodu', epoch: 2, name: 'Czar: Burza lodowa', info: 'czarodzieje ranią i spowalniają skupiska wrogów', cost: { gold: 220, stone: 80 }, time: 55, apply: () => {} },
  cz_kamien: { short: 'Kamień', epoch: 3, name: 'Czar: Petryfikacja', info: 'czarodzieje zamieniają w kamień najsilniejszego wroga w pobliżu (8 s)', cost: { gold: 300, stone: 150 }, time: 70, req: 'cz_ogien', apply: () => {} },
  runy: { epoch: 2, name: 'Runy', info: 'wieża zaklina broń żołnierzy stojących obok: runa ognia, lodu albo krwi', cost: { gold: 250, iron: 100 }, time: 60, apply: () => {} },
  hodowla: { short: 'Hodowla', name: 'Selekcja hodowlana', info: 'zwierzęta rosną dwa razy szybciej i dają o 25% więcej', cost: { food: 100, gold: 100 }, time: 40, apply: m => { m.animalGrow *= 2; m.animalYield *= 1.25; } },
  epoka1: { era: 1, short: 'Gród', name: 'Epoka: Gród', info: 'stajnia, kuźnia, targ, świątynia, brama i bohaterowie; +2 punkty ścieżek', cost: { food: 400, wood: 250 }, time: 60, apply: () => {} },
  epoka2: { era: 2, short: 'Księstwo', name: 'Epoka: Księstwo', info: 'jednostka wyjątkowa frakcji, drugi zamek, gwardia, medycyna, murarstwo; wymaga Biblioteki i 5 ksiąg; +2 punkty ścieżek', cost: { food: 1000, gold: 400, stone: 300, ksiegi: 5 }, time: 120, apply: () => {} },
  epoka3: { era: 3, short: 'Królestwo', name: 'Epoka: Królestwo', info: 'Uniwersytet, stal damasceńska, zbroje płytowe, ciężka jazda; +2 punkty ścieżek; wymaga 40 ksiąg i 5 soli', cost: { food: 1500, gold: 800, stone: 400, iron: 300, ksiegi: 40, sol: 5 }, time: 180, apply: () => {} },
  plonace: { epoch: 1, short: 'Ogień', name: 'Płonące strzały', info: 'strzelcy i galery podpalają budynki (drewniane łatwo, kamienne rzadko); pożar rośnie, przerzuca się na sąsiednie budynki i gaśnie, gdy chłopi go zduszą', cost: { wood: 100, gold: 60 }, time: 40, apply: () => {} },
  // 0.52: badania świątyni (tylko dla wybranej wiary)
  kacina: { epoch: 1, faith: 'dawni', short: 'Kącina', name: 'Kącina Świętowita', info: 'świątynie i kapłani leczą o 50% mocniej, a woje leczą się nawet w walce (+1 zdrowia na sekundę)', cost: { wood: 150, gold: 100 }, time: 45, apply: m => { m.templeHeal *= 1.5; m.wojRegen += 1; } },
  druzyna: { epoch: 2, faith: 'dawni', short: 'Drużyna', name: 'Drużyna Peruna', info: 'woje: +25% zdrowia i +2 ataku', cost: { food: 200, gold: 150 }, time: 55, apply: m => { m.wojHp *= 1.25; m.wojAtk += 2; } },
  bialykon: { epoch: 2, faith: 'dawni', short: 'Biały koń', name: 'Wróżba z białego konia', info: 'jazda: +1 ataku i +1 pancerza', cost: { food: 150, gold: 150 }, time: 50, apply: m => { m.cavAtk += 1; m.cavArmor += 1; } },
  dziesiecina: { epoch: 1, faith: 'chrzest', short: 'Danina', name: 'Dziesięcina', info: 'dziesięcina rośnie: kolejne +6 złota na minutę', cost: { food: 150, gold: 50 }, time: 45, apply: m => { m.income.gold = (m.income.gold ?? 0) + 0.1; } },
  relikwie: { epoch: 2, faith: 'chrzest', name: 'Relikwie', info: 'relikwie niesione przed wojskiem: żołnierze i okręty wojenne mają o 10% więcej zdrowia', cost: { gold: 300, stone: 150 }, time: 60, apply: m => { m.milHp *= 1.1; } },
  skryptorium: { epoch: 2, faith: 'chrzest', short: 'Kopiści', name: 'Skryptorium', info: 'badania o 20% szybsze; kapłani i mnisi w Bibliotece piszą za dwóch', cost: { wood: 150, gold: 200 }, time: 55, apply: m => { m.research *= 1.2; } },
  // 0.52: doktryny w zamku (jedna z trzech w Księstwie i jedna z trzech w Królestwie)
  d_rycerska: { epoch: 2, group: 'dok2', short: 'Rycerska', name: 'Doktryna rycerska', info: 'jazda: +1 ataku i +10% zdrowia; jazda w klinie uderza z +35% zamiast +20% i nie dostaje dodatkowych obrażeń', cost: { food: 250, gold: 200 }, time: 60, apply: m => { m.cavAtk += 1; m.cavHp *= 1.1; m.wedge = 1; } },
  d_piechota: { epoch: 2, group: 'dok2', short: 'Piesza', name: 'Doktryna piesza', info: 'mur tarcz: piechota walcząca wręcz w szyku zwartym albo czworoboku ma +1 pancerza, szyk zwarty nie zwalnia marszu, a czworobok zwalnia o 20% zamiast 40%', cost: { food: 250, iron: 150 }, time: 60, apply: m => { m.shieldwall = 1; } },
  d_strzelcy: { epoch: 2, group: 'dok2', short: 'Strzelecka', name: 'Doktryna strzelecka', info: 'strzelcy: +1 ataku i +0,5 zasięgu; rozkaz „Salwa”: zaznaczeni strzelcy strzelają od razu i przez 6 s mają +30% ataku (co 45 s)', cost: { wood: 250, gold: 150 }, time: 60, apply: m => { m.rangedAtk += 1; m.range += 0.5; m.volley = 1; } },
  d_gospodarna: { epoch: 3, group: 'dok3', short: 'Gospodarna', name: 'Korona gospodarna', info: 'zbieranie o 15% szybsze i +15 ludności', cost: { food: 300, gold: 300 }, time: 70, apply: m => { m.gather *= 1.15; m.pop += 15; } },
  d_obronna: { epoch: 3, group: 'dok3', short: 'Obronna', name: 'Korona obronna', info: 'mury, bramy, baszty, warownie i fortece o 25% wytrzymalsze, a baszty, warownie i fortece strzelają mocniej (+3 ataku)', cost: { stone: 300, gold: 300 }, time: 70, apply: m => { m.wallHp *= 1.25; m.fortHp *= 1.25; m.fortAtk += 3; } },
  d_wojenna: { epoch: 3, group: 'dok3', short: 'Wojenna', name: 'Korona wojenna', info: 'całe wojsko: +1 ataku', cost: { iron: 300, gold: 300 }, time: 70, apply: m => { m.atkAdd += 1; } },
  // 0.53: badania frakcji (jednostka wyjątkowa i gospodarka)
  f_kopia: { epoch: 2, faction: 'europa', short: 'Kopia', name: 'Kopia kruszona', info: 'rycerze: +3 ataku i +1 pancerza', cost: { food: 200, gold: 200 }, time: 60, apply: m => { m.uniqAtk += 3; m.uniqArmor += 1; } },
  f_cechy: { epoch: 1, faction: 'europa', short: 'Cechy', name: 'Cechy rzemieślnicze', info: 'budowa i naprawa o 30% szybsze', cost: { wood: 150, gold: 100 }, time: 45, apply: m => { m.build *= 1.3; } },
  f_cienie: { epoch: 2, faction: 'azja', short: 'Cienie', name: 'Szkoła cieni', info: 'ninja: +2 ataku i o 15% szybsi', cost: { food: 200, gold: 200 }, time: 60, apply: m => { m.uniqAtk += 2; m.uniqSpeed *= 1.15; } },
  f_tarasy: { epoch: 1, faction: 'azja', short: 'Tarasy', name: 'Tarasy ryżowe', info: 'żywność zbierana o 15% szybciej', cost: { wood: 150, food: 100 }, time: 45, apply: m => { m.foodGather *= 1.15; } },
  f_alchemia: { epoch: 2, faction: 'arabia', name: 'Alchemia', info: 'czarownicy: +30% zdrowia i +3 ataku', cost: { food: 150, gold: 250 }, time: 60, apply: m => { m.uniqHp *= 1.3; m.uniqAtk += 3; } },
  f_karawany: { epoch: 1, faction: 'arabia', short: 'Karawany', name: 'Szlaki karawan', info: '+6 złota na minutę i targ z narzutem mniejszym o 5%', cost: { food: 100, gold: 100 }, time: 45, apply: m => { m.income.gold = (m.income.gold ?? 0) + 0.1; m.trade += 0.05; } },
  f_korzenie: { epoch: 2, faction: 'natura', short: 'Korzenie', name: 'Prastare korzenie', info: 'drzewce: +25% zdrowia i +2 pancerza', cost: { food: 150, wood: 250 }, time: 60, apply: m => { m.uniqHp *= 1.25; m.uniqArmor += 2; } },
  f_zywica: { epoch: 1, faction: 'natura', name: 'Żywica', info: 'leczenie przy drzewach dwa razy mocniejsze', cost: { wood: 150, food: 100 }, time: 45, apply: m => { m.forestHeal += 1; } },
  f_kowadlo: { epoch: 2, faction: 'krasnoludy', short: 'Kowadło', name: 'Runiczne kowadło', info: 'topornicy: +2 ataku i +20% zdrowia', cost: { iron: 200, gold: 150 }, time: 60, apply: m => { m.uniqAtk += 2; m.uniqHp *= 1.2; } },
  f_sztolnie: { epoch: 1, faction: 'krasnoludy', short: 'Sztolnie', name: 'Głębokie sztolnie', info: 'kamień, złoto i żelazo wydobywane o 15% szybciej', cost: { wood: 150, stone: 100 }, time: 45, apply: m => { m.mineGather *= 1.15; } },
  f_odyn: { epoch: 2, faction: 'wikingowie', short: 'Krew Odyna', name: 'Krew Odyna', info: 'berserkerzy: +30% zdrowia i +1 ataku', cost: { food: 200, gold: 150 }, time: 60, apply: m => { m.uniqHp *= 1.3; m.uniqAtk += 1; } },
  f_kadluby: { epoch: 1, faction: 'wikingowie', short: 'Kadłuby', name: 'Smołowane kadłuby', info: 'drewno zbierane o 10% szybciej, a statki mają +25% zdrowia i są o 10% szybsze', cost: { wood: 200, gold: 50 }, time: 45, apply: m => { m.shipHp *= 1.25; m.shipSpeed *= 1.1; m.woodGather *= 1.1; } },
  // 0.59: łańcuchy ulepszeń w budynkach (jak w Tzarze: piła w składzie drewna, płodozmian na farmie, górnictwo w magazynie...)
  pila: { epoch: 0, name: 'Piła', info: 'drewno ścinane o 15% szybciej', cost: { wood: 100, gold: 40 }, time: 30, apply: m => { m.woodGather *= 1.15; } },
  pila2: { epoch: 2, short: 'Piła tart.', name: 'Piła tartaczna', info: 'drewno o kolejne 10% szybciej', cost: { wood: 200, iron: 80 }, time: 45, req: 'pila', apply: m => { m.woodGather *= 1.1; } },
  g_kamien: { epoch: 1, short: 'Kamieniarz', name: 'Kamieniarstwo', info: 'kamień wydobywany o 20% szybciej', cost: { wood: 120, gold: 60 }, time: 40, apply: m => { m.stoneGather *= 1.2; } },
  g_zloto: { epoch: 1, short: 'Płuczka', name: 'Płukanie złota', info: 'złoto wydobywane o 20% szybciej', cost: { wood: 150, stone: 60 }, time: 40, apply: m => { m.goldGather *= 1.2; } },
  g_zelazo: { epoch: 1, short: 'Dymarka', name: 'Dymarki', info: 'żelazo wydobywane o 20% szybciej', cost: { wood: 150, stone: 80 }, time: 40, apply: m => { m.ironGather *= 1.2; } },
  kolowrot: { epoch: 2, short: 'Kołowrót', name: 'Kołowrót górniczy', info: 'kamień, złoto i żelazo o kolejne 15% szybciej', cost: { wood: 200, gold: 150 }, time: 55, req: 'g_kamien', apply: m => { m.stoneGather *= 1.15; m.goldGather *= 1.15; m.ironGather *= 1.15; } },
  plodozmian: { epoch: 1, name: 'Płodozmian', info: 'farmy dają o 20% więcej żywności', cost: { wood: 150, gold: 50 }, time: 40, apply: m => { m.farmYield *= 1.2; } },
  nawadnianie: { epoch: 2, short: 'Kanały', name: 'Nawadnianie', info: 'farmy dają o kolejne 15% więcej', cost: { wood: 200, stone: 100, gold: 100 }, time: 55, req: 'plodozmian', apply: m => { m.farmYield *= 1.15; } },
  feudalizm: { epoch: 1, name: 'Feudalizm', info: 'chłopi o 25% tańsi', cost: { food: 100, gold: 50 }, time: 45, apply: m => { m.peasantCost *= 0.75; } },
  architektura: { epoch: 1, short: 'Architekt', name: 'Architektura', info: 'budowa o 20% szybsza; prowadzi do Murarstwa', cost: { wood: 150, stone: 150 }, time: 45, apply: m => { m.build *= 1.2; } },
  musztra: { epoch: 1, name: 'Musztra', info: 'koszary szkolą o 25% szybciej', cost: { food: 150, gold: 80 }, time: 40, apply: m => { m.drill *= 1.25; } },
  sztuka_jazdy: { epoch: 1, short: 'Siodło', name: 'Sztuka jazdy konnej', info: 'pozwala szkolić konnych łuczników', cost: { food: 150, gold: 100 }, time: 40, apply: () => {} },
  hodowla_koni: { epoch: 2, short: 'Stadnina', name: 'Hodowla koni', info: 'jazda o 20% tańsza', cost: { food: 250, gold: 150 }, time: 55, req: 'sztuka_jazdy', apply: m => { m.cavCost *= 0.8; } },
  inzynieria: { epoch: 2, name: 'Inżynieria', info: 'tarany i katapulty zadają o 25% więcej obrażeń; pozwala budować katapulty', cost: { wood: 250, gold: 150 }, time: 55, apply: m => { m.siegeAtk *= 1.25; } },
  okute_tarany: { epoch: 3, short: 'Okucia', name: 'Okute tarany', info: 'tarany mają o 40% więcej zdrowia', cost: { wood: 200, iron: 150 }, time: 50, req: 'inzynieria', apply: m => { m.ramHp *= 1.4; } },
  sieci: { epoch: 0, name: 'Sieci', info: 'łodzie łowią o 25% więcej ryb', cost: { wood: 120, gold: 40 }, time: 35, apply: m => { m.fishGather *= 1.25; } },
  desant: { epoch: 2, short: 'Desant', name: 'Taktyka desantu', info: 'statki transportowe zabierają o 4 żołnierzy więcej', cost: { wood: 200, gold: 150 }, time: 50, apply: m => { m.shipCap += 4; } },
  machikuly: { epoch: 2, short: 'Machikuły', name: 'Machikuły', info: 'baszty, warownie i fortece: +2 ataku', cost: { stone: 200, gold: 100 }, time: 50, apply: m => { m.fortAtk += 2; } },
  strzelnice: { epoch: 3, short: 'Strzelnice', name: 'Strzelnice', info: 'baszty, warownie i fortece strzelają jedną strzałą więcej', cost: { stone: 250, gold: 200 }, time: 60, req: 'machikuly', apply: m => { m.fortShots += 1; } },
  nauka: { epoch: 2, name: 'Nauka', info: 'awanse dwa razy szybsze: o połowę mniej zabitych do każdego stopnia (1, 3 i 5 zamiast 2, 5 i 10)', cost: { food: 200, gold: 200 }, time: 55, apply: m => { m.xpMul *= 0.5; } },
  hart_ciala: { epoch: 2, short: 'Hart ciała', name: 'Hartowanie ciała', info: 'każdy stopień daje dodatkowo +10% zdrowia', cost: { food: 250, gold: 150 }, time: 55, apply: m => { m.rankHp += 0.1; } },
  bohaterstwo: { epoch: 3, short: 'Męstwo', name: 'Bohaterstwo', info: 'wojsko z awansem (weteran, elita, bohater): +1 ataku', cost: { food: 300, gold: 300 }, time: 70, req: 'nauka', apply: m => { m.rankAtk += 1; } },
  // 0.63 (§19.2): część kosztu Korony przeszła z ksiąg na sól (85 ksiąg → 32 księgi i 55 soli) i doszły 2 klucze Uniwersytetu;
  // strojenie A6: księgi 35 → 32 (trudny czekał na księgi przed Koroną 8,5 min, cel ≤ 8)
  epoka4: { era: 4, short: 'Korona', name: 'Epoka: Korona', info: 'szczyt potęgi: +10% ataku i zbierania, ścieżki do 5. poziomu; +2 punkty ścieżek; wymaga Uniwersytetu, 2 kluczy Uniwersytetu, 32 księgi i 55 soli', cost: { food: 2500, gold: 1500, stone: 600, iron: 500, ksiegi: 32, sol: 55 }, time: 300, apply: m => { m.atkMul *= 1.1; m.gather *= 1.1; } },  // ---------- 0.62: nowe drzewo badań (35) ----------
  mury2: { epoch: 3, short: 'Mury II', name: 'Mury z ciosu', info: 'mury i bramy o 15% wytrzymalsze, baszty, warownie i fortece o 10%', cost: { stone: 400, gold: 200, ksiegi: 3 }, time: 60, req: 'murarstwo', needs: { techs: ['geometria'] }, apply: m => { m.wallHp *= 1.15; m.fortHp *= 1.1; } },
  gosciniec: { epoch: 3, name: 'Gościńce', info: 'wszystkie jednostki o 8% szybsze', cost: { stone: 250, wood: 150 }, time: 55, needs: { bld: { house: 8 } }, apply: m => { m.speed *= 1.08; } },
  narzedzia2: { epoch: 2, short: 'Stalowe', name: 'Stalowe narzędzia', info: 'zbieranie o kolejne 10% szybsze', cost: { wood: 250, iron: 150 }, time: 55, req: 'narzedzia', apply: m => { m.gather *= 1.1; } },
  wozy: { epoch: 2, short: 'Wozy', name: 'Wozy drabiniaste', info: 'chłop niesie 20 zamiast 15', cost: { wood: 300, gold: 100 }, time: 50, req: 'taczki', needs: { pop: 40 }, apply: m => { m.carry += 5; } },
  tartak: { epoch: 3, short: 'Tartak', name: 'Tartak wodny', info: 'drewno o kolejne 10% szybciej', cost: { wood: 400, stone: 200, ksiegi: 3 }, time: 60, req: 'pila2', needs: { techs: ['mechanika'] }, apply: m => { m.woodGather *= 1.1; } },
  szyb: { epoch: 3, short: 'Szyby', name: 'Szyby i odwadnianie', info: 'kamień, złoto i żelazo o kolejne 10% szybciej', cost: { wood: 400, gold: 250, ksiegi: 4 }, time: 70, req: 'kolowrot', needs: { techs: ['mechanika'] }, apply: m => { m.stoneGather *= 1.1; m.goldGather *= 1.1; m.ironGather *= 1.1; } },
  piki: { epoch: 1, short: 'Piki', name: 'Długie piki', info: 'włócznicy: +1 ataku (przeciw jeździe razy 2,5) i +15% zdrowia', cost: { wood: 120, food: 80 }, time: 35, apply: m => { addU(m.uAtk, 'spearman', 1); mulU(m.uHp, 'spearman', 1.15); } },
  pawezy: { epoch: 2, group: 'w_luk', name: 'Pawęże', info: 'łucznicy i kusznicy: +1 pancerza. Albo Długi łuk', cost: { wood: 250, gold: 100 }, time: 45, apply: m => { addU(m.uArmor, 'archer', 1); addU(m.uArmor, 'crossbowman', 1); } },
  dlugi_luk: { epoch: 2, group: 'w_luk', name: 'Długi łuk', info: 'łucznicy: +1 ataku i strzelają o 1 kafelek dalej. Albo Pawęże', cost: { wood: 250, gold: 120 }, time: 50, apply: m => { addU(m.uRange, 'archer', 1); addU(m.uAtk, 'archer', 1); } },
  zaciag: { epoch: 2, group: 'w_lud', name: 'Zaciąg', info: 'miecznicy, włócznicy, łucznicy i kusznicy o 15% tańsi. Albo Pospolite ruszenie', cost: { food: 300, gold: 150 }, time: 50, apply: m => { mulU(m.uCost, 'swordsman', 0.85); mulU(m.uCost, 'spearman', 0.85); mulU(m.uCost, 'archer', 0.85); mulU(m.uCost, 'crossbowman', 0.85); } },
  pospolite: { epoch: 2, group: 'w_lud', short: 'Pospolite', name: 'Pospolite ruszenie', info: 'chłopi: +3 ataku, +1 pancerza i +25% zdrowia (sami odpierają zwiad). Albo Zaciąg', cost: { food: 250, iron: 100 }, time: 50, apply: m => { addU(m.uAtk, 'peasant', 3); addU(m.uArmor, 'peasant', 1); mulU(m.uHp, 'peasant', 1.25); } },
  musztra2: { epoch: 3, name: 'Dryl', info: 'koszary szkolą o kolejne 20% szybciej', cost: { food: 400, gold: 250 }, time: 60, req: 'musztra', apply: m => { m.drill *= 1.2; } },
  kusze_korba: { epoch: 3, short: 'Korba', name: 'Kusze z korbą', info: 'kusznicy: +2 ataku', cost: { wood: 350, iron: 200, ksiegi: 3 }, time: 60, needs: { techs: ['mechanika'] }, apply: m => { addU(m.uAtk, 'crossbowman', 2); } },
  gwardia_krol: { epoch: 4, short: 'Królewska', name: 'Gwardia królewska', info: 'miecznicy: +1 pancerza i +15% zdrowia', cost: { food: 600, gold: 500, ksiegi: 3 }, time: 80, req: 'gwardia', apply: m => { addU(m.uArmor, 'swordsman', 1); mulU(m.uHp, 'swordsman', 1.15); } },
  strzemiona: { epoch: 1, name: 'Strzemiona', info: 'jazda: +1 ataku', cost: { iron: 80, gold: 60 }, time: 35, apply: m => { m.cavAtk += 1; } },
  kropierze: { epoch: 3, name: 'Kropierze', info: 'jazda: +1 pancerza', cost: { iron: 300, gold: 200 }, time: 60, req: 'ciezkajazda', apply: m => { m.cavArmor += 1; } },
  husaria: { epoch: 4, short: 'Husaria', name: 'Skrzydlata jazda', info: 'jazda: +1 ataku, +10% zdrowia i 5% szybsza', cost: { food: 800, gold: 700, ksiegi: 4 }, time: 90, req: 'kropierze', apply: m => { m.cavAtk += 1; m.cavHp *= 1.1; m.cavSpeed *= 1.05; } },
  kuta_stal: { epoch: 2, short: 'Ostrza II', name: 'Stal kuta', info: 'kolejne +1 do ataku wręcz', cost: { iron: 180, gold: 120 }, time: 50, req: 'ostrza1', apply: m => { m.meleeAtk += 1; } },
  stal_tyglowa: { epoch: 4, short: 'Ostrza IV', name: 'Stal tyglowa', info: 'kolejne +1 do ataku wręcz (czwarty stopień)', cost: { iron: 500, gold: 400, ksiegi: 5 }, time: 90, req: 'ostrza2', needs: { techs: ['metalurgia'] }, apply: m => { m.meleeAtk += 1; } },
  zbroja_got: { epoch: 4, short: 'Gotyckie', name: 'Zbroje gotyckie', info: 'kolejne +1 pancerza dla wojska (czwarty stopień)', cost: { iron: 600, gold: 400, ksiegi: 5 }, time: 90, req: 'pancerz2', needs: { techs: ['metalurgia'] }, apply: m => { m.armor += 1; } },
  cieciwy: { epoch: 2, short: 'Cięciwy', name: 'Łuki refleksyjne', info: 'kolejne +1 do ataku z dystansu', cost: { wood: 250, gold: 150 }, time: 50, req: 'belty', apply: m => { m.rangedAtk += 1; } },
  groty: { epoch: 3, short: 'Groty', name: 'Groty przeciwpancerne', info: 'kolejne +1 do ataku z dystansu', cost: { iron: 300, wood: 200 }, time: 60, req: 'cieciwy', apply: m => { m.rangedAtk += 1; } },
  balistyka: { epoch: 3, name: 'Balistyka', info: 'katapulty i okręty z katapultą strzelają o 1 kafelek dalej', cost: { wood: 400, gold: 300, ksiegi: 3 }, time: 60, req: 'inzynieria', needs: { techs: ['geometria'] }, apply: m => { addU(m.uRange, 'katapulta', 1); addU(m.uRange, 'okret', 1); } },
  wedzarnie: { epoch: 1, name: 'Wędzarnie', info: 'łodzie łowią o kolejne 20% więcej ryb', cost: { wood: 150, food: 100 }, time: 40, req: 'sieci', apply: m => { m.fishGather *= 1.2; } },
  stocznia: { epoch: 1, name: 'Stocznia', info: 'łodzie, kogi, galery, okręty i drakkary o 20% tańsze', cost: { wood: 250, gold: 50 }, time: 45, apply: m => { mulU(m.uCost, 'lodz', 0.8); mulU(m.uCost, 'kog', 0.8); mulU(m.uCost, 'galera', 0.8); mulU(m.uCost, 'okret', 0.8); mulU(m.uCost, 'drakkar', 0.8); } },
  kasztele: { epoch: 3, short: 'Kasztele', name: 'Kasztele okrętowe', info: 'statki +25% zdrowia; galery, okręty i drakkary +3 ataku', cost: { wood: 500, gold: 300, iron: 150 }, time: 60, apply: m => { m.shipHp *= 1.25; addU(m.uAtk, 'galera', 3); addU(m.uAtk, 'okret', 3); addU(m.uAtk, 'drakkar', 3); } },
  blanki: { epoch: 0, short: 'Blanki', name: 'Blanki i hurdycje', info: 'baszty, warownie i fortece o 15% wytrzymalsze', cost: { stone: 150, wood: 100 }, time: 40, apply: m => { m.fortHp *= 1.15; } },
  pismo: { epoch: 1, short: 'Pismo', name: 'Pismo i kancelaria', info: 'badania o 10% szybsze', cost: { wood: 150, gold: 100 }, time: 40, apply: m => { m.research *= 1.1; } },
  kronika: { epoch: 1, short: 'Kronika', name: 'Kronika dziejów', info: 'kronikarze: Biblioteka pisze księgi o 15% szybciej', cost: { food: 150, gold: 100 }, time: 40, apply: m => { m.books *= 1.15; } },
  geometria: { epoch: 2, name: 'Geometria', info: 'budowa o 10% szybsza; potrzebna do Murów z ciosu i Balistyki', cost: { stone: 200, gold: 200, ksiegi: 2 }, time: 50, req: 'pismo', apply: m => { m.build *= 1.1; } },
  prawo: { epoch: 2, short: 'Prawo', name: 'Prawo spisane', info: '+10 ludności', cost: { gold: 300, food: 200, ksiegi: 3 }, time: 55, req: 'kronika', apply: m => { m.pop += 10; } },
  f_astrolabium: { epoch: 2, faction: 'arabia', short: 'Astrolab', name: 'Astrolabium', info: 'badania o 15% szybsze, statki o 10% szybsze', cost: { gold: 250, wood: 100 }, time: 45, req: 'pismo', apply: m => { m.research *= 1.15; m.shipSpeed *= 1.1; } },
  uniwersytet: { epoch: 3, short: 'Uczelnia', name: 'Uniwersytet', info: 'Biblioteka staje się Uniwersytetem: 4 miejsca dla skrybów, księgi o 25% szybciej, badania o 10% szybsze; potrzebny do epoki Korona', cost: { gold: 600, stone: 500, wood: 300, ksiegi: 25 }, time: 120, req: 'geometria', needs: { pop: 60 }, apply: m => { m.scribes += 2; m.books *= 1.25; m.research *= 1.1; } },
  metalurgia: { epoch: 3, name: 'Metalurgia', info: 'żelazo w koszcie jednostek o 20% mniejsze; potrzebna do Stali tyglowej i Zbroi gotyckich', cost: { iron: 300, gold: 300, ksiegi: 5 }, time: 70, req: 'uniwersytet', apply: m => { m.ironCost *= 0.8; } },
  mechanika: { epoch: 3, name: 'Mechanika', info: 'budowa i naprawa o 15% szybsze; potrzebna do Szybów, Tartaku wodnego i Kusz z korbą', cost: { wood: 400, gold: 300, ksiegi: 5 }, time: 70, req: 'uniwersytet', apply: m => { m.build *= 1.15; } },
  // ---------- 0.63: reszta drzewa (52; dopisane na końcu: indeksy TECH_LIST w protokole się nie przesuwają) ----------
  sejm: { epoch: 4, short: 'Sejm', name: 'Sejm walny', info: 'jednorazowo +2 punkty ścieżek; czyny we wszystkich ścieżkach o 25% szybciej', cost: { food: 800, gold: 800, ksiegi: 10 }, time: 90, needs: { techs: ['statut'] }, pts: 2, apply: m => { m.deeds *= 1.25; } },
  mury_olbrz: { epoch: 4, short: 'Mury Olb.', name: 'Mury Olbrzymów', info: 'mury, bramy, baszty, warownie i fortece same się odbudowują (3 pkt/s), umocnienia +15% wytrzymałości. Wymaga trofeum: Kamień Olbrzymów', cost: { stone: 1000, gold: 500, sol: 10 }, time: 110, req: 'mury2', needs: { trophy: 'kamien' }, apply: m => { m.wallRegen += 3; m.fortHp *= 1.15; } },
  insygnia: { epoch: 4, short: 'Insygnia', name: 'Insygnia koronne', info: 'całe wojsko: +5% ataku, +10% zdrowia, morale spada o 20% wolniej', cost: { gold: 1200, iron: 300, ksiegi: 10, sol: 15 }, time: 100, req: 'sejm', needs: { pop: 120 }, apply: m => { m.atkMul *= 1.05; m.milHp *= 1.1; m.morale *= 0.8; } },
  prawo_gornicze: { epoch: 4, short: 'Pr. górn.', name: 'Prawo górnicze', info: 'złoża i drzewa wyczerpują się o 25% wolniej', cost: { gold: 600, stone: 300, ksiegi: 6, sol: 5 }, time: 90, req: 'szyb', needs: { techs: ['statut'] }, apply: m => { m.deplete *= 0.75; } },
  mlyn: { epoch: 2, short: 'Młyn', name: 'Młyn wodny', info: 'każda ukończona farma daje stale 3 żywności na minutę', cost: { wood: 300, stone: 150 }, time: 55, req: 'plodozmian', needs: { bld: { farm: 6 } }, apply: m => { m.farmIncome += 0.05; } },
  trojpolowka: { epoch: 3, short: 'Trójpolów.', name: 'Trójpolówka', info: 'farmy o 15% wydajniejsze', cost: { food: 300, wood: 300, ksiegi: 2 }, time: 60, req: 'nawadnianie', needs: { bld: { farm: 8 } }, apply: m => { m.farmYield *= 1.15; } },
  pasterze: { epoch: 1, short: 'Psy past.', name: 'Psy pasterskie', info: 'zagroda mieści 9 zwierząt zamiast 6', cost: { food: 100, wood: 100 }, time: 35, apply: m => { m.penCap += 3; } },
  solenie: { epoch: 2, short: 'Solenie', name: 'Solenie mięsa', info: 'zwierzęta dają o 20% więcej mięsa (pierwsze użycie soli)', cost: { food: 150, wood: 100, sol: 2 }, time: 40, req: 'hodowla', apply: m => { m.animalYield *= 1.2; } },
  choragiew: { epoch: 2, short: 'Chorągwie', name: 'Chorągwie rodowe', info: 'chorążowie działają w promieniu 10 kafelków zamiast 7 i mają o 50% więcej zdrowia', cost: { food: 150, gold: 150 }, time: 45, apply: m => { m.bannerR += 3; mulU(m.uHp, 'chorazy', 1.5); } },
  f_serce: { epoch: 3, short: 'Serce p.', name: 'Serce puszczy', faction: 'natura', info: 'jednostka wyjątkowa: +3 ataku; lasy leczą mocniej (+0,5 zdrowia na sekundę)', cost: { food: 400, wood: 500, sol: 5 }, time: 70, req: 'f_korzenie', apply: m => { m.uniqAtk += 3; m.forestHeal += 1; } },
  zwiad: { epoch: 1, short: 'Zwiad', name: 'Zwiad konny', info: 'jeźdźcy, konni łucznicy i rycerze widzą o 2 kafelki dalej', cost: { food: 120, gold: 60 }, time: 30, apply: m => { addU(m.uSight, 'horseman', 2); addU(m.uSight, 'horsearcher', 2); addU(m.uSight, 'knight', 2); } },
  stadnina: { epoch: 2, name: 'Stadnina', info: 'stajnia szkoli o 25% szybciej', cost: { food: 300, wood: 200 }, time: 50, req: 'hodowla_koni', apply: m => { m.stableDrill *= 1.25; } },
  zbroje_smocze: { epoch: 4, short: 'Smocze', name: 'Zbroje ze smoczej łuski', info: 'piąty stopień zbroi: +1 pancerza i +5% zdrowia całego wojska. Wymaga trofeum: Smocza łuska', cost: { iron: 800, gold: 600, ksiegi: 8, sol: 12 }, time: 110, req: 'zbroja_got', needs: { trophy: 'luska' }, apply: m => { m.armor += 1; m.milHp *= 1.05; } },
  f_kuznia: { epoch: 3, short: 'Gł. kuźnia', name: 'Głęboka kuźnia', faction: 'krasnoludy', info: 'żelazo w koszcie jednostek o 15% mniejsze; jednostka wyjątkowa +1 pancerza', cost: { iron: 300, stone: 300, sol: 4 }, time: 60, needs: { techs: ['metalurgia'] }, apply: m => { m.ironCost *= 0.85; m.uniqArmor += 1; } },
  kupcy: { epoch: 1, short: 'Gildia', name: 'Gildia kupiecka', info: 'kogi przywożą o 20% więcej złota; +3 złota na minutę', cost: { gold: 100, wood: 150 }, time: 40, apply: m => { m.tradeGold *= 1.2; m.income.gold = (m.income.gold ?? 0) + 0.05; } },
  podatki: { epoch: 1, name: 'Podymne', info: 'każdy dom daje 1,2 złota na minutę', cost: { food: 150, gold: 50 }, time: 40, needs: { bld: { house: 6 } }, apply: m => { m.houseTax += 0.02; } },
  mennica: { epoch: 2, name: 'Mennica', group: 'w_skarb', info: 'złoto z kopalni o 20% szybciej i +3 złota na minutę. Albo Kantor', cost: { stone: 300, gold: 200 }, time: 55, apply: m => { m.goldGather *= 1.2; m.income.gold = (m.income.gold ?? 0) + 0.05; } },
  kantor: { epoch: 2, short: 'Kantor', name: 'Kantor i weksle', group: 'w_skarb', info: 'lepsze ceny na targu (o 5 punktów) i kogi o 15% więcej złota. Albo Mennica', cost: { gold: 300, stone: 150 }, time: 55, apply: m => { m.trade += 0.05; m.tradeGold *= 1.15; } },
  poselstwa: { epoch: 2, name: 'Poselstwa', info: 'reputacja u ludów rośnie o 50% szybciej, danina hołdowników o 25% większa', cost: { food: 200, gold: 150 }, time: 50, apply: m => { m.rep *= 1.5; m.tribute *= 1.25; } },
  szlak_solny: { epoch: 2, short: 'Szlak soli', name: 'Szlak solny', info: 'żupy i kogi z faktorii kupców dają o 25% więcej soli', cost: { gold: 250, food: 200 }, time: 45, apply: m => { m.salt *= 1.25; } },
  wiece: { epoch: 3, short: 'Wiece', name: 'Wiece plemienne', faith: 'dawni', info: 'reputacja u ludów rośnie o 25% szybciej; woje o 25% tańsi', cost: { food: 400, gold: 300, sol: 3 }, time: 60, apply: m => { m.rep *= 1.25; mulU(m.uCost, 'woj', 0.75); } },
  swietowit: { epoch: 4, short: 'Świętowit', name: 'Gontyna Świętowita', faith: 'dawni', info: 'moc patrona odnawia się o 25% szybciej; woje +2 ataku', cost: { food: 600, gold: 600, sol: 10 }, time: 90, req: 'druzyna', apply: m => { m.patronCd *= 0.75; m.wojAtk += 2; } },
  katedra: { epoch: 3, name: 'Katedra', faith: 'chrzest', info: 'Biblioteka pisze o 25% szybciej, kapłani i mnisi w Bibliotece piszą za dwóch; świątynie leczą o 25% mocniej', cost: { stone: 600, gold: 400 }, time: 60, needs: { techs: ['pismo'] }, apply: m => { m.books *= 1.25; m.templeHeal *= 1.25; } },
  kanonizacja: { epoch: 4, short: 'Kanonizac.', name: 'Kanonizacja', faith: 'chrzest', info: 'moc patrona odnawia się o 25% szybciej; wojsko +5% zdrowia', cost: { gold: 800, ksiegi: 10 }, time: 90, req: 'relikwie', apply: m => { m.patronCd *= 0.75; m.milHp *= 1.05; } },
  cz_tarcza: { epoch: 2, short: 'Tarcza', name: 'Czar: Tarcza Swaroga', info: 'czarodzieje rzucają Tarczę Swaroga: sojusznicy obok +3 pancerza na 15 s', cost: { gold: 250, stone: 100 }, time: 55, apply: () => {} },
  studnia_many: { epoch: 2, short: 'Mana', name: 'Studnia many', info: 'czarodzieje i bohater odnawiają manę o 30% szybciej', cost: { gold: 250, stone: 150 }, time: 50, apply: m => { m.mana *= 1.3; } },
  ksiegi_zaklec: { epoch: 3, short: 'Zaklęcia', name: 'Księgi zaklęć', info: 'czary czarodziejów zadają i leczą o 25% więcej', cost: { gold: 400, ksiegi: 5 }, time: 60, needs: { techs: ['pismo'] }, apply: m => { m.spell *= 1.25; } },
  runy2: { epoch: 3, short: 'Runy II', name: 'Runy mistrzowskie', info: 'runy w wieży kosztują o połowę mniej', cost: { gold: 400, iron: 200, sol: 3 }, time: 60, req: 'runy', apply: m => { m.runeCost *= 0.5; } },
  cz_grom: { epoch: 4, short: 'Grom', name: 'Czar: Grom', info: 'czarodzieje rzucają Grom Peruna: 110 obrażeń i ogłuszenie', cost: { gold: 700, ksiegi: 10 }, time: 90, req: 'cz_tarcza', needs: { techs: ['astronomia'] }, apply: () => {} },
  pieczec: { epoch: 4, short: 'Pieczęć', name: 'Pieczęć Welesa', info: 'czarodzieje przyzywają kamiennego golema (40 s); mana o 25% szybciej. Wymaga trofeum: Kostur Welesa', cost: { gold: 900, stone: 300, ksiegi: 10, sol: 8 }, time: 100, req: 'studnia_many', needs: { trophy: 'kostur' }, apply: m => { m.mana *= 1.25; } },
  lawety: { epoch: 2, short: 'Lawety', name: 'Lawety okute', info: 'tarany, katapulty i trebusze o 20% szybsze', cost: { wood: 250, iron: 100 }, time: 45, req: 'inzynieria', apply: m => { mulU(m.uSpeed, 'taran', 1.2); mulU(m.uSpeed, 'katapulta', 1.2); mulU(m.uSpeed, 'trebusz', 1.2); } },
  przeciwwaga: { epoch: 3, name: 'Przeciwwaga', info: 'odblokowuje trebusz: z 13 kafelków kruszy mury i budynki', cost: { wood: 600, gold: 300, iron: 200, ksiegi: 5 }, time: 80, req: 'balistyka', needs: { techs: ['mechanika'] }, apply: () => {} },
  ogien_grecki: { epoch: 3, short: 'Ogień gr.', name: 'Ogień grecki', info: 'pociski katapult, trebuszy i okrętów z katapultą zawsze podpalają; machiny +10% ataku', cost: { gold: 500, wood: 300, ksiegi: 4, sol: 4 }, time: 70, needs: { techs: ['destylacja'] }, apply: m => { m.siegeFire = Math.max(m.siegeFire, 1); m.siegeAtk *= 1.1; } },
  f_proch: { epoch: 3, short: 'Proch', name: 'Ognie chińskie', faction: 'azja', info: 'machiny +15% ataku, rozprysk pocisków o 30% większy', cost: { gold: 400, wood: 300, sol: 4 }, time: 60, needs: { techs: ['destylacja'] }, apply: m => { m.siegeAtk *= 1.15; m.siegeSplash *= 1.3; } },
  kompas: { epoch: 2, name: 'Kompas', info: 'statki o 15% szybsze, kogi o 15% więcej złota', cost: { gold: 250, wood: 200 }, time: 50, needs: { techs: ['kartografia'] }, apply: m => { m.shipSpeed *= 1.15; m.tradeGold *= 1.15; } },
  bastei: { epoch: 3, name: 'Bastei', group: 'w_twierdza', info: 'baszty, warownie i fortece strzelają o 1 kafelek dalej. Albo Kasztelanie', cost: { stone: 500, gold: 300, ksiegi: 3 }, time: 70, req: 'strzelnice', needs: { techs: ['geometria'] }, apply: m => { m.fortRange += 1; } },
  kasztelanie: { epoch: 3, short: 'Kasztelan.', name: 'Kasztelanie', group: 'w_twierdza', info: 'baszty, warownie i fortece mieszczą o 4 żołnierzy więcej. Albo Bastei', cost: { stone: 300, gold: 250 }, time: 60, req: 'strzelnice', needs: { bld: { forteca: 1 } }, apply: m => { m.crew += 4; } },
  taktyka: { epoch: 2, name: 'Taktyka', info: 'cios z boku +40% (było +25%), od tyłu +65% (było +50%)', cost: { food: 250, gold: 200 }, time: 50, apply: m => { m.flank += 0.15; } },
  piesni: { epoch: 2, short: 'Pieśni', name: 'Pieśni o czynach', info: 'bohater zdobywa doświadczenie o 50% szybciej', cost: { food: 200, gold: 200 }, time: 45, needs: { techs: ['kronika'] }, apply: m => { m.heroXp *= 1.5; } },
  sztab: { epoch: 3, name: 'Sztab', info: 'morale wojska spada o 25% wolniej', cost: { food: 400, gold: 400 }, time: 60, needs: { bld: { forteca: 1 } }, apply: m => { m.morale *= 0.75; } },
  poczet: { epoch: 3, short: 'Poczet', name: 'Poczet rycerski', info: 'bohater ma o 20% więcej zdrowia', cost: { food: 400, gold: 400 }, time: 60, req: 'piesni', apply: m => { m.heroHp *= 1.2; } },
  weterani: { epoch: 4, short: 'Weterani', name: 'Szkoła weteranów', info: 'nowi żołnierze z koszar, stajni i fortecy od razu mają 1. stopień', cost: { food: 1000, gold: 800, ksiegi: 5, sol: 10 }, time: 100, req: 'bohaterstwo', apply: m => { m.startRank = Math.max(m.startRank, 1); } },
  f_zakon: { epoch: 3, short: 'Zakon', name: 'Zakon rycerski', faction: 'europa', info: 'rycerze: +1 pancerza i +10% zdrowia', cost: { food: 400, gold: 400, sol: 4 }, time: 60, apply: m => { addU(m.uArmor, 'knight', 1); mulU(m.uHp, 'knight', 1.1); } },
  f_saga: { epoch: 3, short: 'Sagi', name: 'Sagi skaldów', faction: 'wikingowie', info: '+3 złota za każdego zabitego żołnierza wroga; berserkerzy +1 ataku', cost: { food: 300, gold: 300, sol: 3 }, time: 60, apply: m => { m.bounty += 3; addU(m.uAtk, 'berserker', 1); } },
  kartografia: { epoch: 2, short: 'Kartograf.', name: 'Kartografia', info: 'ruiny, jaskinie, miejsca mocy i żupy widać na minimapie, także nieodkryte', cost: { gold: 250, wood: 150, ksiegi: 2 }, time: 50, req: 'pismo', apply: m => { m.sitesSeen = Math.max(m.sitesSeen, 1); } },
  destylacja: { epoch: 3, name: 'Destylacja', info: 'pożar własnych budynków rośnie o 30% wolniej', cost: { gold: 400, stone: 200, ksiegi: 5 }, time: 70, req: 'uniwersytet', apply: m => { m.fireRes *= 0.7; } },
  astronomia: { epoch: 3, name: 'Astronomia', info: 'mana o 20% szybciej', cost: { gold: 400, wood: 200, ksiegi: 5 }, time: 70, req: 'uniwersytet', apply: m => { m.mana *= 1.2; } },
  statut: { epoch: 3, short: 'Statut', name: 'Statut koronny', info: '+20 ludności', cost: { gold: 600, food: 400, ksiegi: 8 }, time: 80, req: 'uniwersytet', needs: { techs: ['prawo'] }, apply: m => { m.pop += 20; } },
  anatomia: { epoch: 4, name: 'Anatomia', info: 'ranni leczą się dwa razy szybciej; awansowani +5% zdrowia', cost: { gold: 600, ksiegi: 10 }, time: 90, req: 'destylacja', needs: { techs: ['medycyna'] }, apply: m => { m.heal += 0.5; m.rankHp += 0.05; } },
  filozofia: { epoch: 4, name: 'Filozofia', info: 'jednorazowo +2 punkty ścieżek', cost: { gold: 800, ksiegi: 12 }, time: 90, req: 'astronomia', pts: 2, apply: () => {} },
  drukarnia: { epoch: 4, name: 'Drukarnia', info: 'Biblioteka pisze księgi o 50% szybciej', cost: { gold: 900, iron: 200, ksiegi: 15 }, time: 100, req: 'uniwersytet', apply: m => { m.books *= 1.5; } },
  kartografia2: { epoch: 4, short: 'Wlk. mapy', name: 'Wielka kartografia', info: 'cała mapa odkryta (teren i miejsca, bez bieżącego widoku); wszystkie jednostki o 5% szybsze. Wymaga trofeum: Mapy stepowe', cost: { gold: 800, wood: 400, ksiegi: 10, sol: 8 }, time: 100, req: 'kartografia', needs: { trophy: 'mapy' }, apply: m => { m.sitesSeen = Math.max(m.sitesSeen, 2); m.speed *= 1.05; } },
};
export const TECH_LIST = Object.keys(TECHS) as TechId[];

// ---------- artefakty ----------

export type ArtifactId = 'wicher' | 'zaranie' | 'przodkowie' | 'obfitosc' | 'medrcy' | 'serce';
export interface ArtifactDef { name: string; info: string; color: string; apply(m: Mods): void; /** Legendarny: tylko z bossa, nie leży w legowiskach. */ legend?: boolean; }
export const ARTIFACTS: Record<ArtifactId, ArtifactDef> = {
  wicher: { name: 'Korona Wichrów', info: 'wszystkie jednostki o 15% szybsze', color: '#8fe3ff', apply: m => { m.speed *= 1.15; } },
  zaranie: { name: 'Miecz Zarania', info: '+2 do ataku wszystkich jednostek', color: '#ffb347', apply: m => { m.meleeAtk += 2; m.rangedAtk += 2; } },
  przodkowie: { name: 'Tarcza Przodków', info: '+1 pancerza dla wszystkich', color: '#b9c4ff', apply: m => { m.armor += 1; } },
  obfitosc: { name: 'Róg Obfitości', info: '+30 żywności i +15 złota na minutę', color: '#9dff7a', apply: m => { m.income.food = (m.income.food ?? 0) + 0.5; m.income.gold = (m.income.gold ?? 0) + 0.25; } },
  medrcy: { name: 'Kamień Mędrców', info: 'badania i szkolenie o 25% szybsze', color: '#e08bff', apply: m => { m.work *= 1.25; } },
  serce: { name: 'Serce Eenhedvera', info: '+3 do ataku i +1 pancerza dla wszystkich, +1 złota na sekundę', color: '#ff4a2a', legend: true, apply: m => { m.meleeAtk += 3; m.rangedAtk += 3; m.armor += 1; m.income.gold = (m.income.gold ?? 0) + 1; } },
};
/** Wszystkie artefakty (kolejność w zapisach i migawkach sieciowych). */
export const ARTIFACT_KEYS = Object.keys(ARTIFACTS) as ArtifactId[];
/** Artefakty z legowisk i jaskiń (bez legendarnych). */
export const ARTIFACT_LIST = (Object.keys(ARTIFACTS) as ArtifactId[]).filter(a => !ARTIFACTS[a].legend);

/** Stopnie weteranów: zabici wrogowie potrzebni do awansu i premie (atak i zdrowie ×, pancerz +). */
export const RANKS = [
  { name: 'Rekrut', kills: 0, mul: 1, armor: 0 },
  { name: 'Weteran', kills: 2, mul: 1.12, armor: 0 },
  { name: 'Elita', kills: 5, mul: 1.25, armor: 1 },
  { name: 'Bohater', kills: 10, mul: 1.4, armor: 2 },
];

// ---------- bohaterowie: poziomy, czary, przedmioty ----------

/** Doświadczenie potrzebne na kolejne poziomy bohatera (poziom 1 … 10). */
export const HERO_XP = [0, 3, 7, 12, 18, 25, 33, 42, 52, 63];
export const HERO_MAX_LEVEL = HERO_XP.length;
/** Premia za poziom: zdrowie i atak rosną o 8% na poziom. */
export const heroMul = (lvl: number) => 1 + 0.08 * Math.max(0, lvl - 1);
export const HERO_SLOTS = 4;

export type SpellId = 'okrzyk' | 'wir' | 'szarza' | 'kula' | 'leczenie' | 'burza' | 'salwa' | 'celny' | 'wilki'
  | 'tarcza' | 'grom' | 'kamien' | 'golem' | 'sidla' | 'deszcz';
/** Czar: koszt many, odnowienie (s), cel (sam rzucający, miejsce albo wroga), zasięg i promień działania. */
export interface SpellDef { name: string; info: string; mana: number; cd: number; target: 'self' | 'point' | 'unit'; range: number; radius: number; }
export const SPELLS: Record<SpellId, SpellDef> = {
  okrzyk: { name: 'Okrzyk bojowy', info: 'sojusznicy w pobliżu zadają o 30% większe obrażenia przez 12 s', mana: 40, cd: 30, target: 'self', range: 0, radius: 6 },
  wir: { name: 'Wir ostrzy', info: 'potężne cięcie dookoła: wrogowie obok tracą podwójny atak bohatera', mana: 50, cd: 18, target: 'self', range: 0, radius: 2.5 },
  szarza: { name: 'Szarża', info: 'bohater pędzi na wroga, pierwszy cios podwójny', mana: 30, cd: 15, target: 'unit', range: 9, radius: 0 },
  kula: { name: 'Kula ognia', info: 'wybuch raniący wszystkich wrogów w promieniu 2 kafelków (70 obrażeń)', mana: 45, cd: 10, target: 'point', range: 8, radius: 2.2 },
  leczenie: { name: 'Leczenie', info: 'przywraca 90 zdrowia sojusznikom w promieniu 4 kafelków', mana: 50, cd: 20, target: 'point', range: 7, radius: 4 },
  burza: { name: 'Burza lodowa', info: '45 obrażeń i spowolnienie wrogów na 6 s', mana: 80, cd: 40, target: 'point', range: 8, radius: 3 },
  salwa: { name: 'Salwa', info: 'grad strzał: do 8 trafień po 28 obrażeń w promieniu 3 kafelków', mana: 40, cd: 12, target: 'point', range: 9, radius: 3.2 },
  celny: { name: 'Celny strzał', info: 'jeden strzał za 110 obrażeń (+10 na poziom)', mana: 35, cd: 14, target: 'unit', range: 11, radius: 0 },
  wilki: { name: 'Zew watahy', info: 'przywołuje dwa wilki na 45 s', mana: 70, cd: 60, target: 'self', range: 0, radius: 0 },
  tarcza: { name: 'Tarcza Swaroga', info: 'sojusznicy w pobliżu dostają +3 pancerza na 15 s', mana: 50, cd: 35, target: 'self', range: 0, radius: 5 },
  grom: { name: 'Grom Peruna', info: 'piorun: 110 obrażeń i ogłuszenie na 3 s w małym promieniu', mana: 60, cd: 22, target: 'point', range: 8, radius: 1.6 },
  kamien: { name: 'Petryfikacja', info: 'wróg zamienia się w kamień na 8 s: nie rusza się i nie walczy', mana: 60, cd: 30, target: 'unit', range: 7, radius: 0 },
  golem: { name: 'Przyzwanie golema', info: 'z ziemi wstaje kamienny golem i walczy przez 40 s', mana: 90, cd: 75, target: 'self', range: 0, radius: 0 },
  sidla: { name: 'Sidła', info: 'wrogowie w promieniu 2,5 kafelka unieruchomieni na 4 s', mana: 45, cd: 25, target: 'point', range: 8, radius: 2.5 },
  deszcz: { name: 'Deszcz strzał', info: 'do 16 trafień po 24 obrażenia w promieniu 4 kafelków', mana: 70, cd: 30, target: 'point', range: 10, radius: 4 },
};
/** Czwarty czar bohatera: na 5. poziomie wybiera jeden z dwóch. */
export const HERO_CHOICE_LEVEL = 5;
export const HERO_CHOICE: Partial<Record<UnitType, [SpellId, SpellId]>> = { hwarrior: ['tarcza', 'grom'], hmage: ['kamien', 'golem'], hhunter: ['sidla', 'deszcz'] };
/** Czary czarodziejów z wieży magów: badanie → czar. */
export const TOWER_SPELLS: [TechId, SpellId][] = [['cz_ogien', 'kula'], ['cz_lod', 'burza'], ['cz_leczenie', 'leczenie'], ['cz_kamien', 'kamien'], ['cz_tarcza', 'tarcza'], ['cz_grom', 'grom'], ['pieczec', 'golem']];

/** Runy na broni żołnierzy (zaklinane w wieży magów, koszt za jednego żołnierza). */
export type RuneId = 'ogien' | 'lod' | 'krew';
export const RUNES: Record<RuneId, { name: string; info: string; color: string; cost: Cost }> = {
  ogien: { name: 'Runa ognia', info: '+2 do ataku, budynki płoną: o połowę większe obrażenia', color: '#ff7a3a', cost: { gold: 25, iron: 10 } },
  lod: { name: 'Runa lodu', info: 'trafiony wróg zwalnia na 1,5 s', color: '#8fd8ff', cost: { gold: 25, stone: 10 } },
  krew: { name: 'Runa krwi', info: 'żołnierz leczy się o 20% zadanych obrażeń', color: '#e0405a', cost: { gold: 40 } },
};
export const RUNE_LIST = Object.keys(RUNES) as RuneId[];
/** Ilu żołnierzy wokół wieży zaklina jedno polecenie (i w jakim promieniu). */
export const RUNE_RADIUS = 6;
export const SPELL_LIST = Object.keys(SPELLS) as SpellId[];

export type ItemId = 'miecz' | 'zbroja' | 'amulet' | 'buty' | 'pierscien' | 'mikstura' | 'eliksir' | 'zwoj';
export interface ItemDef { name: string; info: string; color: string; cost?: Cost; atk?: number; armor?: number; mana?: number; regen?: number; speed?: number; hp?: number; /** Jednorazowy: zużywa się po użyciu. */ use?: boolean; }
/** Przedmioty bohatera: z targu albo z bestii (Pierścień Życia tylko z bestii). */
export const ITEMS: Record<ItemId, ItemDef> = {
  miecz: { name: 'Miecz runiczny', info: '+6 do ataku', color: '#ff8a4c', cost: { gold: 200, iron: 100 }, atk: 6 },
  zbroja: { name: 'Zbroja z mithrilu', info: '+3 pancerza', color: '#c9d6e8', cost: { gold: 200, iron: 150 }, armor: 3 },
  amulet: { name: 'Amulet many', info: '+60 many, mana odnawia się o 60% szybciej', color: '#7aa8ff', cost: { gold: 250 }, mana: 60, regen: 0.6 },
  buty: { name: 'Buty siedmiomilowe', info: 'bohater o 25% szybszy', color: '#d8b26a', cost: { gold: 150, wood: 50 }, speed: 0.25 },
  pierscien: { name: 'Pierścień Życia', info: '+200 zdrowia, rany goją się same', color: '#6dff9a', hp: 200 },
  mikstura: { name: 'Mikstura zdrowia', info: 'jednorazowa: przywraca 350 zdrowia', color: '#ff5a6a', cost: { gold: 60, food: 40 }, use: true },
  eliksir: { name: 'Eliksir many', info: 'jednorazowy: przywraca 100 many', color: '#5a8aff', cost: { gold: 80 }, use: true },
  zwoj: { name: 'Zwój gromu', info: 'jednorazowy: pioruny wokół bohatera, 90 obrażeń i ogłuszenie na 2 s w promieniu 3,5', color: '#ffe36a', cost: { gold: 120 }, use: true },
};
export const ITEM_LIST = Object.keys(ITEMS) as ItemId[];
export const MARKET_ITEMS: ItemId[] = ['miecz', 'zbroja', 'amulet', 'buty'];
/** Wieża magów sprzedaje mikstury i zwoje. */
export const TOWER_ITEMS: ItemId[] = ['mikstura', 'eliksir', 'zwoj'];

/** Targ: cena 100 jednostek surowca w złocie. Kupno drożej, sprzedaż taniej; każda transakcja przesuwa cenę. */
export type TradeRes = 'food' | 'wood' | 'stone' | 'iron';
export const TRADE_RES: TradeRes[] = ['food', 'wood', 'stone', 'iron'];
export const BASE_PRICE: Record<TradeRes, number> = { food: 80, wood: 80, stone: 100, iron: 120 };
export const TRADE_LOT = 100;
export const buyPrice = (p: number) => Math.ceil(p * 1.15);
export const sellPrice = (p: number) => Math.floor(p * 0.85);
/** Najwyższa premia handlowa (ścieżka Handlu, karawany, hojny władca); wyżej handel dawał zarobek z niczego. */
export const TRADE_CAP = 0.1;
/**
 * Ceny dla gracza: kupno i sprzedaż 100 sztuk przy cenie p (jarmark, premia handlowa).
 * Sprzedaż jest zawsze o co najmniej 1 złota tańsza od odkupienia (przed i po ruchu ceny), więc kupno i sprzedaż w kółko nie daje zysku.
 */
export function tradeQuote(p: number, fair: boolean, tr: number): { buy: number; sell: number } {
  const t = Math.min(TRADE_CAP, tr), fb = (fair ? 0.85 : 1) * (1 - t), fs = (fair ? 1.15 : 1) * (1 + t);
  const buy = (q: number) => Math.ceil(buyPrice(q) * fb);
  // sprzedaż obniża cenę dokładnie odwrotnie niż kupno (÷1,06), więc dowolna seria sprzedaży i odkupów nie daje zysku
  return { buy: buy(p), sell: Math.max(1, Math.min(Math.floor(sellPrice(p) * fs), buy(p / 1.06) - 1)) };
}
/** Koszt jednostki dla drużyny (feudalizm: tańsi chłopi, hodowla koni: tańsza jazda). */
export function unitCost(type: UnitType, m?: Mods): Cost {
  const d = UNITS[type];
  if (!m) return d.cost;
  // ?. i ??: klient sieciowy może dostać stary podgląd premii (dev.mo) bez map 0.62
  const k = (type === 'peasant' ? m.peasantCost : d.mounted ? m.cavCost : 1) * (m.uCost?.[type] ?? 1), ki = m.ironCost ?? 1;
  if (k === 1 && ki === 1) return d.cost;
  const out: Cost = {};
  for (const [r, v] of Object.entries(d.cost) as [Res, number][]) out[r] = Math.round(v * k * (r === 'iron' ? ki : 1));
  return out;
}
/** Zdrowie jednostki z premii drużyny (bez stopnia i bohatera). */
export function modHp(type: UnitType, faction: FactionId | undefined, m: Mods): number {
  const d = UNITS[type];
  let hp = d.hp;
  if (type === 'swordsman') hp *= m.swordHp;
  if (d.mounted) hp *= m.cavHp;
  if (type === 'woj') hp *= m.wojHp;
  if (faction && type === FACTION_UNIQUE[faction]) hp *= m.uniqHp;
  if (d.ship) hp *= m.shipHp;
  if (type === 'taran') hp *= m.ramHp;
  hp *= m.uHp?.[type] ?? 1;
  if (soldierLike(type) && (!d.ship || d.atk > 0)) hp *= m.milHp;
  return hp;
}
/** Salwa (doktryna strzelecka): czas działania i odnowienie. */
export const VOLLEY_TIME = 6, VOLLEY_CD = 45;
/** Kogo obejmuje salwa: strzelcy (łucznicy, kusznicy, konni łucznicy), bez machin, okrętów, czarowników i bohaterów. */
export const volleyable = (type: UnitType) => { const d = UNITS[type]; return !!d.ranged && soldierLike(type) && !d.ship && !d.splash && !d.caster; };
/** Atak jednostki z premii drużyny (bez stopnia, bohatera i chwilowych efektów): jedno źródło dla symulacji i podglądu w sieci. */
export function modAtk(type: UnitType, faction: FactionId | undefined, m: Mods): number {
  const d = UNITS[type];
  let a = d.atk + (d.ranged ? m.rangedAtk : m.meleeAtk);
  a += m.uAtk?.[type] ?? 0;
  if (type === 'swordsman') a += m.swordAtk;
  if (type === 'woj') a += m.wojAtk;
  if (d.mounted) a += m.cavAtk;
  if (faction && type === FACTION_UNIQUE[faction]) a += m.uniqAtk;
  if (!d.gatherer) a = a * m.atkMul + m.atkAdd + (!d.ranged ? m.meleeAdd : 0);
  return a;
}
/** Żołnierz w rozumieniu premii „dla wojska” (bez chłopów, cywilów, zwierząt, machin, bohaterów i króla). */
export const soldierLike = (type: UnitType) => { const d = UNITS[type]; return !d.gatherer && !d.civil && !d.animal && !d.hero && type !== 'king' && !d.beast && type !== 'taran' && type !== 'katapulta' && type !== 'trebusz'; };
/** Pancerz jednostki z premii drużyny (bez stopnia, przedmiotów i chwilowych efektów). */
export function modArmor(type: UnitType, faction: FactionId | undefined, m: Mods): number {
  const d = UNITS[type];
  const ua = m.uArmor?.[type] ?? 0;
  if (d.gatherer || d.animal) return d.armor + ua;
  return d.armor + m.armor + (faction && type === FACTION_UNIQUE[faction] ? m.uniqArmor : 0)
    + (d.mounted ? m.cavArmor : !d.ranged && !d.ship && soldierLike(type) ? m.infArmor : 0) + ua;
}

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
/** Koszt naprawy 10% życia budynku: 4% ceny budowy (bez żywności), co najmniej 1 sztuka każdego surowca. */
export function repairCostOf(kind: BuildingKind): Cost {
  const c: Cost = {};
  for (const [r, v] of Object.entries(BUILDINGS[kind].cost) as [Res, number][]) if (r !== 'food' && v > 0) c[r] = Math.max(1, Math.ceil(v * 0.04));
  return c;
}
/** Kto może przejmować budynki: wojsko (nie chłopi, cywile, zwierzęta ani bestie). */
export function canCapture(t: UnitType): boolean { const d = UNITS[t]; return !d.gatherer && !d.civil && !d.animal && !d.beast; }

export function canTrain(type: UnitType, faction: FactionId | undefined): boolean {
  const d = UNITS[type], f = d.faction;
  return !d.horde && !d.beast && !d.nation && type !== 'king' && (!f || f === faction);
}

export const isMounted = (t: UnitType) => !!UNITS[t].mounted;
export const isAnimal = (t: UnitType) => !!UNITS[t].animal;

/** Surowiec w obiekcie mapy i jego początkowa ilość. */
export const OBJECT_RES: Record<number, { res: Res; amount: number }> = {
  [O.OAK]: { res: 'wood', amount: 100 },
  [O.PINE]: { res: 'wood', amount: 100 },
  [O.SPRUCE]: { res: 'wood', amount: 120 },
  [O.DEAD]: { res: 'wood', amount: 60 },
  [O.FISH]: { res: 'food', amount: 400 },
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

export function costText(c: TechCost, genitive = true): string {
  return (Object.keys(c) as (Res | Rare)[]).filter(r => c[r]).map(r => `${c[r]} ${isRare(r) ? (genitive ? RARE_GENITIVE[r] : RARE_NAMES[r]) : genitive ? RES_GENITIVE[r] : RES_NAMES[r]}`).join(', ');
}
export const isRare = (r: string): r is Rare => r === 'ksiegi' || r === 'sol';
/** „1 księga”, „3 księgi”, „5 ksiąg”. */
export function booksText(n: number): string {
  const d = n % 10, dd = n % 100;
  return `${n} ${n === 1 ? 'księga' : d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? 'księgi' : 'ksiąg'}`;
}

/** Palność budynków (0–1): drewno płonie łatwo, kamień rzadko; mury i bramy nie płoną. */
export const FLAMMABLE: Partial<Record<BuildingKind, number>> = {
  house: 1, storehouse: 1, farm: 0.8, barracks: 0.8, stable: 0.9, forge: 0.5, pen: 1, market: 0.9, przystan: 1, warsztat: 0.9,
  chata: 1, namiot: 1, namiot_szejka: 1, gontyna: 0.8, dwor: 0.7, klasztor: 0.4, studnia: 0, townhall: 0.25, swiatynia: 0.35,
  wieza: 0.3, biblioteka: 0.3, baszta: 0.2, warownia: 0.15, forteca: 0.1, nekropolia: 0.1, krypta: 0.1, wall: 0, gate: 0.2,
};
export const flammable = (k: BuildingKind) => FLAMMABLE[k] ?? 0.6;
