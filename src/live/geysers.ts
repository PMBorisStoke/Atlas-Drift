/** Yellowstone geyser timing from GeyserTimes, with documented typical behaviour as fallback. */

export interface GeyserPlan {
  interval: number | null;
  duration: number | null;
  height: number | null;
  next: number | null;
  source: string;
}

/** Typical interval (s), duration (s), height (m). Null interval means irregular or rarely erupting. */
const TYPICAL: Record<string, { interval: number | null; duration: number; height: number }> = {
  "old faithful": { interval: 94 * 60, duration: 240, height: 40 },
  "castle": { interval: 13 * 3600, duration: 20 * 60, height: 27 },
  "daisy": { interval: 150 * 60, duration: 210, height: 23 },
  "riverside": { interval: 6 * 3600, duration: 20 * 60, height: 23 },
  "grand": { interval: null, duration: 12 * 60, height: 60 },
  "beehive": { interval: null, duration: 5 * 60, height: 55 },
  "lion": { interval: null, duration: 6 * 60, height: 20 },
  "giant": { interval: null, duration: 60 * 60, height: 60 },
  "giantess": { interval: null, duration: 12 * 3600, height: 50 },
  "splendid": { interval: null, duration: 4 * 60, height: 8 },
};

export function geyserKey(name?: string): string {
  return norm(name);
}

export function typicalOf(name?: string): { interval: number | null; duration: number | null; height: number | null } {
  const key = norm(name);
  if (!key) return { interval: null, duration: null, height: null };
  const hit = TYPICAL[key] ?? Object.entries(TYPICAL).find(([n]) => key.includes(n))?.[1];
  return hit ?? { interval: null, duration: null, height: null };
}

export async function loadGeyserPlans(names: string[]): Promise<Map<string, GeyserPlan>> {
  const out = new Map<string, GeyserPlan>();
  const wanted = names.map(norm).filter(Boolean);
  if (!wanted.length) return out;
  let predictions: { geyserName?: string; prediction?: string; expiration?: string }[] = [];
  let entries: { geyser?: string; time?: string }[] = [];
  try {
    const [p, e] = await Promise.all([
      getJson("https://www.geysertimes.org/api/v5/predictions_latest?iso=1"),
      getJson("https://www.geysertimes.org/api/v5/entries_latest?iso=1"),
    ]);
    predictions = p?.predictions ?? [];
    entries = e?.entries ?? [];
  } catch { /* fall back to typical behaviour */ }

  const now = Date.now();
  for (const name of names) {
    const key = norm(name);
    const typical = typicalOf(name);
    const pred = predictions.find((row) => norm(row.geyserName) === key);
    const last = entries.find((row) => norm(row.geyser) === key);
    let next: number | null = null;
    let source = "steam only; no documented schedule";
    if (pred?.prediction) {
      const t = Date.parse(pred.prediction);
      const exp = pred.expiration ? Date.parse(pred.expiration) : t + 3 * 3600_000;
      if (Number.isFinite(t) && (!Number.isFinite(exp) || exp > now - 3600_000)) {
        next = t;
        source = "GeyserTimes prediction";
      }
    }
    if (next == null && typical.interval && last?.time) {
      const t0 = Date.parse(last.time);
      if (Number.isFinite(t0)) {
        next = t0 + typical.interval * 1000;
        while (next < now - (typical.duration ?? 60) * 1000) next += typical.interval * 1000;
        source = "last GeyserTimes eruption plus typical interval";
      }
    }
    if (next == null && typical.interval) {
      source = "typical interval known, but no live time; steam only";
    } else if (typical.interval == null && typical.duration) {
      source = next == null ? "irregular or rare; steam unless a prediction is posted" : source;
    }
    out.set(key, { ...typical, next, source });
  }
  return out;
}

function norm(name?: string): string {
  return (name || "").toLowerCase().replace(/geyser/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

async function getJson(url: string): Promise<any> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, mode: "cors" });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}
