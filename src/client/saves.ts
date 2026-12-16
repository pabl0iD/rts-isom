// Zapisy gry w przeglądarce (IndexedDB): trzy rotacyjne autozapisy, trzy miejsca na zapis ręczny, zapisy sieciowe i Korony.
// IndexedDB mieści dużo więcej niż localStorage, a zapis dużej mapy może mieć kilka megabajtów.
// 0.66: osobny magazyn z opisami zapisów (lista bez czytania całych zapisów), Poczet bohaterów (wcześniej w localStorage,
// który ma tylko ok. 5 MB), prośba o trwałe miejsce (navigator.storage.persist) po pierwszym zapisie i zajęte miejsce.
import type { SaveData } from '../sim/game';

export interface SaveMeta {
  slot: string; title: string; when: number; time: number; mode: string; size: number;
  /** 0.66: krótki opis stanu gry („epoka Gród · 23 ludzi · 12 wojów”). */
  desc?: string;
  /** 0.66: wersja gry, która zrobiła zapis. */
  gv?: string;
  /** 0.66, autozapis: czas gry, od którego to miejsce trzyma tę grę (nowe miejsce co AUTO_EVERY sekund gry). */
  since?: number;
}
interface Row { slot: string; meta: SaveMeta; data: SaveData; }

const DB = 'korona-zapisy', STORE = 'zapisy', META = 'meta', POCZET = 'poczet';

let dbp: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  // jedno połączenie na całą sesję (wcześniej osobne przy każdym zapisie)
  return dbp ??= new Promise<IDBDatabase>((res, rej) => {
    const r = indexedDB.open(DB, 2);
    r.onupgradeneeded = e => {
      const db = r.result, t = r.transaction!;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'slot' });
      if (!db.objectStoreNames.contains(POCZET)) db.createObjectStore(POCZET, { keyPath: 'key' });
      if (!db.objectStoreNames.contains(META)) {
        const meta = db.createObjectStore(META, { keyPath: 'slot' });
        // baza z 0.65 i starszych: opisy z istniejących zapisów; jedyny dawny autozapis ('auto') staje się pierwszym z trzech
        if (e.oldVersion >= 1) {
          const st = t.objectStore(STORE), c = st.openCursor();
          c.onsuccess = () => {
            const cur = c.result;
            if (!cur) return;
            const row = cur.value as Row;
            if (row.slot === 'auto') {
              const moved: Row = { ...row, slot: AUTO_SLOTS[0], meta: { ...row.meta, slot: AUTO_SLOTS[0] } };
              st.put(moved); meta.put(moved.meta); cur.delete();
            } else meta.put(row.meta);
            cur.continue();
          };
        }
      }
    };
    r.onsuccess = () => { const db = r.result; db.onversionchange = () => { db.close(); dbp = null; }; res(db); };
    r.onerror = () => { dbp = null; rej(r.error); };
    r.onblocked = () => console.warn('Zapisy: baza zablokowana przez inną kartę');
  });
}

function done(t: IDBTransaction): Promise<void> {
  return new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error ?? new Error('Zapis przerwany')); });
}
function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}

export async function writeSave(slot: string, title: string, data: SaveData, desc?: string, since?: number): Promise<void> {
  const meta: SaveMeta = { slot, title, when: Date.now(), time: data.time, mode: data.opts.mode, size: data.params.size, desc, gv: data.gv, since };
  const t = (await open()).transaction([STORE, META], 'readwrite');
  t.objectStore(STORE).put({ slot, meta, data } satisfies Row);
  t.objectStore(META).put(meta);
  await done(t);
  void askPersist();
}

export async function readSave(slot: string): Promise<SaveData | null> {
  const row = await req((await open()).transaction(STORE).objectStore(STORE).get(slot)) as Row | undefined;
  return row?.data ?? null;
}

/** Opisy wszystkich zapisów, najnowsze pierwsze (bez czytania samych zapisów). */
export async function listSaves(): Promise<SaveMeta[]> {
  const rows = await req((await open()).transaction(META).objectStore(META).getAll()) as SaveMeta[];
  return rows.sort((a, b) => b.when - a.when);
}

export async function deleteSave(slot: string): Promise<void> {
  const t = (await open()).transaction([STORE, META], 'readwrite');
  t.objectStore(STORE).delete(slot); t.objectStore(META).delete(slot);
  await done(t);
}

