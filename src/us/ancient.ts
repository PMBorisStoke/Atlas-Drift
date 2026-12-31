/** Ancient sites. The map gives outlines here and there a name, hardly ever a height, and nowhere says that nobody has lived there for a thousand years. */
import { hewn } from "./hewn";
import type { House } from "./place";
import type { Tags } from "./data";
import { linear, turned, type Sink, type V } from "./sculpt";

type P2 = [number, number];
const rad = Math.PI / 180;
type Style = "maya" | "mexica" | "khmer" | "java" | "thai" | "pillar" | "tower";
/** Centre, reach in metres, how it was built, stone. Pyramids face the centre. */
const SITES: [number, number, number, Style, string][] = [
  [17.22205, -89.62325, 1100, "maya", "b9b2a0"], [17.48395, -92.0463, 480, "maya", "bdb5a2"], [20.3602, -89.7713, 380, "maya", "c9b99b"], [20.6843, -88.5684, 750, "maya", "c4bca9"], [14.8389, -89.1421, 420, "maya", "b7ad98"], [20.2147, -87.429, 220, "maya", "bdb6a6"],
  [18.1053, -89.8108, 800, "maya", "b9b2a0"], [19.597, -90.2293, 400, "maya", "bfb6a3"], [20.8915, -88.1364, 260, "maya", "c4b799"], [17.0891, -89.142, 190, "maya", "bfb8a7"], [16.8995, -90.9655, 350, "maya", "b7b09e"],
  [19.6925, -98.8447, 1700, "mexica", "a3917d"], [17.0437, -96.7677, 420, "mexica", "b3a48a"], [20.4473, -97.3778, 520, "mexica", "b0a894"], [18.8037, -99.2962, 350, "mexica", "b5a68d"], [20.0642, -99.3412, 260, "mexica", "a99a85"],
  [13.4427, 103.8565, 1450, "khmer", "8f897b"], [13.435, 103.8893, 190, "khmer", "958d7c"], [13.4619, 103.8716, 420, "khmer", "8f897b"], [13.4348, 103.8745, 120, "khmer", "8f897b"], [13.4347, 103.9208, 90, "khmer", "a07a5c"], [13.4465, 103.9203, 90, "khmer", "a07a5c"], [13.4301, 103.8977, 250, "khmer", "958d7c"], [13.5988, 103.9629, 90, "khmer", "b07a5e"], [13.4241, 103.8562, 90, "khmer", "8f897b"], [13.4646, 103.9127, 110, "khmer", "958d7c"],
  [14.532, 102.9403, 160, "khmer", "ad8472"], [15.2209, 102.4939, 170, "khmer", "b3a290"], [15.7633, 108.1245, 260, "khmer", "9c5f46"],
  [-7.752, 110.4915, 190, "java", "7d7a74"], [-7.744, 110.4927, 190, "java", "7d7a74"], [-7.7405, 110.5046, 190, "java", "7d7a74"], [-7.6047, 110.2301, 60, "java", "7d7a74"],
  [14.3569, 100.5675, 170, "thai", "a2694d"], [14.3588, 100.5678, 90, "thai", "a2694d"], [14.3558, 100.5583, 160, "thai", "b9a894"], [14.343, 100.5418, 120, "thai", "a2694d"], [14.354, 100.5617, 110, "thai", "a2694d"], [17.017, 99.7036, 700, "thai", "ad7f64"], [17.4306, 99.7862, 700, "thai", "a57a62"],
  [15.336, 76.4622, 1300, "pillar", "b7a283"], [15.3423, 76.4753, 260, "pillar", "b7a283"], [24.8526, 79.9216, 330, "tower", "c2a27c"],
];
/** What is known of single monuments: first part of the map's id. */
export interface Fact {
  form: string; h: number; rgb?: string; /** compass bearing it faces */ face?: number;
  /** temples: columns on the front and the side, their height and width, the floor they stand on */
  col?: [number, number, number, number]; floor?: [number, number]; gable?: boolean; cell?: boolean; podium?: number; porch?: number; keep?: number[];
  /** abbeys: walls to the left of the line between two places stand high, the rest are footings */ nave?: [number, number, number, number];
  /** arenas: arches around, storeys, how deep the seats are, how high they rise, storeys open to the sky, share of the outer wall still up */
  arches?: number; levels?: number; deep?: number; seats?: number; shell?: boolean; left?: number;
}
const FACTS: Record<string, Fact> = {
  // Paestum, Segesta, Agrigento, Selinunte, Aegina, Athens, Garni, Nîmes: published measurements.
  d77cddd4: { form: "peristyle", h: 15.5, rgb: "c9a878", col: [6, 14, 8.88, 2.06], floor: [24.26, 59.98], gable: true },
  "1d6fff74": { form: "peristyle", h: 9.4, rgb: "c7b08a", col: [9, 18, 6.45, 1.45], floor: [24.51, 54.27] },
  "009e1b87": { form: "peristyle", h: 16, rgb: "c9ab7c", col: [6, 14, 9.37, 1.95], floor: [23.12, 58.04], gable: true },
  "7b27fd78": { form: "peristyle", h: 13.2, rgb: "c99f68", col: [6, 13, 6.72, 1.42], floor: [16.93, 39.44], gable: true, cell: true },
  "77ac4776": { form: "peristyle", h: 9.6, rgb: "c99f68", col: [6, 13, 6.36, 1.38], floor: [16.93, 38.1], keep: [0.35, 1, 0.45, 0.35] },
  a89a3038: { form: "peristyle", h: 14.5, rgb: "c4a77c", col: [6, 15, 10.19, 2.2], floor: [25.33, 67.82] },
  "861a7f26": { form: "peristyle", h: 8.2, rgb: "c7b594", col: [6, 12, 5.27, 1], floor: [13.77, 28.82], keep: [1, 1, 0.5, 0.7] },
  "789e635c": { form: "peristyle", h: 11.6, rgb: "d6bf9c", col: [6, 13, 5.71, 1.02], floor: [13.71, 31.78], gable: true, cell: true },
  "451656a5": { form: "peristyle", h: 11.5, rgb: "8b8a86", face: 10, col: [6, 8, 6.54, 0.67], floor: [11.5, 15.7], gable: true, cell: true, podium: 2.8, porch: 1 },
  da723846: { form: "peristyle", h: 17, rgb: "d9cfba", face: 5, col: [6, 11, 8.96, 0.9], floor: [13.54, 26.42], gable: true, cell: true, podium: 2.85, porch: 3 },
  // Arenas.
  "45c68f92": { form: "arena", h: 21, rgb: "c9bda3", arches: 60, levels: 2, deep: 31, seats: 17 },
  "989685c6": { form: "arena", h: 18, rgb: "d3b79f", arches: 72, levels: 2, deep: 31, seats: 16.5 },
  ac0875b1: { form: "arena", h: 29, rgb: "ddd6c6", arches: 72, levels: 3, deep: 31, seats: 7, shell: true },
  "0a4938de": { form: "arena", h: 36, rgb: "c9a873", arches: 64, levels: 3, deep: 40, seats: 22, left: 0.68 },
  abe68646: { form: "arena", h: 8.5, rgb: "b9a285", arches: 80, levels: 1, deep: 44, seats: 7, left: 0.6 },
  "70e3d161": { form: "arena", h: 9, rgb: "a98a70", arches: 72, levels: 1, deep: 36, seats: 8.5 },
  c2eb048f: { form: "arena", h: 10, rgb: "a89a86", arches: 60, levels: 1, deep: 34, seats: 9 },
  "210170a3": { form: "arena", h: 6, rgb: "b9a084", arches: 16, levels: 1, deep: 28, seats: 5.5 },
  "4db9fcda": { form: "arena", h: 9, rgb: "a99780", arches: 32, levels: 1, deep: 38, seats: 8.5 },
  // Maya and Mexican pyramids: height to the top of the roof comb, and the way the stairs face.
  "38a812ca": { form: "comb", h: 47, face: 270 }, "8e31f685": { form: "comb", h: 38, face: 90 },
  c8dccd29: { form: "maya", h: 27.2, face: 10 }, "9c2a54df": { form: "maya", h: 30, face: 200 }, ba18a13d: { form: "maya", h: 19, face: 110 }, "9402d550": { form: "maya", h: 22, face: 290 },
  "29da71a3": { form: "maya", h: 30, face: 350 }, d7fb148d: { form: "maya", h: 35, face: 285 }, "2492c751": { form: "maya", h: 45, face: 0 },
  ad9f5152: { form: "mexica", h: 65, face: 285 }, a4455629: { form: "mexica", h: 43, face: 195 },
  // Prambanan's three great shrines and the three before them.
  "17f358f8": { form: "java", h: 47 }, "5491edaa": { form: "java", h: 33 }, c7c6ce57: { form: "java", h: 33 }, e978f005: { form: "java", h: 22 }, c2a88d18: { form: "java", h: 25 }, c8755e94: { form: "java", h: 22 },
  // The Bayon in Angkor: gallery, terrace, and the middle tower among the towers with faces.
  "44bd506a": { form: "bayon", h: 43 },
  // Ayutthaya: the three royal chedis, and the middle tower of Wat Chaiwatthanaram.
  caa06d39: { form: "chedi", h: 40, rgb: "c9bda8" }, c9a94761: { form: "chedi", h: 40, rgb: "c9bda8" }, ad67578b: { form: "chedi", h: 40, rgb: "c9bda8" }, "50e33bcd": { form: "prang", h: 35 },
  // Baalbek: the temple of Bacchus, and the six columns left of Jupiter's.
  bacchus: { form: "peristyle", h: 27, rgb: "c4a07a", face: 75.5, col: [8, 15, 18, 1.9], floor: [33, 58.4], cell: true, podium: 4.6, porch: 2, keep: [0, 1, 0.6, 0.3] },
  jupiter6: { form: "six", h: 25, rgb: "c8a680", face: 165.5 },
  // Persepolis: the columns still standing in the audience hall of Darius and Xerxes, and the Gate of All Nations.
  apadana: { form: "apadana", h: 20, rgb: "a79f92", face: 340, floor: [112, 112] }, nations: { form: "gate", h: 16.6, rgb: "aaa193", face: 250, floor: [25, 25] },
  // Giza: the temple before the Sphinx, and Khafre's Valley Temple beside it. Heights by eye.
  "59ff5013": { form: "hewn", h: 4.8, rgb: "c0a378" }, "95f6b87b": { form: "hewn", h: 3.6, rgb: "c0a378" }, "29c1a828": { form: "hewn", h: 9, rgb: "c4a87e" }, a26a5303: { form: "hewn", h: 1.5, rgb: "c0a378" },
  // Abu Simbel: width and height of the two fronts.
  ramesses: { form: "colossi", h: 30, rgb: "c39a68", face: 104, floor: [38, 4] }, nefertar: { form: "colossi", h: 12, rgb: "c39a68", face: 146, floor: [28, 4] },
  // The Baths of Caracalla: brick to nearly thirty metres.
  a4c7bdf9: { form: "bath", h: 27, rgb: "b08163" }, cb5f4dca: { form: "bath", h: 20, rgb: "b08163" }, "8bab4ada": { form: "bath", h: 22, rgb: "b08163" }, "030eab62": { form: "bath", h: 9, rgb: "b08163" }, c598e873: { form: "bath", h: 6, rgb: "b08163" },
  // Abbeys left without roofs at the Dissolution.
  "2c4e8481": { form: "abbey", h: 18, rgb: "a9a091", nave: [54.109853, -1.580274, 54.109700, -1.582297] }, bd30aceb: { form: "abbey", h: 19, rgb: "a3907c", nave: [51.697045, -2.677728, 51.696829, -2.676394] }, e6debf3b: { form: "abbey", h: 17, rgb: "b3a58d" }, a076e418: { form: "abbey", h: 15, rgb: "b08573" }, "302e0966": { form: "abbey", h: 25, rgb: "d3cab5" },
};
export const fact = (id: unknown): Fact | undefined => FACTS[String(id ?? "").slice(0, 8)];
/** Whether a place lies in one of the ancient sites above. */
export const antique = (lat: number, lon: number): boolean => SITES.some((q) => near(lat, lon, q[0], q[1]) < q[2]);
/** Pieces drawn as part of something above. */
const PART = new Set(["276fa651"]);

