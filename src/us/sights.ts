import { english, vector } from "./data";
import { countryAt } from "./lands";
import type { City } from "./where";

export interface Sight { name: string; note: string; lat: number; lon: number; /** its article */ page?: string; /** a story of our own, told instead of the article */ tale?: string }

/** Lists hold places with a history or a name of their own, not everything an encyclopedia has a page on: no schools, offices or shops. */
const WORTH = /histor|official (?:residence|home)|seat of|heritage|landmark|monument|memorial|museum|castle|palace|fort\b|fortress|fortified|citadel|ruin|archaeolog|ancient|roman |medieval|\bold |church|cathedral|basilica|chapel|abbey|priory|monastery|convent|temple|synagogue|mosque|shrine|\bmission\b|tomb|mausoleum|cemetery|catacomb|statue|sculpture|battlefield|lighthouse|bridge|tower|\bgates?\b|city wall|defensive wall|mansion|manor|villa\b|birthplace|residence of|plaza|piazza|square in|national park|state park|national seashore|natural (?:arch|bridge|monument|landmark)|botanical|gardens?\b|opera|theat(?:re|er)|concert hall|library|city hall|town hall|courthouse|capitol|pyramid|amphithea|aqueduct|obelisk|\barch\b|waterfall|canyon|geyser|\bcaves?\b|fountain|canal|observatory|market|pier\b|museum ship|covered bridge|bathhouse|hot spring|holy|sacred|pilgrim/i;
/** Famous all the same, when they head the list. */
const FAMOUS = /skyscraper|\bpark\b|urban park|public park|central park|street|avenue|boulevard|train station|railway station|beach|mountain|hill|lake|bay|island|stadium|hotel|amusement park|building/i;
const DULL = /\b(schools?|colleges?|universit(?:y|ies)|seminary|academy|city|cities|town in|village|borough|county|neighbou?rhood|census|unincorporated|community|metropolitan area|company|corporation|firm|newspaper|radio|television|channel|airline|airport|murders?|shootings?|attacks?|bombings?|riots?|uprising|massacre|siege|battle of|crash|accident|disaster|fire in|event|festival|parade|season|team|franchise|club|band|person|politician|agency|institutes?|think tank|research (?:cent(?:er|re)|group)|bureau|department of|foundation|nonprofit|non-profit|organi[sz]ation|union|publisher|magazine|railway line|rapid transit|bus |route|highway|interstate|expressway|metro station|subway station|district of|ward|constituency|diocese|archdiocese|hospital|broadcast|department stores?|shopping|mall|brand|website|film|song|album|book|consulate|embassy|prison|jail|court case|proposed|planned|demolished|destroyed|defunct|hypothetical|legendary|biblical|mythical|former (?:building|stadium|arena|hotel|theat|amusement|skyscraper|sports|baseball|airport|city|town))\b/i;
/** Things that are written about but no longer stand: one would look at an empty spot, or at whatever came after. */
const GONE = /^(?:the )?(?:first|second|third|solomon['’]s|herod['’]s) temple$|^temple in jerusalem$|\((?:demolished|former)\b/i;
const cut = (s: string) => (s.length > 90 ? `${s.slice(0, 87).replace(/\s\S*$/, "")}…` : s);

/** A name in letters most visitors can read, or nothing. */
const latin = (t: string) => t.split(/\s*[|•]\s*|\s+-\s+/).filter((p) => /[a-z]/i.test(p) && !/[^\u0000-\u024f\u1e00-\u1eff\u2010-\u2027]/.test(p)).join(" - ");
/** What the map itself knows to be worth a visit, best kinds first. */
const KINDS: [RegExp, string, number][] = [
  [/national_park/, "National park", 3], [/museum/, "Museum", 14], [/monument|memorial_site$|memorial_park/, "Monument", 6], [/botanical_garden/, "Garden", 3],
];
/** Museums, parks and the like within two miles or so, from the same open map as the streets. */
async function local(lat: number, lon: number): Promise<Sight[]> {
  const n = 2 ** 14, x = ((lon + 180) / 360) * n, s = Math.sin((lat * Math.PI) / 180), y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n, jobs: Promise<[Sight, number, number][]>[] = [];
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) jobs.push(vector("places", 14, Math.floor(x) + i, Math.floor(y) + j).then((ls) => ls.flatMap((l) => l.list).flatMap((q): [Sight, number, number][] => {
    const name = latin(english(q.tags)), sure = Number(q.tags.confidence);
    let kind = ""; try { kind = (JSON.parse(String(q.tags.taxonomy)) as { hierarchy?: string[] }).hierarchy?.join(">") ?? ""; } catch { /* no kind given */ }
    const k = KINDS.findIndex(([r]) => r.test(kind));
    if (k < 0 || !name || sure < 0.9 || q.type !== 1 || /ripley|body worlds|tussaud|\bwax\b|wondr|\bmoco\b|experience|illusion|selfie|prostitut|erotic|\bsex|project|festival|apartment|studio|school|academy|rental|\bllc\b|\binc\b|parking/i.test(name)) return [];
    const u = Math.floor(x) + i + q.parts[0][0], v = Math.floor(y) + j + q.parts[0][1];
    return [[{ name, note: KINDS[k][1], lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * v) / n))) * 180) / Math.PI, lon: (u / n) * 360 - 180 }, k, sure]];
  }), () => []));
  const all = (await Promise.all(jobs)).flat().sort((a, b) => a[1] - b[1] || b[2] - a[2]), count = KINDS.map(() => 0), out: Sight[] = [];
  for (const [p, k] of all) if (count[k] < KINDS[k][2] && !out.some((o) => alike(o, p))) { count[k]++; out.push(p); }
  return out;
}
const plain = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/^the /, "").replace(/[^a-z0-9]/g, "");
const metres = (a: Sight, b: Sight) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180)) * 111320;
const words = (t: string) => new Set(t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !/^(saint|street|building|historic|district|national|house|museum|church|hall|city|park|center|centre|with|from|into)$/.test(w)));
/** Two names for one place: the same words close together, or the very same spot. */
export const alike = (a: Sight, b: Sight): boolean => {
  const d = metres(a, b); if (d > 1200) return false;
  const p = plain(a.name), q = plain(b.name); if (p === q || p.length > 4 && q.length > 4 && (p.includes(q) || q.includes(p)) && d < 700) return true;
  if (d < 28) return true;
  const u = words(a.name), v = words(b.name); let same = 0; for (const w of u) if (v.has(w)) same++;
  return d < 160 && same > 0 || d < 500 && same > 1;
};
/** One list out of several, each place once, the first name kept. */
export function merge(...lists: Sight[][]): Sight[] { const out: Sight[] = []; for (const l of lists) for (const s of l) if (!out.some((o) => alike(o, s))) out.push(s); return out; }

