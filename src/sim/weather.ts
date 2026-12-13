import { seasonAt } from './seasons';

// Pogoda: deszcz, śnieg i mgła. Liczona z czasu gry i ziarna mapy, więc serwer i klienci znają ją
// bez przesyłania i jest taka sama po wczytaniu zapisu.

export type WeatherKind = 'pogodnie' | 'deszcz' | 'snieg' | 'mgla';
export const WEATHER_NAMES: Record<WeatherKind, string> = { pogodnie: 'Pogodnie', deszcz: 'Deszcz', snieg: 'Śnieg', mgla: 'Mgła' };
export const WEATHER_INFO: Record<WeatherKind, string> = {
  pogodnie: 'Bez wpływu na grę',
  deszcz: 'Wolniejszy marsz, słabszy wzrok i krótszy zasięg strzelców; farmy i krzewy dają więcej',
  snieg: 'Marsz o 20% wolniejszy, żywność zbiera się wolniej',
  mgla: 'Wzrok i zasięg strzelców wyraźnie krótsze',
};
/** Długość jednego okresu pogody (s); zmiana narasta i słabnie przez 20 s. */
export const WEATHER_SEG = 150;
const RAMP = 20;

export interface Weather { kind: WeatherKind; /** Siła 0…1. */ k: number; /** Sekundy do końca tego okresu. */ left: number; }

function hash(seed: number, n: number): number {
  let h = (seed ^ Math.imul(n + 0x632be5ab, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** seasons: zimą częściej śnieg, latem nigdy. */
export function weatherAt(time: number, seed: number, seasons = false): Weather {
  const seg = Math.floor(Math.max(0, time) / WEATHER_SEG);
  const t = time - seg * WEATHER_SEG;
  const left = WEATHER_SEG - t;
  // pierwsze dwie i pół minuty zawsze pogodnie
  if (seg === 0) return { kind: 'pogodnie', k: 0, left };
  const r = hash(seed, seg);
  let kind: WeatherKind = r < 0.45 ? 'pogodnie' : r < 0.7 ? 'deszcz' : r < 0.85 ? 'mgla' : 'snieg';
  if (seasons) {
    const s = seasonAt(time).kind;
    if (s === 'zima') kind = r < 0.3 ? 'pogodnie' : r < 0.42 ? 'mgla' : 'snieg';
    else if (kind === 'snieg') kind = s === 'jesien' ? 'mgla' : 'deszcz';
  }
  const k = kind === 'pogodnie' ? 0 : Math.max(0, Math.min(1, t / RAMP, left / RAMP));
  return { kind, k, left };
}

/** Wpływ pogody na grę (mnożniki). */
export interface WeatherFx { speed: number; sight: number; range: number; food: number; }
export function weatherFx(w: Weather): WeatherFx {
  const k = w.k;
  switch (w.kind) {
    case 'deszcz': return { speed: 1 - 0.08 * k, sight: 1 - 0.12 * k, range: 1 - 0.12 * k, food: 1 + 0.25 * k };
    case 'snieg': return { speed: 1 - 0.2 * k, sight: 1 - 0.15 * k, range: 1, food: 1 - 0.3 * k };
    case 'mgla': return { speed: 1, sight: 1 - 0.4 * k, range: 1 - 0.18 * k, food: 1 };
    default: return { speed: 1, sight: 1, range: 1, food: 1 };
  }
}