const near = (lat: number, lon: number, a: number, b: number): number => Math.hypot((lat - a) * 111320, (lon - b) * 111320 * Math.cos(a * rad));
/** Gives an outline at an ancient site its shape. False: leave it out. */
export function revive(t: Tags, area: number, ring: ArrayLike<number>, at: [number, number], piece: boolean): boolean {
  const known = piece ? undefined : fact(t.id);
  if (PART.has(String(t.id).slice(0, 8))) return false;
  if (known) { Object.assign(t, { lat0: at[0], lon0: at[1], form: known.form, height: known.h, statue: true, ancient: true }); if (known.rgb) t.facade_color = `#${known.rgb}`; }
  else if (piece && fact(t.building_id)) return false;
  const s = SITES.find((q) => near(at[0], at[1], q[0], q[1]) < q[2]);
  if (!s) return true;
  if (!t.facade_color) Object.assign(t, { facade_color: `#${s[4]}`, roof_color: `#${s[4]}` });
  if (known) return true;
  if (t.num_floors || t.class && !/^(temple|ruins|pagoda|monument|shrine|religious)$/.test(String(t.class)) || String(t.source ?? "OpenStreetMap") !== "OpenStreetMap" || /muse|visit|recep|toilet|sanit|tienda|shop|caf|restaur|ticket|taquil/i.test(String(t["@name"]))) { if (t.facade_color === `#${s[4]}`) { delete t.facade_color; delete t.roof_color; } return true; }
  if (piece) { t.statue = true; return true; }
  const north = (s[0] - at[0]) * 111320, east = (s[1] - at[1]) * 111320 * Math.cos(at[0] * rad); if (Math.hypot(north, east) > 25) t.toward = Math.atan2(east, north) / rad;
  const [l, w] = size(ring), long = l / Math.max(1, w), m = Math.sqrt(area), full = area / Math.max(1, l * w), set = (form: string, h: number) => { Object.assign(t, { form, height: Number(t.height) || h, statue: true, ancient: true }); return true; };
  switch (s[3]) {
    case "maya": return area > 9000 ? false : area < 90 || full < 0.6 ? set("block", 1.2) : long > 2 ? set("range", Math.min(9, 4 + w * 0.16)) : set(area > 260 ? "maya" : "range", Math.min(22, m * 0.44));
    case "mexica": return area > 9000 ? false : area < 60 || full < 0.6 ? set("block", 1.2) : set("mexica", Math.max(1.6, Math.min(14, w * 0.24)));
    case "khmer": return area > 7000 ? set("rim", 3.2) : area < 24 ? set("block", 1.4) : long < 1.5 && area < 620 && full > 0.5 ? set("prang", Math.min(24, m * 1.45)) : set("gallery", 5);
    case "java": return area < 9 ? set("block", 1.2) : long < 1.6 && area < 700 ? set("java", Math.min(26, m * 1.6)) : set("rim", 1.6);
    case "thai": return area > 2600 || full < 0.4 ? set("rim", 1.4) : long < 1.35 && area < 420 ? set("chedi", Math.min(28, m * 1.7)) : area < 40 ? set("block", 1) : set("hall", 1.6);
    case "tower": return long < 2.6 && area > 40 && area < 900 ? set("shikhara", Math.min(31, m * 1.45)) : set("block", 1.6);
    case "pillar": return area > 1500 && full < 0.5 ? set("rim", 3) : area > 2500 ? set("rim", 4) : set("pillar", Math.min(7, 3.6 + m * 0.08));
  }
}

