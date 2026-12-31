import { S, type Clad, type Row } from "./clad";
import { Front } from "./fronts";
import type { House } from "./place";
import { linear, type Sink, type V } from "./sculpt";

type P2 = [number, number];
/** Dresses every wall of a body. `cut` tells which walls are only where the map sheet ends. */
export function dressWalls(m: Sink, b: House, ring: P2[], low: number, c: Clad, cut: (a: P2, e: P2) => boolean): void {
  const n = ring.length, top = b.h || Math.max(6, b.floors * 4), shape = String(b.tags.roof_shape ?? "flat"), eave = /flat|^$/.test(shape) ? top : top - (Number(b.tags.roof_height) || Math.min(top * 0.4, Math.sqrt(b.area) * 0.4));
  let s = 0; ring.forEach((a, i) => { const e = ring[(i + 1) % n]; s += a[0] * e[1] - e[0] * a[1]; });
  const p = s > 0 ? ring : [...ring].reverse(), park = c === S.versailles;
  // A slated slope drawn in from every eave, mitred at the corners.
  if (c.slate && !b.min) { const inn = p.map((v, i): P2 => { const a = p[(i + n - 1) % n], e = p[(i + 1) % n], d = (x: P2, y: P2): P2 => { const l = Math.hypot(y[0] - x[0], y[1] - x[1]) || 1; return [-(y[1] - x[1]) / l, (y[0] - x[0]) / l]; }, q = d(a, v), r = d(v, e), k = 1 + q[0] * r[0] + q[1] * r[1], g = 1.9 / Math.max(0.35, k); return [v[0] + (q[0] + r[0]) * g, v[1] + (q[1] + r[1]) * g]; }), col = linear(c.roof ?? "5d6670"); for (let i = 0; i < n; i++) { const j = (i + 1) % n, L = Math.hypot(p[j][0] - p[i][0], p[j][1] - p[i][1]); if (L < 0.3 || cut(p[i], p[j])) continue; const k: V = [((p[j][1] - p[i][1]) / L) * 0.92, 0.38, (-(p[j][0] - p[i][0]) / L) * 0.92], v = [[p[i], eave], [p[j], eave], [inn[j], eave + c.slate], [inn[i], eave + c.slate]].map(([q, y]) => m.v((q as P2)[0], low + (y as number), (q as P2)[1], k, 2, col[0], col[1], col[2])); m.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]);
    const f = new Front(m, (p[i][0] + p[j][0]) / 2, low, (p[i][1] + p[j][1]) / 2, (Math.atan2(-k[0], k[2]) * 180) / Math.PI); for (let u = -L / 2 + 3.2; u < L / 2 - 2.4; u += 6.8) { f.block(u - 0.9, u + 0.9, eave + 0.3, eave + 2.9, -1.7, -0.3, c.trim); f.flat(u - 0.55, u + 0.55, eave + 0.6, eave + 2.5, -0.27, c.glass); f.gable(u, 2.2, eave + 2.9, 0.6, -0.25, c.trim); } } }
