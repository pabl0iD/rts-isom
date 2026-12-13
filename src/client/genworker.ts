// Wątek generujący teren wielkich map: dostaje parametry mapy i listę chunków, odsyła gotowe tablice (bez kopiowania).
import { World } from '../sim/world';

self.onmessage = (e: MessageEvent<{ params: ConstructorParameters<typeof World>[0]; keys: number[] }>) => {
  const { params, keys } = e.data;
  const w = new World(params);
  let batch: { key: number; terrain: Uint8Array; corners: Float32Array; obj: Uint8Array; look: Uint8Array; h: Float32Array }[] = [];
  let t0 = performance.now();
  const flush = () => {
    if (!batch.length) return;
    const tr: ArrayBuffer[] = [];
    for (const c of batch) tr.push(c.terrain.buffer as ArrayBuffer, c.corners.buffer as ArrayBuffer, c.obj.buffer as ArrayBuffer, c.look.buffer as ArrayBuffer, c.h.buffer as ArrayBuffer);
    (self as unknown as Worker).postMessage({ chunks: batch }, tr);
    batch = []; t0 = performance.now();
  };
  for (const key of keys) {
    const c = w.make(key);
    batch.push({ key, terrain: c.terrain, corners: c.corners, obj: c.obj, look: c.look, h: c.h });
    if (performance.now() - t0 > 60) flush();
  }
  flush();
  (self as unknown as Worker).postMessage({ done: true });
};
