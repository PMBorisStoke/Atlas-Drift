/** IndexedDB cache of built live tiles so a revisit is instant. */

const DB = "atlas-drift-live";
const STORE = "tiles";
const VER = 105;

export interface CachedLive {
  key: string;
  built: unknown;
  at: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((ok, bad) => {
    const req = indexedDB.open(DB, VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "key" });
      else req.transaction?.objectStore(STORE).clear();
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => bad(req.error);
  });
}

export function liveKey(lat: number, lon: number, token = ""): string {
  return `${lat.toFixed(4)},${lon.toFixed(4)}${token ? ":mly" : ""}`;
}

export async function readCache(key: string): Promise<CachedLive | null> {
  try {
    const db = await openDb();
    return await new Promise((ok, bad) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => ok((req.result as CachedLive) ?? null);
      req.onerror = () => bad(req.error);
    });
  } catch {
    return null;
  }
}

export async function writeCache(key: string, built: unknown): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((ok, bad) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put({ key, built, at: Date.now() } satisfies CachedLive);
      tx.oncomplete = () => ok();
      tx.onerror = () => bad(tx.error);
    });
  } catch { /* private mode: skip cache */ }
}