const TYPE: Record<string, string> = { b: "building", d: "district", s: "site", t: "structure", o: "object" };
/** Places on the United States' National Register within a few miles. Landmarks of the whole nation first, private houses last. */
async function register(lat: number, lon: number): Promise<Sight[]> {
  const cells = new Set<string>(); for (const a of [-0.1, 0.1]) for (const b of [-0.12, 0.12]) cells.add(`${Math.floor(lat + a)}_${Math.floor(lon + b)}`);
  const text = await Promise.all([...cells].map((c) => fetch(`${import.meta.env.BASE_URL}data/register/${c}.txt`).then((r) => (r.ok && !/html/.test(r.headers.get("content-type") ?? "") ? r.text() : ""), () => "")));
  return text.flatMap((t) => t.split("\n")).filter(Boolean).map((l) => { const [name, k, y, x] = l.split("\t"), s: Sight = { name, note: k < "a" ? "National Historic Landmark" : `Historic ${TYPE[k] ?? "place"}, National Register`, lat: Number(y), lon: Number(x) }; return { s, d: metres({ lat, lon, name, note: "" }, s) + (k < "a" ? -5000 : 0) + (k !== k.toUpperCase() && /\b(House|Houses|Home|Residence|Bungalow|Apartments)\b/.test(name) ? 5000 : 0) + (/\b(School|College|Hospital)\b/.test(name) ? 4000 : 0), far: metres({ lat, lon, name, note: "" }, s) }; })
    .filter((q) => q.far < 9000).sort((a, b) => a.d - b.d).map((q) => q.s);
}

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
        if (!c || !d || GONE.test(a.title) || DULL.test(d) || /\b(institute|center for|riots?|festival|school|university|college|company|inc\.)\b/i.test(a.title) || !(WORTH.test(d) || WORTH.test(a.title) || a.index <= 25 && FAMOUS.test(d)) || /,\s[A-Z][a-z]+$/.test(a.title) || got.some((s) => s.name === a.title)) continue;
        got.push({ name: a.title.replace(/ \([^)]*\)$/, ""), note: cut(d[0].toUpperCase() + d.slice(1)), lat: c.lat, lon: c.lon, page: a.title });
      }
      if (got.length >= 12) break;
    } } catch { silent = true; }
    let list = merge(got);
    // Small towns have few articles; the register of historic places and the map's museums and monuments fill in.
    if (list.length < 16 && /^US$|^$/.test(countryAt(lat, lon))) list = merge(list, (await register(lat, lon)).slice(0, 60)).slice(0, Math.max(list.length, 20));
    if (list.length < 10) list = merge(list, await local(lat, lon));
    if (silent) { kept.delete(key); if (!list.length) throw new Error("no answer"); }
    return list.slice(0, 24);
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
