/** Yellowstone geyser timing from NPS and GeyserTimes, with documented typical behaviour as fallback. */

export interface GeyserPlan {
  interval: number | null;
  duration: number | null;
  height: number | null;
  next: number | null;
  source: string;
}

/** Typical interval (s), duration (s), height (m). Null interval means irregular, rare, or dormant. */
const TYPICAL: Record<string, { interval: number | null; duration: number; height: number }> = {
  "old faithful": { interval: 94 * 60, duration: 240, height: 40 },
  "castle": { interval: Math.round(13.5 * 3600), duration: 18 * 60, height: 24 },
  "daisy": { interval: 165 * 60, duration: 210, height: 24 },
  "riverside": { interval: Math.round(6.5 * 3600), duration: 20 * 60, height: 24 },
  "grand": { interval: Math.round(6.5 * 3600), duration: 10 * 60, height: 48 },
  "great fountain": { interval: Math.round(11.5 * 3600), duration: 50 * 60, height: 40 },
  "baby daisy": { interval: 45 * 60, duration: 180, height: 8 },
  "little cub": { interval: 38 * 60, duration: 240, height: 1.5 },
  "oblong": { interval: 5 * 3600, duration: 6 * 60, height: 8 },
  "fountain": { interval: Math.round(5.75 * 3600), duration: 35 * 60, height: 15 },
  "beehive": { interval: null, duration: 5 * 60, height: 45 },
  "lion": { interval: null, duration: 6 * 60, height: 18 },
  "giant": { interval: null, duration: 90 * 60, height: 60 },
  "giantess": { interval: null, duration: 12 * 3600, height: 45 },
  "splendid": { interval: null, duration: 4 * 60, height: 8 },
  "plume": { interval: null, duration: 60, height: 8 },
  "steamboat": { interval: null, duration: 20 * 60, height: 90 },
  "fan mortar": { interval: null, duration: 35 * 60, height: 30 },
  "fan and mortar": { interval: null, duration: 35 * 60, height: 30 },
};

const NPS_ID: Record<string, string> = {
  "ee5bf30e-4594-4bc0-91ce-452b603743ea": "old faithful",
  "56165001-1957-4b70-8e02-9d09ad268fb0": "castle",
  "590211c7-8dd7-44be-83c3-88aa867a75c0": "daisy",
  "9e28b793-f2c1-440f-a39f-3e62b74e2c9a": "grand",
  "bf68ab69-5568-48c2-97d0-7debe3f30627": "riverside",
  "bdcc6284-9e03-4ee4-a98b-80413474ff96": "great fountain",
};

export function geyserKey(name?: string): string {
  return norm(name);
}

export function typicalOf(name?: string): { interval: number | null; duration: number | null; height: number | null } {
  const key = norm(name);
  if (!key) return { interval: null, duration: null, height: null };
  const hit = TYPICAL[key];
  return hit ?? { interval: null, duration: null, height: null };
}

export async function loadGeyserPlans(names: string[]): Promise<Map<string, GeyserPlan>> {
  const out = new Map<string, GeyserPlan>();
  const wanted = names.map(norm).filter(Boolean);
  if (!wanted.length) return out;
  let nps: { npmap_id?: string; prediction_datetime?: string; offset_amount?: number; offset_unit?: string }[] = [];
  let predictions: { geyserName?: string; prediction?: string; expiration?: string; windowClose?: string }[] = [];
  let entries: { geyser?: string; time?: string }[] = [];
  try {
    const data = await getJson("https://carto.nps.gov/user/nps-yell/api/v2/sql?q=" + encodeURIComponent(
      "SELECT npmap_id,prediction_datetime,offset_amount,offset_unit FROM geyser_eruptions WHERE archived=false",
    ));
    nps = data?.rows ?? [];
  } catch { /* GeyserTimes or typical behaviour */ }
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
    const npsRow = nps.find((row) => NPS_ID[row.npmap_id || ""] === key);
    const pred = pickPrediction(predictions.filter((row) => norm(row.geyserName) === key), now);
    const last = entries.find((row) => norm(row.geyser) === key);
    let next: number | null = null;
    let source = typical.duration ? "documented behaviour; steam unless a prediction is posted" : "steam only; no documented schedule";
    const npsNext = npsRow?.prediction_datetime ? Date.parse(npsRow.prediction_datetime) : NaN;
    const npsWindow = windowMs(npsRow?.offset_amount, npsRow?.offset_unit);
    if (Number.isFinite(npsNext) && npsNext + npsWindow > now - 10 * 60_000) {
      next = npsNext;
      source = "NPS prediction";
    }
    if (next == null && pred?.prediction) {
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
      source = next == null ? "irregular, rare, or dormant; steam unless a prediction is posted" : source;
    }
    out.set(key, { ...typical, next, source });
  }
  return out;
}

export async function applyLiveGeyserPlans(spots: { kind: string; name?: string; interval?: number | null; duration?: number | null; height?: number | null; next?: number | null; source?: string }[]): Promise<void> {
  const geysers = spots.filter((s) => s.kind === "geyser" && s.name);
  if (!geysers.length) return;
  const plans = await loadGeyserPlans(geysers.map((s) => s.name || ""));
  for (const spot of geysers) {
    const plan = plans.get(geyserKey(spot.name));
    if (!plan) continue;
    spot.interval = plan.interval;
    spot.duration = plan.duration;
    spot.height = plan.height ?? spot.height;
    spot.next = plan.next;
    spot.source = plan.source;
  }
}

function pickPrediction(rows: { geyserName?: string; prediction?: string; expiration?: string; windowClose?: string }[], now: number) {
  const live = rows.filter((row) => {
    const exp = row.expiration ? Date.parse(row.expiration) : NaN;
    const close = row.windowClose ? Date.parse(row.windowClose) : NaN;
    if (Number.isFinite(exp) && exp < now) return false;
    if (Number.isFinite(close) && close < now - 30 * 60_000) return false;
    return !!row.prediction;
  });
  live.sort((a, b) => Date.parse(a.prediction || "") - Date.parse(b.prediction || ""));
  return live.find((row) => Date.parse(row.prediction || "") >= now - 20 * 60_000) ?? live[0];
}

function windowMs(amount?: number, unit?: string): number {
  if (!amount || !Number.isFinite(amount)) return 20 * 60_000;
  return unit === "hours" ? amount * 3600_000 : amount * 60_000;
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
