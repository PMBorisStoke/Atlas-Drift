import { RUST, rustAt, sandAt } from "./dunes";
import { EARTH, far, ground } from "./data";
import { CUT, place, type House } from "./place";
import { Build, type Sheet } from "./piece";
import { paintOf, sculpt } from "./sculpt";
import { tidy } from "./homes";
import { atlas, countryAt } from "./lands";

export interface Skyline { r: Float32Array; turn: number; h: Float32Array; rgb: Uint8Array }

/** The country around a point out to a hundred kilometres, sampled along rings that widen with distance. */
export async function skyline(lat: number, lon: number): Promise<Skyline> {
  await atlas();
  const land = countryAt(lat, lon) || "US";
  const turn = 360, rings: number[] = [];
  for (let r = 240; r < 105000; r *= 1.075) rings.push(r);
  const mx = (lon + 180) / 360, s = Math.sin((lat * Math.PI) / 180), my = 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI), k = 1 / (EARTH * Math.cos((lat * Math.PI) / 180));
  const zoom = (r: number) => (r < 3400 ? 13 : r < 14000 ? 11 : r < 60000 ? 9 : 8);
  const dem = new Map<string, Float32Array | null>(), pic = new Map<string, ImageData | null>(), jobs: Promise<unknown>[] = [];
  const pts = rings.flatMap((r) => Array.from({ length: turn }, (_, i) => { const a = (i / turn) * Math.PI * 2; return [mx + Math.sin(a) * r * k, my - Math.cos(a) * r * k, zoom(r), r]; }));
  for (const [x, y, z] of pts) {
    const n = 2 ** z, key = `${z}/${Math.floor(x * n)}/${Math.floor(y * n)}`;
    if (dem.has(key)) continue;
    dem.set(key, null); pic.set(key, null);
    const [, a, b] = key.split("/").map(Number);
    jobs.push(ground(z, a, b).then((h) => dem.set(key, h), () => 0), far(z, a, b, land).then((p) => pic.set(key, p)));
  }
  await Promise.all(jobs);
  const h = new Float32Array(pts.length), rgb = new Uint8Array(pts.length * 3);
  pts.forEach(([x, y, z, r], i) => {
    const n = 2 ** z, u = x * n, v = y * n, key = `${z}/${Math.floor(u)}/${Math.floor(v)}`, d = dem.get(key), p = pic.get(key);
    const fx = (u % 1) * 256 - 0.5, fy = (v % 1) * 256 - 0.5, a = Math.max(0, Math.min(254, Math.floor(fx))), b = Math.max(0, Math.min(254, Math.floor(fy))), q = Math.max(0, Math.min(1, fx - a)), w = Math.max(0, Math.min(1, fy - b)), t = b * 256 + a;
    // Beyond the sharp ground the land falls away with the curve of the earth, less what the air bends back.
    if (d) h[i] = (d[t] * (1 - q) + d[t + 1] * q) * (1 - w) + (d[t + 256] * (1 - q) + d[t + 257] * q) * w - (r * r * 0.87) / 12742000 - (r < 1600 ? 1.2 : 0);
    // A lone steep bump with water around it is a bridge tower the survey took for ground.
    if (d && z === 13 && d[t] > 6) {
      let low = 0, sum = 0;
      for (const [e, f] of [[9, 0], [-9, 0], [0, 9], [0, -9], [7, 7], [-7, 7], [7, -7], [-7, -7]]) { const v2 = d[Math.max(0, Math.min(255, b + f)) * 256 + Math.max(0, Math.min(255, a + e))]; if (v2 < 4) { low++; sum += Math.max(-1, v2); } }
      if (low > 5) h[i] = sum / low - (r * r * 0.87) / 12742000 - (r < 1600 ? 1.2 : 0);
    }
    // Under the built squares this coarse ground keeps below the fine one, also on steep slopes.
    if (d && r < 1900) { const e = Math.max(1, Math.round((r * 0.045) / ((EARTH * Math.cos((lat * Math.PI) / 180)) / n / 256))); let least = 1e9; for (const [f, g] of [[e, 0], [-e, 0], [0, e], [0, -e], [e, e], [-e, e], [e, -e], [-e, -e]]) least = Math.min(least, d[Math.max(0, Math.min(255, b + g)) * 256 + Math.max(0, Math.min(255, a + f))]); h[i] -= Math.max(0, d[t] - least) * Math.min(1, (1900 - r) / 700); }
    // Shade on a slope is blue in the picture too, but water lies level.
    const cell = (EARTH * Math.cos((lat * Math.PI) / 180)) / n / 256, level = !d || Math.max(...[-2, 2, -512, 512].map((o) => Math.abs((d[Math.max(0, Math.min(65535, t + o))] ?? d[t]) - d[t]))) < cell * 0.12;
    const wet = level && p && p.data[t * 4 + 2] > p.data[t * 4] + 16 && p.data[t * 4 + 2] > p.data[t * 4 + 1] + 4;
    if (wet) rgb.set([112, 146, 176], i * 3); // open water mirrors the sky
    else if (p) for (let c = 0; c < 3; c++) { let s2 = 0; for (const o of [0, 1, 256, 257]) s2 += p.data[(t + o) * 4 + c]; rgb[i * 3 + c] = s2 / 4; } if (p && !wet) { const o = i * 3; if (land === "US") { const v = [rgb[o] - 9, rgb[o + 1] - 13, rgb[o + 2] - 24], m = (v[0] + v[1] + v[2]) / 3; for (let c = 0; c < 3; c++) rgb[o + c] = Math.max(0, Math.min(255, (m + (v[c] - m) * 1.12) * 1.12)); } const e = rgb[o + 2] - rgb[o]; if (e > 0) { rgb[o] = Math.min(255, rgb[o] + e * 0.75); rgb[o + 2] -= e * 0.45; } const l = rgb[o] * 0.3 + rgb[o + 1] * 0.59 + rgb[o + 2] * 0.11, g = l < 78 ? 1 + (78 - l) / 110 : 1; for (let c = 0; c < 3; c++) rgb[o + c] = Math.min(255, rgb[o + c] * g); } if (!p) rgb.set([96, 100, 84], i * 3);
  });
  // Known sand seas keep the colour they have underfoot.
  const sand = sandAt(lat, lon); if (sand.sure > 0 && land !== "US") for (let i = 0; i < rgb.length; i += 3) { const warm = Math.max(0, Math.min(1, (rgb[i] - rgb[i + 2] - 22) / 30)) * sand.sure * 0.75 * Math.max(0, 1 - rings[Math.floor(i / 3 / turn)] / 45000); for (let c = 0; c < 3; c++) rgb[i + c] += (sand.rgb[c] - rgb[i + c]) * warm; }
  const red = rustAt(lat, lon) * 0.75; if (red > 0) for (let i = 0; i < rgb.length; i += 3) { const l = rgb[i] * 0.3 + rgb[i + 1] * 0.59 + rgb[i + 2] * 0.11, w = rgb[i] >= rgb[i + 2] ? red : 0; for (let c = 0; c < 3; c++) rgb[i + c] += ((RUST[c] * (0.55 * 98 + 0.45 * l)) / 98 - rgb[i + c]) * w; }
  return { r: Float32Array.from(rings), turn, h, rgb };
}

