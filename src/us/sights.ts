import { english, vector } from "./data";
import type { City } from "./where";

export interface Sight { name: string; note: string; lat: number; lon: number; /** its article */ page?: string }

/** What an article is about, when it is not somewhere to go and look at. */
const DULL = /\b(city|cities|town|village|borough|county|neighbou?rhood|census|unincorporated|community|metropolitan|company|corporation|newspaper|radio|television|channel|airline|school district|high school|bank |murder|shooting|attack|riot|crash|accident|disaster|fire in|event|festival|season|team|franchise|club|band|person|politician|agency|organi[sz]ation|union|law firm|publisher|magazine|railway line|rapid transit|bus |route|highway|interstate|expressway|street in|avenue in|road in|subway|train station|metro station|station on|district of|ward|constituency|diocese|hospital|broadcast|department store chain|brand|website|film|song|album|book)\b/i;
const cut = (s: string) => (s.length > 90 ? `${s.slice(0, 87).replace(/\s\S*$/, "")}…` : s);

/** What the map itself knows to be worth a visit, best kinds first. */
const KINDS: [RegExp, string, number][] = [
  [/national_park/, "National park", 3], [/zoo$|aquarium/, "Zoo or aquarium", 3], [/museum/, "Museum", 14], [/monument|memorial_site$|memorial_park/, "Monument", 6], [/stadium|arena$/, "Stadium", 4], [/botanical_garden/, "Garden", 3],
  [/amusement_park|observatory|planetarium/, "Attraction", 3], [/theatre_venue|performing_arts_venue|music_venue|opera/, "Theater", 4], [/>(?:park|beach)$/, "Park", 6],
];
/** Museums, parks and the like within two miles or so, from the same open map as the streets. */
async function local(lat: number, lon: number): Promise<Sight[]> {
  const n = 2 ** 14, x = ((lon + 180) / 360) * n, s = Math.sin((lat * Math.PI) / 180), y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n, jobs: Promise<[Sight, number, number][]>[] = [];
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) jobs.push(vector("places", 14, Math.floor(x) + i, Math.floor(y) + j).then((ls) => ls.flatMap((l) => l.list).flatMap((q): [Sight, number, number][] => {
    const name = english(q.tags), sure = Number(q.tags.confidence);
    let kind = ""; try { kind = (JSON.parse(String(q.tags.taxonomy)) as { hierarchy?: string[] }).hierarchy?.join(">") ?? ""; } catch { /* no kind given */ }
    const k = KINDS.findIndex(([r]) => r.test(kind));
    if (k < 0 || !name || sure < 0.9 || q.type !== 1 || KINDS[k][1] === "Attraction" && !/park|land\b|pier|fun|observatory|planetarium|world/i.test(name) || k === 1 && !/\bzoo\b|aquarium|wildlife|farm/i.test(name) || /zoo york|apartment|studio|school|academy|rental|\bllc\b|\binc\b|parking/i.test(name)) return [];
    const u = Math.floor(x) + i + q.parts[0][0], v = Math.floor(y) + j + q.parts[0][1];
    return [[{ name, note: KINDS[k][1], lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * v) / n))) * 180) / Math.PI, lon: (u / n) * 360 - 180 }, k, sure]];
  }), () => []));
  const all = (await Promise.all(jobs)).flat().sort((a, b) => a[1] - b[1] || b[2] - a[2]), count = KINDS.map(() => 0), out: Sight[] = [];
  for (const [p, k] of all) if (count[k] < KINDS[k][2] && !out.some((o) => alike(o, p))) { count[k]++; out.push(p); }
  return out;
}
const plain = (t: string) => t.toLowerCase().replace(/^the /, "").replace(/[^a-z0-9]/g, "");
const alike = (a: Sight, b: Sight) => { const p = plain(a.name), q = plain(b.name); return p === q || (p.includes(q) || q.includes(p)) && Math.hypot(a.lat - b.lat, a.lon - b.lon) < 0.01; };

/** Towns and villages around a point outside the United States, by their English names where the map has them. */
export async function villages(lat: number, lon: number): Promise<City[]> {
  const z = 12, n = 2 ** z, u = ((lon + 180) / 360) * n, s = Math.sin((lat * Math.PI) / 180), v = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n, x = Math.floor(u), y = Math.floor(v), out: City[] = [];
  const jobs = [[0, 0], [u - x < 0.5 ? -1 : 1, 0], [0, v - y < 0.5 ? -1 : 1], [u - x < 0.5 ? -1 : 1, v - y < 0.5 ? -1 : 1]].map(async ([i, j]) => {
    for (const l of await vector("divisions", z, x + i, y + j)) for (const q of l.list) {
      const t = q.tags;
      if (q.type !== 1 || t.subtype !== "locality" || !t["@name"]) continue;
      const name = english(t);
      if (!/^[\p{Script=Latin}\p{M}\d\s'’ʿʾ.,()/-]+$/u.test(name)) continue;
      out.push({ name, state: "", land: String(t.country ?? ""), lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + j + q.parts[0][1])) / n))) * 180) / Math.PI, lon: ((x + i + q.parts[0][0]) / n) * 360 - 180, pop: Math.max(0.3, Math.min(3000, Number(t.population) / 1000 || ({ city: 120, town: 20, village: 1 } as Record<string, number>)[String(t.class)] || 0)) });
    }
  });
  await Promise.allSettled(jobs);
  return out;
}

