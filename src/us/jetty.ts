import type { Road } from "./place";

/** The bridge to Mont-Saint-Michel, by Dietmar Feichtinger and Schlaich Bergermann, 2014. Published: 760 m long; a roadway of 6.5 m between oak walkways of 4.5 m on the west and 1.5 m on the east;
 *  steel posts 25 cm thick in pairs every 12 m; the last 200 m fall by one in a hundred; the deck is 1.5 m above the highest tides. By eye: how far apart the posts of a pair stand, and the shade of the oak. */
const END: [number, number] = [48.63408, -1.5112], SHORE: [number, number] = [48.628324, -1.506195], REACH = 1100, TOP = 9.3;
/** Makes the mapped street over the sands that bridge, and takes away the paths drawn on the sand beneath it. `to` gives a point of the square in metres. */
export function jetty(lat: number, lon: number, roads: Road[], paths: Road[], to: (lat: number, lon: number) => [number, number]): void {
  if (Math.hypot((lat - END[0]) * 111200, (lon - END[1]) * 73600) > REACH + 1700) return;
  const [ex, ez] = to(...END), [sx, sz] = to(...SHORE);
  for (const r of roads) if (r.bridge && r.kind === "unclassified" && r.deck && Math.hypot(r.line[0] - ex, r.line[1] - ez) < REACH) {
    const D = r.deck, n = D.length, l = r.line, at: number[] = [0]; for (let i = 2; i < l.length; i += 2) at.push(at[at.length - 1] + Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]));
    for (let k = 0; k < n; k++) { const s = (k / (n - 1)) * at[at.length - 1]; let i = 1; while (i < at.length - 1 && at[i] < s) i++; const t = (s - at[i - 1]) / (at[i] - at[i - 1] || 1), x = l[i * 2 - 2] + (l[i * 2] - l[i * 2 - 2]) * t, z = l[i * 2 - 1] + (l[i * 2 + 1] - l[i * 2 - 1]) * t, d = Math.hypot(x - ex, z - ez); D[k] = Math.min(TOP, 7.3 + d * 0.01, 5.8 + Math.hypot(x - sx, z - sz) * 0.05); }
    r.jetty = true; r.half = 3.25; r.broad = 8;
    for (let i = paths.length - 1; i >= 0; i--) { const q = paths[i].line, m = (q.length >> 2) * 2; let near = 1e9; for (let j = 2; j < l.length; j += 2) { const dx = l[j] - l[j - 2], dz = l[j + 1] - l[j - 1], t = Math.max(0, Math.min(1, ((q[m] - l[j - 2]) * dx + (q[m + 1] - l[j - 1]) * dz) / (dx * dx + dz * dz || 1))); near = Math.min(near, Math.hypot(q[m] - l[j - 2] - dx * t, q[m + 1] - l[j - 1] - dz * t)); } if (near < 14) paths.splice(i, 1); }
  }
}
type V = [number, number, number];
/** One stretch of it between two points: each x, z, and the way it runs. Distances along it are `s0` and `s1`. */
export function span(a: number[], b: number[], ya: number, yb: number, s0: number, s1: number, west: number, land: (x: number, z: number) => number, quad: (v: V[], n: V, rgb: V) => void): void {
  const P = (q: number[], o: number, y: number): V => [q[0] - q[3] * o, y, q[1] + q[2] * o], up: V = [0, 1, 0], OAK: V = [0.36, 0.3, 0.23], SLAB: V = [0.34, 0.34, 0.33], STEEL: V = [0.2, 0.21, 0.22], ROAD: V = [0.3, 0.29, 0.27];
  const strip = (o0: number, o1: number, h: number, c: V): void => { const [l, r] = [Math.min(o0, o1), Math.max(o0, o1)]; quad([P(a, r, ya + h), P(b, r, yb + h), P(b, l, yb + h), P(a, l, ya + h)], up, c); }, under = (o0: number, o1: number, h: number, c: V): void => { const [l, r] = [Math.min(o0, o1), Math.max(o0, o1)]; quad([P(a, l, ya + h), P(b, l, yb + h), P(b, r, yb + h), P(a, r, ya + h)], [0, -1, 0], c); };
  const side = (o: number, lo: number, hi: number, c: V, both = false): void => { for (const s of both ? [1, -1] : [Math.sign(o)]) { const v = [P(a, o, ya + lo), P(b, o, yb + lo), P(b, o, yb + hi), P(a, o, ya + hi)]; if (s < 0) v.reverse(); quad(v, [-a[3] * s, 0, a[2] * s], c); } };
  const W = west * 7.75, E = -west * 4.75; strip(-3.25, 3.25, 0, ROAD); under(-3.25, 3.25, -0.45, SLAB); side(3.25, -0.45, 0, SLAB); side(-3.25, -0.45, 0, SLAB);
  for (const [o, i] of [[W, west * 3.25], [E, -west * 3.25]]) { strip(i, o, 0.02, OAK); under(i, o, -0.12, OAK); side(o, -0.12, 0.03, OAK);
    // Planks, a rail of oak on leaning steel posts, and cables between them.
    side(o, 1.04, 1.12, OAK, true); strip(o - 0.07, o + 0.07, 1.12, OAK); for (const h of [0.25, 0.5, 0.75]) side(o, h, h + 0.018, STEEL, true); }
  // The bench along the western walkway.
  strip(west * 3.3, west * 3.75, 0.45, SLAB); side(west * 3.75, 0.3, 0.45, SLAB, true); side(west * 3.3, 0.3, 0.45, SLAB, true);
  const mix = (s: number): [number[], number] => { const t = (s - s0) / (s1 - s0); return [[0, 1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * t), ya + (yb - ya) * t]; };
  const post = (q: number[], o: number, r: number, lo: number, hi: number, sides: number): void => { const c = P(q, o, 0); for (let k = 0; k < sides; k++) { const e = (k / sides) * Math.PI * 2, f = ((k + 1) / sides) * Math.PI * 2, g = (e + f) / 2; quad([[c[0] + Math.cos(f) * r, lo, c[2] + Math.sin(f) * r], [c[0] + Math.cos(e) * r, lo, c[2] + Math.sin(e) * r], [c[0] + Math.cos(e) * r, hi, c[2] + Math.sin(e) * r], [c[0] + Math.cos(f) * r, hi, c[2] + Math.sin(f) * r]], [Math.cos(g), 0, Math.sin(g)], STEEL); } };
  for (let s = Math.ceil(s0 / 3) * 3; s < s1; s += 3) { const [q, y] = mix(s); for (const o of [W, E]) post(q, o, 0.03, y, y + 1.06, 4); if (Math.round(s) % 12 === 0) for (const o of [-2.2, 2.2]) { const c = P(q, o, 0); post(q, o, 0.125, land(c[0], c[2]) - 1, y - 0.4, 8); } }
}
