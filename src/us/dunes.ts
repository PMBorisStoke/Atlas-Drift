/**
 * Sand seas. The survey from orbit shows every dune wider than about thirty metres; the clean-up that takes roofs and trees out of it would
 * plane their crests off, so where the map says sand it is left alone. Smaller dunes between them, and the ripples, are made up.
 */
import { type Feature, type Layer, vector } from "./data";

const EARTH = 40075016.68, rad = Math.PI / 180;
/** Colour of the sand in well known dune fields: latitude, longitude, reach in kilometres, colour, and where the dune-building wind comes from. */
const FIELDS: [number, number, number, string, number][] = [
  [31.1, -3.98, 40, "d08a50", 60], [29.75, -5.6, 80, "d79a60", 60], [30.6, 6.8, 420, "dca566", 50], [30, 0.6, 330, "d99d5e", 50], [27.6, 13, 420, "d8a468", 60], [25.5, 11.5, 300, "d5985c", 60], [28.5, 25.7, 380, "dfc08c", 350], [22, 28, 700, "dab583", 10], [18, 10, 700, "d9a566", 65], [20, -4, 800, "dcb07a", 50], [19, 17, 500, "dba96c", 55],
  [-24.7, 15.35, 160, "c06a3c", 215], [-22.5, 14.45, 80, "d9b07c", 215], [-26.8, 20.4, 260, "bd6540", 230], [22.5, 53, 420, "cf8850", 330], [19.5, 48, 480, "cd8a55", 40], [22, 58.7, 120, "c98a52", 200], [28.3, 41, 230, "bd6a42", 320], [24.6, 45.5, 160, "bf7446", 330], [30.6, 34.4, 80, "d8bd8c", 280], [26.9, 70.9, 330, "d6b27c", 225],
  [39.2, 83, 520, "d8c094", 45], [40, 102.4, 260, "d9bd88", 315], [43.7, 102.2, 120, "dcbb84", 300], [40.09, 94.67, 30, "d8bb86", 270], [-25, 137.5, 480, "ad5230", 160], [-20.5, 125, 480, "ad5a34", 110], [-25.5, 153.1, 80, "eadfc4", 130],
  [32.82, -106.27, 40, "f1efe8", 225], [37.74, -105.55, 25, "c6ab84", 225], [36.61, -117.11, 12, "d9c59d", 330], [32.95, -115.05, 60, "d9b487", 300], [37.03, -112.73, 9, "d08a62", 220], [44.59, -1.21, 8, "e2cfa2", 270], [-23.6, -68.2, 120, "cfa67c", 240], [-14.1, -75.75, 40, "d9bd8c", 200], [-2.55, -43.1, 60, "f3ede0", 75], [12.2, -69.95, 30, "e6cc9e", 80], [27.74, -15.58, 6, "dcc194", 60], [42.02, 14.98, 3, "e2cfa2", 315],
];
export interface Sand { rgb: [number, number, number]; from: number; /** 1 within a field whose colour is known, falling to 0 at its rim */ sure: number }
/** What the sand is like around a place. Trade winds shape the dunes of the lower latitudes, westerlies those of the higher ones. */
export function sandAt(lat: number, lon: number): Sand {
  let hex = lat < 0 ? "cf9560" : "dcb984", from = Math.abs(lat) < 32 ? (lat < 0 ? 140 : 50) : 280, near = 1;
  for (const [a, b, r, c, w] of FIELDS) { const d = Math.hypot((lat - a) * 111.3, (lon - b) * 111.3 * Math.cos(a * rad)) / r; if (d < near) { near = d; hex = c; from = w; } }
  return { rgb: [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number], from, sure: 1 - near ** 4 };
}

