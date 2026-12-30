import { GROUND, HEIGHTS, ICEBERG, PITS, place, ROOMS, TRAILS } from "./plan";

/** One paved trail: a smooth line of points a metre or so apart. */
export interface Trail { x: Float32Array; z: Float32Array; y: Float32Array; s: Float32Array; n: number }
export interface On { trail: number; i: number; t: number; x: number; y: number; z: number; d: number }

const inside = (p: number[], x: number, z: number): boolean => {
  let on = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) on = !on;
  return on;
};
const metres = (line: number[]): number[] => { const o: number[] = []; for (let i = 0; i < line.length; i += 2) o.push(...place(line[i], line[i + 1])); return o; };
const hash = (x: number, y: number, z: number): number => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = h * h * (3 - 2 * h);
  const l = (b: number, c: number) => hash(i, b, c) * (1 - u) + hash(i + 1, b, c) * u;
  return ((l(j, k) * (1 - v) + l(j + 1, k) * v) * (1 - w) + (l(j, k + 1) * (1 - v) + l(j + 1, k + 1) * v) * w) * 2 - 1;
}
const ease = (t: number) => { const k = t < 0 ? 0 : t > 1 ? 1 : t; return k * k * (3 - 2 * k); };

/** The hollow of the cave as two surfaces on a one metre grid: a floor and a ceiling that meet along the walls. */
export class Shape {
  readonly x0: number; readonly z0: number; readonly w: number; readonly h: number;
  /** Metres from the nearest wall, below zero in the rock. */
  readonly d: Float32Array; readonly floor: Float32Array; readonly roof: Float32Array;
  /** Metres from the nearest trail, up to eight. */
  readonly t: Float32Array;
  readonly trails: Trail[];

  constructor() {
    const rooms = ROOMS.map((r) => ({ id: r.id, line: metres(r.line), holes: (r.holes ?? []).map(metres) }));
    const all = rooms.flatMap((r) => r.line), xs = all.filter((_, i) => i % 2 === 0), zs = all.filter((_, i) => i % 2);
    this.x0 = Math.floor(Math.min(...xs)) - 5; this.z0 = Math.floor(Math.min(...zs)) - 5;
    const w = (this.w = Math.ceil(Math.max(...xs)) + 6 - this.x0), h = (this.h = Math.ceil(Math.max(...zs)) + 6 - this.z0), n = w * h;
    const d = (this.d = new Float32Array(n).fill(99)), floor = (this.floor = new Float32Array(n)), roof = (this.roof = new Float32Array(n)), near = (this.t = new Float32Array(n).fill(8)), room = new Uint8Array(n);
    const within = (k: number, x: number, z: number) => inside(rooms[k].line, x, z) && !rooms[k].holes.some((o) => inside(o, x, z));
    this.trails = TRAILS.map(smooth);

    // Which rooms each point is in, and how far it is from the walls. Edges that lie inside another room are openings, not walls.
    rooms.forEach((_, k) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (within(k, i + this.x0, j + this.z0)) room[j * w + i] |= 1 << k; });
    rooms.forEach((r, k) => {
      for (const line of [r.line, ...r.holes]) for (let a = 0, b = line.length - 2; a < line.length; b = a, a += 2) {
        const l = Math.hypot(line[a] - line[b], line[a + 1] - line[b + 1]), m = Math.max(1, Math.ceil(l / 0.8));
        for (let q = 0; q <= m; q++) {
          const x = line[b] + ((line[a] - line[b]) * q) / m, z = line[b + 1] + ((line[a + 1] - line[b + 1]) * q) / m;
          if (rooms.some((_, o) => o !== k && within(o, x, z))) continue;
          const R = 15, i0 = Math.round(x - this.x0), j0 = Math.round(z - this.z0);
          for (let j = Math.max(0, j0 - R); j <= Math.min(h - 1, j0 + R); j++) for (let i = Math.max(0, i0 - R); i <= Math.min(w - 1, i0 + R); i++) { const e = Math.hypot(i + this.x0 - x, j + this.z0 - z), c = j * w + i; if (e < d[c]) d[c] = e; }
        }
      }
    });
    for (let c = 0; c < n; c++) { if (d[c] > 15) d[c] = 15; if (!room[c]) d[c] = -d[c]; else d[c] = Math.max(d[c], 0.05); }

