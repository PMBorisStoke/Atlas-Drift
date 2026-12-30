import type { Outdoors } from "./outdoors";
import type { Sight } from "./sights";
import type { City } from "./where";

/** Reading the map for names is slow enough to stop a phone for a second, so it is done beside the picture and not in it. */
let worker: Worker | null = null, last = 0;
const waiting = new Map<number, [(v: never) => void, (e: Error) => void]>();
function ask<T>(job: string, ...a: unknown[]): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL("./look.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<{ id: number; got: never; error?: string }>) => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); if (e.data.error) w?.[1](new Error(e.data.error)); else w?.[0](e.data.got); };
    worker.onerror = () => { for (const w of waiting.values()) w[1](new Error("no helper")); waiting.clear(); };
  }
  return new Promise<T>((yes, no) => { waiting.set(++last, [yes as (v: never) => void, no]); worker!.postMessage({ id: last, job, with: a }); });
}
export const sights = (lat: number, lon: number) => ask<Sight[]>("sights", lat, lon);
export const villages = (lat: number, lon: number) => ask<City[]>("villages", lat, lon);
export const outdoors = (lat: number, lon: number, us: boolean) => ask<Outdoors | null>("outdoors", lat, lon, us);
