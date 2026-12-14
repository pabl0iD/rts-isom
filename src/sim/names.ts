// 0.61: imiona bohaterów i weteranów. Liczone z ziarna mapy i numeru jednostki, więc klient w grze sieciowej
// zna je bez przesyłania (i nic nie zużywa z generatora losowego symulacji).
import type { FactionId, UnitType } from './rules';

const POOL: Record<FactionId, string[]> = {
  europa: ['Wit', 'Bolko', 'Racibor', 'Dobrosław', 'Mszczuj', 'Sobiesław', 'Jaksa', 'Pełka', 'Zbylut', 'Wszebor', 'Bogusz', 'Domarat', 'Sieciech', 'Żyrosław', 'Gniewko', 'Krzesz', 'Wojsław', 'Radwan', 'Mirosz', 'Sulek'],
  azja: ['Kenji', 'Hayato', 'Daisuke', 'Ryota', 'Takumi', 'Haruto', 'Sora', 'Akio', 'Masaru', 'Renji', 'Tetsuo', 'Yuki', 'Shiro', 'Kaito', 'Isamu', 'Jiro'],
  arabia: ['Tarik', 'Zahir', 'Karim', 'Rashid', 'Yusuf', 'Hamid', 'Faris', 'Nasir', 'Samir', 'Jamal', 'Malik', 'Idris', 'Sulejman', 'Harun', 'Bilal', 'Anwar'],
  natura: ['Leśmir', 'Jaworek', 'Głóg', 'Olsza', 'Wrzos', 'Dąbek', 'Kalina', 'Mech', 'Rosomak', 'Jasion', 'Szumek', 'Brzezik', 'Paproć', 'Jarzębina', 'Liściec', 'Grab'],
  krasnoludy: ['Thorgrim', 'Balin', 'Durak', 'Grombur', 'Hargin', 'Kili', 'Morgrim', 'Nori', 'Brokk', 'Dwalin', 'Gotrek', 'Ungrim', 'Thrain', 'Borin', 'Skarr', 'Fundin'],
  wikingowie: ['Ragnar', 'Bjørn', 'Leif', 'Ulf', 'Harald', 'Sigurd', 'Ivar', 'Torvald', 'Eryk', 'Halfdan', 'Knut', 'Sven', 'Gunnar', 'Ketil', 'Orm', 'Asbjørn'],
};

/** Przydomki weteranów (Elita): od broni, wyglądu i charakteru. */
const EPITHET_ANY = ['Siwobrody', 'Niezłomny', 'Żelazna Ręka', 'Bez Strachu', 'Milczący', 'Krzywonos', 'Długi', 'Wilczy Kieł', 'Twardy', 'Rudy', 'Jednooki', 'Śmiały', 'Czujny', 'Kamienny', 'Wesoły', 'Pierwszy w Szyku'];
const EPITHET_BY: Partial<Record<UnitType, string[]>> = {
  archer: ['Sokole Oko', 'Celny', 'Cięciwa'], crossbowman: ['Bełt', 'Pewna Ręka'], spearman: ['Grot', 'Dziryt'], swordsman: ['Ostrze', 'Trzy Rany'],
  axeman: ['Trzy Topory', 'Rąbacz'], horseman: ['Wicher', 'Na Siwku'], knight: ['Kopia', 'Herbowy'], horsearcher: ['Strzała z Siodła', 'Stepowy'],
  berserker: ['Szalony', 'Niedźwiedź'], ninja: ['Cień', 'Bezszelestny'], treant: ['Stary Korzeń', 'Mszysty'],
};

function hash(a: number, b: number): number {
  let h = (a ^ Math.imul(b + 0x9e3779b9, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0; h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** Imię jednostki (bohatera albo weterana) z ziarna mapy i numeru jednostki. */
export function personName(seed: number, id: number, faction: FactionId): string {
  const pool = POOL[faction] ?? POOL.europa;
  return pool[hash(seed, id) % pool.length];
}

/** Imię z przydomkiem dla weterana (stopień Elita i wyżej), np. „Wit Siwobrody”. */
export function veteranName(seed: number, id: number, faction: FactionId, type: UnitType): string {
  const own = EPITHET_BY[type] ?? [], all = own.concat(EPITHET_ANY), h = hash(seed + 7, id);
  return `${personName(seed, id, faction)} ${all[(h >>> 3) % all.length]}`;
}
