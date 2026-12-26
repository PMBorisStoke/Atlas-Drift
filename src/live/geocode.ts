import { getJSON } from "./net";
import { inUS, parseCoords } from "./frame";

export interface Hit { name: string; note: string; lat: number; lon: number }

let lastNom = 0;

/** Address, town, landmark or coordinates anywhere in the United States. */
export async function searchUS(query: string): Promise<Hit[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const coords = parseCoords(q);
  if (coords) {
    if (!inUS(coords.lat, coords.lon)) return [];
    return [{ name: `${coords.lat.toFixed(5)}, ${coords.lon.toFixed(5)}`, note: "Coordinates", lat: coords.lat, lon: coords.lon }];
  }
  const census = await censusSearch(q).catch(() => [] as Hit[]);
  if (census.length) return census;
  return nominatim(q);
}

async function censusSearch(q: string): Promise<Hit[]> {
  if (!/\d/.test(q)) return [];
  const url = `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?${new URLSearchParams({ address: q, benchmark: "Public_AR_Current", format: "json" })}`;
  const json = await getJSON<{ result?: { addressMatches?: { matchedAddress: string; coordinates: { x: number; y: number } }[] } }>(url);
  return (json.result?.addressMatches ?? []).slice(0, 5).map((m) => ({
    name: title(m.matchedAddress), note: "Address", lat: m.coordinates.y, lon: m.coordinates.x,
  })).filter((h) => inUS(h.lat, h.lon));
}

async function nominatim(q: string): Promise<Hit[]> {
  const wait = 1100 - (Date.now() - lastNom);
  if (wait > 0) await new Promise((ok) => setTimeout(ok, wait));
  lastNom = Date.now();
  const url = `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q, format: "json", addressdetails: "0", countrycodes: "us", limit: "6" })}`;
  const rows = await getJSON<{ display_name: string; lat: string; lon: string; type: string; class: string }[]>(url, { headers: { Accept: "application/json" } });
  return rows.map((r) => ({
    name: r.display_name.split(",").slice(0, 2).join(",").trim(),
    note: r.display_name.split(",").slice(2, 4).join(",").trim() || r.type,
    lat: Number(r.lat), lon: Number(r.lon),
  })).filter((h) => inUS(h.lat, h.lon));
}

const title = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\b(Nw|Ne|Sw|Se|Dc)\b/g, (w) => w.toUpperCase());
