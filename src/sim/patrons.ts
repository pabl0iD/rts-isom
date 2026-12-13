// Patroni: po wyborze wiary świątynia pozwala raz na grę wybrać patrona; daje on jedną moc, odnawianą co 12 minut.
// Dawni bogowie (Perun, Weles, Mokosza, Swaróg) i święci Chrztu (Wojciech, Florian, Jerzy, Kinga): po cztery na wiarę,
// każdy do innej sytuacji (bitwa, obrona, gospodarka), żeby wybór był decyzją, a nie oczywistością.
import type { FaithId } from './dynasty';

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
  perun: { name: 'Perun', faith: 'dawni', power: 'Grom Peruna', target: true, radius: 2.5, dur: 0, info: 'piorun we wskazane miejsce: 90 obrażeń wrogom (budynkom 60) i krótkie ogłuszenie' },
  weles: { name: 'Weles', faith: 'dawni', power: 'Strach Welesa', target: true, radius: 6, dur: 0, info: 'wrogowie we wskazanym miejscu tracą ducha (morale −45): słabsi biją gorzej i uciekają' },
  mokosza: { name: 'Mokosza', faith: 'dawni', power: 'Urodzaj Mokoszy', target: false, dur: 180, info: 'przez 3 minuty żywność zbiera się o 30% szybciej' },
  swarog: { name: 'Swaróg', faith: 'dawni', power: 'Kuźnia Swaroga', target: false, dur: 60, info: 'przez minutę całe wojsko ma +2 pancerza' },
  wojciech: { name: 'św. Wojciech', faith: 'chrzest', power: 'Cud uzdrowienia', target: true, radius: 7, dur: 0, info: 'twoje wojsko we wskazanym miejscu odzyskuje połowę zdrowia' },
  florian: { name: 'św. Florian', faith: 'chrzest', power: 'Opieka Floriana', target: false, dur: 180, info: 'gasi wszystkie pożary, naprawia budynki o 20% i przez 3 minuty nic twojego się nie zapali' },
  jerzy: { name: 'św. Jerzy', faith: 'chrzest', power: 'Znak Jerzego', target: false, dur: 180, info: 'przez 3 minuty wojsko bije bestie, potwory i nieumarłych o 40% mocniej' },
  kinga: { name: 'św. Kinga', faith: 'chrzest', power: 'Dar Kingi', target: false, dur: 180, info: 'przez 3 minuty kamień, złoto i żelazo wydobywa się o 30% szybciej' },
};
/** Odnowienie mocy patrona (s). */
export const PATRON_CD = 720;
export const patronsOf = (f: FaithId): PatronId[] => PATRON_LIST.filter(p => PATRONS[p].faith === f);
