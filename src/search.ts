export interface SearchHit {
  name: string;
  detail: string;
  lng: number;
  lat: number;
}

export async function searchPlaces(query: string): Promise<SearchHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const nominatim = await tryNominatim(q);
  if (nominatim.length) return nominatim;
  return tryPhoton(q);
}

async function tryPhoton(q: string): Promise<SearchHit[]> {
  try {
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6`;
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      features?: Array<{
        geometry?: { coordinates?: [number, number] };
        properties?: { name?: string; city?: string; country?: string; state?: string; street?: string };
      }>;
    };
    return (data.features ?? [])
      .map((f) => {
        const coords = f.geometry?.coordinates;
        if (!coords) return null;
        const p = f.properties ?? {};
        const name = p.name || p.street || "Place";
        const detail = [p.city, p.state, p.country].filter(Boolean).join(", ");
        return { name, detail, lng: coords[0], lat: coords[1] };
      })
      .filter((x): x is SearchHit => Boolean(x));
  } catch {
    return [];
  }
}

async function tryNominatim(q: string): Promise<SearchHit[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(6000) });
  if (!res.ok) return [];
  const data = (await res.json()) as Array<{
    display_name: string;
    lon: string;
    lat: string;
    name?: string;
  }>;
  return data.map((row) => {
    const parts = row.display_name.split(",").map((s) => s.trim());
    return {
      name: row.name || parts[0] || "Place",
      detail: parts.slice(1, 4).join(", "),
      lng: Number(row.lon),
      lat: Number(row.lat),
    };
  });
}
