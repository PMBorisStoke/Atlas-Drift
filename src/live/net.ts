/** Shared live-drop networking: short timeouts, mirror races, and in-flight dedupe. */

import { readSource, writeSource } from "./cache";

/** Per-request wait so one slow service cannot stall the first walkable frame. */
export const NET_MS = 3000;
export const NET_MS_LONG = 3500;

const inflight = new Map<string, Promise<unknown>>();

export function timeoutSignal(ms: number, parent?: AbortSignal): { signal: AbortSignal; cancel: () => void } {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  const onParent = () => ctrl.abort();
  parent?.addEventListener("abort", onParent, { once: true });
  return {
    signal: ctrl.signal,
    cancel: () => {
      clearTimeout(t);
      parent?.removeEventListener("abort", onParent);
    },
  };
}

export async function fetchTimed(url: string, init: RequestInit = {}, ms = NET_MS): Promise<Response> {
  const { signal, cancel } = timeoutSignal(ms, init.signal ?? undefined);
  try {
    return await fetch(url, { ...init, signal, mode: init.mode ?? "cors" });
  } finally {
    cancel();
  }
}

export async function fetchJson<T>(url: string, init: RequestInit = {}, ms = NET_MS): Promise<T> {
  const r = await fetchTimed(url, init, ms);
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return await r.json() as T;
}

export async function fetchBuf(url: string, init: RequestInit = {}, ms = NET_MS): Promise<ArrayBuffer> {
  const r = await fetchTimed(url, init, ms);
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return await r.arrayBuffer();
}

/** First successful result. Remaining jobs are aborted so mirrors are not downloaded twice. */
export async function raceOk<T>(jobs: Array<(signal: AbortSignal) => Promise<T | null | undefined>>, ok: (v: T) => boolean = (v) => v != null): Promise<T | null> {
  if (!jobs.length) return null;
  const ctrl = new AbortController();
  return await new Promise((resolve) => {
    let left = jobs.length;
    let done = false;
    for (const job of jobs) {
      job(ctrl.signal).then((v) => {
        if (!done && v != null && ok(v)) { done = true; ctrl.abort(); resolve(v); }
      }).catch(() => null).finally(() => {
        left--;
        if (!done && left === 0) resolve(null);
      });
    }
  });
}

export function dedupe<T>(key: string, job: () => Promise<T>): Promise<T> {
  const hit = inflight.get(key) as Promise<T> | undefined;
  if (hit) return hit;
  const p = job().finally(() => { if (inflight.get(key) === p) inflight.delete(key); });
  inflight.set(key, p);
  return p;
}

export async function cached<T>(key: string, job: () => Promise<T>, keep: (v: T) => boolean = () => true): Promise<T> {
  return dedupe(key, async () => {
    const hit = await readSource<T>(key);
    if (hit != null && keep(hit)) return hit;
    const value = await job();
    if (keep(value)) void writeSource(key, value);
    return value;
  });
}

export function withTimeout<T>(job: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((ok) => {
    const t = setTimeout(() => ok(fallback), ms);
    job.then((v) => { clearTimeout(t); ok(v); }, () => { clearTimeout(t); ok(fallback); });
  });
}

/** Wait up to `ms` for a job; the job itself is not aborted so detail can still arrive later. */
export function waitOr<T>(job: Promise<T>, ms: number, fallback: T): Promise<T> {
  return withTimeout(job, ms, fallback);
}

export function timedFetch(ms = NET_MS): typeof fetch {
  return ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    return fetchTimed(url, init ?? {}, ms);
  }) as typeof fetch;
}