/** The smallest upright box around an outline: middle, direction of its long side, length and width. */
export function box(ring: P2[]): { x: number; z: number; u: P2; l: number; w: number } {
  let best = { x: 0, z: 0, u: [1, 0] as P2, l: 1, w: 1 }, least = 1e18;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < 0.4) continue;
    const u: P2 = [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; let p0 = 1e9, p1 = -1e9, q0 = 1e9, q1 = -1e9;
    for (const [x, z] of ring) { const p = x * u[0] + z * u[1], q = -x * u[1] + z * u[0]; p0 = Math.min(p0, p); p1 = Math.max(p1, p); q0 = Math.min(q0, q); q1 = Math.max(q1, q); }
    const l = p1 - p0, w = q1 - q0; if (l * w >= least) continue; least = l * w;
    const p = (p0 + p1) / 2, q = (q0 + q1) / 2, x = p * u[0] - q * u[1], z = p * u[1] + q * u[0];
    best = l >= w ? { x, z, u, l, w } : { x, z, u: [-u[1], u[0]], l: w, w: l };
  }
  return best;
}
const pairs = (r: ArrayLike<number>): P2[] => { const o: P2[] = []; for (let i = 0; i < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; };
const size = (r: ArrayLike<number>): [number, number] => { const b = box(pairs(r)); return [b.l, b.w]; };
const shade = (c: V, k: number): V => [c[0] * k, c[1] * k, c[2] * k];

/** Draws in a frame of its own: x along the front, z toward the visitor. */
class Frame {
  constructor(readonly m: Sink, readonly x: number, readonly y: number, readonly z: number, /** direction of the front's outward side */ readonly o: P2, readonly c: V) {}
  at(u: number, y: number, v: number): V { return [this.x + this.o[1] * u + this.o[0] * v, this.y + y, this.z - this.o[0] * u + this.o[1] * v]; }
  quad(a: V, b: V, c: V, d: V, col: V, mat = 3): void {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n: V = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1, k: V = [n[0] / l, n[1] / l, n[2] / l];
    const v = [a, b, c, d].map((p) => this.m.v(p[0], p[1], p[2], k, mat, col[0], col[1], col[2])); this.m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]);
  }
  /** A body on a level outline (counter-clockwise seen from above with v toward the viewer), shrinking to its top. */
  body(p: P2[], y0: number, y1: number, k = 1, col = this.c, lid = true, mat = 3): void {
    const n = p.length, up = p.map(([u, v]) => [u * k, v * k] as P2);
    for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], c = up[(i + 1) % n], d = up[i]; this.quad(this.at(a[0], y0, a[1]), this.at(b[0], y0, b[1]), this.at(c[0], y1, c[1]), this.at(d[0], y1, d[1]), col, mat); }
    if (lid) { const v = up.map(([u, w]) => { const q = this.at(u, y1, w); return this.m.v(q[0], q[1], q[2], [0, 1, 0], mat, col[0], col[1], col[2]); }), o = this.at(0, y1, 0), c = this.m.v(o[0], o[1], o[2], [0, 1, 0], mat, col[0], col[1], col[2]); for (let i = 0; i < n; i++) this.m.idx.push(c, v[i], v[(i + 1) % n]); }
  }
  slab(u: number, v: number, w: number, d: number, y0: number, y1: number, k = 1, col = this.c, mat = 3): void {
    const p: P2[] = [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]], f = new Frame(this.m, ...this.at(u, 0, v), this.o, this.c); f.body(p, y0, y1, k, col, true, mat);
  }
  /** Dark way in, a hand's breadth before the wall. */
  door(u: number, v: number, w: number, y0: number, y1: number, col: V = [0.018, 0.016, 0.014]): void { this.quad(this.at(u - w / 2, y0, v), this.at(u + w / 2, y0, v), this.at(u + w / 2, y1, v), this.at(u - w / 2, y1, v), col, 2); }
  stairs(v0: number, v1: number, w: number, h: number, col: V): void {
    const n = Math.max(3, Math.min(22, Math.round(h / 0.9)));
    for (let i = 0; i < n; i++) { const y0 = (h * i) / n, y1 = (h * (i + 1)) / n, a = v0 + ((v1 - v0) * i) / n, b = v0 + ((v1 - v0) * (i + 1)) / n; this.quad(this.at(-w / 2, y0, a), this.at(w / 2, y0, a), this.at(w / 2, y1, a), this.at(-w / 2, y1, a), shade(col, 0.82)); this.quad(this.at(-w / 2, y1, a), this.at(w / 2, y1, a), this.at(w / 2, y1, b), this.at(-w / 2, y1, b), shade(col, 1.12)); }
    // Balustrades close the sides.
    for (const s of [-1, 1]) { const u = s * (w / 2 + 0.5), a = this.at(u - 0.5, -2, v0 + 0.3), b = this.at(u + 0.5, -2, v0 + 0.3), c = this.at(u + 0.5, 0.7, v0 + 0.3), d = this.at(u - 0.5, 0.7, v0 + 0.3), e = this.at(u + 0.5, h + 0.7, v1), f = this.at(u - 0.5, h + 0.7, v1), g = this.at(u + 0.5, -2, v1), k = this.at(u - 0.5, -2, v1); this.quad(a, b, c, d, col); this.quad(d, c, e, f, shade(col, 1.08)); this.quad(b, g, e, c, col); this.quad(k, a, d, f, col); }
  }
}
const redent = (r: number, a = 0.62, b = 0.82): P2[] => { const q: P2[] = [[a, 1], [b, b], [1, a]], out: P2[] = []; for (let i = 0; i < 4; i++) for (const [x, z] of q) { const [u, v] = [[x, z], [z, -x], [-x, -z], [-z, x]][i]; out.push([u * r, v * r]); } return out; };
const facing = (deg: number): P2 => [Math.sin(deg * rad), -Math.cos(deg * rad)];
/** The side of the box that looks most nearly the given way; without one, along its short axis. */
function front(m: Sink, b: House, ring: P2[], low: number, long = false): { f: Frame; w: number; d: number } {
  const q = box(ring), k = fact(b.id), want = k?.face === undefined ? null : facing(k.face), n: P2 = [-q.u[1], q.u[0]], sides: [P2, number, number][] = [[n, q.l, q.w], [[-n[0], -n[1]], q.l, q.w], [q.u, q.w, q.l], [[-q.u[0], -q.u[1]], q.w, q.l]];
  const aim = want ?? (typeof b.tags.toward === "number" ? facing(b.tags.toward) : null), pick = aim ? sides.sort((a, c) => c[0][0] * aim[0] + c[0][1] * aim[1] - (a[0][0] * aim[0] + a[0][1] * aim[1]))[0] : sides[long ? 2 : 0];
  return { f: new Frame(m, q.x, low, q.z, pick[0], linear(String(b.tags.facade_color ?? "#b7ae9c").slice(1))), w: pick[1], d: pick[2] };
}
type Draw = (m: Sink, b: House, ring: P2[], low: number) => void;
/** Terraces, a broad stair and a small temple on top. */
const stepped = (temple: boolean, comb: boolean): Draw => (m, b, ring, low) => {
  const { f, w, d } = front(m, b, ring, low), h = b.h, body = comb ? h * 0.66 : temple ? h * (h > 12 ? 0.76 : 0.6) : h, n = Math.max(temple ? 2 : 1, Math.min(9, Math.round(body / (temple ? 3.4 : h > 30 ? 13 : 3)))), great = !temple && h > 30, head = temple ? (comb ? 0.34 : 0.42) : great ? 0.3 : 0.62, k = (i: number) => 1 - ((1 - head) * i) / n;
  // The lowest terrace leaves room for the stair in front.
  const run = Math.min(d * 0.16, body * 0.5), dd = d - run, back = -run / 2;
  const g = new Frame(m, ...f.at(0, 0, back), f.o, f.c);
  for (let i = 0; i < n; i++) { const y0 = i ? (body * i) / n : -9, y1 = (body * (i + 1)) / n, a = k(i), c = temple ? 0.93 : (k(i + 1) + 0.03) / k(i); if (temple || great) g.slab(0, 0, w * a, dd * a, y0, y1, c, i % 2 ? shade(f.c, 0.95) : f.c); else { g.slab(0, 0, w * a, dd * a, y0, y0 < 0 ? y1 * 0.55 : y0 + (y1 - y0) * 0.55, 0.96, f.c); g.slab(0, 0, w * a * 0.97, dd * a * 0.97, y0 < 0 ? y1 * 0.55 : y0 + (y1 - y0) * 0.55, y1, 1, shade(f.c, 1.06)); } }
  const topd = (dd * k(n - 1) * (temple ? 0.93 : great ? 0.8 : 0.97)) / 2, sw = Math.min(w * 0.5, temple ? Math.max(3, w * 0.26) : great ? w * 0.13 : w * 0.42);
  g.stairs(dd / 2 + run, topd - 0.4, sw, body, f.c);
  if (!temple) return;
  const tw = Math.min(w * head * 0.86, 24), td = Math.min(dd * head * 0.72, 9), th = Math.min(comb ? h * 0.13 : h - body, 7), v = -Math.min(1, dd * 0.02), pale = shade(f.c, 1.1);
  g.slab(0, v, tw, td, body, body + th * 0.52, 1, pale); g.slab(0, v, tw * 1.04, td * 1.06, body + th * 0.52, body + th, 0.84, shade(pale, 0.94));
  const doors = tw > 9 ? 3 : 1; for (let i = 0; i < doors; i++) g.door((i - (doors - 1) / 2) * tw * 0.3, v + td / 2 + 0.06, Math.min(1.7, tw * 0.22), body, body + th * 0.42);
  if (comb || h > 18) { const y = body + th, top = comb ? h : Math.min(h, y + 3.4); if (top > y + 0.6) { g.slab(0, v - td * 0.12, tw * 0.74, td * 0.42, y, y + (top - y) * 0.55, 0.92, pale); g.slab(0, v - td * 0.12, tw * 0.66, td * 0.36, y + (top - y) * 0.55, top, 0.86, shade(pale, 0.92)); } }
};
/** A long stone house of vaulted rooms: doorways below, a carved frieze above. */
const range: Draw = (m, b, ring, low) => {
  const { f, w, d } = front(m, b, ring, low), plinth = Math.min(1.4, b.h * 0.25), h = b.h;
  f.slab(0, 0, w, d, -9, plinth, 0.98, f.c); f.slab(0, 0, w * 0.94, d * 0.8, plinth, plinth + (h - plinth) * 0.54, 1, shade(f.c, 1.08)); f.slab(0, 0, w * 0.955, d * 0.83, plinth + (h - plinth) * 0.54, h, 0.97, shade(f.c, 0.97));
  const n = Math.max(1, Math.min(13, Math.round(w / 5.4))); for (const s of [1, -1]) for (let i = 0; i < n; i++) { const g = s > 0 ? f : new Frame(m, f.x, f.y, f.z, [-f.o[0], -f.o[1]], f.c); g.door(((i + 0.5) / n - 0.5) * w * 0.94, d * 0.4 + 0.05, Math.min(1.8, w * 0.2), plinth, plinth + (h - plinth) * 0.46); }
};
/** Temple towers of Angkor, Java and northern India: a chamber with porches, then storeys that shrink along a curve. */
function tower(f: Frame, x: number, z: number, r: number, y0: number, h: number, kind: "prang" | "java" | "shikhara" | "bayon", floor = -9): void {
  const g = new Frame(f.m, ...f.at(x, 0, z), f.o, f.c), base = h * (kind === "java" ? 0.2 : 0.12), room = h * (kind === "java" ? 0.24 : 0.26), n = kind === "shikhara" ? 9 : kind === "bayon" ? 5 : 6, top = y0 + base + room, rest = h - base - room, slim = kind === "java" ? 0.62 : 0.74;
  g.body(redent(r), y0 + floor, y0 + base * 0.55, 0.96, shade(f.c, 0.94)); g.body(redent(r * 0.9), y0 + base * 0.55, y0 + base, 0.97, f.c);
  g.body(redent(r * slim), y0 + base, top, 1, shade(f.c, 1.04)); g.body(redent(r * slim * 1.1), top, top + rest * 0.035, 1, shade(f.c, 0.9));
  for (let s = 0; s < 4; s++) { const o: P2 = [[f.o[0], f.o[1]], [-f.o[1], f.o[0]], [-f.o[0], -f.o[1]], [f.o[1], -f.o[0]]][s] as P2, q = new Frame(f.m, g.x, g.y, g.z, o, f.c), pw = r * 0.5; q.slab(0, r * slim * 0.95, pw, r * 0.42, y0 + base, y0 + base + room * 0.72, 1, shade(f.c, 1.04)); q.slab(0, r * slim * 0.95, pw * 0.8, r * 0.36, y0 + base + room * 0.72, y0 + base + room, 0.4, f.c); q.door(0, r * slim * 0.95 + r * 0.21 + 0.05, pw * 0.46, y0 + base, y0 + base + room * 0.56); if (kind === "bayon") face(q, r * slim * 0.86, y0 + base + room * 1.12, rest * 0.42, r); }
  const wide = (t: number) => (kind === "java" ? 1 - t * 0.92 : kind === "prang" || kind === "bayon" ? Math.sqrt(Math.max(0, 1 - t * t * 0.96)) : (1 - t ** 1.7 * 0.8)), span = rest * (kind === "shikhara" ? 0.86 : 0.88);
  for (let i = 0; i < n; i++) { const a = i / n, c = (i + 1) / n, ya = top + span * (a ** 0.92), yb = top + span * (c ** 0.92), ra = r * slim * 0.96 * wide(a), rb = r * slim * 0.96 * wide(kind === "shikhara" ? c : a + (c - a) * 0.6);
    g.body(redent(ra), ya, yb, rb / ra, i % 2 ? shade(f.c, 0.94) : f.c);
    if (kind === "java" && ra > 0.9) for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = g.at(u * ra * 0.9, ya, v * ra * 0.9), k = Math.min(1, r * 0.09); turned(f.m, p[0], p[1], p[2], [[k, 0], [k * 1.05, k * 1.2], [k * 0.5, k * 2.1], [k * 0.16, k * 2.4], [0.02, k * 3.4]], shade(f.c, 1.06), 7); } }
  const p = g.at(0, top + span, 0), k = r * slim * (kind === "java" ? 0.2 : 0.26), e = rest - span;
  turned(f.m, p[0], p[1] - 0.05, p[2], kind === "shikhara" ? [[k * 0.9, 0], [k * 1.5, e * 0.12], [k * 1.5, e * 0.36], [k * 0.8, e * 0.5], [k * 0.35, e * 0.66], [0.03, e]] : [[k, 0], [k * 1.15, e * 0.2], [k * 0.7, e * 0.48], [k * 0.3, e * 0.62], [0.03, e]], f.c, 10);
}
/** The calm faces of the Bayon, in broad blocks: brow, nose, lips and closed eyes. */
function face(q: Frame, v: number, y: number, h: number, r: number): void {
  const w = r * 0.62, c = shade(q.c, 1.1), d = shade(q.c, 0.55), b = (u: number, ya: number, ww: number, hh: number, dd: number, col = c) => q.slab(u, v + dd / 2 - r * 0.1, ww, dd + r * 0.2, y + ya * h, y + (ya + hh) * h, 0.94, col);
  b(0, 0, w * 1.02, 0.86, r * 0.1); b(0, 0.86, w * 1.16, 0.16, r * 0.14, shade(q.c, 0.95)); b(0, 0.34, w * 0.17, 0.32, r * 0.24); b(0, 0.2, w * 0.56, 0.1, r * 0.17); b(0, 0.245, w * 0.58, 0.015, r * 0.18, d);
  for (const s of [-1, 1]) { b(s * w * 0.25, 0.56, w * 0.3, 0.05, r * 0.13, d); b(s * w * 0.25, 0.66, w * 0.36, 0.05, r * 0.16); b(s * w * 0.58, 0.18, w * 0.12, 0.58, r * 0.06, shade(q.c, 0.9)); }
}
const lone = (kind: "prang" | "java" | "shikhara"): Draw => (m, b, ring, low) => {
  const { f, w, d } = front(m, b, ring, low, true), r = Math.min(w, d) / 2;
  if (d > w * 1.35) { // porch halls before the tower
    const back = -d / 2 + r; tower(f, 0, back, r, 0, b.h, kind);
    f.slab(0, r, w * 0.9, d - r * 2, -9, b.h * 0.1, 0.99, shade(f.c, 0.94)); const n = kind === "shikhara" ? 2 : 1; for (let i = 0; i < n; i++) { const l = (d - r * 2) / n, v = back + r + l * (i + 0.5), k = b.h * (0.42 - i * 0.12); f.slab(0, v, w * 0.62, l, b.h * 0.1, k * 0.62, 1, f.c); f.slab(0, v, w * 0.66, l, k * 0.62, k, 0.35, shade(f.c, 0.94)); f.door(0, d / 2 - 0.02, w * 0.2, b.h * 0.1, b.h * 0.24); }
  } else tower(f, 0, 0, r, 0, b.h, kind);
};
/** A vaulted stone passage: windows with stone bars, roofed in stone. */
const gallery: Draw = (m, b, ring, low) => {
  const { f, w, d } = front(m, b, ring, low), h = b.h;
  f.slab(0, 0, w, d, -9, 0.9, 0.99, shade(f.c, 0.92)); f.slab(0, 0, w * 0.96, d * 0.86, 0.9, h * 0.66, 1, f.c); f.slab(0, 0, w * 0.98, d * 0.92, h * 0.66, h * 0.86, 0.72, shade(f.c, 0.9)); f.slab(0, 0, w * 0.7, d * 0.66, h * 0.86, h, 0.62, shade(f.c, 0.86));
  const n = Math.max(1, Math.min(16, Math.round(w / 3.4))); for (const s of [1, -1]) { const g = s > 0 ? f : new Frame(m, f.x, f.y, f.z, [-f.o[0], -f.o[1]], f.c); for (let i = 0; i < n; i++) { const mid = i === n >> 1; g.door(((i + 0.5) / n - 0.5) * w * 0.92, d * 0.43 + 0.05, mid ? 1.3 : 1.5, mid ? 0.9 : 1.7, h * 0.6); } }
};
const bell: Draw = (m, b, ring, low) => {
  const { f, w, d } = front(m, b, ring, low), r = Math.min(w, d) / 2, h = b.h;
  for (let i = 0; i < 4; i++) f.body(redent(r * (1 - i * 0.09)), i ? h * 0.055 * i : -9, h * 0.055 * (i + 1), 0.98, shade(f.c, i % 2 ? 0.94 : 1));
  const p = f.at(0, h * 0.22, 0), list: [number, number][] = [[0.7, 0], [0.7, 0.03], [0.62, 0.03], [0.64, 0.06], [0.56, 0.07], [0.57, 0.1], [0.5, 0.11], [0.46, 0.2], [0.4, 0.28], [0.27, 0.34], [0.2, 0.36], [0.2, 0.41], [0.12, 0.41], [0.12, 0.44]];
  for (let i = 0; i < 9; i++) { const y = 0.44 + i * 0.026, k = 0.16 - i * 0.012; list.push([k, y], [k * 0.86, y + 0.02]); } list.push([0.045, 0.68], [0.004, 0.78]);
  turned(m, p[0], p[1], p[2], list.map(([q, y]) => [q * r, y * h]), shade(f.c, 1.04), 20);
};
/** A temple with columns all round: the stylobate, the columns, the beams, and gables where they still stand. */
const peristyle: Draw = (m, b, ring, low) => {
  const k = fact(b.id)!, q = box(ring), [nf, ns, H, D] = k.col!, [W, L] = k.floor!, way = b.tags.wide !== undefined ? facing(k.face!) : k.face === undefined || facing(k.face)[0] * q.u[0] + facing(k.face)[1] * q.u[1] > 0 ? q.u : [-q.u[0], -q.u[1]] as P2, f = new Frame(m, q.x, low, q.z, way, linear(k.rgb!)), up = k.podium ?? 1.2, taper = 0.78;
  if (k.podium) { f.slab(0, 0, W, L, -9, up, 1, f.c); const n = 9; for (let i = 0; i < n; i++) f.slab(0, L / 2 + ((n - i - 0.5) * 3.6) / n, W * 0.8, 3.6 / n + 0.02, -9, (up * (i + 1)) / (n + 1), 1, shade(f.c, 1.05)); }
  else for (let i = 0; i < 3; i++) f.slab(0, 0, W + (2 - i) * 1, L + (2 - i) * 1, i ? 0.4 * i : -3, 0.4 * (i + 1), 1, shade(f.c, 1 + i * 0.04));
  const u = (i: number) => ((i / (nf - 1)) - 0.5) * (W - D * 1.15), v = (i: number) => ((i / (ns - 1)) - 0.5) * (L - D * 1.15), doric = !k.podium, cap = D * 0.42, eave = up + H, beam = Math.max(0.9, b.h - up - H - (k.gable ? W * 0.125 : 0)), keep = k.keep ?? [1, 1, 1, 1];
  const prof: [number, number][] = doric ? [[D / 2, 0], [D * 0.485, H * 0.3], [D * taper * 0.5, H - cap], [D * 0.58, H - cap * 0.48]] : [[D * 0.66, 0], [D * 0.66, H * 0.02], [D * 0.5, H * 0.045], [D * 0.43, H * 0.88], [D * 0.62, H]];
  const post = (x: number, z: number, frac: number) => { const p = f.at(x, up, z), cut = frac < 1 ? prof.map(([r, y]) => [r, y * frac] as [number, number]).slice(0, 3).concat([[D * 0.3, H * frac * 0.97], [0.02, H * frac * 0.96]]) : prof; turned(m, p[0], p[1], p[2], cut, f.c, 14); if (frac === 1 && doric) f.slab(x, z, D * 1.22, D * 1.22, eave - cap * 0.48, eave, 1, shade(f.c, 1.03)); };
  const lost = (i: number, n: number, share: number) => share < 1 && i / (n - 1) > share, some = (i: number) => (i * 7) % 5 < 2;
  const cellW = W - 2 * (W / (nf - 1)) * 1.05, cellL = k.podium && k.porch ? L - (L / (ns - 1)) * (k.porch * 1.02) - (k.porch > 1 ? D : (L / (ns - 1))) : L - 2 * (L / (ns - 1)) * 1.25, cellZ = k.podium && k.porch ? -(L - cellL) / 2 + (k.porch > 1 ? D / 2 : L / (ns - 1)) : 0, engaged = (k.porch ?? 0) > 1;
  for (let i = 0; i < nf; i++) for (const [s, share] of [[1, keep[0]], [-1, keep[2]]]) { const gone = lost(i, nf, share); if (!gone || some(i)) post(u(i), v(s > 0 ? ns - 1 : 0), gone ? 0.3 : 1); }
  for (let i = 1; i < ns - 1; i++) for (const [s, share] of [[1, keep[1]], [-1, keep[3]]]) { const gone = lost(i, ns, share); if (!gone || some(i)) post(u(s > 0 ? nf - 1 : 0), v(i), gone ? 0.3 : 1); }
  const wide = D * 1.05, run = (share: number, z0: number, z1: number, x: number, along: boolean) => { if (share < 0.3) return; const l = (z1 - z0) * share, c = z0 + l / 2; if (along) { f.slab(x, c, wide, l, eave, eave + beam * 0.46, 1, f.c); f.slab(x, c, wide * 1.04, l, eave + beam * 0.46, eave + beam * 0.86, 1, shade(f.c, 0.95)); if (share === 1) f.slab(x, c, wide * 1.45, l, eave + beam * 0.86, eave + beam, 1, shade(f.c, 1.05)); } else { f.slab(c, x, l, wide, eave, eave + beam * 0.46, 1, f.c); f.slab(c, x, l, wide * 1.04, eave + beam * 0.46, eave + beam * 0.86, 1, shade(f.c, 0.95)); if (share === 1) f.slab(c, x, l, wide * 1.45, eave + beam * 0.86, eave + beam, 1, shade(f.c, 1.05)); } };
  run(keep[0], -W / 2, W / 2, v(ns - 1), false); run(keep[2], -W / 2, W / 2, v(0), false); run(keep[1], -L / 2, L / 2, u(nf - 1), true); run(keep[3], -L / 2, L / 2, u(0), true);
  if (doric) for (const s of [-1, 1]) { const n = (nf - 1) * 2; if (keep[s > 0 ? 0 : 2] === 1) for (let i = 0; i <= n; i++) f.slab(((i / n) - 0.5) * (W - D * 1.2), s * (v(ns - 1) + wide * 0.53), D * 0.36, 0.12, eave + beam * 0.47, eave + beam * 0.86, 1, shade(f.c, 0.82)); const e = (ns - 1) * 2; if (keep[s > 0 ? 1 : 3] === 1) for (let i = 0; i <= e; i++) f.slab(s * (u(nf - 1) + wide * 0.53), ((i / e) - 0.5) * (L - D * 1.2), 0.12, D * 0.36, eave + beam * 0.47, eave + beam * 0.86, 1, shade(f.c, 0.82)); }
  const y = eave + beam, rise = W * 0.125, tri = (z: number, s: number, x = W / 2 + D * 0.2, col = f.c) => { const a = f.at(-x * s, y, z), c = f.at(x * s, y, z), t = f.at(0, y + rise, z), n: V = [f.o[0] * s, 0, f.o[1] * s], g = [a, c, t].map((p) => m.v(p[0], p[1], p[2], n, 3, col[0], col[1], col[2])); m.idx.push(g[0], g[1], g[2]); };
  if (k.gable) { const e = L / 2 + D * 0.15, x = W / 2 + D * 0.25, roofed = !!k.cell && k.h !== 13.2, tile = roofed ? shade(f.c, 0.8) : f.c;
    if (roofed) { tri(e, 1); tri(-e, -1); f.quad(f.at(x, y, e), f.at(x, y, -e), f.at(0, y + rise * 1.06, -e), f.at(0, y + rise * 1.06, e), tile); f.quad(f.at(-x, y, -e), f.at(-x, y, e), f.at(0, y + rise * 1.06, e), f.at(0, y + rise * 1.06, -e), tile); }
    else for (const s of [1, -1]) { const z = s * (L / 2 - wide * 0.55), t = wide * 0.4; tri(z + t * s, s); tri(z - t * s, -s); for (const q of [1, -1]) f.quad(f.at(q * x, y, z + t * q), f.at(q * x, y, z - t * q), f.at(0, y + rise, z - t * q), f.at(0, y + rise, z + t * q), shade(f.c, 1.06)); } }
  if (k.cell) { const wall = shade(f.c, 0.96), cw = engaged ? W - D * 1.5 : cellW; f.slab(0, cellZ, cw, cellL, up, eave + beam * 0.3, 1, wall); f.door(0, cellZ + cellL / 2 + 0.05, Math.min(3.2, cw * 0.3), up, up + H * 0.72); }
};
/** A wall with one opening in each bay, seen through; round or pointed head. */
export function pierce(m: Sink, a: P2, b: P2, y0: number, y1: number, t: number, c: V, hole: { w: number; y0: number; y1: number; rise: number; sharp?: boolean } | null, cap = true): void {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n: P2 = [u[1], -u[0]], f = new Frame(m, a[0], 0, a[1], n, c);
  const at = (s: number, y: number, k: number): V => [a[0] + u[0] * s + n[0] * k * (t / 2), y, a[1] + u[1] * s + n[1] * k * (t / 2)], face4 = (s0: number, s1: number, ya0: number, ya1: number, yb0: number, yb1: number) => { for (const k of [1, -1]) { const p = at(s0, ya0, k), q = at(s1, yb0, k), r = at(s1, yb1, k), o = at(s0, ya1, k), v = [p, q, r, o].map((w) => m.v(w[0], w[1], w[2], [n[0] * k, 0, n[1] * k], 3, c[0], c[1], c[2])); if (k > 0) m.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); else m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); } };
  const lie = (p: V, q: V, r: V, o: V, col = c) => { const v = [p, q, r, o]; f.quad(v[0], v[1], v[2], v[3], col); };
  if (!hole || hole.w > l - 0.3) face4(0, l, y0, y1, y0, y1);
  else {
    const s0 = (l - hole.w) / 2, s1 = s0 + hole.w, N = 6, arc = (i: number): P2 => { const x = i / N, e = Math.abs(x * 2 - 1); return [s0 + hole.w * x, hole.y1 + hole.rise * (hole.sharp ? 1 - e ** 1.5 : Math.sqrt(Math.max(0, 1 - e * e)))]; }, dim = shade(c, 0.72);
    face4(0, s0, y0, y1, y0, y1); face4(s1, l, y0, y1, y0, y1); if (hole.y0 > y0) face4(s0, s1, y0, hole.y0, y0, hole.y0);
    for (let i = 0; i < N; i++) { const p = arc(i), q = arc(i + 1); face4(p[0], q[0], p[1], y1, q[1], y1); lie(at(p[0], p[1], -1), at(p[0], p[1], 1), at(q[0], q[1], 1), at(q[0], q[1], -1), dim); }
    lie(at(s0, hole.y0, -1), at(s0, hole.y0, 1), at(s0, hole.y1, 1), at(s0, hole.y1, -1), dim); lie(at(s1, hole.y0, 1), at(s1, hole.y0, -1), at(s1, hole.y1, -1), at(s1, hole.y1, 1), dim);
    if (hole.y0 > y0) lie(at(s0, hole.y0, -1), at(s1, hole.y0, -1), at(s1, hole.y0, 1), at(s0, hole.y0, 1), shade(c, 1.05));
  }
  if (cap) { const v = [at(0, y1, 1), at(l, y1, 1), at(l, y1, -1), at(0, y1, -1)].map((p) => m.v(p[0], p[1], p[2], [0, 1, 0], 3, c[0], c[1], c[2])); m.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); }
}
/** Middle, long axis and half axes of a rounded outline. */
function oval(ring: P2[]): { x: number; z: number; u: P2; a: number; b: number } {
  const pts: P2[] = []; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2)); for (let k = 0; k < n; k++) pts.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]); });
  let x = 0, z = 0; for (const p of pts) { x += p[0] / pts.length; z += p[1] / pts.length; }
  let xx = 0, zz = 0, xz = 0; for (const p of pts) { xx += (p[0] - x) ** 2; zz += (p[1] - z) ** 2; xz += (p[0] - x) * (p[1] - z); }
  const t = Math.atan2(2 * xz, xx - zz) / 2, u: P2 = [Math.cos(t), Math.sin(t)]; let p0 = 0, p1 = 0, q0 = 0, q1 = 0; for (const p of pts) { const e = (p[0] - x) * u[0] + (p[1] - z) * u[1], g = -(p[0] - x) * u[1] + (p[1] - z) * u[0]; p0 = Math.min(p0, e); p1 = Math.max(p1, e); q0 = Math.min(q0, g); q1 = Math.max(q1, g); }
  const e = (p0 + p1) / 2, g = (q0 + q1) / 2; return { x: x + e * u[0] - g * u[1], z: z + e * u[1] + g * u[0], u, a: (p1 - p0) / 2, b: (q1 - q0) / 2 };
}
const GATE = 2.4;
const around = (o: ReturnType<typeof oval>, t: number, inset: number): P2 => { const e = Math.cos(t) * (o.a - inset), g = Math.sin(t) * (o.b - inset); return [o.x + e * o.u[0] - g * o.u[1], o.z + e * o.u[1] + g * o.u[0]]; };
/** An amphitheatre: storeys of arches outside, steps of seats down to the sand, and a way in at both ends. */
const arena: Draw = (m, b, ring, low) => {
  const k = fact(b.id)!, o = oval(ring), n = k.arches!, c = linear(k.rgb!), lv = k.levels!, h = k.h, step = (Math.PI * 2) / n, off = step / 2, storey = h / (lv + (lv > 1 ? 0.12 : 0)), left = k.left ?? 1;
  for (let i = 0; i < n; i++) {
    const t0 = i * step - off, t1 = t0 + step, p = around(o, t1, 0.8), q = around(o, t0, 0.8), gate = i === 0 || i * 2 === n, part = left < 1 && ((i + n * 0.1) % n) / n > left;
    for (let j = 0; j < lv; j++) { if (part && j > 0) break; const y0 = low + storey * j, y1 = j === lv - 1 ? low + (part ? h * 0.3 : h) : low + storey * (j + 1), wide = Math.hypot(p[0] - q[0], p[1] - q[1]), last = k.shell && j === lv - 1, w = last ? 1.6 : Math.max(1.6, wide * (gate && !j ? 0.72 : 0.6)); if (j === 0) pierce(m, p, q, low - 8, low, 1.5, c, null, false); pierce(m, p, q, y0, y1, 1.5, c, part ? null : { w, y0: last ? y0 + storey * 0.3 : y0 + (j ? 0.9 : 0), y1: y0 + storey * (last ? 0.62 : 0.8) - (last ? 0 : w / 2), rise: last ? 0.01 : w / 2 }, j === lv - 1 || part); }
    // String courses.
    if (!part) for (let j = 1; j <= lv; j++) { const p2 = around(o, t1, -0.25), q2 = around(o, t0, -0.25), y = Math.min(low + storey * j, low + h) - 0.35; pierce(m, [(p[0] + p2[0]) / 2, (p[1] + p2[1]) / 2], [(q[0] + q2[0]) / 2, (q[1] + q2[1]) / 2], y, y + 0.4, 1.1, shade(c, 0.93), null); }
  }
  const inner = k.shell ? 14 : 3.4, rows = Math.max(3, Math.min(18, Math.round((k.deep! - inner) / 1.7))), N = Math.max(48, n), seat = shade(c, 0.94), F = new Frame(m, 0, 0, 0, [0, 1], c), top = k.seats!;
  for (let i = 0; i < N; i++) { const t0 = (i / N) * Math.PI * 2, t1 = ((i + 1) / N) * Math.PI * 2, mid = (t0 + t1) / 2; if (Math.abs(Math.sin(mid)) * o.b < GATE) continue;
    const V3 = (p: P2, y: number): V => [p[0], low + y, p[1]];
    const rise = (r: number) => 1.6 + ((top - 1.6) * r) / rows, at = (r: number) => k.deep! - ((k.deep! - inner) * r) / rows;
    for (let r = 0; r <= rows; r++) { const a = around(o, t0, at(r)), e = around(o, t1, at(r)), out = r < rows ? at(r + 1) : k.shell ? inner - 1 : 1.5, g = around(o, t0, out), j = around(o, t1, out); F.quad(V3(a, r ? rise(r - 1) : -4), V3(e, r ? rise(r - 1) : -4), V3(e, rise(r)), V3(a, rise(r)), shade(seat, 0.8)); F.quad(V3(a, rise(r)), V3(e, rise(r)), V3(j, rise(r)), V3(g, rise(r)), seat); }
    const a = around(o, t0, inner), e = around(o, t1, inner), y = top; F.quad(V3(e, -4), V3(a, -4), V3(a, y), V3(e, y), shade(c, 0.6)); }
  // The walls of the two passages.
  for (const e of [0, Math.PI]) for (const s of [-1, 1]) { const g = Math.asin(Math.min(0.9, (GATE + 0.6) / o.b)), t = e + s * g, a = around(o, t, inner), d = around(o, t, k.deep!), y = top, v: V[] = [[a[0], low - 8, a[1]], [d[0], low - 8, d[1]], [d[0], low + 1.6, d[1]], [a[0], low + y, a[1]]]; F.quad(v[0], v[1], v[2], v[3], shade(c, 0.7)); F.quad(v[1], v[0], v[3], v[2], shade(c, 0.7)); }
};
/** Walls of a church without a roof: tall pointed windows open to the sky, buttresses between. */
const abbey: Draw = (m, b, ring, low) => {
  const c = linear(String(b.tags.facade_color ?? "#a9a091").slice(1)); let s = 0; ring.forEach((a, i) => { const q = ring[(i + 1) % ring.length]; s += a[0] * q[1] - q[0] * a[1]; }); const p = s > 0 ? ring : [...ring].reverse();
  const nave = fact(b.id)?.nave, kx = 111320 * Math.cos(Number(b.tags.lat0) * rad), [ax, az, ex, ez] = nave ? [b.cx + (nave[1] - Number(b.tags.lon0)) * kx, b.cz - (nave[0] - Number(b.tags.lat0)) * 111320, (nave[3] - nave[1]) * kx, -(nave[2] - nave[0]) * 111320] : [0, 0, 0, 0];
  const wall = (a: P2, e: P2, open: boolean, k0: number) => { const tall = !nave || ex * ((a[1] + e[1]) / 2 - az) - ez * ((a[0] + e[0]) / 2 - ax) > 0, k = nave ? (tall ? 1 : 0.32) : k0, l = Math.hypot(e[0] - a[0], e[1] - a[1]), wobble = (Math.sin(Math.round(a[0] / 14) * 1.7 + Math.round(a[1] / 14) * 2.3) + 1) / 2, h = b.h * k * (0.84 + wobble * 0.16); const bath = b.tags.form === "bath"; pierce(m, a, e, low - 8, low + h, bath ? 1.8 : 1.3, c, bath ? (l < 3.4 || (Math.round(a[0]) * 7 + Math.round(a[1]) * 3) % 3 === 0 && !open ? null : { w: Math.min(3.2, l * 0.6), y0: open ? low - 0.2 : low + h * 0.46, y1: open ? low + 4 : low + h * 0.62, rise: 1.5 }) : l < 3.4 ? null : open ? { w: Math.min(3, l * 0.6), y0: low - 0.2, y1: low + 2.4, rise: 1.6, sharp: true } : { w: Math.min(2.6, l * 0.46), y0: low + h * 0.24, y1: low + h * 0.56, rise: Math.min(h * 0.18, 2.6), sharp: true }); };
  for (const [a, e, open] of entries(p, 5.4)) wall(a, e, open, 1);
  for (const y of b.yards ?? []) for (const [a, e, open] of entries(pairs(y), 5.4)) wall(a, e, open, 0.6);
};
function edges(p: P2[], step: number): [P2, P2][] { const out: [P2, P2][] = []; p.forEach((a, i) => { const e = p[(i + 1) % p.length], l = Math.hypot(e[0] - a[0], e[1] - a[1]), n = Math.max(1, Math.round(l / step)); if (l > 0.8 && (Math.abs(e[0] - a[0]) < 0.02 || Math.abs(e[1] - a[1]) < 0.02)) return; /* where the map sheet was cut */ for (let k = 0; k < n; k++) out.push([[a[0] + ((e[0] - a[0]) * k) / n, a[1] + ((e[1] - a[1]) * k) / n], [a[0] + ((e[0] - a[0]) * (k + 1)) / n, a[1] + ((e[1] - a[1]) * (k + 1)) / n]]); }); return out; }
const spin = (r: P2[]): P2[] => { let s = 0; r.forEach((a, i) => { const q = r[(i + 1) % r.length]; s += a[0] * q[1] - q[0] * a[1]; }); return s > 0 ? r : [...r].reverse(); };
/** The bays of a low enclosing wall that are left open: the middle of each long side. */
const entries = (p: P2[], step = 4): [P2, P2, boolean][] => { const q = box(p); return edges(p, step).map(([a, e]) => { const x = (a[0] + e[0]) / 2 - q.x, z = (a[1] + e[1]) / 2 - q.z; return [a, e, Math.min(Math.abs(x * q.u[0] + z * q.u[1]), Math.abs(-x * q.u[1] + z * q.u[0])) < 2.6]; }); };
const rim: Draw = (m, b, ring, low) => { const c = linear(String(b.tags.facade_color ?? "#a9a091").slice(1)); for (const [a, e, open] of entries(spin(ring))) if (!open) pierce(m, a, e, low - 8, low + b.h, 0.9, c, null); };
const slab: Draw = (m, b, ring, low) => { const { f } = front(m, b, ring, low), q = spin(ring).map(([x, z]) => [(x - f.x) * f.o[1] - (z - f.z) * f.o[0], (x - f.x) * f.o[0] + (z - f.z) * f.o[1]] as P2).reverse(); let s = 0; q.forEach((a, i) => { const e = q[(i + 1) % q.length]; s += a[0] * e[1] - e[0] * a[1]; }); f.body(s > 0 ? q.reverse() : q, -9, b.h, 0.98); };
/** A brick hall without its roof: low walls and two rows of pillars. */
const hall: Draw = (m, b, ring, low) => {
  const q = box(ring), f = new Frame(m, q.x, low, q.z, q.u, linear(String(b.tags.facade_color).slice(1))); f.slab(0, 0, q.w, q.l, -9, 0.9, 0.99, f.c);
  const n = Math.max(2, Math.round(q.l / 4.2)); for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const h = 1.6 + ((i * 7 + (s > 0 ? 3 : 0)) % 5) * 0.8; f.slab(s * q.w * 0.24, ((i + 0.5) / n - 0.5) * q.l * 0.9, 0.9, 0.9, 0.9, 0.9 + h, 0.96, shade(f.c, 1.06)); }
};
/** An open hall of granite pillars under a flat stone roof. */
const pillars: Draw = (m, b, ring, low) => {
  const q = box(ring), f = new Frame(m, q.x, low, q.z, q.u, linear(String(b.tags.facade_color).slice(1))), h = b.h; f.slab(0, 0, q.w, q.l, -9, 1, 0.99, shade(f.c, 0.95)); f.slab(0, 0, q.w * 0.97, q.l * 0.97, h - 0.7, h, 1, f.c); f.slab(0, 0, q.w * 0.9, q.l * 0.9, h, h + 0.6, 0.97, shade(f.c, 0.92));
  const nu = Math.max(2, Math.min(9, Math.round(q.w / 3.2))), nv = Math.max(2, Math.min(14, Math.round(q.l / 3.2)));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) if (i === 0 || j === 0 || i === nu - 1 || j === nv - 1) { const x = (i / (nu - 1) - 0.5) * q.w * 0.88, z = (j / (nv - 1) - 0.5) * q.l * 0.88; f.slab(x, z, 0.62, 0.62, 1, h - 1.2, 1, shade(f.c, 1.03)); f.slab(x, z, 1.1, 1.1, h - 1.2, h - 0.7, 1, f.c); }
  if (q.w > 9 && q.l > 9) f.slab(0, 0, q.w * 0.42, q.l * 0.42, 1, h - 0.7, 1, shade(f.c, 0.5));
};
/** Six columns with their beam, on the edge of the great platform. */
const six: Draw = (m, b, _ring, low) => {
  const k = fact(b.id)!, f = new Frame(m, b.cx, low, b.cz, facing(k.face!), linear(k.rgb!)), up = 2.2, H = 19.9, D = 2.2; f.slab(0, 0, 30, 4.4, -4, up, 1, shade(f.c, 0.92));
  for (let i = 0; i < 6; i++) { const u = (i / 5 - 0.5) * 24.4, p = f.at(u, up, 0); f.slab(u, 0, 2.9, 2.9, up, up + 0.5, 1, f.c); turned(m, p[0], p[1], p[2], [[D * 0.62, 0.5], [D * 0.62, 1], [D * 0.5, 1.3], [D * 0.43, H - 2.4], [D * 0.44, H - 2.3], [D * 0.68, H]], f.c, 16); }
  f.slab(0, 0, 27, 2.3, up + H, up + H + 1.5, 1, f.c); f.slab(0, 0, 27, 2.1, up + H + 1.5, up + H + 2.6, 1, shade(f.c, 0.9)); f.slab(0, 0, 27.6, 3.4, up + H + 2.6, up + H + 3.4, 1.02, shade(f.c, 1.06));
};
/** Slender fluted columns on bell-shaped feet, with a capital of scrolls and two kneeling bulls. */
const persian = (f: Frame, u: number, v: number, H: number): void => { const p = f.at(u, 0, v), c = f.c; turned(f.m, p[0], p[1], p[2], [[1.15, -2], [1.2, 0.5], [0.95, 1.5], [0.72, 1.9], [0.78, 2.1], [0.74, 2.3], [0.62, H * 0.78], [0.8, H * 0.8], [0.62, H * 0.83], [0.82, H * 0.88], [0.6, H * 0.9]], c, 14); f.slab(u, v, 1.1, 1.1, H * 0.9, H * 0.95, 1, c); f.slab(u, v, 2.6, 0.9, H * 0.95, H, 0.9, shade(c, 0.94)); };
/** Which of the seventy-two columns stand: thirteen, more of them in the porches than in the hall. Their places here are set by eye. */
const STANDING: [number, number][] = [[-52, -21.6], [-52, -4.3], [-52, 13], [-52, 21.6], [-43.4, 4.3], [52, -13], [52, 4.3], [52, 21.6], [-13, 52], [4.3, 52], [21.6, 43.4], [-4.3, -4.3], [13, 13]];
const apadana: Draw = (m, b, _ring, low) => { const k = fact(b.id)!, f = new Frame(m, b.cx, low, b.cz, facing(k.face!), linear(k.rgb!)); for (const [u, v] of STANDING) persian(f, u, v, 19); for (let i = -2.5; i < 3; i++) for (let j = -2.5; j < 3; j++) if (!STANDING.some(([u, v]) => Math.hypot(u - i * 8.65, v - j * 8.65) < 2)) { const p = f.at(i * 8.65, 0, j * 8.65); turned(m, p[0], p[1], p[2], [[1.2, -2], [1.2, 0.35], [0.02, 0.4]], f.c, 12); } };
const PIERS: [number, number, number, number][] = [[-2.9, 11.2, 1.5, 5.6], [2.9, 11.2, 1.5, 5.6], [-2.9, -11.2, 1.5, 5.6], [2.9, -11.2, 1.5, 5.6]], INNER: [number, number][] = [[-4.4, -4.4], [4.4, -4.4], [4.4, 4.4]];
/** The Gate of All Nations: bulls to the west, winged bulls with the heads of men to the east. */
const gateway: Draw = (m, b, _ring, low) => {
  const k = fact(b.id)!, f = new Frame(m, b.cx, low, b.cz, facing(k.face!), linear(k.rgb!)), lit = shade(f.c, 1.06);
  for (const [u, v, w, d] of PIERS) { const o = Math.sign(v), H = 10.6; f.slab(u, v, w, d, -3, H, 0.98, f.c); f.slab(u, v, w * 1.15, d * 1.05, H, H + 0.8, 1, lit);
    f.slab(u, v + o * (d / 2 + 0.5), w * 1.05, 1.6, 1.6, 5.4, 0.92, lit); for (const s of [-1, 1]) f.slab(u + s * 0.45, v + o * (d / 2 + 0.9), 0.5, 0.7, -1, 1.7, 1, lit); f.slab(u, v + o * (d / 2 + 0.9), w * 0.72, 1.3, 5.2, 7.4, 0.86, lit);
    if (o < 0) for (let i = 0; i < 4; i++) f.slab(u, v - o * (0.2 + i * 0.7), w + 0.24, 0.5, 4 + i * 0.5, 6.2 + i * 0.6, 1, shade(f.c, 0.9)); }
  for (const [u, v] of INNER) persian(f, u, v, 16.5);
};
/** The rock fronts of Abu Simbel: Ramses four times over, seated, and beside the smaller temple standing with his queen. */
const colossi: Draw = (m, b, _ring, low) => {
  const k = fact(b.id)!, f = new Frame(m, b.cx, low, b.cz, facing(k.face!), linear(k.rgb!)), W = k.floor![0], H = k.h, big = H > 20, dim = shade(f.c, 0.84), lit = shade(f.c, 1.06), v = big ? 5.2 : 1.6;
  const wall = (u0: number, u1: number, w0: number, w1: number, y0: number, y1: number, v0: number, v1: number, c: V) => { const q = (u: number, y: number, z: number) => f.at(u, y, z); f.quad(q(u0, y0, v0), q(u1, y0, v0), q(w1, y1, v1), q(w0, y1, v1), c); f.quad(q(u1, y0, v0), q(u1, y0, v0 - 9), q(w1, y1, v1 - 9), q(w1, y1, v1), dim); f.quad(q(u0, y0, v0 - 9), q(u0, y0, v0), q(w0, y1, v1), q(w0, y1, v1 - 9), dim); f.quad(q(w0, y1, v1), q(w1, y1, v1), q(w1, y1, v1 - 9), q(w0, y1, v1 - 9), lit); };
  wall(-W / 2, W / 2, -W * 0.44, W * 0.44, -9, H * 0.92, 0, big ? -3.6 : -1, f.c); f.slab(0, big ? -7.4 : -5, W * 0.9, 8, H * 0.92, H, 1.02, lit);
  if (big) { for (let i = 0; i < 20; i++) f.slab((i / 19 - 0.5) * W * 0.84, -3.4, 0.9, 1, H, H + 2, 0.7, dim); f.slab(0, v / 2, W * 0.98, v + 2.6, -9, 1.6, 1, f.c); f.door(0, v + 1.35, 3, -0.2, 1.6); f.slab(0, -1.6, 2, 1.2, 13.4, 18, 0.9, lit); }
  // The hill the temples were moved into in 1968, heaped up over a concrete vault. The survey does not show it; its size is a guess from the depth of the rooms.
  const R = big ? 46 : 34, hill = new Frame(m, ...f.at(0, 0, -R - 3), f.o, [f.c[0] * 0.86, f.c[1] * 0.93, f.c[2] * 1.05]), ringed = (k: number): P2[] => Array.from({ length: 22 }, (_, i) => { const t = (-i / 22) * Math.PI * 2, q = R * k * (1 + 0.05 * Math.sin(i * 2.7 + (big ? 0 : 2)) + 0.03 * Math.sin(i * 5.1)); return [Math.cos(t) * q * 1.1, Math.sin(t) * q]; });
  for (let i = 0; i < 6; i++) { const y = (t: number) => (H + 5) * Math.sin((t * Math.PI) / 2), k = (t: number) => Math.cos((t * Math.PI) / 2) ** 0.62; const a = i / 6.5, e = (i + 1) / 6.5; hill.body(ringed(k(a)), i ? y(a) : -6, y(e), k(e) / k(a), i % 2 ? hill.c : shade(hill.c, 0.97), i === 5, 2); }
  f.door(0, big ? 0.12 : 0.1, big ? 3.2 : 2, big ? 1.6 : 0, big ? 9.4 : 4.6);
  const at = big ? [-14.3, -6.1, 6.1, 14.3] : [-11.4, -7.3, -3.2, 3.2, 7.3, 11.4];
  at.forEach((u, i) => {
    const g = new Frame(m, ...f.at(u, big ? 1.6 : 0, big ? 0 : -0.1), f.o, lit);
    if (big) {
      g.slab(0, 1, 6.2, 4, 0, 9, 1, dim); g.slab(0, 0, 4.8, 2.4, 9, 13, 1, dim);
      for (const s of [-1, 1]) { g.slab(s * 1.15, 4.1, 1.7, 1.8, 0.7, 7.6, 1); g.slab(s * 1.15, 4.7, 1.8, 2.9, 0, 0.9, 1); g.slab(s * 1.2, 3.1, 2, 4, 6.9, 8.7, 1); }
      if (i === 1) { g.slab(0, 1.2, 4.6, 2.2, 8.7, 11, 0.8); g.slab(-2.6, 8.2, 3.4, 3, -1.6, 1, 0.8); return; } // its head and chest fell in an earthquake
      g.slab(0, 1.5, 4, 2.3, 8.7, 12.4, 1.14); g.slab(0, 1.5, 5.8, 2.4, 12.2, 14.4, 0.86); for (const s of [-1, 1]) { g.slab(s * 2.6, 1.7, 1.2, 1.7, 9, 13.6, 1); g.slab(s * 2, 3.2, 1.1, 3.4, 8.6, 9.5, 1); }
      g.slab(0, 1.2, 4.3, 1.7, 13.9, 17.6, 0.72, shade(lit, 0.92)); g.slab(0, 2, 2.3, 1.9, 14.4, 17.3, 1.04); g.slab(0, 3.1, 0.8, 0.7, 13, 14.9, 1); g.slab(0, 3.05, 0.44, 0.5, 15.5, 16.2, 0.7);
      for (const s of [-1, 1]) g.slab(s * 0.55, 2.98, 0.6, 0.1, 16.3, 16.5, 1, shade(lit, 0.5));
      const p = g.at(0, 17.3, 1.7); turned(m, p[0], p[1], p[2], [[1.35, 0], [1.75, 1.7], [1.1, 1.8], [1, 2.8], [0.55, 3.7], [0.1, 3.9]], lit, 12);
      for (const s of [-1.9, 0, 1.9]) if (s || i !== 2) g.slab(s * 1.35, 4.7, 0.9, 0.8, 0, s ? 4.2 : 3, 0.86); // family at the knees
    } else {
      for (const s of [-1, 1]) g.slab(s * 1.95, 0.6, 0.7, 1.4, 0, 10.6, 0.9, f.c);
      for (const s of [-1, 1]) g.slab(s * 0.45, 0.7 + (s > 0 ? 0.35 : 0), 0.72, 0.9, 0, 4.6, 1); g.slab(0, 0.7, 1.8, 1, 4.2, 6.2, 0.9); g.slab(0, 0.7, 2.3, 1, 6, 7.4, 0.9); for (const s of [-1, 1]) g.slab(s * 1.15, 0.7, 0.45, 0.7, 4, 7.2, 1); g.slab(0, 0.7, 1.4, 0.9, 7.3, 8.6, 0.9); g.slab(0, 0.95, 0.86, 0.8, 7.5, 8.6, 1); g.slab(0, 0.7, 1, 0.7, 8.6, 10, 0.7);
    }
  });
};
const bayon: Draw = (m, b, ring, low) => {
  const q = box(ring), f = new Frame(m, q.x, low, q.z, q.u, linear(String(b.tags.facade_color).slice(1))), W = q.w, L = q.l;
  f.slab(0, 0, W, L, -9, 1.6, 0.995, shade(f.c, 0.92));
  const side = (g: Frame, w: number, v: number, y: number) => { g.slab(0, v, w, 3.6, y, y + 3.6, 1, f.c); g.slab(0, v, w, 4.2, y + 3.6, y + 5, 0.985, shade(f.c, 0.88)); const n = Math.round(w / 3.6); for (let i = 0; i < n; i++) g.door(((i + 0.5) / n - 0.5) * w * 0.97, v + 1.86, 1.7, y + 0.2, y + 3); };
  for (const [k, y] of [[1, 1.6], [0.62, 4.2]] as [number, number][]) { if (k < 1) f.slab(0, 0, W * k + 3, L * k + 3, 1.6, y, 0.99, shade(f.c, 0.94)); for (let s = 0; s < 4; s++) { const o = [[f.o[0], f.o[1]], [-f.o[1], f.o[0]], [-f.o[0], -f.o[1]], [f.o[1], -f.o[0]]][s] as P2; side(new Frame(m, f.x, f.y, f.z, o, f.c), (s % 2 ? L : W) * k - 2, ((s % 2 ? W : L) * k) / 2 - 3, y); } }
  f.slab(0, 0, W * 0.4, L * 0.4, 4, 13, 0.96, shade(f.c, 0.96));
  tower(f, 0, 0, W * 0.13, 12, b.h - 12, "bayon", 0);
  const spots: [number, number, number, number][] = []; for (let i = 0; i < 8; i++) { const t = ((i + 0.5) / 8) * Math.PI * 2; spots.push([Math.cos(t) * W * 0.185, Math.sin(t) * L * 0.185, 12.5, 14]); }
  for (const u of [-1, -0.5, 0, 0.5, 1]) for (const v of [-1, -0.5, 0, 0.5, 1]) if (Math.max(Math.abs(u), Math.abs(v)) === 1) spots.push([u * W * 0.29, v * L * 0.29, 8, 13]);
  for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]]) spots.push([u * (W / 2 - 4), v * (L / 2 - 4), 5.5, 9]);
  for (const [x, z, y, h] of spots) tower(f, x, z, h * 0.27, y, h, "bayon", 0);
};
export const ANCIENT: Record<string, Draw> = { maya: stepped(true, false), comb: stepped(true, true), mexica: stepped(false, false), range, block: slab, prang: lone("prang"), java: lone("java"), shikhara: lone("shikhara"), chedi: bell, gallery, rim, hewn, hall, pillar: pillars, peristyle, arena, abbey, bath: abbey, bayon, six, colossi, apadana, gate: gateway };

