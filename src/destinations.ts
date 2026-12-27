import { PLACES } from "./places";
import type { Place } from "./ui/menu";

export interface Destination {
  id: string;
  name: string;
  region: string;
  lat: number;
  lon: number;
  tz: string;
  path: string;
  kind: "gettysburg" | "town";
  look?: "gettysburg" | "adobe" | "clapboard" | "brick" | "mixed";
  start: { x: number; z: number; heading: number; pitch: number };
  places: [string, Place[]][];
  bbox: [number, number, number, number];
}

export const GETTYSBURG: Destination = {
  id: "gettysburg",
  name: "Gettysburg",
  region: "Gettysburg, Pennsylvania",
  lat: 39.8309,
  lon: -77.2311,
  tz: "America/New_York",
  path: "data/",
  kind: "gettysburg",
  look: "gettysburg",
  start: { x: -18.5, z: 29, heading: 36, pitch: 4 },
  places: PLACES,
  bbox: [-77.26354, 39.78114, -77.20969, 39.85493],
};

export async function loadDestinations(base: string): Promise<Destination[]> {
  const list: Destination[] = [GETTYSBURG];
  try {
    const r = await fetch(`${base}data/towns.json`);
    if (!r.ok) return list;
    const towns = await r.json() as Omit<Destination, "places" | "kind">[] & { places?: Place[] }[];
    for (const t of towns) {
      const man = await fetch(`${base}${t.path}manifest.json`).then((x) => x.ok ? x.json() : t).catch(() => t);
      const spots: Place[] = (man.places ?? t.places ?? []).map((p: Place) => p);
      list.push({
        id: t.id, name: t.name, region: t.region, lat: t.lat, lon: t.lon, tz: t.tz, path: t.path,
        kind: "town", look: man.look ?? t.look ?? "mixed", start: man.start ?? t.start, places: [["Places", spots]],
        bbox: (man.bbox ?? t.bbox) as [number, number, number, number],
      });
    }
  } catch { /* Gettysburg still walks if the town list cannot load */ }
  return list;
}
