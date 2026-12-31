import { within } from "./place";

/** Swimming pools. Few are mapped, but water swallows near infrared light, so an aerial photo shows them plainly. */
type P2 = [number, number];
type Sink = { idx: number[]; v(x: number, y: number, z: number, n: readonly [number, number, number], a: number, b: number, c: number, d: number): number };

/** Outlines of pools in a photo of N by N points, in metres. `home` tells whether houses stand near. */
export function basins(rgb: Uint8ClampedArray, nir: Uint8ClampedArray | null, N: number, size: number, home: (x: number, z: number) => boolean): Float64Array[] {
  const m = size / N, wet = new Uint8Array(N * N), out: Float64Array[] = [];
  for (let i = 0, o = 0; i < N * N; i++, o += 4) {
    const r = rgb[o], g = rgb[o + 1], b = rgb[o + 2];
    if (nir ? g > r + 9 && b > r + 7 && nir[o] < 130 && nir[o] < (g + b) * 0.31 : b > r + 34 && g > r + 26 && b + g > 230) wet[i] = nir && nir[o] > Math.max(45, (g + b) * 0.18) ? 1 : 3; // 3 is certain, 1 only next to it
  }
  const list: number[] = [];
  for (let s = 0; s < N * N; s++) if (wet[s] === 3) {
    list.length = 0; list.push(s); wet[s] = 2;
    for (let k = 0; k < list.length && k < 4000; k++) { const q = list[k], x = q % N; for (const [a, o] of [[x > 0, -1], [x < N - 1, 1], [q >= N, -N], [q < N * N - N, N]] as const) if (a && (wet[q + o] & 1)) { wet[q + o] = 2; list.push(q + o); } }
    const area = list.length * m * m; if (area < 9 || area > 420) continue;
    let cx = 0, cz = 0; for (const q of list) { cx += (q % N) + 0.5; cz += ((q / N) | 0) + 0.5; } cx /= list.length; cz /= list.length;
    if (!home(cx * m, cz * m)) continue;
    // The tightest rectangle around it tells an oblong pool from a round or free form.
    let best = 1e9, A = 0, B = [0, 0, 0, 0];
    for (let k = 0; k < 18; k++) {
      const a = (k * Math.PI) / 36, c = Math.cos(a), n = Math.sin(a); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
      for (const q of list) { const x = (q % N) + 0.5 - cx, z = ((q / N) | 0) + 0.5 - cz, u = x * c + z * n, v = -x * n + z * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const w = (u1 - u0 + 1) * (v1 - v0 + 1); if (w < best) { best = w; A = a; B = [u0 - 0.5, u1 + 0.5, v0 - 0.5, v1 + 0.5]; }
    }
    const wide = Math.min(B[1] - B[0], B[3] - B[2]) * m, full = list.length / best;
    if (wide < 2.2 || full < 0.5 || Math.max(B[1] - B[0], B[3] - B[2]) * m > wide * 4.5) continue;
    const c = Math.cos(A), n = Math.sin(A), at = (u: number, v: number) => [(cx + u * c - v * n) * m, (cz + u * n + v * c) * m];
    if (full > 0.83) { // straight sides, corners a little rounded
      const r = Math.min(0.5, wide * 0.12) / m, l: number[] = [];
      for (const [u, v, p, q] of [[B[0], B[2], 1, 1], [B[1], B[2], -1, 1], [B[1], B[3], -1, -1], [B[0], B[3], 1, -1]]) l.push(...(p === q ? [...at(u, v + q * r), ...at(u + p * r, v)] : [...at(u + p * r, v), ...at(u, v + q * r)]));
      out.push(Float64Array.from(l)); continue;
    }
    const R = new Float32Array(20); for (const q of list) { const x = (q % N) + 0.5 - cx, z = ((q / N) | 0) + 0.5 - cz, t = Math.floor(((Math.atan2(z, x) / Math.PI + 1) * 10) % 20); R[t] = Math.max(R[t], Math.hypot(x, z) + 0.4); }
    for (let k = 0; k < 20; k++) if (!R[k]) R[k] = (R[(k + 19) % 20] + R[(k + 1) % 20]) / 2 || 1;
    const S = R.map((v, k) => v * 0.5 + (R[(k + 19) % 20] + R[(k + 1) % 20]) * 0.25);
    out.push(Float64Array.from(Array.from(S).flatMap((v, k) => { const t = ((k + 0.5) / 10 - 1) * Math.PI; return [(cx + Math.cos(t) * v) * m, (cz + Math.sin(t) * v) * m]; })));
  }
  return out;
}

/** Water level with the paving, inside a pale rim. */
export function pool(l: Float64Array, soil: Sink, art: Sink, land: (x: number, z: number) => number, bars: number[]): void {
  const p: P2[] = []; for (let i = 0; i < l.length; i += 2) if (!p.length || Math.hypot(l[i] - p[p.length - 1][0], l[i + 1] - p[p.length - 1][1]) > 0.05) p.push([l[i], l[i + 1]]);
  if (p.length > 2 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 0.05) p.pop();
  let s = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }); if (p.length < 3) return; if (s < 0) p.reverse();
  let y = -1e9; for (const [x, z] of p) y = Math.max(y, land(x, z));
  const n = p.length, UP = [0, 1, 0] as const, side = p.map((a, i) => { const b = p[(i + 1) % n], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / d, -(b[0] - a[0]) / d]; });
  const rim = p.map((a, i) => { const e = side[(i + n - 1) % n], f = side[i], k = 0.38 / Math.max(0.5, 1 + e[0] * f[0] + e[1] * f[1]); return [a[0] + (e[0] + f[0]) * k, a[1] + (e[1] + f[1]) * k]; });
  y += 0.03;
  for (const t of ears(p)) soil.idx.push(...t.map((k) => soil.v(p[k][0], y, p[k][1], UP, 12, -2, 0, -1)));
  const C = [0.5, 0.47, 0.42] as const, lip = (q: number[][], no: readonly [number, number, number]) => { const v = q.map((t) => art.v(t[0], t[1], t[2], no, 2, ...C)); art.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); };
  p.forEach((a, i) => {
    const j = (i + 1) % n, b = p[j], c = rim[i], d = rim[j], f = side[i];
    lip([[a[0], y + 0.07, a[1]], [c[0], y + 0.07, c[1]], [d[0], y + 0.07, d[1]], [b[0], y + 0.07, b[1]]], UP);
    lip([[a[0], y - 0.02, a[1]], [a[0], y + 0.07, a[1]], [b[0], y + 0.07, b[1]], [b[0], y - 0.02, b[1]]], [-f[0], 0, -f[1]]);
    lip([[d[0], y + 0.07, d[1]], [c[0], y + 0.07, c[1]], [c[0], land(c[0], c[1]) - 0.2, c[1]], [d[0], land(d[0], d[1]) - 0.2, d[1]]], [f[0], 0, f[1]]);
    bars.push(a[0], a[1], b[0], b[1], 0.05, y + 1);
  });
}
/** Triangles of an outline that turns one way round, any shape. */
function ears(p: P2[]): number[][] {
  const left = p.map((_, i) => i), out: number[][] = [], cross = (a: P2, b: P2, c: P2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let g = 0; left.length > 3 && g < 400; g++) {
    const k = left.findIndex((_, i) => { const a = left[(i + left.length - 1) % left.length], b = left[i], c = left[(i + 1) % left.length]; if (cross(p[a], p[b], p[c]) <= 1e-9) return false; const t = [...p[a], ...p[b], ...p[c]]; return !left.some((q) => q !== a && q !== b && q !== c && within(t, p[q][0], p[q][1])); });
    if (k < 0) break; out.push([left[(k + left.length - 1) % left.length], left[(k + 1) % left.length], left[k]]); left.splice(k, 1);
  }
  if (left.length === 3) out.push([left[0], left[2], left[1]]);
  return out;
}