/** Sand on the map, but not the bunkers of a golf course or a sand pit in a playground: only what is large enough to carry dunes. */
const seas = new Map<string, Promise<Feature[]>>();
function sea(z: number, x: number, y: number): Promise<Feature[]> {
  const k = `${z}/${x}/${y}`, w = (EARTH * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** z))))) / 2 ** z;
  let p = seas.get(k);
  if (!p) {
    seas.set(k, p = vector("base", z, x, y).catch(() => []).then((ls: Layer[]) => ls.filter((l) => l.name === "land").flatMap((l) => l.list).filter((q) => {
      if (q.type !== 3 || !/^(sand|dune)$/.test(String(q.tags.class))) return false;
      const r = q.parts[0]; let a = 0; for (let i = 0, e = r.length - 2; i < r.length; e = i, i += 2) a += r[e] * r[i + 1] - r[i] * r[e + 1];
      return (Math.abs(a) / 2) * w * w > 60000;
    })));
    if (seas.size > 40) seas.delete(seas.keys().next().value!);
  }
  return p;
}
/** How much of each point of a square of 256 is open sand, softened at its edges; null where there is none. */
export async function sandy(z: number, x: number, y: number): Promise<Float32Array | null> {
  const d = Math.max(0, z - 13), k = 1 << d, list = await sea(z - d, x >> d, y >> d);
  if (!list.length) return null;
  const m = new Float32Array(65536), xs: number[] = []; let any = false;
  for (const q of list) {
    const rs = q.parts.map((p) => Float64Array.from(p, (v, i) => (v * k - (i % 2 ? y & (k - 1) : x & (k - 1))) * 256));
    for (let j = 0; j < 256; j++) {
      xs.length = 0; const c = j + 0.5;
      for (const r of rs) for (let i = 0, e = r.length - 2; i < r.length; e = i, i += 2) { const a = r[e + 1], b = r[i + 1]; if (a > c !== b > c) xs.push(r[e] + ((r[i] - r[e]) * (c - a)) / (b - a)); }
      xs.sort((a, b) => a - b);
      for (let n = 0; n + 1 < xs.length; n += 2) { const a = Math.max(0, Math.round(xs[n])), b = Math.min(256, Math.round(xs[n + 1])); if (b > a) { any = true; m.fill(1, j * 256 + a, j * 256 + b); } }
    }
  }
  return any ? m : null;
}
const blur = (a: Float32Array, r: number): Float32Array => { for (const s of [1, 256]) { const o = new Float32Array(65536), t = s === 1 ? 256 : 1; for (let l = 0; l < 256; l++) { const b = l * t; let sum = 0; for (let i = -r; i <= r; i++) sum += a[b + Math.max(0, i) * s]; for (let i = 0; i < 256; i++) { o[b + i * s] = sum / (2 * r + 1); sum += a[b + Math.min(255, i + r + 1) * s] - a[b + Math.max(0, i - r) * s]; } } a = o; } return a; };

const hash = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
/** A small dune from windward foot to slip face, 0 to 1 along the wind: a long back and a steep front. */
const back = (t: number) => (t < 0.74 ? Math.sin((t / 0.74) * Math.PI * 0.5) ** 1.5 : Math.cos(((t - 0.74) / 0.26) * Math.PI * 0.5) ** 1.3);
/** Puts the crests back: `raw` is the survey, `smooth` what the clean-up made of it. */
export function dunes(raw: Float32Array, smooth: Float32Array, mask: Float32Array, z: number, x: number, y: number): Float32Array {
  const n = 2 ** z, lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n))) / rad, lon = ((x + 0.5) / n) * 360 - 180, soft = blur(mask, 3), wide = blur(raw, 4), a = sandAt(lat, lon).from * rad, ux = -Math.sin(a), uy = Math.cos(a), px = EARTH / n / 256, out = new Float32Array(65536), rough = blur(Float32Array.from(raw, (v, i) => Math.abs(v - wide[i])), 8);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const k = j * 256 + i, m = soft[k]; if (m < 0.01) { out[k] = smooth[k]; continue; }
    // The survey blunts a crest: what stands above its surroundings stands a little higher still.
    const e = Math.max(-1, Math.min(6, raw[k] - wide[k]));
    const X = (x * 256 + i + 0.5) * px, Y = (y * 256 + j + 0.5) * px, s = X * ux + Y * uy, c = -X * uy + Y * ux, warp = noise(c / 95, s / 240) * 1.5 + noise(c / 31, s / 60) * 0.35, t = s / 62 + warp, big = noise(X / 210 + 7, Y / 210) , small = Math.max(0, big - 0.24) * 6.4 * Math.max(0.2, Math.min(1, 1.25 - rough[k] / 1.6)); // fewer where the survey already shows them
    out[k] = smooth[k] + (raw[k] + e * 0.7 + back(t - Math.floor(t)) * small - smooth[k]) * m;
  }
  return out;
}

/** The red middle of Australia, where sand and rock are coated in rust: how much, from nought to one. */
export const RUST = [154, 78, 52], rustAt = (lat: number, lon: number): number => Math.max(0, Math.min(1, 1.6 - Math.hypot((lat + 24.5) / 5.5, (lon - 131) / 9)));
