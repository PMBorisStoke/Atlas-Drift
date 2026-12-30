/** IndexedDB + memory cache of live sources and built tiles so revisits are instant. */

const DB = "atlas-drift-live";
const TILES = "tiles";
const SOURCES = "sources";
const VER = 114;
const MAX_AGE = 1000 * 60 * 60 * 24 * 14;

export interface CachedLive {
  key: string;
  built: unknown;
  at: number;
}

interface CachedSource {
  key: string;
  value: unknown;
  at: number;
}

const memTiles = new Map<string, CachedLive>();
const memSources = new Map<string, CachedSource>();

function openDb(): Promise<IDBDatabase> {
  return new Promise((ok, bad) => {
    const req = indexedDB.open(DB, VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(TILES)) db.createObjectStore(TILES, { keyPath: "key" });
      if (!db.objectStoreNames.contains(SOURCES)) db.createObjectStore(SOURCES, { keyPath: "key" });
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => bad(req.error);
  });
}

export function liveKey(lat: number, lon: number, token = ""): string {
  return `${lat.toFixed(4)},${lon.toFixed(4)}${token ? ":mly" : ""}`;
}

export function sourceKey(kind: string, parts: Array<string | number>): string {
  return `${kind}:${parts.map((p) => typeof p === "number" ? p.toFixed(5) : p).join(",")}`;
}

async function idbGet<T>(store: string, key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise((ok, bad) => {
      const tx = db.transaction(store, "readonly");
      const req = tx.objectStore(store).get(key);
      req.onsuccess = () => ok((req.result as T) ?? null);
      req.onerror = () => bad(req.error);
    });
  } catch {
    return null;
  }
}

async function idbPut(store: string, value: unknown): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((ok, bad) => {
      const tx = db.transaction(store, "readwrite");
      tx.objectStore(store).put(value);
      tx.oncomplete = () => ok();
      tx.onerror = () => bad(tx.error);
    });
  } catch { /* private mode: skip cache */ }
}

function fresh(at: number): boolean {
  return Date.now() - at < MAX_AGE;
}

export async function readCache(key: string): Promise<CachedLive | null> {
  const mem = memTiles.get(key);
  if (mem && fresh(mem.at)) return mem;
  const row = await idbGet<CachedLive>(TILES, key);
  if (row && fresh(row.at)) { memTiles.set(key, row); return row; }
  return null;
}

export async function writeCache(key: string, built: unknown): Promise<void> {
  const row = { key, built, at: Date.now() } satisfies CachedLive;
  memTiles.set(key, row);
  await idbPut(TILES, row);
}

export async function readSource<T>(key: string): Promise<T | null> {
  const mem = memSources.get(key);
  if (mem && fresh(mem.at)) return mem.value as T;
  const row = await idbGet<CachedSource>(SOURCES, key);
  if (row && fresh(row.at)) { memSources.set(key, row); return row.value as T; }
  return null;
}

export async function writeSource(key: string, value: unknown): Promise<void> {
  const row = { key, value, at: Date.now() } satisfies CachedSource;
  memSources.set(key, row);
  await idbPut(SOURCES, row);
}
