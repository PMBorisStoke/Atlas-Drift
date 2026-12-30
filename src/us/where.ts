import { standAt } from "./arches";
import { countryAt, countryName } from "./lands";

/** Towns with their state or country, and the best known sights: for naming where the visitor is and searching without a network. */
export interface City { name: string; state: string; lat: number; lon: number; pop: number; /** two letters, outside the United States */ land?: string; /** what it is, for a sight */ note?: string; /** where to stand for it and what to face: latitude and longitude of each */ view?: number[] }

export const STATES: Record<string, string> = { AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming" };

let list: City[] = [], abroad: City[] = [], far: Promise<City[]> | null = null;
let wait: Promise<City[]> | null = null;
/** The file holds one line of numbers and names per town: [name, state, latitude, longitude, thousands of people]. */
const read = (url: string) => fetch(url).then((r) => r.json() as Promise<[string, string, number, number, number][]>).then((a) => a.map(([name, state, lat, lon, pop]) => ({ name, state, lat, lon, pop })));
export function cities(base: string): Promise<City[]> {
  return (wait ??= read(`${base}data/cities.json`).then((a) => {
    // The fifteen thousand small towns follow once the first view is up.
    setTimeout(() => void read(`${base}data/towns.json`).then((b) => { list = [...a, ...b]; }).catch(() => {}), 6000);
    return (list = a);
  }).catch(() => { wait = null; return []; }));
}
/** Towns and famous sights of all other countries: [name, country, latitude, longitude, thousands of people, what it is, where to stand]. */
export function world(base: string): Promise<City[]> {
  return (far ??= fetch(`${base}data/world.json`).then((r) => r.json() as Promise<[string, string, number, number, number, string?, number[]?][]>).then((a) => (abroad = [...abroad, ...a.map(([name, land, lat, lon, pop, note, view]) => ({ name, state: "", land, lat, lon, pop, note, view }))])).catch(() => { far = null; return []; }));
}
/** The best spot to see a famous sight from, for someone who picked the sight itself. */
export const viewOf = (lat: number, lon: number): number[] | undefined => abroad.find((c) => c.view && Math.abs(c.lat - lat) < 3e-4 && Math.abs(c.lon - lon) < 3e-4)?.view ?? standAt(lat, lon);
/** Smaller places read from the map as the visitor comes near. */
export function learn(more: City[]): void { for (const c of more) if (!abroad.some((o) => !o.note && Math.abs(o.lat - c.lat) < 0.06 && Math.abs(o.lon - c.lon) < 0.06 && o.name === c.name)) abroad.push(c); }
export const placeOf = (c: City): string => c.note ?? (c.land ? landName(c.land, c.name) : STATES[c.state] ?? c.state);
// Jerusalem's country is disputed and needs no naming.
const landName = (c: string, town: string) => (town === "Jerusalem" || !c ? "" : c === "PS" || c === "XW" ? "West Bank" : countryName(c));
const away = (c: City, lat: number, lon: number) => Math.hypot((c.lat - lat) * 111, (c.lon - lon) * 111 * Math.cos((lat * Math.PI) / 180));
/** The town a point most likely belongs to: near ones win, and large ones reach further. */
export function nearest(lat: number, lon: number): { city: City; km: number } | null {
  let best: { city: City; km: number } | null = null, score = 1e9;
  const own = countryAt(lat, lon), west = (l?: string) => l === "XW" || l === "PS";
  for (const c of own === "US" ? list : abroad) { if (c.note || Math.abs(c.lat - lat) > 2) continue; const km = away(c, lat, lon), s = (c.land && c.land !== own && !(west(c.land) || west(own)) ? 6 : 1) * km / (1 + Math.sqrt(c.pop) * 0.12); if (s < score) { score = s; best = { city: c, km }; } }
  return best;
}
export function townName(lat: number, lon: number): string {
  const n = nearest(lat, lon);
  if (!n || (n.city.land && n.km > 150)) { const c = countryAt(lat, lon); return c ? countryName(c) : "At sea"; }
  if (n.city.land !== undefined) { const c = landName(n.city.land, n.city.name), t = c && c !== n.city.name ? `${n.city.name}, ${c}` : n.city.name; return n.km > 6 + Math.sqrt(n.city.pop) * 0.5 ? `Near ${t}` : t; }
  const state = STATES[n.city.state] ?? n.city.state;
  if (n.city.state === "DC") return "Washington, D.C.";
  return n.km > 10 + Math.sqrt(n.city.pop) * 0.7 ? `Near ${n.city.name}, ${state}` : `${n.city.name}, ${state}`;
}
export function match(text: string, lat: number, lon: number): City[] {
  if (/\d/.test(text)) return [];
  const q = text.toLowerCase().normalize("NFD").replace(/[^a-z ]+/g, "").trim();
  if (q.length < 2) return [];
  const flat = (t: string) => t.toLowerCase().normalize("NFD").replace(/[^a-z ]+/g, ""), hits = [...list, ...abroad].filter((c) => { const n = flat(c.name); return n.startsWith(q) || flat(`${c.name} ${placeOf(c)}`).startsWith(q) || (!!c.state && flat(`${c.name} ${c.state}`).startsWith(q)) || (!!c.note && n.replace(/^(the|great) /, "").startsWith(q)); });
  // A famous sight counts as much as a large city.
  const weight = (c: City) => (c.note ? 900 : c.pop);
  return hits.sort((a, b) => weight(b) - weight(a) || away(a, lat, lon) - away(b, lat, lon)).slice(0, 5);
}

export function inUsa(lat: number, lon: number): boolean {
  if (lat > 51 && lat < 71.6 && lon < -129.9 && lon > -170) return true;
  if (lat > 18.8 && lat < 22.4 && lon < -154.7 && lon > -160.3) return true;
  if (lat > 49.4 || lat < 24.4 || lon > -66.9 || lon < -124.9) return false;
  // Rough outline of the northern border east of the Lakes, and of the southern one.
  if (lat > 45.02 && lon > -83 && lon < -71) return false;
  if (lat > 43.6 && lon > -82.4 && lon < -76.5) return false;
  if (lat > 47.5 && lon > -69) return false;
  if (lat < 31.3 && lon < -108.2) return lon < -114.8 ? false : lat > 31.33;
  if (lat < 32.5 && lon < -117.2) return false;
  if (lat < 25.8 && lon < -97.2) return false;
  if (lat < 29 && lon < -101.5) return false;
  return true;
}
