/** Canals: water that lies well below the street between upright quay walls, and the houseboats moored on it. */
import { PX, toSegment, type House, type Place, type Road } from "./place";
import { linear, pane, type Sink, type V } from "./sculpt";

/** A town's canal has streets or houses right along it. Outlines and centre lines of water in metres; `on` tells what lies at a point. */
export interface Water { rings: Float64Array[]; kind: string }
export function canals(list: Water[], lines: Float64Array[], houses: House[], roads: Road[], size: number): Float64Array[][] {
  if (!list.length || houses.length < 60) return [];
  const cell = 24, seen = new Uint8Array(Math.ceil(size / cell + 3) ** 2), w = Math.ceil(size / cell + 3), put = (x: number, z: number) => { const i = Math.floor(x / cell) + 1, j = Math.floor(z / cell) + 1; if (i >= 0 && j >= 0 && i < w && j < w) seen[j * w + i] = 1; };
  for (const b of houses) for (let i = 0; i < b.ring.length; i += 2) put(b.ring[i], b.ring[i + 1]);
  for (const r of roads) if (!r.bridge && (r.rank > 0 || r.kind === "service" || r.kind === "pedestrian")) for (let i = 2; i < r.line.length; i += 2) { const n = Math.ceil(Math.hypot(r.line[i] - r.line[i - 2], r.line[i + 1] - r.line[i - 1]) / 12); for (let k = 0; k <= n; k++) put(r.line[i - 2] + ((r.line[i] - r.line[i - 2]) * k) / n, r.line[i - 1] + ((r.line[i + 1] - r.line[i - 1]) * k) / n); }
  const out: Float64Array[][] = [], built = houses.reduce((t, b) => t + (!b.part && b.cx > 0 && b.cz > 0 && b.cx < size && b.cz < size ? b.area : 0), 0) / size ** 2; // how much of the ground is under roofs
  for (const { rings, kind } of list) {
    const l = rings[0]; let all = 0, by = 0, hit = kind === "canal" || kind === "dock" || kind === "basin" || kind === "moat";
    for (let i = 0; i < l.length; i += 2) {
      const j = (i + 2) % l.length, d = Math.hypot(l[j] - l[i], l[j + 1] - l[i + 1]), x = (l[i] + l[j]) / 2, z = (l[i + 1] + l[j + 1]) / 2;
      if (x < 0 || z < 0 || x > size || z > size) continue;
      const n = Math.max(1, Math.ceil(d / 12));
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, a = Math.floor((l[i] + (l[j] - l[i]) * t) / cell) + 1, b = Math.floor((l[i + 1] + (l[j + 1] - l[i + 1]) * t) / cell) + 1; all += d / n; if (seen[b * w + a]) by += d / n; }
    }
    if (!hit && kind !== "river") hit = lines.some((q) => { for (let i = 0; i < q.length; i += 2) if (q[i] > 0 && q[i + 1] > 0 && q[i] < size && q[i + 1] < size && inRing(l, q[i], q[i + 1])) return true; return false; });
    if (hit && all > 30 && by / all > 0.4 || kind === "river" && all > 200 && (built > 0.19 || built > 0.15 && by / all > 0.45)) out.push(rings); // a river between the embankments of a city
  }
  return out;
}
function inRing(l: Float64Array, x: number, z: number): boolean { let c = false; for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) if (l[i + 1] > z !== l[j + 1] > z && x < ((l[j] - l[i]) * (z - l[i + 1])) / (l[j + 1] - l[i + 1]) + l[i]) c = !c; return c; }