    // Heights, from the trail and the slopes on the survey, each room by itself so that nothing leaks through a wall.
    const low: number[][][] = rooms.map(() => []), high: number[][][] = rooms.map(() => []);
    const lay = (to: number[][][], x: number, z: number, v: number, weight: number) => rooms.forEach((_, k) => { if (within(k, x, z)) to[k].push([x, z, v, weight]); });
    for (const t of this.trails) for (let i = 0; i < t.n; i += 3) lay(low, t.x[i], t.z[i], t.y[i], 1);
    for (const g of GROUND) lay(low, ...place(g[0], g[1]), -g[2], 9);
    for (const g of HEIGHTS) lay(high, ...place(g[0], g[1]), g[2], 1);
    const rise = new Float32Array(n);
    const mix = (from: number[][][], bits: number, x: number, z: number, power: number): number => {
      let s = 0, v = 0;
      for (let k = 0; k < rooms.length; k++) if (bits & (1 << k)) for (const q of from[k]) { const e = (q[0] - x) ** 2 + (q[1] - z) ** 2 + 2, u = q[3] / e ** power; s += u; v += u * q[2]; }
      return s ? v / s : 0;
    };
    const cells: number[] = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = j * w + i; if (!room[c]) continue; cells.push(c); if (i % 2 || j % 2) continue; floor[c] = mix(low, room[c], i + this.x0, j + this.z0, 1.7); rise[c] = mix(high, room[c], i + this.x0, j + this.z0, 1.4); }
    // Every other point is worked out; those between take the middle of the ones beside them.
    for (const c of cells) {
      const i = c % w, j = Math.floor(c / w), a = i % 2, b = j % 2;
      if (!a && !b) continue;
      const by = a && b ? [c - w - 1, c - w + 1, c + w - 1, c + w + 1] : a ? [c - 1, c + 1] : [c - w, c + w];
      if (by.every((o) => room[o] === room[c])) { floor[c] = by.reduce((v, o) => v + floor[o], 0) / by.length; rise[c] = by.reduce((v, o) => v + rise[o], 0) / by.length; }
      else { floor[c] = mix(low, room[c], i + this.x0, j + this.z0, 1.7); rise[c] = mix(high, room[c], i + this.x0, j + this.z0, 1.4); }
    }
    // The points just inside the rock carry on from their neighbours, so that the walls close cleanly.
    const set = new Uint8Array(n); for (const c of cells) set[c] = 1;
    const rim: number[] = [];
    for (let pass = 1; pass < 4; pass++) { const add: number[][] = []; for (let c = w + 1; c < n - w - 1; c++) { if (set[c]) continue; let s = 0, f = 0, r = 0, first = 0; for (const o of [c - 1, c + 1, c - w, c + w, c - w - 1, c - w + 1, c + w - 1, c + w + 1]) if (set[o]) { if (!s) first = floor[o]; if (Math.abs(floor[o] - first) > 5) continue; s++; f += floor[o]; r += rise[o]; } if (s) add.push([c, f / s, r / s]); } for (const [c, f, r] of add) { set[c] = 1; floor[c] = f; rise[c] = r; rim.push(c); } }
    for (let pass = 0; pass < 8; pass++) for (const c of cells) for (const a of [floor, rise]) { let s = 1, v = a[c]; for (const o of [c - 1, c + 1, c - w, c + w]) if (room[o]) { s++; v += a[o]; } a[c] = v / s; }

    const berg = metres(ICEBERG);
    for (const c of [...cells, ...rim]) {
      const x = (c % w) + this.x0, z = Math.floor(c / w) + this.z0, e = d[c];
      // The boulder.
      if (inside(berg, x, z)) { let b = 99; for (let a = 0, q = berg.length - 2; a < berg.length; q = a, a += 2) { const ux = berg[a] - berg[q], uz = berg[a + 1] - berg[q + 1], t = Math.max(0, Math.min(1, ((x - berg[q]) * ux + (z - berg[q + 1]) * uz) / (ux * ux + uz * uz))); b = Math.min(b, Math.hypot(x - berg[q] - ux * t, z - berg[q + 1] - uz * t)); } floor[c] += 15 * Math.min(1, b / 3.4) ** 0.6 + noise(x * 0.16, 7, z * 0.16) * 2.4 * Math.min(1, b / 4); }
      const base = floor[c], H = rise[c] * (1 + noise(x * 0.05, 3, z * 0.05) * 0.3), W = Math.max(2.2, Math.min(13, H * 0.55)), k = Math.min(1, Math.max(0, e) / W);
      const open = e > 0 ? H * (1 - (1 - k) ** 2.3) ** 0.5 : e * 3;
      const lump = Math.min(1, Math.max(0, e) / 4);
      floor[c] = base + (e > 0 ? 0 : -e * 0.6) + lump * (noise(x * 0.09, 1, z * 0.09) * 1.1 + noise(x * 0.27, 2, z * 0.27) * 0.55) + (H > 12 && e > 0 ? 1.6 * (1 - Math.min(1, e / 6)) * (0.5 + noise(x * 0.2, 5, z * 0.2)) * Math.min(1, e) : 0);
      roof[c] = base + open + lump * (noise(x * 0.11, 4, z * 0.11) * 0.11 + noise(x * 0.33, 6, z * 0.33) * 0.05) * H;
      if (e > 0 && roof[c] < floor[c] + 0.4) roof[c] = floor[c] + 0.4;
    }
    for (const [px, py, r, deep] of PITS) { const [x, z] = place(px, py), R = Math.ceil(r * 1.4); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const a = Math.round(x) + i, b = Math.round(z) + j, c = (b - this.z0) * w + a - this.x0, q = Math.hypot(a - x, b - z) / (r * (1 + noise(a * 0.2, 9, b * 0.2) * 0.25)); floor[c] -= deep * ease((1.12 - q) / 0.5) * ease((d[c] - 0.8) / 2); } }

    // The trail is cut into the slope or built up on it, and always has headroom.
    const best = new Float32Array(n), sum = new Float32Array(n);
    for (const t of this.trails) for (let q = 0; q < t.n; q++) { const i0 = Math.round(t.x[q] - this.x0), j0 = Math.round(t.z[q] - this.z0); for (let j = j0 - 5; j <= j0 + 5; j++) for (let i = i0 - 5; i <= i0 + 5; i++) { const c = j * w + i; if (c < 0 || c >= n) continue; const e = Math.hypot(i + this.x0 - t.x[q], j + this.z0 - t.z[q]), u = 1 / (e * e + 0.02) ** 3; near[c] = Math.min(near[c], e); best[c] += u * t.y[q]; sum[c] += u; } }
    for (let c = 0; c < n; c++) if (sum[c] && set[c]) { const y = best[c] / sum[c] - 0.12, k = 1 - ease((near[c] - 1.3) / 2.6); floor[c] += (y - floor[c]) * k; if (near[c] < 2.6) { roof[c] = Math.max(roof[c], y + 2.7 + Math.max(0, 1.3 - near[c]) * 0.4); d[c] = Math.max(d[c], 1.4 - Math.max(0, near[c] - 1.2)); } }
  }

  private at(a: Float32Array, x: number, z: number): number {
    const u = Math.max(0, Math.min(this.w - 1.001, x - this.x0)), v = Math.max(0, Math.min(this.h - 1.001, z - this.z0)), i = u | 0, j = v | 0, f = u - i, g = v - j, c = j * this.w + i;
    return (a[c] * (1 - f) + a[c + 1] * f) * (1 - g) + (a[c + this.w] * (1 - f) + a[c + this.w + 1] * f) * g;
  }
  low(x: number, z: number): number { return this.at(this.floor, x, z); }
  high(x: number, z: number): number { return this.at(this.roof, x, z); }
  wall(x: number, z: number): number { return this.at(this.d, x, z); }
  path(x: number, z: number): number { return this.at(this.t, x, z); }

  /** The nearest point of any trail, at about the height given. Coming `from` a point, only what one could step onto counts, not the next bend below. */
  nearest(x: number, z: number, y = NaN, from: On | null = null): On {
    let b: On | null = null, score = 1e9;
    this.trails.forEach((t, trail) => {
      for (let i = 0; i < t.n - 1; i++) {
        const ux = t.x[i + 1] - t.x[i], uz = t.z[i + 1] - t.z[i];
        if (Math.abs(t.x[i] - x) > 60 && b) continue;
        const k = Math.max(0, Math.min(1, ((x - t.x[i]) * ux + (z - t.z[i]) * uz) / (ux * ux + uz * uz || 1))), px = t.x[i] + ux * k, pz = t.z[i] + uz * k, py = t.y[i] + (t.y[i + 1] - t.y[i]) * k, d = Math.hypot(x - px, z - pz), s = d + (y === y ? Math.max(0, Math.abs(py - y) - 0.9) * 3 : 0);
        if (from && Math.abs(py - from.y) > 0.4 && (trail !== from.trail || Math.abs(i - from.i) > 2)) continue;
        if (s < score) { score = s; b = { trail, i, t: k, x: px, y: py, z: pz, d }; }
      }
    });
    return b ?? this.nearest(x, z, y);
  }
}

