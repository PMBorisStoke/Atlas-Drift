/** Towns of the country with their state: for naming where the visitor is, setting the clock, and searching without a network. */
export interface City { name: string; state: string; lat: number; lon: number; pop: number }

export const STATES: Record<string, string> = { AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming" };

let list: City[] = [];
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
const away = (c: City, lat: number, lon: number) => Math.hypot((c.lat - lat) * 111, (c.lon - lon) * 111 * Math.cos((lat * Math.PI) / 180));
/** The town a point most likely belongs to: near ones win, and large ones reach further. */
export function nearest(lat: number, lon: number): { city: City; km: number } | null {
  let best: { city: City; km: number } | null = null, score = 1e9;
  for (const c of list) { if (Math.abs(c.lat - lat) > 2) continue; const km = away(c, lat, lon), s = km / (1 + Math.sqrt(c.pop) * 0.12); if (s < score) { score = s; best = { city: c, km }; } }
  return best;
}
export function townName(lat: number, lon: number): string {
  const n = nearest(lat, lon);
  if (!n) return "United States";
  const state = STATES[n.city.state] ?? n.city.state;
  if (n.city.state === "DC") return "Washington, D.C.";
  return n.km > 10 + Math.sqrt(n.city.pop) * 0.7 ? `Near ${n.city.name}, ${state}` : `${n.city.name}, ${state}`;
}
export function match(text: string, lat: number, lon: number): City[] {
  if (/\d/.test(text)) return [];
  const q = text.toLowerCase().replace(/[^a-z ]+/g, " ").trim();
  if (q.length < 2) return [];
  const hits = list.filter((c) => { const n = `${c.name} ${STATES[c.state] ?? ""}`.toLowerCase(), m = `${c.name} ${c.state}`.toLowerCase(); return n.startsWith(q) || m.startsWith(q); });
  return hits.sort((a, b) => b.pop - a.pop || away(a, lat, lon) - away(b, lat, lon)).slice(0, 4);
}

const E = "America/New_York", C = "America/Chicago", M = "America/Denver", P = "America/Los_Angeles";
/** Time zone by state, with the split states divided roughly where the line runs. */
export function zone(lat: number, lon: number): string {
  const s = nearest(lat, lon)?.city.state ?? "";
  if (s === "AZ") return "America/Phoenix";
  if (s === "HI" || (!s && lat < 23 && lon < -150)) return "Pacific/Honolulu";
  if (s === "AK" || lon < -130) return "America/Anchorage";
  if (/^(CA|NV|WA)$/.test(s) || (s === "OR" && lon < -117.2) || (s === "ID" && lat > 45.5)) return P;
  if (/^(CO|MT|NM|UT|WY|ID|OR)$/.test(s) || (/^(ND|SD|NE|KS)$/.test(s) && lon < (s === "KS" ? -101.5 : -101)) || (s === "TX" && lon < -104.9)) return M;
  if (/^(AL|AR|IL|IA|KS|LA|MN|MS|MO|NE|ND|OK|SD|TX|WI)$/.test(s) || (s === "FL" && lon < -85.1) || (s === "KY" && lon < -86.2) || (s === "TN" && lon < -85.2) || (s === "IN" && (lon < -86.9 && (lat > 41 || lat < 38.5)))) return C;
  return s ? E : lon < -115 ? P : lon < -102 ? M : lon < -86 ? C : E;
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
