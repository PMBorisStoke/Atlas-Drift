const mem = new Map<string, ArrayBuffer>();
const pending = new Map<string, Promise<ArrayBuffer>>();
let db: Promise<IDBDatabase | null> | null = null;

function open(): Promise<IDBDatabase | null> {
  if (!db) db = new Promise((ok) => {
    try {
      const req = indexedDB.open("atlas-drift-cache", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("net");
      req.onsuccess = () => ok(req.result);
      req.onerror = () => ok(null);
    } catch { ok(null); }
  });
  return db;
}

export async function readCache(key: string): Promise<ArrayBuffer | null> {
  const hit = mem.get(key);
  if (hit) return hit.slice(0);
  const stored = await read(key);
  if (stored) mem.set(key, stored);
  return stored ? stored.slice(0) : null;
}

export function writeCache(key: string, buf: ArrayBuffer): void {
  mem.set(key, buf.slice(0));
  void write(key, buf);
}

/** Remembers a download in memory and IndexedDB so a revisit does not fetch it again. */
export async function cachedBuf(key: string, load: () => Promise<ArrayBuffer>): Promise<ArrayBuffer> {
  const hit = mem.get(key);
  if (hit) return hit.slice(0);
  const stored = await read(key);
  if (stored) { mem.set(key, stored); return stored.slice(0); }
  let job = pending.get(key);
  if (!job) {
    job = load().then((buf) => { mem.set(key, buf.slice(0)); void write(key, buf); return buf; }).finally(() => pending.delete(key));
    pending.set(key, job);
  }
  return (await job).slice(0);
}

async function read(key: string): Promise<ArrayBuffer | null> {
  const idb = await open();
  if (!idb) return null;
  return new Promise((ok) => {
    const tx = idb.transaction("net", "readonly").objectStore("net").get(key);
    tx.onsuccess = () => ok(tx.result instanceof ArrayBuffer ? tx.result : null);
    tx.onerror = () => ok(null);
  });
}

async function write(key: string, buf: ArrayBuffer): Promise<void> {
  const idb = await open();
  if (!idb) return;
  try { idb.transaction("net", "readwrite").objectStore("net").put(buf.slice(0), key); } catch { /* quota: keep the memory copy */ }
}