// Small jogs of the outline are taken together as one wall, so that its bays run on.
  for (const [i, j] of runs(p)) {
    const a = p[i], e = p[j], L = Math.hypot(e[0] - a[0], e[1] - a[1]); if (L < 0.7 || cut(a, e)) continue;
    const kx = (e[1] - a[1]) / L, kz = -(e[0] - a[0]) / L; // outward
    let far = 0; for (let k = i; k !== j; k = (k + 1) % n) far = Math.max(far, (p[k][0] - a[0]) * kx + (p[k][1] - a[1]) * kz);
    const size = eave / (c.tall ?? eave); let q = size !== 1 && size > 0.7 && size < 1.5 && b.min < 1 ? stretch(c, size) : c; if (park) { const bear = (Math.atan2(kx, -kz) * 180) / Math.PI; if (Math.abs(((bear - 292.8 + 540) % 360) - 180) < 100 || L > 60) q = S.versaillesPark; }
    wall(new Front(m, (a[0] + e[0]) / 2 + kx * far, low, (a[1] + e[1]) / 2 + kz * far, (Math.atan2(-kx, kz) * 180) / Math.PI), L, b.min, eave, q, (i + 1) % n !== j);
  }
}
/** Stretches of an outline that stay within about a metre of a straight line, as first and last corner. */
function runs(p: P2[]): [number, number][] {
  const n = p.length, keep = new Uint8Array(n), off = (k: number, a: P2, e: P2) => { const l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1; return Math.abs((p[k][0] - a[0]) * (e[1] - a[1]) - (p[k][1] - a[1]) * (e[0] - a[0])) / l; };
  let s = 0, t = 0, far = 0; for (let i = 1; i < n; i++) { const d = Math.hypot(p[i][0] - p[0][0], p[i][1] - p[0][1]); if (d > far) { far = d; s = i; } } far = 0; for (let i = 0; i < n; i++) { const d = Math.hypot(p[i][0] - p[s][0], p[i][1] - p[s][1]); if (d > far) { far = d; t = i; } }
  keep[s] = keep[t] = 1;
  const split = (a: number, m: number) => { let best = 1.15, at = -1; for (let k = 1; k < m; k++) { const d = off((a + k) % n, p[a], p[(a + m) % n]); if (d > best) { best = d; at = k; } } if (at > 0) { keep[(a + at) % n] = 1; split(a, at); split((a + at) % n, m - at); } };
  split(s, (t - s + n) % n); split(t, (s - t + n) % n);
  const c = [...keep.keys()].filter((i) => keep[i]); return c.map((i, k) => [i, c[(k + 1) % c.length]]);
}
const stretch = (c: Clad, k: number): Clad => ({ ...c, rough: c.rough && c.rough * k, rows: c.rows.map((r) => ({ ...r, y: [r.y[0] * k, r.y[1] * k] as P2 })), courses: c.courses?.map(([y, t, o]) => [y * k, t, o]), post: c.post?.map(([a, e, r, o, q]) => [a * k, e * k, r, o, q] as [number, number, number, number, boolean?]) });
function wall(f: Front, L: number, y0: number, y1: number, c: Clad, jogs = false): void {
  const h = L / 2, n = Math.floor((L + 0.4) / c.bay), step = L / Math.max(1, n), cor = Math.min(1.4, (y1 - y0) * 0.07), at = (i: number) => -h + step * (i + 0.5);
  if (jogs) f.flat(-h, h, y0 - 0.5, y1, 0, c.wall);
  for (const [y, t, o] of c.courses ?? []) if (y > y0 && y + t < y1 - cor) f.block(-h - o, h + o, y, y + t, 0, o, c.trim);
  // The crown of the wall.
  f.block(-h - cor * 0.4, h + cor * 0.4, y1 - cor, y1 - cor * 0.45, 0, cor * 0.4, c.trim); f.block(-h - cor * 0.8, h + cor * 0.8, y1 - cor * 0.45, y1, 0, cor * 0.8, c.trim);
  if (c.top === "corbel" && L > 2) for (let i = 0, k = Math.round(L / 1.1); i < k; i++) f.block(-h + ((i + 0.3) * L) / k, -h + ((i + 0.7) * L) / k, y1 - cor * 1.5, y1 - cor, 0, 0.3, c.trim);
  if (c.rough && L > 2 && y0 < 1) for (let y = 0.7; y < Math.min(c.rough, y1 - 1); y += 0.74) f.flat(-h, h, y, y + 0.06, 0.02, "a59f90");
  if (y1 - y0 > 7 && c.top === "rail" && L > 1.5) { f.block(-h, h, y1, y1 + 0.2, -0.3, 0.1, c.trim); f.block(-h, h, y1 + 1, y1 + 1.2, -0.3, 0.1, c.trim); const k = Math.min(160, Math.round(L / 0.62)); for (let i = 0; i < k; i++) { const u = -h + ((i + 0.5) * L) / k; f.block(u - 0.1, u + 0.1, y1 + 0.2, y1 + 1, -0.2, 0, c.trim); } }
  if (n < 1) { for (const [a, b, r, o] of c.post ?? []) if (L > r * 3 && c.top === "pins" && Math.min(b, y1) - Math.max(a, y0) > 4) f.block(-r * 0.5, r * 0.5, Math.max(a, y0), Math.min(b, y1 - cor), 0, o * 0.2, c.trim); return; }
  for (const [a, b, r, o, round] of c.post ?? []) {
    const lo = Math.max(a, y0), hi = Math.min(b, y1 - cor); if (hi - lo < Math.min(4, (b - a) * 0.6)) continue;
    for (let i = 0; i <= n; i++) {
      const u = Math.max(-h + r, Math.min(h - r, -h + step * i));
      if (round) f.column(u, o + r * 0.4, lo, hi, r, c.trim, 7);
      else if (o > 0.6) { const mid = lo + (hi - lo) * 0.55; f.block(u - r, u + r, lo, mid, 0, o, c.trim); f.block(u - r * 0.8, u + r * 0.8, mid, hi, 0, o * 0.62, c.trim); }
      else { f.block(u - r * 1.25, u + r * 1.25, lo, lo + r * 1.2, 0, o * 1.3, c.trim); f.block(u - r, u + r, lo + r * 1.2, hi - r * 2, 0, o, c.trim); f.block(u - r * 1.2, u + r * 1.2, hi - r * 2, hi - r * 0.5, 0, o * 1.25, c.trim); f.block(u - r * 1.45, u + r * 1.45, hi - r * 0.5, hi, 0, o * 1.6, c.trim); }
    }
  }
  if (c.top === "pins" && y1 - y0 > 6) for (let i = 0; i <= n; i++) { const u = Math.max(-h + 0.5, Math.min(h - 0.5, -h + step * i)), p = c.pin ?? 3, r = 0.1 * p; f.body(u, 0.1, [[r, y1], [r, y1 + p * 0.35], [r * 1.5, y1 + p * 0.37], [r * 0.9, y1 + p * 0.42], [r * 0.12, y1 + p * 0.9], [r * 0.3, y1 + p * 0.94], [0, y1 + p]], c.trim, 5); }
  const last = c.rows[c.rows.length - 1], more: Row[] = []; const again = c.again ?? (c.tall && last && y1 - last.y[1] > 7 ? 4.8 : 0); if (again && last) for (let y = last.y[0] + again; y + Math.max(3, last.y[1] - last.y[0] + 1.4) < y1; y += again) more.push({ ...last, y: [y, y + last.y[1] - last.y[0]] });
  for (const q of [...c.rows, ...more]) {
    const [a, b] = q.y; if (a < y0 - 0.1 || b + 0.4 > y1 - cor) continue;
    const pt = q.k === "point" ? 1.35 : 1, w = Math.min(q.w, step * 0.78);
    for (let i = 0; i < n; i++) {
      const u = at(i);
      if (q.k === "arcade") { const m = q.twin ? [-step / 4, step / 4] : [0], v = q.twin ? Math.min(w, step / 2 - 0.4) : w; for (const o of m) { f.hole(u + o, v + 0.5, a, b + 0.25, 0.04, [c.trim], pt); f.hole(u + o, v, a, b, 0.07, ["4a443c", "2b2723"], pt, 0.12); f.column(u + o - step / (2 * m.length), 0.12, a, b - v * 0.5, 0.2, c.trim, 7); } continue; }
      if (q.k === "flat") {
        f.block(u - w / 2 - 0.22, u + w / 2 + 0.22, a - 0.25, a, 0, 0.22, c.trim); f.flat(u - w / 2 - 0.2, u + w / 2 + 0.2, a, b + 0.22, 0.06, c.trim); f.flat(u - w / 2, u + w / 2, a, b, 0.08, c.glass);
      } else { f.hole(u, w + 0.5, a - 0.1, b + 0.28, 0.05, [c.trim], pt); f.hole(u, w, a, b, 0.08, [c.glass], pt); if (q.k === "round" && a > 1) f.block(u - w / 2 - 0.25, u + w / 2 + 0.25, a - 0.28, a, 0, 0.2, c.trim); }
      // Glazing bars, or stone tracery.
      const bar = q.twin ? 0.09 : 0.035, head = q.k === "flat" ? b : b - (w / 2) * pt; f.flat(u - bar, u + bar, a, q.k === "flat" ? b : b - w * 0.12, 0.1, q.k === "point" ? c.trim : "e9e6de"); if (q.twin) for (const o of [-w / 4, w / 4]) f.flat(u + o - 0.05, u + o + 0.05, a, head, 0.1, c.trim);
      for (let k = 1; k < 4; k++) f.flat(u - w / 2, u + w / 2, a + ((head - a) * k) / (q.k === "flat" ? 4 : 3) - bar * 0.7, a + ((head - a) * k) / (q.k === "flat" ? 4 : 3) + bar * 0.7, 0.1, q.k === "point" ? c.trim : "e9e6de");
      if (q.twin && q.k === "point") f.disc(u, head + w * 0.28, w * 0.17, 0.11, c.trim, 10);
      const r = q.head === "alt" ? (i % 2 ? "seg" : "tri") : q.head; if (!r) continue;
      const y = b + (q.k === "flat" ? 0.35 : 0.45); f.block(u - w / 2 - 0.4, u + w / 2 + 0.4, y, y + 0.2, 0, 0.35, c.trim);
      if (r === "tri") f.gable(u, w + 1, y + 0.2, 0.6, 0.35, c.trim); if (r === "seg") f.flat(u - w / 2 - 0.4, u + w / 2 + 0.4, y + 0.2, y + 0.21, 0.3, c.trim, 0.5);
    }
  }
}