/** What stops a visitor, where that is not the outline. Same layout as the list of bars in piece.ts. */
export function stops(b: House, ring: P2[], low: number): number[] | null {
  const out: number[] = [], bar = (a: P2, e: P2, half: number, h: number) => out.push(a[0], a[1], e[0], e[1], half, low + h);
  // What is drawn fills a plain box, or a little less where the corners are cut away.
  const cut = b.tags.ancient ? ({ prang: 0.84, java: 0.84, shikhara: 0.84, chedi: 0.84, maya: 0.98, comb: 0.98, mexica: 0.98, range: 0.98, gallery: 0.98, hall: 0.98, pillar: 0.98, bayon: 0.99 } as Record<string, number>)[String(b.tags.form)] : undefined;
  if (cut) { const q = box(ring), w = q.w * cut, l = (cut < 0.9 && q.l < q.w * 1.35 ? q.w : q.l) * cut, at = (u: number, v: number): P2 => [q.x + q.u[0] * u - q.u[1] * v, q.z + q.u[1] * u + q.u[0] * v], c = [at(-l / 2, -w / 2), at(l / 2, -w / 2), at(l / 2, w / 2), at(-l / 2, w / 2)]; c.forEach((a, i) => bar(a, c[(i + 1) % 4], 0.05, b.tags.form === "hall" ? 0.9 : b.h)); return out; }
  if (b.tags.form === "rim") { for (const [a, e, open] of entries(spin(ring))) if (!open) bar(a, e, 0.45, b.h); return out; }
  if (b.tags.form === "abbey" || b.tags.form === "bath") { for (const [r, k] of [[spin(ring), 1], ...(b.yards ?? []).map((y) => [pairs(y), 0.6])] as [P2[], number][]) for (const [a, e, open] of entries(r, 5.4)) { const l = Math.hypot(e[0] - a[0], e[1] - a[1]); if (!open || l < 3.4) bar(a, e, 0.65, b.h * k); else { const w = (l - Math.min(3, l * 0.6)) / 2 / l, at = (t: number): P2 => [a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t]; bar(a, at(w), 0.65, b.h); bar(at(1 - w), e, 0.65, b.h); } } return out; }
  if (b.tags.wide !== undefined) { // set down by hand: its own floor, not the square around it
    const k = fact(b.id), f = k?.floor ?? (k ? [30, 4.4] : null); if (!k || !f) return null;
    if (b.tags.form === "apadana" || b.tags.form === "gate") { const o = facing(k.face!), at = (u: number, w: number): P2 => [b.cx + o[1] * u + o[0] * w, b.cz - o[0] * u + o[1] * w]; for (const [u, v] of b.tags.form === "gate" ? INNER : STANDING) bar(at(u, v), at(u + 0.05, v), 0.9, 12); if (b.tags.form === "gate") for (const [u, v, w, d] of PIERS) bar(at(u, v - d / 2), at(u, v + d / 2 + Math.sign(v) * 0.8), w / 2, 10); return out; }
    const o = facing(k.face!), v = b.tags.form === "colossi" ? [-10, k.h > 20 ? 6.6 : 1.4] : [-f[1] / 2, f[1] / 2 + (k.podium ? 3.6 : 0)], at = (u: number, w: number): P2 => [b.cx + o[1] * u + o[0] * w, b.cz - o[0] * u + o[1] * w], q = [at(-f[0] / 2, v[0]), at(f[0] / 2, v[0]), at(f[0] / 2, v[1]), at(-f[0] / 2, v[1])];
    q.forEach((a, i) => bar(a, q[(i + 1) % 4], 0.05, b.h));
    if (b.tags.form === "colossi") { const R = k.h > 20 ? 46 : 34, c = at(0, -R - 3), p = (i: number): P2 => [c[0] + Math.cos((i / 16) * Math.PI * 2) * R, c[1] + Math.sin((i / 16) * Math.PI * 2) * R]; for (let i = 0; i < 16; i++) { const a = p(i), e = p(i + 1); if (((a[0] + e[0]) / 2 - b.cx) * o[0] + ((a[1] + e[1]) / 2 - b.cz) * o[1] < -2) bar(a, e, 0.05, 8); } }
    return out;
  }
  if (b.tags.form !== "arena") return null;
  const k = fact(b.id)!, o = oval(ring), N = 48, inner = k.deep!;
  for (const d of [0.8, inner]) for (let i = 0; i < N; i++) { const t0 = ((i + 0.5) / N) * Math.PI * 2, t1 = ((i + 1.5) / N) * Math.PI * 2, g = Math.asin(Math.min(0.9, (GATE + 0.6) / o.b)); let a = t0, e = t1; for (const c of [0, Math.PI, Math.PI * 2]) { if (Math.abs(a - c) < g) a = c + g; if (Math.abs(e - c) < g) e = c - g; } if (e > a) bar(around(o, a, d), around(o, e, d), 0.75, d > 1 ? 1.6 : k.h); }
  for (const e of [0, Math.PI]) for (const s of [-1, 1]) { const g = Math.asin(Math.min(0.9, (GATE + 0.6) / o.b)); bar(around(o, e + s * g, 0.8), around(o, e + s * g, inner), 0.1, 1.6); }
  return out;
}
