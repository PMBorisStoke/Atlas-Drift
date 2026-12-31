import type { Sight } from "./sights";
import type { Stop, Trip } from "./trips";
import type { Tour } from "./tour";

/** Something that really happened at a spot, whether or not anything there says so. Ghost stories are kept apart and called legends. */
export interface Tale extends Stop { tale: string; kind: string }

const KINDS: [key: string, title: string, label: string][] = [
  ["m", "Mysteries", "Mystery"], ["h", "Hidden history", "Hidden history"], ["d", "Disasters", "Disaster"], ["z", "The Zodiac case", "Unsolved case"], ["r", "Jack the Ripper", "Unsolved case"], ["g", "Ghost tour stops", "Ghost tour stop"],
];
let all: Tale[] = [];
/** Reads the stories, one to a line: kind (with ~ after it where the spot is approximate), year, name, place, latitude, longitude, article, text and, where the nearest street will not do, where to stand: latitude, longitude, heading, pitch. */
export const tellTales = (base: string): Promise<void> => (told ??= read(base));
let told: Promise<void> | null = null;
async function read(base: string): Promise<void> {
  try {
    const r = await fetch(`${base}data/stories.txt`); if (!r.ok) throw new Error(String(r.status));
    all = (await r.text()).split("\n").filter(Boolean).map((l) => {
      const [mark, year, name, place, lat, lon, page, text, view] = l.split("|"), kind = mark[0], tale = mark[1] ? `${text} The spot is approximate.` : text, at: [number, number] = [Number(lat), Number(lon)];
      return { kind, name, note: `${KINDS.find((k) => k[0] === kind)![2]}, ${kind === "g" ? "" : `${year}, `}${place}`, lat: at[0], lon: at[1], page, tale, aim: [...at, 2.4], view: view ? view.split(",").map(Number) as Stop["view"] : undefined };
    });
  } catch { told = null; /* the world does without them, until asked again */ }
}
const metres = (t: Sight, lat: number, lon: number) => { const d = Math.abs(t.lon - lon); return Math.hypot(t.lat - lat, Math.min(d, 360 - d) * Math.cos((lat * Math.PI) / 180)) * 111320; };
/** Those within a distance in metres, the closest first. */
export const nearby = (lat: number, lon: number, far: number): Tale[] => all.map((t) => ({ t, d: metres(t, lat, lon) })).filter((q) => q.d < far).sort((a, b) => a.d - b.d).map((q) => q.t);
export const byKind = (): [string, Tale[]][] => KINDS.map(([k, title]): [string, Tale[]] => [title, all.filter((t) => t.kind === k)]).filter((g) => g[1].length);
/** Those with the words typed in their name or place. */
export function talesOf(text: string): Tale[] {
  const flat = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/['’.]/g, ""), words = flat(text).split(/[^a-z0-9]+/).filter(Boolean);
  if (words.join("").length < 4) return [];
  return all.filter((t) => { const n = flat(`${t.name} ${t.page} ${KINDS.find((k) => k[0] === t.kind)![1]}`).split(/[^a-z0-9]+/); return words.every((w) => n.some((k) => k.startsWith(w))); }).slice(0, 5);
}
const TRIPS: [string, string, string[]][] = [
  ["Unsolved mysteries", "Around the world", ["D. B. Cooper's ransom money", "The Marfa lights", "The lost colony of Roanoke", "The Gardner Museum theft", "The lost lighthouse keepers", "The children of Hamelin", "Dyatlov Pass", "The lost tomb of Alexander", "The Somerton Man"]],
  ["History most people walk past", "Ordinary streets where something happened", ["Where the Chicago fire began", "The Iroquois Theatre fire", "The Triangle factory fire", "The Wall Street bombing", "The Great Molasses Flood", "The Broad Street pump", "The London beer flood", "The train through the wall", "Where Caesar was killed", "The wrong turn that led to war"]],
  ["Famous ghost tour stops", "Legends, and what is really known", ["Farnsworth House", "Sachs Covered Bridge", "Proctor's Ledge", "Sorrel-Weed House", "Colonial Park Cemetery", "The LaLaurie mansion", "Lafitte's Blacksmith Shop", "The Stanley Hotel", "Whaley House", "Greyfriars Kirkyard"]],
  ["The Zodiac case", "Northern California, 1968 and 1969", ["Zodiac: Lake Herman Road", "Zodiac: Blue Rock Springs", "Zodiac: Lake Berryessa", "Zodiac: Presidio Heights"]],
];
export function taleTrips(): (Trip | Tour)[] {
  const trips = TRIPS.map(([name, note, list]): Trip | null => { const stops = list.flatMap((n) => all.find((t) => t.name === n) ?? []); return stops.length ? { name, note: `${note}: ${stops.length} stops`, trip: name, lat: stops[0].lat, lon: stops[0].lon, stops } : null; }).filter((t) => t !== null);
  const walk = all.filter((t) => t.kind === "r");
  return walk.length ? [...trips, { name: "Jack the Ripper's Whitechapel", note: `London, 1888: a walk of ${walk.length} stops, with the streets as they are today`, lat: walk[0].lat, lon: walk[0].lon, stops: walk }] : trips;
}
