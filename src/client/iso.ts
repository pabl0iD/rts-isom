// Rzut izometryczny 2:1. Wszystkie obliczenia gry są w kafelkach; ekran to tylko projekcja.

/** Szerokość i wysokość kafelka w pikselach świata (przy zoomie 1). */
export const TW = 64;
export const TH = 32;
export const HW = TW / 2;
export const HH = TH / 2;
/** Wysokość jednego poziomu terenu w pikselach. */
export const LH = 12;
/** Grafika jest malowana w podwójnej rozdzielczości, żeby była ostra przy przybliżeniu. */
export const ART = 2;

/** Górny wierzchołek rombu kafelka (x, y) na wysokości h. */
export function tileTop(x: number, y: number, h: number): [number, number] {
  return [(x - y) * HW, (x + y) * HH - h * LH];
}

/** Punkt w kafelkach (np. pozycja jednostki) na ekranie świata. */
export function toScreen(x: number, y: number, h: number): [number, number] {
  return [(x - y) * HW, (x + y) * HH - h * LH];
}

/** Odwrotność rzutu dla płaskiego terenu (wysokość 0). */
export function toTile(sx: number, sy: number): [number, number] {
  return [(sx / HW + sy / HH) / 2, (sy / HH - sx / HW) / 2];
}
