/** Natural arches and Balanced Rock. Surveys of the ground see an arch as a hill or not at all, so these are drawn by hand:
 *  places and lines from OpenStreetMap, spans and heights as published by the National Park Service, outlines after open photographs. */
type Pair = [ui: number, yi: number, uo: number, yo: number, deep: number];
export interface Arch {
  id: string; name: string; note: string; lat: number; lon: number;
  /** compass bearing of "to the right" for someone looking at it the usual way */ turn: number;
  /** height above the sea from which everything else counts */ low: number;
  rgb: string;
  /** along the arch: a point under it, the point above, and how thick the rock is from front to back */ line?: Pair[];
  /** a rock on a pillar: radius and height, foot to top */ post?: [number, number][];
  /** ground that is really open air: from and to along, from and to away from the visitor, level there, and its slope along */ cut?: [number, number, number, number, number, number?][];
  /** where to stand: along, away (negative is nearer), and how far up to look */ stand: [number, number, number];
}
/** Points read off a photograph, brought to metres. */
const px = (cx: number, y0: number, k: number, list: Pair[]): Pair[] => list.map(([a, b, c, d, e]) => [(a - cx) * k, (y0 - b) * k, (c - cx) * k, (y0 - d) * k, e]);
/** A plain opening of a given width and height in a wall of rock. */
const hole = (w: number, h: number, crown: number, leg: number, deep: number): Pair[] => Array.from({ length: 13 }, (_, i) => { const t = (i / 12) * Math.PI, c = -Math.cos(t), s = Math.sin(t) ** 0.8, up = i === 0 || i === 12; return [(c * w) / 2, up ? -4 : s * h, c * (w / 2 + leg), up ? -4 : Math.max(h * 0.5, s * 0.35 * h + h * 0.65) + crown, deep]; });

