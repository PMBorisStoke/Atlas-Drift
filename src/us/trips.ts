import type { Sight } from "./sights";
import type { Tour } from "./tour";
import type { City } from "./where";

/** A stop with the exact spot to stand on when the sight itself is not it: heading and pitch in degrees. */
export interface Stop extends Sight {
  view?: [number, number, number, number];
  /** what to look at: where it is and how high above the ground the pin hangs, and its own name when it has one; null where the whole view is the sight */ aim?: [number, number, number, string?] | null;
  /** one or two sentences on what one sees from here */ see?: string;
}
export interface Trip extends Tour { trip: string; stops: Stop[] }

const s = (name: string, note: string, lat: number, lon: number, page = name, view?: Stop["view"]): Stop => ({ name, note, lat, lon, page, view, ...LOOK[name] });
/** Where to stand, what to look at and what it is, for every stop of a trip and the sights offered by chance. Each view was checked on screen. */
const LOOK: Record<string, Pick<Stop, "view" | "aim" | "see">> = {
  "Church of the Nativity": { view: [31.70438, 35.206955, 97, 1], aim: [31.704365, 35.207084, 1.6, "Door of Humility"], see: "The small dark opening is the Door of Humility, the only way in from the square. Walk up to it and go inside: a silver star in the cave under the altar marks the spot." },
  "Basilica of the Annunciation": { view: [32.7015, 35.2985, 314, 12], aim: [32.70199, 35.29791, 40], see: "The tall lantern dome stands over a small cave, by tradition the home of Mary, where the angel told her she would have a son." },
  "Qasr el Yahud": { view: [31.83815, 35.5475, 60, -4], aim: [31.8383, 35.5479, 0.5, "River Jordan"], see: "The narrow river is the Jordan. By tradition John baptized Jesus here. The far bank is the country of Jordan." },
  Capernaum: { view: [32.88083, 35.57521, 36, 3], aim: [32.88105, 35.5754, 6, "The white synagogue"], see: "The columns belong to a synagogue of white limestone, built a few centuries after Jesus. By tradition it stands where he taught." },
  "Mount of Beatitudes": { aim: [32.88075, 35.55594, 15, "Church of the Beatitudes"], see: "The domed church has eight sides, one for each blessing in the Sermon on the Mount. Turn around for the Sea of Galilee below." },
  "Western Wall": { see: "The great wall ahead held up the platform of the Temple that Jesus knew. The largest stones, at the bottom, are from the time of Herod." },
  "Garden of Gethsemane": { view: [31.77953, 35.23926, 84, 2], aim: [31.7796, 35.23967, 4], see: "The olive trees behind the fence are the garden. The Church of All Nations beside it stands over the rock where, by tradition, Jesus prayed." },
  "Church of the Holy Sepulchre": { see: "Behind these two doorways, one of them walled up, lie Golgotha and the tomb. Walk up to the open door to go inside." },
  "Mount of Olives": { aim: [31.77805, 35.23525, 30, "Dome of the Rock"], see: "You stand on the mount and look across the valley to the Old City of Jerusalem. The gold dome marks the platform where the Temple stood." },
  Colosseum: { aim: [41.89026, 12.49238, 46], see: "Fifty thousand people watched gladiators here. The high outer wall survives on this side; the rest fell in earthquakes." },
  "Trajan's Column": { aim: [41.895808, 12.484272, 26], see: "The band that winds up the column tells of the emperor's two wars in what is now Romania. It is about 200 metres long." },
  "Roman Forum": { aim: null, see: "Temples, courts and speakers' platforms stood around this open ground, the middle of Roman life for a thousand years." },
  Pantheon: { see: "Sixteen granite columns carry the porch. Behind it is a dome nearly 1,900 years old. Walk up to the door to go inside." },
  "Circus Maximus": { aim: null, see: "The long green hollow is the race track. Chariots went round it seven times, with the emperor's palace on the hill above." },
  "Castel Sant'Angelo": { aim: [41.90306, 12.46628, 38], see: "The great drum was built as the tomb of the emperor Hadrian. The popes later made it their fortress." },
  Pompeii: { view: [40.74938, 14.484819, 337, 3], aim: [40.74995, 14.48451, 7, "Temple of Jupiter"], see: "This is the forum, the main square. The Temple of Jupiter stands at its far end, and behind it Vesuvius, which buried the town in the year 79." },
  "Old Faithful": { see: "The low mound ahead is the geyser. It throws boiling water 100 to 180 feet high, about every hour and a half." },
  "Grand Canyon": { aim: null, see: "The canyon ahead is about 10 miles across and a mile deep. The Colorado River runs at the bottom." },
  "Yosemite Valley": { aim: null, see: "El Capitan is the cliff on the left, Half Dome is far back in the middle, and Bridalveil Fall drops on the right." },
  "Delicate Arch": { see: "The arch is about 46 feet high at its opening. Rain and frost are still wearing it away." },
  "Bryce Canyon": { aim: null, see: "This great bowl is full of thin stone towers called hoodoos. They are too slender for the height map, so what you see here are the slopes they stand on." },
  "Zion Canyon": { aim: null, see: "The three great peaks ahead are the Court of the Patriarchs: Abraham, Isaac and Jacob." },
  "Carlsbad Cavern": { see: "The dark mouth ahead is the natural entrance. The trail winds down into it: keep walking and you are inside the cave." },
};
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
  const all = [...HOME, ...known.filter((c) => c.note).map((c): Stop => ({ name: c.name, note: c.note!, lat: c.lat, lon: c.lon, page: PAGE[c.name] ?? c.name, ...LOOK[c.name] }))];
  let had: string[] = []; try { had = JSON.parse(localStorage.getItem("atlas-been") ?? "[]") as string[]; } catch { /* private browsing */ }
  const left = all.filter((p) => !had.includes(p.name)), p = left[Math.floor(Math.random() * left.length)] ?? all[0];
  try { localStorage.setItem("atlas-been", JSON.stringify([...had, p.name].slice(-20))); } catch { /* private browsing */ }
  return p;
}
