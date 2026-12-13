// Wielkie mapy: teren liczony z góry w kilku wątkach (Web Worker), z paskiem postępu; strona nie zamiera.
// Gdy wątki są niedostępne, liczymy porcjami w głównym wątku, oddając go przeglądarce co kilkadziesiąt ms.
import { World } from '../sim/world';
import type { MapParams } from '../sim/mapgen';

/** Od tej wielkości teren liczymy z góry (mniejsze mapy generują się szybko na bieżąco). */
export const PREGEN_FROM = 512;

let workerUrl: string | null | undefined;
function genWorkerUrl(): string | null {
  if (workerUrl !== undefined) return workerUrl;
  const src = document.getElementById('genworker')?.textContent;
  try { workerUrl = src ? URL.createObjectURL(new Blob([src], { type: 'text/javascript' })) : null; } catch { workerUrl = null; }
  return workerUrl;
}

export async function pregenWorld(params: MapParams, progress: (f: number) => void): Promise<World> {
  const w = new World(params);
  if (params.size < PREGEN_FROM) return w;
  const keys = w.missing();
  const total = keys.length;
  let done = 0;
  const url = genWorkerUrl();
  const cores = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 2) - 1));
  if (url) {
    try {
      await new Promise<void>((resolve, reject) => {
        const workers: Worker[] = [];
        let finished = 0;
        const timer = setTimeout(() => { for (const k of workers) k.terminate(); reject(new Error('wątki nie odpowiadają')); }, 120000);
        for (let i = 0; i < cores; i++) {
          // pasy wierszy na przemian: każdy wątek ma podobną ilość lądu i wody
          const mine = keys.filter((_, j) => j % cores === i);
          const wk = new Worker(url);
          workers.push(wk);
          wk.onmessage = (e: MessageEvent<{ chunks?: { key: number; terrain: Uint8Array; corners: Float32Array; obj: Uint8Array; look: Uint8Array; h: Float32Array }[]; done?: boolean }>) => {
            for (const c of e.data.chunks ?? []) { w.adopt(c.key, c); done++; }
            progress(done / total);
            if (e.data.done) { wk.terminate(); if (++finished === cores) { clearTimeout(timer); resolve(); } }
          };
          wk.onerror = ev => { clearTimeout(timer); for (const k of workers) k.terminate(); reject(new Error(String(ev.message || 'błąd wątku'))); };
          wk.postMessage({ params, keys: mine });
        }
      });
      return w;
    } catch (e) { console.warn('Teren bez wątków:', e); }
  }
  // zapasowo: porcjami w głównym wątku
  let t0 = performance.now();
  for (const k of w.missing()) {
    w.make(k); done++;
    if (performance.now() - t0 > 30) { progress(done / total); await new Promise(r => setTimeout(r, 0)); t0 = performance.now(); }
  }
  return w;
}
