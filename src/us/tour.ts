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
/** Two sentences about a sight, from Wikipedia. Falls back on the short note. */
export async function story(s: Sight): Promise<string> {
  if (!s.page) return s.note;
  const had = told.get(s.page); if (had) return had;
  try {
    const q = new URLSearchParams({ action: "query", format: "json", formatversion: "2", origin: "*", prop: "extracts", exintro: "1", explaintext: "1", exsentences: "2", redirects: "1", titles: s.page });
    const j = await (await fetch(`https://en.wikipedia.org/w/api.php?${q}`, { signal: AbortSignal.timeout(6000) })).json() as { query?: { pages?: { extract?: string }[] } };
    // Pronunciations and names in other scripts read badly on a small card.
    let t = (j.query?.pages?.[0]?.extract ?? "").replace(/\s*\([^()]*(?:\([^()]*\)[^()]*)*\)/g, "").replace(/\s+/g, " ").replace(/ ([,.])/g, "$1").trim();
    if (t.length > 340) { const k = t.lastIndexOf(". ", 340); t = k > 80 ? t.slice(0, k + 1) : `${t.slice(0, 330).replace(/\s\S*$/, "")}…`; }
    if (t.length < 30) return s.note;
    told.set(s.page, (t += " (Wikipedia)")); return t;
  } catch { return s.note; }
}
