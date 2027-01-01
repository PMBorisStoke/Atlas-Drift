import type { Sight } from "./sights";

/** A walk past the best known sights close together, worked out on the spot for wherever the visitor is. */
export interface Tour extends Sight { stops: Sight[] }

const gap = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => Math.hypot((a.lat - b.lat) * 111320, (a.lon - b.lon) * 111320 * Math.cos((a.lat * Math.PI) / 180));

/** `list` comes best known first. Streets are longer than a straight line, by about a third. */
export function tour(list: Sight[], lat: number, lon: number): Tour | null {
  const me = { lat, lon }, all = list.map((s, i) => ({ s, worth: 1 / (i + 6) })).filter((c) => gap(me, c.s) < 4000);
  let best: Sight[] = [], most = 0;
  for (const c of all) {
    const near: Sight[] = []; let sum = 0;
    for (const o of all) if (near.length < 7 && gap(c.s, o.s) < 850 && !near.some((n) => gap(n, o.s) < 60)) { near.push(o.s); sum += o.worth; }
    sum /= 1 + (gap(me, c.s) / 1300) ** 2; // better a good walk here than a slightly better one across town
    if (near.length > 2 && sum > most) { most = sum; best = near; }
  }
  if (best.length < 3) return null;
  // Short enough to try every order: the start is where the visitor is, the end anywhere.
  let way: Sight[] = [], least = 1e9;
  const go = (from: { lat: number; lon: number }, left: Sight[], done: Sight[], len: number) => {
    if (len >= least) return;
    if (!left.length) { least = len; way = done; return; }
    for (const s of left) go(s, left.filter((o) => o !== s), [...done, s], len + gap(from, s) * (done.length ? 1 : 0.5));
  };
  go(me, best, [], 0);
  let len = gap(me, way[0]) > 1500 ? 0 : gap(me, way[0]); for (let i = 1; i < way.length; i++) len += gap(way[i - 1], way[i]);
  return { name: `See ${way.length} sights on foot`, note: `About ${Math.max(0.1, (len * 1.3) / 1609).toFixed(1)} miles: ${way.map((s) => s.name).join(", ")}`, lat: way[0].lat, lon: way[0].lon, stops: way };
}

const told = new Map<string, string>();
/** The sight in front of a visitor: close by, or a little further off and straight ahead. The better known wins over the slightly nearer. `heading` in radians. */
export function facing(list: Sight[], lat: number, lon: number, heading: number, clear: (s: Sight) => boolean = () => true): Sight | null {
  const found: [number, Sight, number][] = [];
  list.forEach((s, i) => {
    const d = gap({ lat, lon }, s); if (d > 260) return;
    const turn = Math.abs(Math.atan2(Math.sin(Math.atan2((s.lon - lon) * Math.cos((lat * Math.PI) / 180), s.lat - lat) - heading), Math.cos(Math.atan2((s.lon - lon) * Math.cos((lat * Math.PI) / 180), s.lat - lat) - heading)));
    const v = d / (d < 45 ? 130 : turn < 0.45 ? 260 : turn < 1 ? 110 : 60) + Math.min(i, 30) * 0.008;
    if (v < 1) found.push([v, s, d]);
  });
  // What stands behind other buildings is not what one is looking at.
  return found.sort((a, b) => a[0] - b[0]).slice(0, 5).find(([, s, d]) => d < 25 || clear(s))?.[1] ?? null;
}
/** A few sentences about a sight, from Wikipedia. Falls back on the short note. */
export async function story(s: Sight, long = false): Promise<string> {
  if (s.tale) return s.tale;
  if (!s.page) return s.note;
  const key = `${long ? 4 : 2}${s.page}`, most = long ? 620 : 340, had = told.get(key); if (had) return had;
  try {
    const q = new URLSearchParams({ action: "query", format: "json", formatversion: "2", origin: "*", prop: "extracts", exintro: "1", explaintext: "1", exsentences: long ? "4" : "2", redirects: "1", titles: s.page });
    const j = await (await fetch(`https://en.wikipedia.org/w/api.php?${q}`, { signal: AbortSignal.timeout(6000) })).json() as { query?: { pages?: { extract?: string }[] } };
    // Pronunciations and names in other scripts read badly on a small card.
    let t = (j.query?.pages?.[0]?.extract ?? "").replace(/\s*\([^()]*(?:\([^()]*\)[^()]*)*\)/g, "").replace(/\s+/g, " ").replace(/ ([,.])/g, "$1").trim();
    if (t.length > most) { const k = t.lastIndexOf(". ", most); t = k > 80 ? t.slice(0, k + 1) : `${t.slice(0, most - 10).replace(/\s\S*$/, "")}…`; }
    if (t.length < 30) return s.note;
    told.set(key, (t += " (Wikipedia)")); return t;
  } catch { return s.note; }
}
