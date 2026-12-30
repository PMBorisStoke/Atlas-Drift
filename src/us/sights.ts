export interface Sight { name: string; note: string; lat: number; lon: number }

/** What an article is about, when it is not somewhere to go and look at. */
const DULL = /\b(city|cities|town|village|borough|county|neighbou?rhood|census|unincorporated|community|metropolitan|company|corporation|newspaper|radio|television|channel|airline|school district|high school|bank |murder|shooting|attack|riot|crash|accident|disaster|fire in|event|festival|season|team|franchise|club|band|person|politician|agency|organi[sz]ation|union|law firm|publisher|magazine|railway line|rapid transit|bus |route|highway|interstate|expressway|street in|avenue in|road in|subway|train station|metro station|station on|district of|ward|constituency|diocese|hospital|broadcast|department store chain|brand|website|film|song|album|book)\b/i;
const cut = (s: string) => (s.length > 90 ? `${s.slice(0, 87).replace(/\s\S*$/, "")}…` : s);

const kept = new Map<string, Promise<Sight[]>>();
/** The best known places within a few miles: those that other encyclopedia articles link to most. */
export function sights(lat: number, lon: number): Promise<Sight[]> {
  const key = `${lat.toFixed(1)},${lon.toFixed(1)}`;
  let p = kept.get(key);
  if (!p) kept.set(key, p = (async () => {
    const got: Sight[] = [];
    for (const km of [12, 60]) {
      const q = new URLSearchParams({ action: "query", format: "json", formatversion: "2", origin: "*", generator: "search", gsrsearch: `nearcoord:${km}km,${lat.toFixed(3)},${lon.toFixed(3)}`, gsrsort: "incoming_links_desc", gsrlimit: "100", prop: "coordinates|description", colimit: "100" });
      const r = await fetch(`https://en.wikipedia.org/w/api.php?${q}`, { signal: AbortSignal.timeout(9000) });
      const j = await r.json() as { query?: { pages: { title: string; index: number; description?: string; coordinates?: { lat: number; lon: number }[] }[] } };
      for (const a of (j.query?.pages ?? []).sort((m, n) => m.index - n.index)) {
        const c = a.coordinates?.[0], d = a.description ?? "";
        if (!c || !d || DULL.test(d) || /,\s[A-Z][a-z]+$/.test(a.title) || got.some((s) => s.name === a.title)) continue;
        got.push({ name: a.title.replace(/ \([^)]*\)$/, ""), note: cut(d[0].toUpperCase() + d.slice(1)), lat: c.lat, lon: c.lon });
      }
      if (got.length >= 12) break;
    }
    return got.slice(0, 40);
  })());
  p.catch(() => kept.delete(key));
  return p;
}

/** Looks up any address or place in the country. */
export async function find(text: string, lat: number, lon: number): Promise<Sight[]> {
  const q = new URLSearchParams({ q: text, limit: "7", lang: "en", lat: lat.toFixed(2), lon: lon.toFixed(2), zoom: "8", location_bias_scale: "0.4" });
  const r = await fetch(`https://photon.komoot.io/api/?${q}`, { signal: AbortSignal.timeout(8000) });
  const j = await r.json() as { features: { geometry: { coordinates: [number, number] }; properties: Record<string, string> }[] };
  return j.features.filter((f) => f.properties.countrycode === "US").map((f) => {
    const p = f.properties, street = [p.housenumber, p.street].filter(Boolean).join(" ");
    return { name: p.name || street || p.city, note: [p.name ? street : "", p.city && p.city !== p.name ? p.city : "", p.state].filter(Boolean).join(", "), lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] };
  }).filter((s) => s.name);
}