const kept = new Map<string, Promise<Sight[]>>();
/** The best known places within a few miles: those that other encyclopedia articles link to most. */
export function sights(lat: number, lon: number): Promise<Sight[]> {
  const key = `${lat.toFixed(1)},${lon.toFixed(1)}`;
  let p = kept.get(key);
  if (!p) kept.set(key, p = (async () => {
    const got: Sight[] = [];
    let silent = false;
    try { for (const km of [12, 60]) {
      const q = new URLSearchParams({ action: "query", format: "json", formatversion: "2", origin: "*", generator: "search", gsrsearch: `nearcoord:${km}km,${lat.toFixed(3)},${lon.toFixed(3)}`, gsrsort: "incoming_links_desc", gsrlimit: "100", prop: "coordinates|description", colimit: "100" });
      const r = await fetch(`https://en.wikipedia.org/w/api.php?${q}`, { signal: AbortSignal.timeout(9000) });
      const j = await r.json() as { query?: { pages: { title: string; index: number; description?: string; coordinates?: { lat: number; lon: number }[] }[] } };
      for (const a of (j.query?.pages ?? []).sort((m, n) => m.index - n.index)) {
        const c = a.coordinates?.[0], d = a.description ?? "";
        if (!c || !d || DULL.test(d) || /,\s[A-Z][a-z]+$/.test(a.title) || got.some((s) => s.name === a.title)) continue;
        got.push({ name: a.title.replace(/ \([^)]*\)$/, ""), note: cut(d[0].toUpperCase() + d.slice(1)), lat: c.lat, lon: c.lon, page: a.title });
      }
      if (got.length >= 12) break;
    } } catch { silent = true; }
    // Small towns have few articles; the map fills in their museums and parks.
    if (got.length < 12) for (const p of await local(lat, lon)) if (!got.some((o) => alike(o, p))) got.push(p);
    if (silent) { kept.delete(key); if (!got.length) throw new Error("no answer"); }
    return got.slice(0, 40);
  })());
  p.catch(() => kept.delete(key));
  return p;
}

interface Told { name?: string; housenumber?: string; street?: string; city?: string; state?: string; country?: string; countrycode?: string }
const told = (p: Told, lat: number, lon: number): Sight => {
  const street = [p.housenumber, p.street].filter(Boolean).join(" "), name = p.name || street || p.city || "";
  return { name, note: [p.name && street !== name ? street : "", p.city && p.city !== name ? p.city : "", (p.countrycode ?? "us").toLowerCase() === "us" ? p.state !== name ? p.state : "" : p.country !== name ? p.country : ""].filter(Boolean).join(", "), lat, lon };
};
/** Looks up any address or place in the world. */
export async function find(text: string, lat: number, lon: number): Promise<Sight[]> {
  if (performance.now() > retry) try {
    const q = new URLSearchParams({ q: text, limit: "7", lang: "en", lat: lat.toFixed(2), lon: lon.toFixed(2), zoom: "8", location_bias_scale: "0.4" });
    const r = await fetch(`https://photon.komoot.io/api/?${q}`, { signal: AbortSignal.timeout(5000) });
    const j = await r.json() as { features: { geometry: { coordinates: [number, number] }; properties: Told }[] };
    return j.features.map((f) => told(f.properties, f.geometry.coordinates[1], f.geometry.coordinates[0])).filter((s) => s.name);
  } catch { retry = performance.now() + 300000; }
  return backup(text, lat, lon);
}
let retry = -1, gap = Promise.resolve(), turn = 0;
/** The map community's own search, for when the first does not answer. It is asked only once the typing has stopped, and no more than once a second. */
async function backup(text: string, lat: number, lon: number): Promise<Sight[]> {
  const mine = ++turn;
  await new Promise((r) => setTimeout(r, 900));
  if (mine !== turn) return [];
  const before = gap;
  let done = () => {}; gap = new Promise((ok) => { done = ok; });
  await before;
  if (mine !== turn) { done(); return []; } // a newer question has come in
  try {
    const q = new URLSearchParams({ q: text, format: "jsonv2", limit: "7", addressdetails: "1", "accept-language": "en", viewbox: [lon - 1, lat + 1, lon + 1, lat - 1].map((v) => v.toFixed(1)).join(",") });
    const ask = () => fetch(`https://nominatim.openstreetmap.org/search?${q}`, { signal: AbortSignal.timeout(8000) });
    const r = await ask().catch(async () => { await new Promise((ok) => setTimeout(ok, 1200)); return ask(); });
    const j = await r.json() as { name: string; lat: string; lon: string; address: Record<string, string> }[];
    return j.map((h) => { const a = h.address; return told({ name: h.name, housenumber: a.house_number, street: a.road, city: a.city ?? a.town ?? a.village ?? a.hamlet ?? a.county, state: a.state, country: a.country, countrycode: a.country_code }, Number(h.lat), Number(h.lon)); }).filter((s, i, all) => s.name && all.findIndex((o) => o.name === s.name && o.note === s.note || Math.hypot(o.lat - s.lat, o.lon - s.lon) < 0.0004) === i);
  } finally { setTimeout(done, 1100); }
}