export interface Quay { /** height of the water */ level: (x: number, z: number) => number; wet: (x: number, z: number) => boolean }
/** Lifts the ground beside a canal up to the street, since the survey blurs the drop, and finds how high the water stands. `raw` has `pad` cells of margin. */
export function banks(P: Place, raw: Float32Array, n: number, pad: number, ox: number, oz: number, step: number, country: string): Quay | null {
  const C = P.canal; if (!C) return null;
  const s = PX / P.size, wide = n + 1 + 2 * pad, wet = (x: number, z: number) => C[Math.max(0, Math.min(PX - 1, Math.floor((z + oz) * s))) * PX + Math.max(0, Math.min(PX - 1, Math.floor((x + ox) * s)))] === 1;
  const isIn = new Uint8Array(wide * wide), near = new Uint8Array(wide * wide); let any = false;
  for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) {
    const x = (i - pad) * step, z = (j - pad) * step, k = j * wide + i;
    if (wet(x, z)) { isIn[k] = near[k] = 1; any = true; } else for (let a = 0; a < 8; a++) if (wet(x + Math.cos(a * 0.785) * 5, z + Math.sin(a * 0.785) * 5)) { near[k] = 1; any = true; break; }
  }
  if (!any) return null;
  const was = raw.slice(), have = near.map((v) => 1 - v);
  for (let pass = 0; pass < 6; pass++) {
    const add: [number, number][] = [];
    for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) if (!have[j * wide + i]) { let t = 0, c = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const u = i + a, v = j + b; if (u >= 0 && v >= 0 && u < wide && v < wide && have[v * wide + u]) { t += raw[v * wide + u]; c++; } } if (c) add.push([j * wide + i, t / c]); }
    for (const [k, y] of add) { raw[k] = Math.max(y, Math.min(raw[k], y + 0.6)); have[k] = 1; }
  }
  // The water: the lowest the survey saw nearby, but a good step below the street.
  const L = new Float32Array(wide * wide), M = new Float32Array(wide * wide);
  for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) {
    let y = 1e9, bank = 1e9; for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) { const k = Math.max(0, Math.min(wide - 1, j + b)) * wide + Math.max(0, Math.min(wide - 1, i + a)); if (isIn[k]) y = Math.min(y, was[k]); bank = Math.min(bank, raw[k]); }
    // Amsterdam's canals are kept 0.4 m below the level all Dutch heights are measured from.
    L[j * wide + i] = country === "NL" && P.lat > 52.3 && P.lat < 52.45 && y < 1.6 ? -0.4 : Math.min(y, bank - 0.9);
  }
  for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) { let t = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) t += L[Math.max(0, Math.min(wide - 1, j + b)) * wide + Math.max(0, Math.min(wide - 1, i + a))]; M[j * wide + i] = t / 9; }
  const level = (x: number, z: number) => { const u = Math.max(0, Math.min(wide - 1.001, x / step + pad)), v = Math.max(0, Math.min(wide - 1.001, z / step + pad)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * wide + i; return (M[k] * (1 - a) + M[k + 1] * a) * (1 - b) + (M[k + wide] * (1 - a) + M[k + wide + 1] * a) * b; };
  return { level, wet };
}

/** Water, walls and coping of the canals in a piece. */
export function quays(P: Place, q: Quay, soil: Sink, art: Sink, ox: number, oz: number, size: number, step: number, n: number, top: (x: number, z: number) => number, mine: (x: number, z: number) => boolean, over: Road[], bars: number[], country: string): void {
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * step, z = j * step; let any = false;
    for (let b = 0; b <= 8 && !any; b++) for (let a = 0; a <= 8; a++) if (q.wet(x + (step * a) / 8, z + (step * b) / 8)) { any = true; break; }
    if (!any) continue;
    const v = [[0, 0], [0, 1], [1, 1], [1, 0]].map(([a, b]) => soil.v(x + a * step, q.level(x + a * step, z + b * step), z + b * step, [0, 1, 0], 12, -1, 0, -1));
    soil.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]);
  }
  const brick = /^(NL|BE|DE|DK|GB|PL|SE)$/.test(country), wall = linear(brick ? "7d5b4c" : "b5aa96"), cap = linear(brick ? "b9b6ad" : "cfc6b4");
  for (const rings of P.canals ?? []) for (const l of rings) {
    let s = 0; for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) s += l[j] * l[i + 1] - l[i] * l[j + 1];
    const hole = rings[0] !== l, out = (s > 0 ? 1 : -1) * (hole ? -1 : 1); // which side the land lies on
    for (let i = 0; i < l.length; i += 2) {
      const e = (i + 2) % l.length, x0 = l[i] - ox, z0 = l[i + 1] - oz, dx = l[e] - ox - x0, dz = l[e + 1] - oz - z0, d = Math.hypot(dx, dz); if (d < 0.05) continue;
      const m = Math.max(1, Math.ceil(d / 3)), nx = (dz / d) * out, nz = (-dx / d) * out;
      for (let k = 0; k < m; k++) {
        const A = [x0 + (dx * k) / m, z0 + (dz * k) / m], B = [x0 + (dx * (k + 1)) / m, z0 + (dz * (k + 1)) / m], cx = (A[0] + B[0]) / 2, cz = (A[1] + B[1]) / 2;
        if (!mine(cx, cz)) continue;
        // Where the outline is only cut by the edge of the map's tile, or by a bridge, there is water on both sides.
        if (q.wet(cx + nx * 1.4, cz + nz * 1.4)) continue;
        const ya = top(A[0] + nx * 0.5, A[1] + nz * 0.5) + 0.05, yb = top(B[0] + nx * 0.5, B[1] + nz * 0.5) + 0.05, lo = q.level(cx, cz) - 0.6, N: V = [-nx, 0, -nz];
        const face = (p: V[], c: V, k: number, no: V) => { const v = p.map((t) => art.v(t[0], t[1], t[2], no, k, c[0], c[1], c[2])), g = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], h = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]]; if ((g[1] * h[2] - g[2] * h[1]) * no[0] + (g[2] * h[0] - g[0] * h[2]) * no[1] + (g[0] * h[1] - g[1] * h[0]) * no[2] > 0) art.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); else art.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); };
        face([[A[0], lo, A[1]], [B[0], lo, B[1]], [B[0], yb - 0.22, B[1]], [A[0], ya - 0.22, A[1]]], wall, brick ? 5 : 3, N);
        const c = 0.08, w = 0.62; // a stone cap, a little proud of the wall
        face([[A[0] - nx * c, ya - 0.22, A[1] - nz * c], [B[0] - nx * c, yb - 0.22, B[1] - nz * c], [B[0] - nx * c, yb, B[1] - nz * c], [A[0] - nx * c, ya, A[1] - nz * c]], cap, 2, N);
        face([[A[0] - nx * c, ya, A[1] - nz * c], [B[0] - nx * c, yb, B[1] - nz * c], [B[0] + nx * w, yb, B[1] + nz * w], [A[0] + nx * w, ya, A[1] + nz * w]], cap, 2, [0, 1, 0]);
        if (over.some((r) => { for (let t = 2; t < r.line.length; t += 2) if (toSegment(cx, cz, r.line, t) < r.half + 1.6) return true; return false; })) continue; // the way onto a bridge
        bars.push(A[0], A[1], B[0], B[1], 0.1, Math.min(ya, yb) + 1);
      }
    }
  }
  void size;
}