/** Plain shapes for everything tall in a square of two kilometres, seen from beyond the streets around you. */
export interface Towers { x: number; y: number; size: number; ring: Float32Array; at: Uint32Array; y0: Float32Array; h: Float32Array; col: Uint8Array; /** the square of streets each one stands in, counted across and down */ cell: Uint8Array; /** landmarks in their own shape, and where each ends in the list of corners */ art: Sheet | null; ends: Uint32Array; homes: Uint8Array }
export async function towers(x: number, y: number): Promise<Towers> {
  const p = await place(x, y), tall = p.houses.filter((b) => b.h > 24 || b.own && b.solid && b.h > 12), g = await ground(14, x, y), ring: number[] = [], at = [0];
  const lie = (b: House) => g[Math.min(255, Math.max(0, Math.floor((b.cz / p.size) * 256))) * 256 + Math.min(255, Math.max(0, Math.floor((b.cx / p.size) * 256)))], cell = (b: House) => Math.floor((b.cz / p.size) * CUT) * CUT + Math.floor((b.cx / p.size) * CUT);
  const list = tall.filter((b) => !b.solid && !b.yards), solids = tall.filter((b) => b.solid && b.cx >= 0 && b.cz >= 0 && b.cx < p.size && b.cz < p.size), art = new Build(), ends: number[] = [];
  for (const b of list) { for (const v of b.ring) ring.push(v); at.push(ring.length); }
  for (const b of solids) { const r = tidy(b.ring); if (r.length > 2) sculpt(art, b, r, lie(b)); ends.push(art.idx.length); }
  const n = (b: House) => { const s = paintOf(b.tags.facade_color, b.tags.facade_material) || b.roof; return s ? parseInt(s, 16) : 0x8a857c; };
  return { x, y, size: p.size, ring: Float32Array.from(ring), at: Uint32Array.from(at), y0: Float32Array.from(list.map((b) => lie(b) + (b.min > 3 ? b.min + 3 : 0))), h: Float32Array.from(list.map((b) => b.h - (b.min > 3 ? b.min + 3 : 0))), col: Uint8Array.from(list.flatMap((b) => { const c = n(b); return [c >> 16, (c >> 8) & 255, c & 255]; })), cell: Uint8Array.from(list.map(cell)), art: art.idx.length ? art.done() : null, ends: Uint32Array.from(ends), homes: Uint8Array.from(solids.map(cell)) };
}
