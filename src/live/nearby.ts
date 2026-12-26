import { getJSON, request } from "./net";

export interface Sight { name: string; note: string; lat: number; lon: number; dist: number; score: number }

const cache = new Map<string, Promise<Sight[]>>();
const OVERPASS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.osm.ch/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];

/** Notable sights near a point, from Wikipedia and OpenStreetMap. Cached by a coarse area key. */
export function nearbySights(lat: number, lon: number): Promise<Sight[]> {
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = load(lat, lon).catch((e) => { cache.delete(key); throw e; });
    cache.set(key, hit);
  }
  return hit;
}

async function load(lat: number, lon: number): Promise<Sight[]> {
  const [wiki, osm] = await Promise.all([wikipedia(lat, lon).catch(() => [] as Sight[]), overpass(lat, lon).catch(() => [] as Sight[])]);
  const rows = [...wiki, ...osm].filter((s) => s.name && s.dist < 1600);
  rows.sort((a, b) => b.score - a.score || a.dist - b.dist);
  const out: Sight[] = [];
  for (const row of rows) {
    if (out.some((s) => same(s, row))) continue;
    out.push(row);
    if (out.length >= 16) break;
  }
  return out.sort((a, b) => a.dist - b.dist || b.score - a.score);
}

async function wikipedia(lat: number, lon: number): Promise<Sight[]> {
  const url = `https://en.wikipedia.org/w/api.php?${new URLSearchParams({ action: "query", list: "geosearch", gscoord: `${lat}|${lon}`, gsradius: "1400", gslimit: "20", format: "json", origin: "*" })}`;
  const json = await getJSON<{ query?: { geosearch?: { title: string; lat: number; lon: number; dist: number }[] } }>(url);
  return (json.query?.geosearch ?? []).map((g) => ({
    name: g.title.replace(/\s*\([^)]*\)\s*$/, ""),
    note: "Wikipedia",
    lat: g.lat, lon: g.lon, dist: g.dist, score: 8,
  }));
}

async function overpass(lat: number, lon: number): Promise<Sight[]> {
  const q = `[out:json][timeout:20];(nwr(around:1200,${lat},${lon})[name][tourism~"museum|attraction|viewpoint|artwork|gallery|theme_park"];nwr(around:1200,${lat},${lon})[name][historic];nwr(around:1000,${lat},${lon})[name][amenity~"theatre|arts_centre|place_of_worship|university|townhall|library"];nwr(around:900,${lat},${lon})[name][leisure=park];nwr(around:800,${lat},${lon})[name][place=square];);out center tags;`;
  let last: unknown;
  for (const root of OVERPASS) {
    try {
      const res = await request(root, { method: "POST", body: q, headers: { "Content-Type": "application/x-www-form-urlencoded" } }, 2);
      const json = await res.json() as { elements?: { lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[] };
      return (json.elements ?? []).flatMap((el) => {
        const la = el.lat ?? el.center?.lat, lo = el.lon ?? el.center?.lon, tags = el.tags ?? {};
        if (la === undefined || lo === undefined || !tags.name) return [];
        return [{ name: tags.name, note: kindOf(tags), lat: la, lon: lo, dist: metres(lat, lon, la, lo), score: scoreOf(tags) }];
      });
    } catch (e) { last = e; }
  }
  throw last instanceof Error ? last : new Error("Nearby places could not load");
}

function kindOf(tags: Record<string, string>): string {
  if (tags.tourism === "museum") return "Museum";
  if (tags.tourism === "viewpoint") return "Viewpoint";
  if (tags.historic === "monument" || tags.historic === "memorial") return "Monument";
  if (tags.historic) return "Historic place";
  if (tags.leisure === "park") return "Park";
  if (tags.place === "square") return "Square";
  if (tags.amenity === "place_of_worship") return "Church";
  if (tags.amenity === "theatre") return "Theatre";
  if (tags.tourism) return "Landmark";
  return "Place";
}

function scoreOf(tags: Record<string, string>): number {
  if (tags.tourism === "museum" || tags.historic === "monument" || tags.historic === "memorial") return 6;
  if (tags.historic || tags.tourism === "attraction" || tags.tourism === "viewpoint") return 5;
  if (tags.leisure === "park" || tags.place === "square") return 3;
  return 2;
}

function same(a: Sight, b: Sight): boolean {
  const n = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return n(a.name) === n(b.name) || Math.hypot((a.lat - b.lat) * 111000, (a.lon - b.lon) * 85000) < 40;
}

function metres(lat: number, lon: number, la: number, lo: number): number {
  return Math.hypot((la - lat) * 111132, (lo - lon) * 111412 * Math.cos(lat * Math.PI / 180));
}