/** A houseboat: a dark hull with a low cabin on it, flat on top. */
const HULL = ["2b3034", "3a2f2a", "24323a", "41484a"], CABIN = ["e4e0d3", "5f7a5e", "8a6a4c", "3f5566", "c9c1ad", "7b3f34"];
export function barge(m: Sink, b: House, y: number): void {
  const n = b.ring.length / 2, seed = Math.abs(Math.round(b.cx * 7.3 + b.cz * 3.1)), hull = linear(HULL[seed % HULL.length]), cabin = linear(CABIN[(seed >> 2) % CABIN.length]), roof = linear("8b8e8c"), glass = linear("2a3338");
  let s = 0; const P: [number, number][] = []; for (let i = 0; i < n; i++) P.push([b.ring[i * 2], b.ring[i * 2 + 1]]);
  if (n > 2 && Math.hypot(P[0][0] - P[n - 1][0], P[0][1] - P[n - 1][1]) < 0.05) P.pop();
  P.forEach((p, i) => { const q = P[(i + 1) % P.length]; s += p[0] * q[1] - q[0] * p[1]; }); if (s < 0) P.reverse();
  const cx = P.reduce((a, p) => a + p[0], 0) / P.length, cz = P.reduce((a, p) => a + p[1], 0) / P.length;
  const ring = (k: number): [number, number][] => P.map(([x, z]) => { const d = Math.hypot(x - cx, z - cz) || 1; return [x - ((x - cx) / d) * k, z - ((z - cz) / d) * k]; });
  const band = (r: [number, number][], y0: number, y1: number, c: V, lid: V | null) => {
    r.forEach((p, i) => { const q = r[(i + 1) % r.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.02) return; const u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; pane(m, (t, h) => [p[0] + u[0] * t, h, p[1] + u[1] * t], [u[1], 0, -u[0]], 0, l, y0, y1, c); });
    if (lid) { const v = r.map((p) => m.v(p[0], y1, p[1], [0, 1, 0], 2, lid[0], lid[1], lid[2])), o = m.v(cx, y1, cz, [0, 1, 0], 2, lid[0], lid[1], lid[2]); for (let i = 0; i < v.length; i++) m.idx.push(o, v[(i + 1) % v.length], v[i]); }
  };
  band(ring(0), y - 0.4, y + 0.75, hull, linear("6d6a62")); const C = ring(0.7); band(C, y + 0.75, y + 2.75, cabin, roof); band(ring(0.6), y + 2.75, y + 2.9, roof, roof);
  C.forEach((p, i) => { const q = C[(i + 1) % C.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.floor(l / 1.9); if (k < 1) return; const u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], N: V = [u[1], 0, -u[0]]; for (let j = 0; j < k; j++) { const t = ((j + 0.5) * l) / k; pane(m, (a, h) => [p[0] + u[0] * a + N[0] * 0.03, h, p[1] + u[1] * a + N[2] * 0.03], N, t - 0.55, t + 0.55, y + 1.3, y + 2.25, glass); } });
}