// ---------- autozapisy: trzy miejsca na zmianę ----------

/** Miejsca autozapisu gry z komputerem; 'auto' to jedyny autozapis wersji do 0.65 (czytany dalej, nadpisywany jako pierwszy). */
export const AUTO_SLOTS = ['auto-1', 'auto-2', 'auto-3'];
export const isAuto = (slot: string) => slot === 'auto' || AUTO_SLOTS.includes(slot);
/** Nowe miejsce autozapisu zaczynamy co tyle sekund gry (trzy autozapisy to wtedy ostatnie ok. 20–30 minut gry). */
export const AUTO_EVERY = 10 * 60;

/**
 * Miejsce na kolejny autozapis: ta sama gra i autozapis zaczęty niedawno (mniej niż AUTO_EVERY sekund gry temu) —
 * nadpisujemy go; inaczej bierzemy wolne miejsce albo najstarszy autozapis. Dzięki temu trzy autozapisy to trzy chwile
 * tej samej gry (co ok. 10 minut gry) albo ostatnie trzy różne gry, a nie trzy ostatnie minuty. Wczytanie starszego
 * zapisu (czas gry cofa się) zaczyna nowe miejsce: autozapis z dalszej części gry zostaje.
 */
export function autoSlot(list: SaveMeta[], title: string, time: number): { slot: string; since: number } {
  const autos = list.filter(m => AUTO_SLOTS.includes(m.slot)).sort((a, b) => b.when - a.when);
  const n = autos[0], since = n?.since ?? n?.time ?? 0;
  if (n && n.title === title && time >= n.time && time - since < AUTO_EVERY) return { slot: n.slot, since };
  return { slot: AUTO_SLOTS.find(s => !autos.some(m => m.slot === s)) ?? autos[autos.length - 1].slot, since: time };
}

/** Najnowszy autozapis gry z komputerem (do wznowienia przerwanej gry). */
export async function newestAuto(): Promise<SaveMeta | null> {
  return (await listSaves()).find(m => isAuto(m.slot)) ?? null;
}

// ---------- trwałe miejsce i zajętość ----------

let persistAsked = false;
/**
 * Prośba o trwałe miejsce: przeglądarka nie usunie zapisów, gdy zabraknie jej miejsca na dysku.
 * Pytamy po pierwszym udanym zapisie (gracz ma już coś do stracenia); Chrome decyduje sam (zainstalowana aplikacja,
 * częste wizyty), Firefox może zapytać gracza, Safari zwykle odmawia — wtedy w Zapisach podpowiedź o pliku zapisu.
 */
export async function askPersist(): Promise<boolean> {
  const s = navigator.storage;
  if (!s?.persist) return false;
  try {
    if (await s.persisted()) return true;
    if (persistAsked) return false;
    persistAsked = true;
    return await s.persist();
  } catch { return false; }
}

export interface StorageInfo { usage: number; quota: number; idb?: number; persisted: boolean | null; }
export async function storageInfo(): Promise<StorageInfo | null> {
  const s = navigator.storage;
  if (!s?.estimate) return null;
  try {
    const e = await s.estimate() as StorageEstimate & { usageDetails?: { indexedDB?: number } };
    return { usage: e.usage ?? 0, quota: e.quota ?? 0, idb: e.usageDetails?.indexedDB, persisted: s.persisted ? await s.persisted() : null };
  } catch { return null; }
}

// ---------- Poczet bohaterów (0.66: z localStorage do IndexedDB) ----------

/** Wszystkie karty Pocztu (dowolny kształt: zna go herocard.ts). */
export async function readPoczet<T extends { d: { key: string } }>(): Promise<T[]> {
  return await req((await open()).transaction(POCZET).objectStore(POCZET).getAll()) as T[];
}
/** Zastępuje cały Poczet (40 kart, więc prościej niż pojedynczo). */
export async function writePoczet<T extends { d: { key: string } }>(cards: T[]): Promise<void> {
  const t = (await open()).transaction(POCZET, 'readwrite'), st = t.objectStore(POCZET);
  st.clear();
  for (const c of cards) st.put({ ...c, key: c.d.key });
  await done(t);
  void askPersist();
}
