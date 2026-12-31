import type { Sight } from "./sights";
import type { Tour } from "./tour";
import type { City } from "./where";

/** A stop with the exact spot to stand on when the sight itself is not it: heading and pitch in degrees. */
export interface Stop extends Sight { view?: [number, number, number, number] }
export interface Trip extends Tour { trip: string; stops: Stop[] }

const s = (name: string, note: string, lat: number, lon: number, page = name, view?: Stop["view"]): Stop => ({ name, note, lat, lon, page, view });
const PARKS: Stop[] = [
  s("Old Faithful", "Geyser in Yellowstone", 44.46045, -110.82815, "Old Faithful", [44.4594, -110.8288, 20, 4]),
  s("Grand Canyon", "Mather Point, on the South Rim", 36.0618, -112.1077, "Grand Canyon", [36.06195, -112.10755, 20, -8]),
  s("Yosemite Valley", "Tunnel View: El Capitan, Half Dome and Bridalveil Fall", 37.7156, -119.677, "Tunnel View", [37.71563, -119.67697, 72, 3]),
  s("Delicate Arch", "Free-standing arch in Utah", 38.74347, -109.49929),
  s("Bryce Canyon", "Sunset Point, above the hoodoos", 37.6229, -112.1661, "Bryce Canyon National Park", [37.62275, -112.16565, 75, -12]),
  s("Zion Canyon", "Court of the Patriarchs", 37.2375, -112.9577, "Zion National Park", [37.2375, -112.9577, 282, 9]),
  s("Carlsbad Cavern", "The Natural Entrance: walk in", 32.17708, -104.44103, "Carlsbad Caverns National Park"),
];
/** Journeys with a thread, told in order. Places marked by tradition are described as such in their stories. */
const TRIPS: [string, string, Stop[]][] = [
  ["The Holy Land", "In the footsteps of Jesus", [
    s("Church of the Nativity", "Birthplace of Jesus by tradition", 31.70432, 35.20735), s("Basilica of the Annunciation", "Nazareth", 0, 0), s("Qasr el Yahud", "Baptism site on the Jordan", 0, 0, "Al-Maghtas"),
    s("Capernaum", "His home by the Sea of Galilee", 0, 0), s("Mount of Beatitudes", "Hill of the Sermon on the Mount", 0, 0), s("Western Wall", "What remains of the Temple's enclosure", 0, 0),
    s("Garden of Gethsemane", "Where he prayed on the last night", 0, 0, "Gethsemane"), s("Church of the Holy Sepulchre", "Crucifixion and empty tomb", 0, 0), s("Mount of Olives", "Hill of the Ascension", 0, 0)]],
  ["Ancient Rome", "The heart of the empire", [
    s("Colosseum", "Amphitheatre", 0, 0), s("Roman Forum", "Centre of public life", 41.89246, 12.48533, "Roman Forum", [41.8923, 12.4858, 300, 5]), s("Trajan's Column", "The Dacian wars, carved in a spiral", 41.89583, 12.48434), s("Pantheon", "Temple with the great dome", 0, 0, "Pantheon, Rome"),
    s("Circus Maximus", "Chariot races for 150,000", 41.88611, 12.48511, "Circus Maximus", [41.8852, 12.4853, 20, 3]), s("Castel Sant'Angelo", "Tomb of Hadrian", 41.90306, 12.46628, "Castel Sant'Angelo", [41.90165, 12.46645, 0, 8]), s("Pompeii", "Roman city buried by Vesuvius", 0, 0)]],
  ["National parks of the West", "Canyons, geysers, arches and a cave", PARKS],
];
export const PAGE: Record<string, string> = { "Petra Treasury": "Al-Khazneh", "Petra Monastery": "Ad Deir", "Karnak Temple Complex": "Karnak", "Garden of Gethsemane": "Gethsemane", "Qasr el Yahud": "Al-Maghtas", Pantheon: "Pantheon, Rome", "Duomo di Firenze": "Florence Cathedral", "Versailles Palace": "Palace of Versailles", "Louvre Museum": "Louvre", "Great Wall at Mutianyu": "Mutianyu", "Piazza San Marco": "Piazza San Marco", "Shibuya Scramble Crossing": "Shibuya Crossing" };
const HOME: Stop[] = [
  ...PARKS, s("Lincoln Memorial", "Washington, D.C.", 38.88927, -77.05018), s("Statue of Liberty", "New York", 40.68925, -74.04451), s("Times Square", "New York", 40.758, -73.98556),
  s("Golden Gate Bridge", "San Francisco", 37.8078, -122.4751), s("Space Needle", "Seattle", 47.62051, -122.3493), s("Gateway Arch", "St. Louis", 38.62457, -90.18476), s("Independence Hall", "Philadelphia", 39.94889, -75.15002),
];

/** The journeys, each stop placed where the list of famous sights has it. */
export function trips(known: City[]): Trip[] {
  return TRIPS.map(([name, note, list]) => {
    const stops = list.map((p) => { const k = p.lat ? null : known.find((c) => c.note && c.name === p.name); return k ? { ...p, lat: k.lat, lon: k.lon } : p; }).filter((p) => p.lat);
    return { name, note: `${note}: ${stops.length} stops`, trip: name, lat: stops[0].lat, lon: stops[0].lon, stops };
  });
}
/** A famous sight picked by chance, none of the last twenty again. */
export function anywhere(known: City[]): Stop {
  const all = [...HOME, ...known.filter((c) => c.note).map((c): Stop => ({ name: c.name, note: c.note!, lat: c.lat, lon: c.lon, page: PAGE[c.name] ?? c.name }))];
  let had: string[] = []; try { had = JSON.parse(localStorage.getItem("atlas-been") ?? "[]") as string[]; } catch { /* private browsing */ }
  const left = all.filter((p) => !had.includes(p.name)), p = left[Math.floor(Math.random() * left.length)] ?? all[0];
  try { localStorage.setItem("atlas-been", JSON.stringify([...had, p.name].slice(-20))); } catch { /* private browsing */ }
  return p;
}
