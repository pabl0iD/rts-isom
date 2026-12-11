// Zapisy gry w przeglądarce (IndexedDB): autozapis i trzy miejsca na zapis ręczny.
// IndexedDB mieści dużo więcej niż localStorage, a zapis dużej mapy może mieć kilka megabajtów.
import type { SaveData } from '../sim/game';

export interface SaveMeta { slot: string; title: string; when: number; time: number; mode: string; size: number; }
interface Row { slot: string; meta: SaveMeta; data: SaveData; }

const DB = 'korona-zapisy', STORE = 'zapisy';

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'slot' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode);
    const r = f(t.objectStore(STORE));
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    t.oncomplete = () => db.close();
  });
}

export async function writeSave(slot: string, title: string, data: SaveData): Promise<void> {
  const meta: SaveMeta = { slot, title, when: Date.now(), time: data.time, mode: data.opts.mode, size: data.params.size };
  await tx('readwrite', s => s.put({ slot, meta, data } satisfies Row));
}

export async function readSave(slot: string): Promise<SaveData | null> {
  const row = await tx<Row | undefined>('readonly', s => s.get(slot));
  return row?.data ?? null;
}

export async function listSaves(): Promise<SaveMeta[]> {
  const rows = await tx<Row[]>('readonly', s => s.getAll());
  return rows.map(r => r.meta).sort((a, b) => b.when - a.when);
}

export async function deleteSave(slot: string): Promise<void> {
  await tx('readwrite', s => s.delete(slot));
}
