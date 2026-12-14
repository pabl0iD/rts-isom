// Patroni: po wyborze wiary świątynia pozwala raz na grę wybrać patrona; daje on jedną moc, odnawianą co 12 minut.
// Dawni bogowie (Perun, Weles, Mokosza, Swaróg) i święci Chrztu (Wojciech, Florian, Jerzy, Kinga): po cztery na wiarę,
// każdy do innej sytuacji (bitwa, obrona, gospodarka), żeby wybór był decyzją, a nie oczywistością.
import type { FaithId } from './dynasty';
import type { Res } from './rules';

export type PatronId = 'perun' | 'weles' | 'mokosza' | 'swarog' | 'wojciech' | 'florian' | 'jerzy' | 'kinga';
export const PATRON_LIST: PatronId[] = ['perun', 'weles', 'mokosza', 'swarog', 'wojciech', 'florian', 'jerzy', 'kinga'];

export interface PatronDef {
  name: string; faith: FaithId;
  /** Nazwa mocy i jej opis (do przycisku). */
  power: string; info: string;
  /** Moc wskazuje miejsce na mapie (piorun, strach, uzdrowienie). */
  target: boolean;
  /** Promień mocy wskazującej miejsce. */
  radius?: number;
  /** Czas działania błogosławieństwa (s; 0: jednorazowo). */
  dur: number;
}

export const PATRONS: Record<PatronId, PatronDef> = {
  perun: { name: 'Perun', faith: 'dawni', power: 'Grom Peruna', target: true, radius: 2, dur: 0, info: 'nad wskazanym miejscem zbiera się chmura, a po półtorej sekundy bije piorun: 50 obrażeń najwyżej dziesięciu wrogom (budynkom 40) i krótkie ogłuszenie' },
  weles: { name: 'Weles', faith: 'dawni', power: 'Strach Welesa', target: true, radius: 6, dur: 0, info: 'wrogowie we wskazanym miejscu tracą ducha (morale spada do 20; przy chorągwi tylko o 45): biją słabiej i łatwo pierzchają' },
  mokosza: { name: 'Mokosza', faith: 'dawni', power: 'Urodzaj Mokoszy', target: false, dur: 180, info: 'od razu 350 żywności, a przez 3 minuty żywność zbiera się o 30% szybciej' },
  swarog: { name: 'Swaróg', faith: 'dawni', power: 'Kuźnia Swaroga', target: false, dur: 45, info: 'przez 45 sekund całe wojsko ma +2 pancerza' },
  wojciech: { name: 'św. Wojciech', faith: 'chrzest', power: 'Cud uzdrowienia', target: true, radius: 9, dur: 0, info: 'wojsko i chłopi, twoi i sojuszników, w szerokim kręgu odzyskują 70% zdrowia i pełnię ducha' },
  florian: { name: 'św. Florian', faith: 'chrzest', power: 'Opieka Floriana', target: false, dur: 180, info: 'gasi wszystkie pożary, naprawia budynki o 40% i przez 3 minuty nic twojego się nie zapali' },
  jerzy: { name: 'św. Jerzy', faith: 'chrzest', power: 'Znak Jerzego', target: false, dur: 120, info: 'przez 2 minuty wojsko bije o 30% mocniej, a bestie, potwory i nieumarłych o 45%' },
  kinga: { name: 'św. Kinga', faith: 'chrzest', power: 'Dar Kingi', target: false, dur: 180, info: 'od razu 120 złota, 120 kamienia i 80 żelaza, a przez 3 minuty kopie się o 30% szybciej' },
};
/** Odnowienie mocy patrona (s). */
export const PATRON_CD = 720;
/** Grom Peruna (0.42: wcześniej 90 obrażeń bez limitu zabijało od razu dwie trzecie armii). */
export const PERUN_DELAY = 1.5, PERUN_DMG = 50, PERUN_MAX = 10;
/** Pusty grom: odnowienie tylko minuty. */
export const PERUN_MISS_CD = 60;
/** Dar od razu (Mokosza, Kinga). */
export const PATRON_GIFT: Partial<Record<PatronId, Partial<Record<Res, number>>>> = { mokosza: { food: 350 }, kinga: { gold: 120, stone: 120, iron: 80 } };
export const patronsOf = (f: FaithId): PatronId[] => PATRON_LIST.filter(p => PATRONS[p].faith === f);
