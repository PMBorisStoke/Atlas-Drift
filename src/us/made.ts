import type { Tags } from "./data";
import { ARCHES } from "./arches";
import { TOMBS } from "./petra";
import { FRONTS } from "./fronts";
import { castor, faustina, phocas, pompeii, saturn } from "./rome";

/** Famous works the map holds only as a point or leaves out, put together from published measurements.
 *  Every piece is an upright solid: centre (metres east and south of the anchor), width, depth, turn in degrees, bottom, top, colour, roof. */
export interface Piece3 { x: number; z: number; w: number; d: number; turn: number; min: number; top: number; rgb: string; n?: number; roof?: string; /** height of that roof */ rise?: number; /** pieces with the same mark stand on the ground together, apart from the rest */ set?: string }
export interface Made { id: string; lat: number; lon: number; name: string; pieces?: Piece3[]; /** drawn by a form of its own in sculpt.ts: name, height, width on the ground, turn in degrees */ form?: [string, number, number, number, number?]; rgb?: string; /** the building on the map whose floor it shares */ own?: string; /** the map's own rough version */ instead?: string[]; /** metres around it without trees */ clear?: number }

const rad = Math.PI / 180;
/** Stonehenge as it stands: numbered sarsens (Petrie's numbers) at twelve degree steps from the north-east axis, 4.1 m high, and the horseshoe of trilithons. */
function henge(): Piece3[] {
  const out: Piece3[] = [], R = 15.2, axis = 49.9, rgb = "9a978c", at = (deg: number, r: number) => ({ x: Math.sin(deg * rad) * r, z: -Math.cos(deg * rad) * r });
  for (const n of [1, 2, 3, 4, 5, 6, 7, 10, 11, 16, 21, 22, 23, 27, 28, 29, 30]) { const a = axis + n * 12 - 6; out.push({ ...at(a, R), w: n === 11 ? 1.2 : 2.1, d: 1.1, turn: a, min: 0, top: n === 11 ? 2.6 : 4.1, rgb }); }
  for (const n of [1, 2, 4, 6, 21, 30]) { const a = axis + n * 12; out.push({ ...at(a, R - 0.1), w: 3.3, d: 1, turn: a, min: 4.1, top: 4.85, rgb }); }
  for (const [mid, h, up] of [[112, 5.3, 3], [172, 5.7, 3], [229.9, 6.7, 1], [288, 5.7, 3], [348, 5.1, 1]] as const) {
    const c = at(mid, 6.8), u = [Math.cos(mid * rad), Math.sin(mid * rad)];
    for (const s of [-1, 1]) if (up & (s < 0 ? 1 : 2)) out.push({ x: c.x + u[0] * s * 1.45, z: c.z + u[1] * s * 1.45, w: 2.2, d: 1.2, turn: mid, min: 0, top: h, rgb });
    if (up === 3) out.push({ ...c, w: 4.8, d: 1.2, turn: mid, min: h, top: h + 1, rgb });
  }
  return out;
}
/** Christ the Redeemer: 30 m tall on an 8 m pedestal, arms 28 m from hand to hand, facing east over the bay. */
const christ = (): Piece3[] => {
  const rgb = "d9d6cb", b = (x: number, z: number, w: number, d: number, min: number, top: number, n = 4, roof?: string, c = rgb): Piece3 => ({ x, z, w, d, turn: 84, min, top, rgb: c, n, roof });
  return [b(0, 0, 9, 9, 0, 8, 4, undefined, "5d5a55"), b(0, 0, 7.6, 6.6, 8, 14, 8), b(0, 0, 6.8, 5.8, 14, 21, 8), b(0, 0, 6.6, 5.2, 21, 27.5, 8), b(0, 0, 7.6, 4.4, 27.5, 33.4, 8),
    b(0, 0, 28, 2.1, 30.6, 32.6), b(0, 0, 18, 2.8, 28.6, 32.8), b(0, 0, 11, 3.4, 26.5, 33), b(0, 0, 1.9, 1.9, 33.4, 34.4, 8), b(0, 0, 3, 3.3, 34.3, 38, 10, "dome")];
};
/** New York New York's Statue of Liberty: 46 m from the street to the torch. */
function liberty(): Piece3[] {
  const g = "7fa898", t = "cdbb98", b = (x: number, z: number, w: number, d: number, min: number, top: number, n = 4, rgb = g, roof?: string): Piece3 => ({ x, z, w, d, turn: 0, min, top, rgb, n, roof });
  return [b(0, 0, 13, 13, 0, 5, 4, t), b(0, 0, 9, 9, 5, 15, 4, t), b(0, 0, 10, 10, 15, 16, 4, t), b(0, 0, 6.4, 6.8, 16, 23, 10), b(0, 0, 5.6, 6.2, 23, 30, 10), b(0, 0, 4.4, 5.6, 30, 34.6, 10), b(0, 0, 1.5, 1.5, 34.6, 35.4, 8), b(0, 0, 2.5, 2.4, 35.2, 38.4, 10, g, "dome"), b(0, 0, 3.6, 3.6, 37.3, 37.8, 12),
    b(0.3, 2.6, 1.5, 1.5, 32.5, 37, 8), b(0.3, 3, 1.2, 1.2, 37, 42.4, 8), b(0.3, 3, 2, 2, 42.4, 43, 10), b(0.3, 3, 1.1, 1.1, 43, 46, 8, "d9b04a", "dome"), b(1.6, -2.4, 1.2, 3, 27, 31, 4)];
}
/** The Welcome to Fabulous Las Vegas sign: 7.6 m tall, a stretched diamond on two posts under a red star. */
function welcome(): Piece3[] {
  const b = (x: number, w: number, d: number, min: number, top: number, rgb: string, n = 4): Piece3 => ({ x, z: 0, w, d, turn: 0, min, top, rgb, n });
  return [b(-2.3, 0.3, 0.3, 0, 7, "3f5f9a"), b(2.3, 0.3, 0.3, 0, 7, "3f5f9a"), b(0, 4.6, 0.42, 2.1, 2.7, "e8c23c"), b(0, 6, 0.42, 2.7, 3.3, "f2efe6"), b(0, 7.2, 0.42, 3.3, 3.9, "f2efe6"), b(0, 7.8, 0.44, 3.9, 4.6, "c5352c"), b(0, 7.2, 0.42, 4.6, 5.2, "f2efe6"), b(0, 6, 0.42, 5.2, 5.8, "f2efe6"), b(0, 4.6, 0.42, 5.8, 6.3, "e8c23c"), b(0, 1.5, 0.4, 6.3, 7.6, "d23a2e", 8)];
}
/** The citadel by Jaffa Gate: Herod's great tower on the north-east corner, about 22 by 17 m and 20 m high, and the minaret of 1655 at the south-west. The minaret's height is set by eye. */
function citadel(): Piece3[] {
  const rgb = "c8b890", out: Piece3[] = [{ x: 28, z: -31, w: 22, d: 17, turn: 25, min: 0, top: 20, rgb }], c = Math.cos(25 * rad), s = Math.sin(25 * rad), put = (u: number, v: number) => out.push({ x: 28 + u * c - v * s, z: -31 + u * s + v * c, w: 1.2, d: 1.2, turn: 25, min: 20, top: 21.3, rgb });
  for (let u = -10.4; u < 10.5; u += 2.6) { put(u, -7.9); put(u, 7.9); } for (let v = -5.2; v < 6; v += 2.6) { put(-10.4, v); put(10.4, v); }
  const b = (w: number, min: number, top: number, n = 10, roof?: string, rise?: number): Piece3 => ({ x: -37, z: 42, w, d: w, turn: 0, min, top, rgb: "d2c6a6", n, roof, rise });
  return [...out, b(6, 0, 13, 4), b(4, 13, 23.5), b(5.6, 23.5, 24, 12), b(5.8, 24, 25, 12), b(2.8, 25, 29), b(3, 29, 31, 12, "dome", 1.7), b(0.3, 31, 32.4, 6)];
}
export const MADE: Made[] = [
  { id: "liberty", lat: 40.689252, lon: -74.044534, name: "Statue of Liberty", form: ["liberty", 93, 11, 147], rgb: "86ab99", own: "901ab1bd-6c20-4da2-b411-e1141adcfa9c" },
  { id: "citadel", lat: 31.7761, lon: 35.2281, name: "Tower of David", pieces: citadel() },
  ...FRONTS.map(([id, , lat, lon, turn, wide, h, own, instead]): Made => ({ id, lat, lon, name: "", form: ["front", h, wide, turn], rgb: "ddd2bf", own, instead })),
  { id: "severus", lat: 41.892834, lon: 12.484739, name: "Arch of Septimius Severus", form: ["triumph", 20.9, 23.3, -53.9], rgb: "ddd2bf", instead: ["1593ffbb-b20f-42c5-9480-8e79fdc6f8b5"] },
  { id: "titus", lat: 41.890673, lon: 12.488585, name: "Arch of Titus", form: ["triumph", 15.4, 13.5, -67.4], rgb: "e0d8c8", instead: ["a5df64bb-e258-4011-954e-1e46983532f0"] },
  { id: "constantine", lat: 41.889763, lon: 12.490667, name: "Arch of Constantine", form: ["triumph", 21, 25.9, 12.9], rgb: "ddd3c0", instead: ["a815371f-9848-4bdf-8ca6-c8fa2603d919"] },
  { id: "pompeii", lat: 40.7492, lon: 14.4847, name: "Temple of Jupiter", pieces: pompeii() },
  { id: "saturn", lat: 41.8926, lon: 12.485, name: "Temple of Saturn", pieces: saturn() },
  { id: "faustina", lat: 41.8926, lon: 12.485, name: "Temple of Antoninus and Faustina", pieces: faustina(), instead: ["068fde2a-d656-474a-bd4f-52a4d4822b9d"] },
  { id: "castor", lat: 41.8926, lon: 12.485, name: "Temple of Castor and Pollux", pieces: castor() },
  { id: "phocas", lat: 41.8926, lon: 12.485, name: "Column of Phocas", pieces: phocas() },
  ...TOMBS.map((t): Made => ({ id: t.id, lat: t.lat, lon: t.lon, name: t.name, form: ["tomb", t.h, t.wide, t.turn], rgb: t.rgb, clear: 30, instead: t.instead })),
  ...ARCHES.map((a): Made => ({ id: a.id, lat: a.lat, lon: a.lon, name: a.name, form: ["stone", 40, a.post ? 20 : 12, a.turn], rgb: a.rgb, clear: 34 })),
  { id: "bacchus", lat: 34.006105, lon: 36.203976, name: "Temple of Bacchus", form: ["peristyle", 27, 34, 0], rgb: "c4a07a", clear: 36 },
  { id: "jupiter6", lat: 34.006610, lon: 36.203189, name: "Temple of Jupiter", form: ["six", 25, 30, 0], rgb: "c8a680", clear: 18 },
  { id: "baalcourt", lat: 34.007058, lon: 36.204416, name: "Great Court", pieces: [{ x: -11.6, z: -47.5, w: 92, d: 1.6, turn: -14.4, min: 0, top: 7, rgb: "c4a07a" }, { x: 11.4, z: 47.3, w: 92, d: 1.6, turn: -14.4, min: 0, top: 7, rgb: "c4a07a" }] },
  { id: "apadana", lat: 29.935090, lon: 52.889523, name: "Apadana", form: ["apadana", 20, 112, 0], rgb: "a79f92" }, { id: "nations", lat: 29.936145, lon: 52.889088, name: "Gate of All Nations", form: ["gate", 16.6, 25, 0], rgb: "aaa193" },
  { id: "ramesses", lat: 22.336875, lon: 31.625392, name: "Great Temple of Abu Simbel", form: ["colossi", 30, 38, 0], rgb: "c39a68", instead: ["eebbe888"] },
  { id: "nefertar", lat: 22.337615, lon: 31.626732, name: "Temple of Nefertari", form: ["colossi", 12, 28, 0], rgb: "c39a68", instead: ["cff189a1"] },
  // Fountains Abbey: the tower Abbot Huby built at the end of the north transept, about 1500.
  { id: "huby", lat: 54.110203, lon: -1.581224, name: "Huby's Tower", pieces: [{ x: 0, z: 0, w: 11, d: 11, turn: -10, min: 0, top: 48, rgb: "a9a091" }, ...[8, 19, 29, 38].flatMap((y) => [0, 90, 180, 270].map((a) => ({ x: Math.sin((a + 10) * rad) * 5.2, z: Math.cos((a + 10) * rad) * 5.2, w: 2.6, d: 0.8, turn: -10 + a, min: y, top: y + 6, rgb: "2a2622" })))] },
  { id: "stonehenge", lat: 51.17888, lon: -1.82622, name: "Stonehenge", pieces: henge(), clear: 40 },
  { id: "corcovado", lat: -22.951916, lon: -43.210487, name: "Christ the Redeemer", pieces: christ(), clear: 44 },
  { id: "manger", lat: 31.70452, lon: 35.2069, name: "", clear: 16 }, // the open square before the Church of the Nativity
  ...[27.17335, 27.17365, 27.17395, 27.1742].map((lat, i): Made => ({ id: `charbagh${i}`, lat, lon: 78.04215, name: "", clear: 17 })), // the long pool before the Taj Mahal; its cypresses are planted from the map
  { id: "marienbruecke", lat: 47.55508, lon: 10.74937, name: "", clear: 26 }, // the open view from the bridge to Neuschwanstein
  { id: "sannicolas", lat: 37.18095, lon: -3.59255, name: "", clear: 34 }, // the open terrace facing the Alhambra
  // The front is 49 m wide and 26 m high to the top of the attic; its place is the front of the palace on the map.
  { id: "trevi", lat: 41.901063, lon: 12.483249, name: "Trevi Fountain", form: ["trevi", 31, 4, -19.5], rgb: "e2dac8" },
  { id: "carlsbad", lat: 32.17708, lon: -104.44103, name: "Carlsbad Cavern", form: ["cavemouth", 9.5, 30, 250], rgb: "a99f8b", clear: 20 },
  { id: "eiffel", lat: 48.85826, lon: 2.2945, name: "Eiffel Tower", form: ["eiffel", 330, 125, 45], rgb: "7a6650", instead: ["930b868b-1163-4f10-b7ee-d3e3bf82bf7a"] },
  { id: "eiffel-vegas", lat: 36.112454, lon: -115.17218, name: "Eiffel Tower", form: ["eiffel", 164.6, 62, 45], rgb: "7d6a52", instead: ["c10ba3b7-d94b-460e-a7c0-bf0ff38bb651"] },
  { id: "strat", lat: 36.1474, lon: -115.15552, name: "The Strat", form: ["strat", 350.2, 50, 0], rgb: "d8d2c6", instead: ["d7a1dd64-2498-461b-99c2-a71bf352df89"] },
  { id: "highroller", lat: 36.117402, lon: -115.168127, name: "High Roller", form: ["wheel", 167.6, 158.5, 0], rgb: "e4e6e8" },
  { id: "londoneye", lat: 51.50332, lon: -0.11955, name: "London Eye", form: ["wheel", 135, 120, 3], rgb: "eceeef" },
  { id: "liberty-vegas", lat: 36.10116, lon: -115.17337, name: "Statue of Liberty", pieces: liberty() },
  { id: "welcome", lat: 36.08205, lon: -115.17278, name: "Welcome to Fabulous Las Vegas", pieces: welcome() },
  // The Holy Land. Sizes from published descriptions, places from the map's own outlines.
  { id: "rock", lat: 31.77802, lon: 35.235296, name: "Dome of the Rock", form: ["rock", 35, 53.6, -8.1, 8], rgb: "4a7096", instead: ["43ed5830-761a-4860-b518-99de8d83c613", "28f89ab5-8f5f-348a-89b5-7d8b30902dd7"], clear: 40 },
  { id: "chain", lat: 31.778073, lon: 35.235738, name: "Dome of the Chain", form: ["chain", 11, 5, 0, 6], rgb: "4a7096", instead: ["ff27d048-7bbe-409b-8107-abd4ad304731"], clear: 12 },
  { id: "sepulchre", lat: 31.778463, lon: 35.22952, name: "Church of the Holy Sepulchre", form: ["sepulchre", 35, 4, 0], rgb: "d2c3a2", instead: ["d2784cc2", "ba14f52e"] },
  { id: "sepulchre-front", lat: 31.778274, lon: 35.229793, name: "", form: ["parvis", 14, 1, 0], rgb: "d2c3a2" },
  { id: "aqsa-porch", lat: 31.776549, lon: 35.235547, name: "", form: ["porch", 12, 1, 0], rgb: "cfc3a8" },
  { id: "nations", lat: 31.77928, lon: 35.23977, name: "Church of All Nations", form: ["nations", 19, 14, 0], rgb: "d6c8ab" },
  { id: "magdalene", lat: 31.778915, lon: 35.240858, name: "Church of Mary Magdalene", form: ["magdalene", 30, 8, 0], rgb: "e6dfd0" },
  { id: "beatitudes", lat: 32.880747, lon: 35.555935, name: "", pieces: [{ x: 0, z: 0, w: 16, d: 16, turn: 0, min: 0, top: 12, rgb: "d9d2c4", n: 8 }, { x: 0, z: 0, w: 17, d: 17, turn: 0, min: 12, top: 12.6, rgb: "8a8780", n: 8 }, { x: 0, z: 0, w: 14, d: 14, turn: 0, min: 12.6, top: 19, rgb: "5d6266", n: 24, roof: "dome", rise: 6 }, { x: 0, z: 0, w: 1.6, d: 1.6, turn: 0, min: 18.6, top: 21, rgb: "8a8780", n: 8 }] },
  { id: "annunciation", lat: 32.701993, lon: 35.297915, name: "Basilica of the Annunciation", form: ["annunciation", 55, 18, 0, 8], rgb: "d9cfba", instead: ["26b0555c-2ba6-3f1c-940f-60e3260c10dd"] },
];
/** Outline of one piece, in metres from the anchor. */
export function outline(p: Piece3): [number, number][] {
  const n = p.n ?? 4, c = Math.cos(p.turn * rad), s = Math.sin(p.turn * rad);
  return Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * Math.PI * 2, k = n === 4 ? Math.SQRT1_2 : 0.5, u = Math.cos(a) * p.w * k, v = Math.sin(a) * p.d * k; return [p.x + u * c - v * s, p.z + u * s + v * c] as [number, number]; });
}

