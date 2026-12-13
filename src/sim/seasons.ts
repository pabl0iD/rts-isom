// Pory roku: wiosna, lato, jesień i zima, każda trwa dobę gry. Zimą płycizny i brody (rzeki, brzegi jezior) zamarzają:
// piechota i jazda przechodzą po lodzie, statki stoją. Śnieg leży na ziemi i spowalnia marsz poza traktami.
// Liczone z czasu gry, więc serwer, klienci i powtórki znają porę roku bez przesyłania.
import { DAY_LENGTH } from './rules';

export const SEASON_LEN = DAY_LENGTH;
export type SeasonKind = 'wiosna' | 'lato' | 'jesien' | 'zima';
export const SEASONS: SeasonKind[] = ['wiosna', 'lato', 'jesien', 'zima'];
export const SEASON_NAMES: Record<SeasonKind, string> = { wiosna: 'Wiosna', lato: 'Lato', jesien: 'Jesień', zima: 'Zima' };
export const SEASON_INFO: Record<SeasonKind, string> = {
  wiosna: 'Roztopy minęły, rzeki płyną',
  lato: 'Długie dni, otwarte wody',
  jesien: 'Pod koniec jesieni nadciąga zima',
  zima: 'Rzeki i płycizny zamarzają: wojsko przejdzie po lodzie, statki stoją. Śnieg spowalnia marsz poza traktami',
};
/** Lód skuwa wody pół minuty po początku zimy i puszcza pół minuty przed jej końcem. */
export const FREEZE_LAG = 30;

export interface Season {
  kind: SeasonKind;
  /** Rok gry (od 1). */
  year: number;
  /** Sekundy do końca pory roku. */
  left: number;
  /** Pokrywa śnieżna 0…1 (narasta przez minutę zimy, topnieje w ostatniej minucie). */
  snow: number;
  /** Czy wody są skute lodem. */
  frozen: boolean;
}

export function seasonAt(time: number): Season {
  const t = Math.max(0, time), n = Math.floor(t / SEASON_LEN), into = t - n * SEASON_LEN, kind = SEASONS[n % 4];
  const winter = kind === 'zima';
  const snow = winter ? Math.max(0, Math.min(1, into / 60, (SEASON_LEN - into) / 60)) : 0;
  return { kind, year: Math.floor(n / 4) + 1, left: SEASON_LEN - into, snow, frozen: winter && into >= FREEZE_LAG && into < SEASON_LEN - FREEZE_LAG };
}