/** Rounds the corners of a trail and cuts it into steps of about 0.9 m. */
function smooth(line: number[][]): Trail {
  let p = line.map(([a, b, y]) => { const [x, z] = place(a, b); return [x, z, -y]; });
  for (let r = 0; r < 3; r++) { const o = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1], c = Math.min(0.25, 3.5 / Math.hypot(b[0] - a[0], b[1] - a[1])), m = (k: number) => a.map((v, q) => v + (b[q] - v) * k); if (i) o.push(m(c)); if (i < p.length - 2) o.push(m(1 - c)); } o.push(p[p.length - 1]); p = o; }
  const x: number[] = [], z: number[] = [], y: number[] = [], s: number[] = [];
  let at = 0;
  for (let i = 0; i < p.length - 1; i++) { const l = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]), m = Math.max(1, Math.round(l / 0.9)); for (let k = 0; k < m; k++) { x.push(p[i][0] + ((p[i + 1][0] - p[i][0]) * k) / m); z.push(p[i][1] + ((p[i + 1][1] - p[i][1]) * k) / m); y.push(p[i][2] + ((p[i + 1][2] - p[i][2]) * k) / m); s.push(at + (l * k) / m); } at += l; }
  const e = p[p.length - 1]; x.push(e[0]); z.push(e[1]); y.push(e[2]); s.push(at);
  for (let r = 0; r < 150; r++) for (let i = 1; i < y.length - 1; i++) y[i] = (y[i - 1] + y[i] * 2 + y[i + 1]) / 4;
  return { x: Float32Array.from(x), z: Float32Array.from(z), y: Float32Array.from(y), s: Float32Array.from(s), n: x.length };
}