/** Cities that lie in ruins: walls stand to about this height, and nothing has a roof. */
const FALLEN: [number, number, number, number][] = [
  [40.7505, 14.4885, 900, 3.2], [40.806, 14.3478, 170, 6], [41.7545, 12.29, 800, 2.6], [41.8923, 12.4853, 190, 2.4], [41.8888, 12.4872, 240, 3], [-13.1635, -72.5452, 380, 2.6], [25.719, 32.6585, 420, 5],
  [31.3156, 35.3537, 380, 2], [37.94, 27.3412, 900, 1.6], [38.4822, 22.501, 260, 1.2], [37.638, 21.6302, 300, 1.2], [32.8808, 35.5752, 90, 1.4], [32.4995, 35.503, 600, 2.5], [32.5, 34.8915, 500, 1.6], [35.2979, 25.1631, 110, 2.4],
  [31.7765, 35.23429, 22, 1.4], [31.7756, 35.2346, 39, 2.4], [31.77512, 35.2349, 22, 2], [31.77535, 35.23645, 88, 1.8], [31.7757, 35.23715, 62, 1.8], // the dig below the Temple Mount: Umayyad palaces, Robinson's Arch, Ophel
  // Jerash, Leptis Magna, Volubilis, Dougga, Timgad, Aphrodisias, Pergamon, Perge, Hierapolis, Palmyra, Baalbek, Paestum, Italica, Byblos: walls of rooms and streets. Persepolis: the floors of its halls.
  [32.2790, 35.8905, 620, 2.2], [32.6378, 14.2935, 750, 2.6], [34.0730, -5.5550, 480, 1.6], [36.4225, 9.2190, 360, 2], [35.4843, 6.4680, 420, 1.4], [37.7090, 28.7240, 560, 1.6], [39.1318, 27.1840, 260, 1.6], [36.9610, 30.8540, 480, 2.2], [37.9270, 29.1270, 420, 2.2], [34.5515, 38.2690, 700, 2],
  [34.0064, 36.2040, 125, 2.6], [40.4200, 15.0056, 330, 0.8], [37.4440, -6.0455, 330, 0.8], [34.1190, 35.6460, 170, 1.4], [29.9350, 52.8903, 290, 0.45], [38.4853, 22.5030, 60, 1.2], [51.6968, -2.6768, 75, 1.4],
];
export const fallen = (lat: number, lon: number): number => { for (const [a, b, r, h] of FALLEN) if (Math.hypot((lat - a) * 111320, (lon - b) * 111320 * Math.cos(a * rad)) < r) return h; return 0; };
/** Fields of flat-topped stone tombs around the pyramids of Giza. The map gives their outlines; four metres is a middling height. */
const MASTABAS: [number, number, number][] = [[29.9784, 31.1364, 165], [29.9797, 31.1311, 250], [29.9768, 31.1333, 170], [29.9742, 31.1345, 230], [29.9738, 31.1295, 260]];
export const mastaba = (lat: number, lon: number): boolean => MASTABAS.some(([a, b, r]) => Math.hypot((lat - a) * 111320, (lon - b) * 111320 * Math.cos(a * rad)) < r);
/** Colour of walls and roofs in places built to one scheme. */
const SCHEME: [number, number, number, Tags][] = [
  // The Forbidden City: vermilion halls under yellow glazed tiles.
  [39.9163, 116.3907, 640, { facade_color: "#8e3b2c", roof_color: "#c99a3a" }],
  // Senso-ji and its gates: vermilion timber under grey tiles.
  [35.7143, 139.7966, 120, { facade_color: "#a63c2c", roof_color: "#6a6d70" }],
  // Fushimi Inari: vermilion halls under brown bark roofs.
  [34.96715, 135.7731, 82, { facade_color: "#b8432c", roof_color: "#6b5a4b" }], [34.96656, 135.7756, 22, { facade_color: "#b8432c", roof_color: "#6b5a4b" }],
  // Saint Catherine's Monastery: granite and plaster in the colours of the mountain.
  [28.5559, 33.9754, 135, { facade_color: "#b89a78", facade_material: "stone", roof_color: "#a8937a" }],
];
export const scheme = (lat: number, lon: number): Tags | null => { for (const [a, b, r, t] of SCHEME) if (Math.hypot((lat - a) * 111320, (lon - b) * 111320 * Math.cos(a * rad)) < r) return t; return null; };
/** What the walls of well known buildings are made of, where the map does not say or gives a sign painter's colour: first part of the map's id, colour, material, roof, height, roof form. */
const DRESS: Record<string, [string, string, string?, number?, string?]> = {
  "cb5cf5aa": ["cdbf9f", "stone"], // the Western Wall
  // Las Vegas Strip, south to north.
  "ba814064": ["cfc3a8", "stone", "8b8f90"], "6c17fcff": ["7d8387", "", "7d8387", 27], "95b888cd": ["ded7c9", "stone", "a9a498", 5.6], "cd6738be": ["8f8b84", "concrete", "7f7c76", 8], "ccbb8f18": ["b8924a", "glass"], "439611b0": ["b8924a", "glass"], "44cd2acc": ["e6e2da", "stucco"], "54bd64fb": ["e6e2da", "stucco"], "2a242127": ["1f6b50", "glass"], "ac1f7907": ["1f6b50", "glass"],
  "a37eefff": ["7f98a3", "glass"], "d7b83b1d": ["7f98a3", "glass"], "63a30aeb": ["7f98a3", "glass"], "77697833": ["7f98a3", "glass"], "4a3072ad": ["7f98a3", "glass"], "116e5f4e": ["6e7f86", "glass"], "27c2e870": ["6e7f86", "glass"], "701f0e84": ["6e7f86", "glass"],
  "cdfaece5": ["8b9aa0", "glass"], "4e242825": ["bfa858", "glass"], "cf4b1dca": ["bfa858", "glass"], "0ea8a893": ["6b8796", "glass"], "ff0bc90c": ["6b8796", "glass"], "3a77254a": ["cdbfa8", "stucco"], "b7954735": ["d9ccb0", "stucco", "5c6f7e"],
  "8c869b37": ["dccdac", "stucco"], "bc559cff": ["dccdac", "stucco"], "32c15782": ["dccdac", "stucco"], "db4347aa": ["dccdac", "stucco"], "7a758c27": ["e8e2d4", "stucco"], "cd2609aa": ["e8e2d4", "stucco"], "db9b4937": ["e8e2d4", "stucco"], "0e46b94e": ["e8e2d4", "stucco"], "a4d609e9": ["e8e2d4", "stucco"], "7d94cb45": ["e8e2d4", "stucco"], "e8e044cb": ["e8e2d4", "stucco"],
  "806e178e": ["d9b8a8", "stucco"], "27ef9622": ["d9b8a8", "stucco"], "8e0bd4a0": ["cfc2ab", "stucco"], "3047a565": ["dcd8d0", "stucco"], "b3e9a580": ["b9ac98", "stucco"], "38e29ccf": ["b9ac98", "stucco"],
  "181a8cb8": ["b5654a", "brick", "5f8a74", 96, "pyramidal"], "91f655d5": ["dccba6", "stucco"], "1bfaf88e": ["c2a052", "glass"], "8b3605fc": ["c98f7a", "stucco"], "15c05719": ["6a4630", "glass"], "516e1050": ["6a4630", "glass"], "2db2f59e": ["c9a54a", "glass"], "c3d8b802": ["8c3a2c", "glass"],
  "38e5430e": ["2f5f93", "glass"], "6f13a4a0": ["d8d2c8", "stucco"], "41bb59b3": ["d8d2c8", "stucco"], "8083e454": ["d58fa2", "glass", "d58fa2", 40], "fa1b9f3a": ["d6c7ab", "stucco"], "579c1e8d": ["2c3448", "", "2c3448"],
};
/** The platform around the Dome of the Rock: open arcades stand at the head of its stairs, and small domed shrines about it. Elsewhere in the country a building called a dome is one too. */
export function mount(t: Tags, area: number, [lat, lon]: [number, number]): void {
  const name = String(t["@name"] ?? ""), on = lat > 31.7756 && lat < 31.7812 && lon > 35.2343 && lon < 35.2372;
  if (String(t.id).startsWith("e4af1405")) { Object.assign(t, { height: 11, facade_color: "#c8b890", facade_material: "stone", class: "castle", battlements: 1 }); return; }
  if (t.height && Number(t.height) !== 6 || t.num_floors && !on) return;
  if (on && /ممر|Arkade|قناطر/.test(name)) { t.form = "arcade"; t.height = 6.4; }
  else if (/^(قبة|כיפת)/.test(name) && area < 130) { t.form = "shrine"; t.height = Math.min(11, 4 + Math.sqrt(area)); }
  else if (on && area < 130 && !t.height) t.height = 4.2;
}
/** Heights of the Alhambra's towers in metres. The great towers have published heights (Comares 45 with the slope below it, Vela 27, Homenaje 26); the map says ten metres for all of them. The others are set against photos. */
const TOWERS: Record<string, number> = { "Torre de Comares": 37, "Torre de la Vela": 27, "Torre del Homenaje": 26, "Torre Quebrada": 22, "Torre de las Armas": 19, "Torre de los Picos": 20, "Torre de la Cautiva": 18, "Torre de las Infantas": 18, "Torre de las Damas": 16, "Torre del Peinador de la Reina": 20, "Torre de Siete Suelos": 14, "Torre de las Cabezas": 13, "Torre Hueca": 16 };
/** The Alhambra: red rammed earth and brick, square towers with battlements, halls under low tiled roofs. */
export function granada(t: Tags, area: number, [lat, lon]: [number, number]): void {
  if (lat < 37.1745 || lat > 37.17795 || lon < -3.5938 || lon > -3.5838) return;
  const name = String(t["@name"] ?? ""), told = String(t.facade_color ?? "");
  if (/^(Torre|Puerta|Alcazaba)/.test(name)) { Object.assign(t, { height: TOWERS[name] ?? (name === "Alcazaba" ? 10 : 15), num_floors: 0, facade_color: "#b8875f", facade_material: "stucco", roof_color: "#b08560", battlements: /Damas|Peinador|Vino/.test(name) ? 0 : 1, class: "castle", roof_shape: "flat" }); return; }
  if (name === "Palacio de Carlos V") { Object.assign(t, { height: 17, facade_material: "stone", facade_color: "#c9ab80", roof_color: "#a5704f" }); return; }
  if (area < 30) return;
  if (!told) t.facade_color = "#c79a72";
  t.facade_material ??= "stucco"; t.roof_color = "#a86f4c"; t.height ??= t.num_floors ? Number(t.num_floors) * 3.4 + 1 : /Santa María/.test(name) ? 14 : area > 90 ? 8.5 : 6;
  if (area > 60 && !t.roof_shape) t.roof_shape = "hipped";
}
export function dress(t: Tags): void {
  const d = DRESS[String(t.id).slice(0, 8)];
  if (!d) return;
  t.facade_color = `#${d[0]}`; if (d[1]) t.facade_material = d[1]; if (d[2]) t.roof_color = `#${d[2]}`; if (d[3]) t.height = d[3];
  if (d[4]) { t.roof_shape = d[4]; t.roof_height = 16; }
}

/** Sydney Opera House: shells by hall as [distance along the axis of the rear, the feet and the tip, half width at the feet, height], in metres; the axis starts and points as given. */
export const SHELLS: Record<string, { foot: [number, number, number, number][]; halls: { x: number; z: number; dir: number; list: [number, number, number, number, number][] }[] }> = {
  "50aedfbd-7dfc-4ab7-89a6-f9f4ea7cd58e": { foot: [], halls: [
    { x: -13.5, z: -10, dir: 2, list: [[56, 66, 88, 17, 40], [36, 46, 66, 23, 63], [2, 24, 44, 25, 50], [4, -10, -36, 21, 41]] },
    { x: 38, z: -8, dir: 14, list: [[44, 53, 72, 13, 33], [27, 36, 53, 18, 51], [1, 18, 35, 20, 41], [3, -8, -29, 17, 33]] },
    { x: -44, z: 44, dir: 12, list: [[-2, 5, 15, 9, 20], [2, -4, -13, 8, 17]] },
  ] },
};
