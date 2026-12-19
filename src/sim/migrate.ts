// 0.66: zapisy i powtórki ze starszych wersji gry — łańcuch migracji zamiast odrzucania.
//
// Zapis (SaveData) ma dwa numery:
//  • `v`   — rodzaj zapisu, którego pilnują też starsze wersje gry: 1 (przed 0.6), 2 (zwykły), 3 (Korona w sesjach, 0.64).
//            Bez zmian: gra 0.65 i serwer meczowy w starszej wersji dalej czytają zapisy z 0.66.
//  • `rev` — rewizja układu danych (od 0.66). Starsze zapisy jej nie mają: rewizję zgadujemy (v1 → 1, inaczej 2), a kroki
//            łańcucha są bezpieczne przy ponownym przejściu (tylko uzupełniają to, czego brakuje), więc zgadywanie w dół nie szkodzi.
// Każda zmiana układu zapisu = nowy krok na końcu STEPS i SAVE_REV o jeden wyżej. Kroki działają na samych danych (JSON),
// przed zbudowaniem gry; prawdziwe stare zapisy z 0.5.0, 0.55, 0.60, 0.63.1, 0.64.0 i 0.65.0 sprawdza `npm run test:zapisy`.
//
// Powtórki to rozkazy graczy odtwarzane przez symulację: gdy zasady liczenia ruchów się zmieniły (inny REPLAY_VERSION),
// odtworzenie dałoby inną bitwę, więc takiej powtórki nie migrujemy, tylko mówimy jasno, z której wersji pochodzi.
import { GAME_VERSION } from '../version';
import { REPLAY_VERSION, type ReplayData, type SaveData } from './game';

/** Rewizja układu zapisu w tej wersji gry. */
export const SAVE_REV = 5;

/** Rodzaje zapisu (`v`), które ta wersja zna. */
const KNOWN_V = [1, 2, 3];

/** Błąd wczytania z komunikatem dla gracza (po polsku, z wersją); `kind` mówi, co z nim zrobić. */
export class SaveError extends Error {
  constructor(message: string, readonly kind: 'nowszy' | 'powtorka' | 'zly', readonly ver?: string) {
    super(message);
    this.name = 'SaveError';
  }
}

interface Step { /** rewizja po kroku */ to: number; since: string; what: string; run(d: SaveData): void; }
/** Kroki łańcucha: z rewizji `to - 1` do `to`. Każdy krok jest idempotentny (uzupełnia tylko brakujące pola). */
export const STEPS: Step[] = [
  {
    to: 2, since: '0.6', what: 'bohaterowie i czary: nowe pola jednostek',
    run: d => {
      for (const u of d.units) {
        const fresh = { lvl: 0, mana: 0, items: [], scd: [0, 0, 0], bAtk: 0, bSlow: 0, bHaste: 0, life: 0, charge: false };
        Object.assign(u, { ...fresh, ...u });
      }
    },
  },
  {
    to: 3, since: '0.62', what: 'księgi i Biblioteka; kto miał Stal damasceńską (dawne Ostrza II), dostaje Stal kutą (nowe Ostrza II)',
    run: d => {
      for (const p of d.players) {
        p.rare = { ksiegi: 0, sol: 0, ...p.rare };
        if (p.techs.includes('ostrza2') && !p.techs.includes('kuta_stal')) p.techs.push('kuta_stal');
      }
    },
  },
  {
    to: 4, since: '0.63', what: 'sól z żup i trofea (żupy dokłada przy wczytaniu Places, Uniwersytet jako poziom Biblioteki: Game.restore)',
    run: d => { for (const p of d.players) { p.rare = { ksiegi: 0, sol: 0, ...p.rare }; if (!Array.isArray(p.trophies ?? [])) p.trophies = undefined; } },
  },
  {
    to: 5, since: '0.66', what: 'rewizja (`rev`) i wersja gry (`gv`) w zapisie; układ danych bez zmian',
    run: () => { /* nic do przekształcenia: Korona w sesjach (v3, 0.64) i zjednoczyciele (0.65) to pola opcjonalne */ },
  },
];

/** Rewizja zapisu (stare zapisy bez `rev`: zgadujemy w dół, kroki są idempotentne). */
export function saveRev(d: SaveData): number {
  if (typeof d.rev === 'number') return d.rev;
  return d.v === 1 ? 1 : 2;
}