export const ARCHES: Arch[] = [
  { id: "delicate", name: "Delicate Arch", note: "Freestanding arch, 52 feet tall", lat: 38.74347, lon: -109.49929, turn: 248, low: 1476.5, rgb: "b9704a", stand: [6, -46, 7],
    line: px(330, 250, 0.077, [[287, 275, 230, 275, 4.6], [287, 245, 233, 245, 4.4], [288, 205, 231, 205, 4.2], [270, 180, 237, 178, 3], [280, 150, 240, 130, 3.4], [300, 118, 250, 85, 3.8], [318, 107, 275, 48, 3.8], [330, 106, 330, 43, 3.8], [346, 114, 386, 52, 3.8], [364, 140, 408, 100, 4], [372, 180, 455, 150, 4.6], [368, 220, 475, 200, 5.2], [366, 252, 488, 252, 6], [364, 290, 505, 290, 6.6]]) },
  { id: "landscape", name: "Landscape Arch", note: "One of the longest arches on Earth, 290 feet across", lat: 38.790511, lon: -109.607216, turn: 339, low: 1634, rgb: "bd8a62", stand: [6, -78, 5],
    line: px(985, 200, 0.2456, [[808, 225, 718, 225, 12], [808, 200, 722, 200, 12], [812, 170, 745, 165, 11], [830, 140, 790, 125, 8], [870, 118, 850, 110, 6], [920, 104, 905, 92, 5], [985, 103, 970, 91, 4.4], [1040, 107, 1040, 95, 5], [1090, 122, 1110, 91, 7], [1120, 145, 1180, 88, 10], [1140, 175, 1230, 85, 13], [1160, 215, 1290, 100, 15], [1164, 235, 1310, 170, 15], [1164, 245, 1312, 245, 15]]) },
  { id: "mesa", name: "Mesa Arch", note: "Arch on the canyon's edge, 90 feet across", lat: 38.3881, lon: -109.86359, turn: 195, low: 1860, rgb: "b88560", stand: [1, -17, 0],
    line: px(1605, 226, 0.1, [[1462, 330, 1350, 330, 9], [1465, 226, 1370, 226, 8.5], [1468, 218, 1378, 180, 7.5], [1476, 208, 1402, 166, 6.4], [1510, 200, 1480, 161, 5.2], [1560, 197, 1540, 157, 4.6], [1605, 196, 1595, 156, 4.4], [1650, 198, 1660, 162, 4.6], [1695, 205, 1725, 172, 5.4], [1735, 218, 1790, 195, 6.6], [1745, 230, 1825, 226, 8], [1750, 330, 1850, 330, 9]]) },
  { id: "rainbow", name: "Rainbow Bridge", note: "Natural bridge, 290 feet tall", lat: 37.0774, lon: -110.96418, turn: 240, low: 1131, rgb: "b87a58", stand: [-8, -120, 14], cut: [[-75, -34, -28, 28, 1141], [-34, 38, -30, 30, 1130]],
    line: px(250, 612, 0.45, [[130, 650, 68, 650, 15], [133, 612, 75, 612, 14], [160, 550, 100, 540, 13], [185, 510, 125, 480, 12], [215, 480, 170, 445, 11], [255, 464, 230, 426, 10], [290, 468, 290, 418, 10], [320, 490, 350, 428, 11], [338, 520, 400, 438, 14], [345, 560, 430, 445, 18], [348, 612, 470, 455, 20], [348, 650, 480, 650, 20]]) },
  { id: "double", name: "Double Arch", note: "Two arches from one foot, the taller 112 feet high", lat: 38.691545, lon: -109.540289, turn: 65, low: 1583, rgb: "b36f4c", stand: [-4, -72, 13], cut: [[-19, 23, -16, 15, 1586], [-24, 23, 15, 26, 1590], [-26, -6, 26, 52, 1596]],
    line: px(950, 725, 0.17, [[850, 760, 690, 760, 15], [842, 725, 690, 725, 15], [824, 640, 700, 535, 15], [850, 575, 760, 502, 12], [900, 543, 840, 486, 9], [950, 534, 920, 492, 7.5], [1010, 542, 1000, 488, 8], [1060, 575, 1070, 440, 12], [1085, 640, 1130, 440, 16], [1088, 700, 1170, 470, 18], [1088, 760, 1180, 760, 18]]) },
  { id: "double-west", name: "", note: "", lat: 38.691792, lon: -109.540563, turn: 65, low: 1595, rgb: "ad6b49", stand: [0, 0, 0], line: hole(18, 26, 6, 9, 8) },
  { id: "north-window", name: "North Window", note: "Arch, 93 feet wide", lat: 38.685716, lon: -109.532815, turn: 153, low: 1621, rgb: "b8764f", stand: [0, -42, 7], cut: [[-13, 13, -30, 30, 1621]], line: hole(28.3, 15.5, 6, 8, 11) },
  { id: "south-window", name: "South Window", note: "Arch, 105 feet wide", lat: 38.684795, lon: -109.53285, turn: 153, low: 1608, rgb: "b8764f", stand: [0, -44, 7], cut: [[-15, 15, -26, 26, 1608]], line: hole(32, 20, 6, 8, 11) },
  { id: "turret", name: "Turret Arch", note: "Arch, 64 feet tall", lat: 38.684377, lon: -109.534905, turn: 150, low: 1603, rgb: "b8764f", stand: [2, -46, 9], cut: [[-5.5, 5.5, -26, 26, 1603]], line: hole(10.7, 19.5, 5, 9, 10) },
  { id: "corona", name: "Corona Arch", note: "Arch, 140 feet across and 105 feet high", lat: 38.57993, lon: -109.62, turn: 355, low: 1327, rgb: "bb7347", stand: [-2, -46, 12], cut: [[-34, 21, -26, 26, 1328, 0.2]],
    line: px(1545, 690, 0.162, [[1405, 750, 1335, 750, 8], [1412, 705, 1345, 705, 7], [1440, 640, 1385, 610, 6.5], [1480, 570, 1430, 540, 6], [1530, 530, 1490, 500, 6], [1585, 519, 1560, 486, 6], [1630, 535, 1640, 488, 7], [1660, 575, 1720, 500, 10], [1680, 630, 1790, 502, 14], [1672, 665, 1840, 520, 16], [1660, 740, 1850, 740, 16]]) },
  { id: "balanced", name: "Balanced Rock", note: "Boulder on a pillar, 128 feet tall", lat: 38.70101, lon: -109.56462, turn: 335, low: 1538, rgb: "b06a48", stand: [0, -80, 12],
    post: [[13, -6], [11, 4], [9.4, 12], [7, 17], [4.6, 20.5], [2.9, 22.8], [3.4, 24], [6.8, 25.6], [8.8, 29], [9, 33], [7.6, 36.6], [4.6, 38.6], [0, 39]] },
];
const rad = Math.PI / 180, M = 111320;
/** Where to stand for the arch at a place, and what to look at. */
export function standAt(lat: number, lon: number): number[] | undefined {
  const w = ARCHES.find((a) => a.name && Math.abs(a.lat - lat) < 2e-5 && Math.abs(a.lon - lon) < 2e-5);
  if (!w) return;
  const a = w.turn * rad, b = a - Math.PI / 2, [u, v, up] = w.stand, c = Math.cos(lat * rad);
  return [w.lat + (Math.cos(a) * u + Math.cos(b) * v) / M, w.lon + (Math.sin(a) * u + Math.sin(b) * v) / (M * c), w.lat, w.lon, up];
}
/** Latitude, longitude, level out to, blended out to (metres), height. */
const COURTS = [[30.32215, 35.45172, 32, 75, 996], [30.33806, 35.4307, 42, 85, 1068]];
/** Takes away the hill that the survey saw where an arch stands over open air. */
export function opened(h: Float32Array, z: number, x: number, y: number): Float32Array {
  const n = 2 ** z;
  for (const w of ARCHES) if (w.cut) {
    const c = Math.cos(w.lat * rad), m = (40075016.686 * c) / n / 256, u0 = (((w.lon + 180) / 360) * n - x) * 256, v0 = (((1 - Math.asinh(Math.tan(w.lat * rad)) / Math.PI) / 2) * n - y) * 256, r = 90 / m;
    if (u0 < -r || v0 < -r || u0 > 256 + r || v0 > 256 + r) continue;
    h = h.slice();
    const a = w.turn * rad;
    for (let j = Math.max(0, Math.floor(v0 - r)); j < Math.min(256, v0 + r); j++) for (let i = Math.max(0, Math.floor(u0 - r)); i < Math.min(256, u0 + r); i++) {
      const e = (i + 0.5 - u0) * m, s = (j + 0.5 - v0) * m, u = e * Math.sin(a) - s * Math.cos(a), v = -e * Math.cos(a) - s * Math.sin(a);
      for (const [p, q, f, t, level, slope = 0] of w.cut) if (u > p && u < q && v > f && v < t) h[j * 256 + i] = Math.min(h[j * 256 + i], level + slope * u);
    }
  }
  // Courts before the cut fronts of Petra are level; between tall rocks the radar smears them into a slope.
  for (const [lat, lon, near, far, level] of COURTS) {
    const m = (40075016.686 * Math.cos(lat * rad)) / n / 256, u0 = (((lon + 180) / 360) * n - x) * 256, v0 = (((1 - Math.asinh(Math.tan(lat * rad)) / Math.PI) / 2) * n - y) * 256, r = far / m;
    if (u0 < -r || v0 < -r || u0 > 256 + r || v0 > 256 + r) continue;
    h = h.slice();
    for (let j = Math.max(0, Math.floor(v0 - r)); j < Math.min(256, v0 + r); j++) for (let i = Math.max(0, Math.floor(u0 - r)); i < Math.min(256, u0 + r); i++) { const d = Math.hypot(i + 0.5 - u0, j + 0.5 - v0) * m, t = Math.max(0, Math.min(1, (far - d) / (far - near))), k = t * t * (3 - 2 * t); h[j * 256 + i] += (level - h[j * 256 + i]) * k; }
  }
  return h;
}