/** Sprawdzenie bez wczytywania: czy ta wersja gry umie wczytać zapis (rzuca SaveError z komunikatem dla gracza). */
export function checkSave(d: unknown): asserts d is SaveData {
  const s = d as Partial<SaveData> | null;
  if (!s || typeof s !== 'object' || typeof s.v !== 'number' || !s.params || !s.opts || !Array.isArray(s.players)) {
    throw new SaveError('To nie jest zapis gry Korona (plik jest uszkodzony albo pochodzi z innego programu).', 'zly');
  }
  const newer = !KNOWN_V.includes(s.v) && s.v > Math.max(...KNOWN_V) || (typeof s.rev === 'number' && s.rev > SAVE_REV);
  if (newer) {
    throw new SaveError(`Ten zapis pochodzi z nowszej wersji gry${s.gv ? ` (${s.gv})` : ''}, a ty masz ${GAME_VERSION}. `
      + 'Odśwież stronę albo zamknij i otwórz aplikację: pobierze się nowa wersja i zapis da się wczytać.', 'nowszy', s.gv);
  }
  if (!KNOWN_V.includes(s.v)) throw new SaveError(`Nieznany rodzaj zapisu (v${s.v}): tej wersji gry (${GAME_VERSION}) nie da się go wczytać.`, 'zly', s.gv);
}

/**
 * Zapis z dowolnej starszej wersji → układ tej wersji (na miejscu, jak dotąd wczytanie: gra przejmuje obiekty zapisu).
 * Zapis z bieżącej rewizji przechodzi bez zmian.
 */
export function migrateSave(d: SaveData): SaveData {
  checkSave(d);
  const from = saveRev(d);
  for (const s of STEPS) if (s.to > from) s.run(d);
  if (from < SAVE_REV) d.rev = SAVE_REV;
  return d;
}

/** Wersje gry, które nagrywały powtórki danego rodzaju (REPLAY_VERSION): do komunikatu przy starej powtórce. */
export const REPLAY_ERAS: Record<number, string> = { 1: '0.33–0.61', 2: '0.62', 3: '0.63–0.63.1', 4: '0.64–0.67', 5: '0.68–0.69' };

/** Czy powtórkę da się odtworzyć w tej wersji (rzuca SaveError z jasnym komunikatem i wersją, z której pochodzi). */
export function checkReplay(r: unknown): asserts r is ReplayData {
  const p = r as Partial<ReplayData> | null;
  if (!p || p.kind !== 'korona-powtorka' || typeof p.v !== 'number' || !p.base || !Array.isArray(p.cmds)) {
    throw new SaveError('To nie jest powtórka gry Korona (plik jest uszkodzony albo pochodzi z innego programu).', 'zly');
  }
  const from = p.ver ?? REPLAY_ERAS[p.v] ?? 'starszej';
  if (p.v > REPLAY_VERSION) {
    throw new SaveError(`Tę powtórkę nagrano w nowszej wersji gry (${p.ver ?? `powtórka v${p.v}`}), a ty masz ${GAME_VERSION}. `
      + 'Odśwież stronę albo zamknij i otwórz aplikację, żeby pobrać nową wersję.', 'nowszy', p.ver);
  }
  if (p.v < REPLAY_VERSION) {
    throw new SaveError(`Tej powtórki nie da się odtworzyć w wersji ${GAME_VERSION}: nagrano ją w wersji ${from} (zapis ruchów v${p.v}). `
      + 'Od tamtej pory zmieniły się zasady liczenia ruchów, więc bitwa potoczyłaby się inaczej niż naprawdę. '
      + `Plik jest cały: odtworzy go gra w wersji ${REPLAY_ERAS[p.v] ?? 'z tamtego czasu'}.`, 'powtorka', p.ver);
  }
}

/** Komunikat dla gracza z dowolnego błędu wczytania (SaveError ma już ludzki tekst). */
export function loadErrorText(e: unknown): string {
  if (e instanceof SaveError) return e.message;
  return `Nie udało się wczytać (${e instanceof Error ? e.message : String(e)}). Jeśli to zapis z innej wersji gry, napisz do nas: dołączymy go do testów.`;
}

export { GAME_VERSION };
