import { shopFasciaY, shopSignLines, shopSignWidth } from "../world/shopsign";
import { ASPHALT, CIVIC, CONCRETE, toSegment, within, type House, type Road, type Spot } from "./place";
import type { Part } from "../world/buildings";
import { regionOf } from "./region";
import { paintOf } from "./sculpt";
import { above, fit, type Points, type Roof } from "./survey";

/** Rough share of houses with one storey only. An estimate by region, not a measurement. */
const LOW: Record<string, number> = { northeast: 0.2, chicago: 0.3, midwest: 0.42, plains: 0.55, southeast: 0.6, texas: 0.72, florida: 0.75, desert: 0.72, southwest: 0.8, socal: 0.62, norcal: 0.6, pnw: 0.5, mountain: 0.48 };

type P2 = [number, number];
const HOMEY = new Set(["house", "detached", "residential", "bungalow", "semidetached_house", "terrace", "static_caravan", "cabin", "farm", "dwelling_house", "duplex"]);
const SHED = new Set(["garage", "garages", "shed", "outbuilding", "carport", "farm_auxiliary", "barn", "greenhouse", "hut"]);
const hash = (s: string, k: number) => { let h = k * 374761393; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Straight runs only: near-straight corners and stubs shorter than a hand's breadth go. Walls run so that their outside is on the right. */
export function tidy(r: Float64Array): P2[] {
  let p: P2[] = [];
  for (let i = 0; i < r.length; i += 2) { const q = p[p.length - 1]; if (!q || Math.hypot(q[0] - r[i], q[1] - r[i + 1]) > 0.15) p.push([r[i], r[i + 1]]); }
  if (p.length > 2 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 0.15) p.pop();
  for (let again = true; again && p.length > 4;) {
    again = false;
    for (let i = 0; i < p.length && p.length > 4; i++) {
      const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / l < 0.22) { p.splice(i, 1); again = true; }
    }
  }
  let s = 0;
  p.forEach(([x, z], i) => { const [a, b] = p[(i + 1) % p.length]; s += x * b - a * z; });
  return s < 0 ? p.reverse() : p;
}

function axis(p: P2[]): number {
  let a = 0, b = 0;
  p.forEach(([x, z], i) => { const q = p[(i + 1) % p.length], dx = q[0] - x, dz = q[1] - z, l = Math.hypot(dx, dz), t = Math.atan2(dz, dx) * 4; a += l * Math.cos(t); b += l * Math.sin(t); });
  return Math.atan2(b, a) / 4;
}

interface Box { u0: number; v0: number; u1: number; v1: number }
/** Largest rectangles that tile an outline of right angles. Null when the outline is not made of them. */
function boxes(p: P2[], ang: number): Box[] | null {
  const c = Math.cos(ang), s = Math.sin(ang), q = p.map(([x, z]): P2 => [x * c + z * s, -x * s + z * c]);
  let off = 0, all = 0;
  q.forEach((a, i) => { const b = q[(i + 1) % q.length], du = Math.abs(b[0] - a[0]), dv = Math.abs(b[1] - a[1]); all += du + dv; if (Math.min(du, dv) > 0.6 && Math.min(du, dv) > 0.18 * Math.max(du, dv)) off += du + dv; });
  if (off > all * 0.16) return null;
  const lines = (k: 0 | 1) => { const v = q.map((a) => a[k]).sort((a, b) => a - b), out: number[] = []; for (const t of v) if (!out.length || t - out[out.length - 1] > 0.9) out.push(t); if (v[v.length - 1] - out[out.length - 1] > 0.05) out[out.length - 1] = v[v.length - 1]; return out; };
  const U = lines(0), V = lines(1), n = U.length - 1, m = V.length - 1;
  if (n < 1 || m < 1 || n * m > 400) return null;
  const flat = q.flat(), on = Array.from({ length: n * m }, (_, k) => within(flat, (U[k % n] + U[(k % n) + 1]) / 2, (V[(k / n) | 0] + V[((k / n) | 0) + 1]) / 2));
  const out: Box[] = [];
  for (let go = 0; go < 9; go++) {
    let best: [number, number, number, number] | null = null, most = 5;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) if (on[j * n + i]) for (let i1 = i, top = m; i1 < n && on[j * n + i1]; i1++) {
      let j1 = j; while (j1 < top && on[j1 * n + i1]) j1++;
      top = Math.min(top, j1);
      const w = U[i1 + 1] - U[i], h = V[top] - V[j], a = w * h * Math.min(1, Math.min(w, h) / 5);
      if (a > most && Math.min(w, h) > 1.2) { most = a; best = [i, j, i1, top - 1]; }
    }
    if (!best) break;
    for (let j = best[1]; j <= best[3]; j++) for (let i = best[0]; i <= best[2]; i++) on[j * n + i] = false;
    out.push({ u0: U[best[0]], v0: V[best[1]], u1: U[best[2] + 1], v1: V[best[3] + 1] });
  }
  return out.length ? out : null;
}

/** What the laser survey tells of a building: its rectangles with the roof over each, and its usual height above the lowest ground. */
interface Told { ang: number; boxes: (Box & { roof: Roof | null; /** heights of the points over it */ own: number[] })[]; h: number; sloped: boolean; /** share of the points that the plain shapes explain */ sure: number; /** a single roof over the whole outline */ one: (Box & { roof: Roof }) | null; /** outline not made of right angles */ odd: boolean; /** many levels under one outline, found cell by cell */ steps?: boolean }
/** A nearly level roof whose rim falls away steeply, as over most of old Paris: the points along a side lie well below those further in. */
function mansard(b: Box, r: Roof, U: number[], V: number[], Y: number[], inside: (u: number, v: number) => boolean): void {
  const w = b.u1 - b.u0, d = b.v1 - b.v0, K = 3, mid = (l: number[]) => l.sort((a, c) => a - c)[l.length >> 1];
  if (r.n < 30 || Math.min(w, d) < 6.5 || r.planes.some(([x, y]) => Math.hypot(x, y) > 0.45)) return;
  const sides: [number, number, number][] = [];
  for (const [far, out, plane] of [
    [(i: number) => U[i] - b.u0, [b.u0 - 0.7, (b.v0 + b.v1) / 2], (e: number) => [K, 0, e]], [(i: number) => b.u1 - U[i], [b.u1 + 0.7, (b.v0 + b.v1) / 2], (e: number) => [-K, 0, e + K * w]],
    [(i: number) => V[i] - b.v0, [(b.u0 + b.u1) / 2, b.v0 - 0.7], (e: number) => [0, K, e]], [(i: number) => b.v1 - V[i], [(b.u0 + b.u1) / 2, b.v1 + 0.7], (e: number) => [0, -K, e + K * d]],
  ] as [(i: number) => number, [number, number], (e: number) => [number, number, number]][]) {
    if (inside(...out)) continue;
    const rim: number[] = [], deep: number[] = [];
    for (let i = 0; i < U.length; i++) if (U[i] > b.u0 && U[i] < b.u1 && V[i] > b.v0 && V[i] < b.v1) { const f = far(i); if (f > 0.5 && f < 1.5) rim.push(Y[i]); else if (f > 2.8 && f < 4.6) deep.push(Y[i]); }
    if (rim.length < 5 || deep.length < 5) continue;
    const top = mid(deep), low = mid(rim); if (top - low < 1.7 || top - low > 5) continue;
    sides.push(plane(Math.max(top - 4.6, low - K)));
  }
  if (!sides.length) return;
  const at = (u: number, v: number) => Math.min(...r.planes.map((q) => q[0] * u + q[1] * v + q[2]), ...sides.map((q) => q[0] * u + q[1] * v + q[2]));
  r.e = Math.min(at(w / 2, 0), at(w / 2, d), at(0, d / 2), at(w, d / 2)); r.r = Math.max(at(w / 2, d / 2), r.e + 0.5);
  r.planes = [...r.planes, ...sides]; r.t = "hip";
}

/** Casinos, malls and hospitals: towers, wings and halls in one outline. Cells of the survey that lie level with their neighbours become flat rectangles. */
function terraces(U: number[], V: number[], Y: number[], all: Box, cell: number, small: number, open: (u: number, v: number) => boolean, hole: (u: number, v: number) => boolean): Told["boxes"] {
  const n = Math.max(1, Math.round((all.u1 - all.u0) / cell)), m = Math.max(1, Math.round((all.v1 - all.v0) / cell)), cu = (all.u1 - all.u0) / n, cv = (all.v1 - all.v0) / m, N = n * m;
  const pile: number[][] = Array.from({ length: N }, () => []), high = new Float64Array(N).fill(NaN), id = new Int32Array(N).fill(-1);
  const inside = Uint8Array.from({ length: N }, (_, k) => { const i = k % n, j = (k / n) | 0; return !hole(all.u0 + (i + 0.5) * cu, all.v0 + (j + 0.5) * cv) && [0.1, 0.5, 0.9].some((a) => [0.1, 0.5, 0.9].some((b) => !open(all.u0 + (i + a) * cu, all.v0 + (j + b) * cv))) ? 1 : 0; });
  for (let i = 0; i < Y.length; i++) pile[Math.min(m - 1, Math.max(0, Math.floor((V[i] - all.v0) / cv))) * n + Math.min(n - 1, Math.max(0, Math.floor((U[i] - all.u0) / cu)))].push(Y[i]);
  pile.forEach((a, k) => { if (a.length > 1 && inside[k]) high[k] = a.sort((x, y) => x - y)[a.length >> 1]; });
  const beside = (k: number) => { const i = k % n, o: number[] = []; if (i) o.push(k - 1); if (i < n - 1) o.push(k + 1); if (k >= n) o.push(k - n); if (k < N - n) o.push(k + n); return o; };
  // Glass and water send nothing back: such a cell is as low as the lowest beside it.
  for (let go = 0; go < 60; go++) { const set: [number, number][] = []; for (let k = 0; k < N; k++) if (inside[k] && Number.isNaN(high[k])) { const h = beside(k).map((q) => high[q]).filter((h) => !Number.isNaN(h)); if (h.length) set.push([k, Math.min(...h)]); } if (!set.length) break; for (const [k, h] of set) high[k] = h; }
  const zones: number[][] = [], level: number[] = [];
  for (let k = 0; k < N; k++) if (inside[k] && id[k] < 0 && !Number.isNaN(high[k])) {
    const g = [k], z = zones.length; id[k] = z; let sum = high[k];
    for (let q = 0; q < g.length; q++) for (const o of beside(g[q])) if (inside[o] && id[o] < 0 && Math.abs(high[o] - sum / g.length) < 1.8) { id[o] = z; sum += high[o]; g.push(o); }
    zones.push(g); level.push(g.map((q) => high[q]).sort((a, b) => a - b)[g.length >> 1]);
  }
  // Slivers are edges of towers that a cell cuts in two, or plant on a roof: they join the neighbour closest in height.
  for (const z of zones.map((_, i) => i).sort((a, b) => zones[a].length - zones[b].length)) if (zones[z].length < small) {
    let to = -1; for (const k of zones[z]) for (const o of beside(k)) if (id[o] >= 0 && id[o] !== z && (to < 0 || Math.abs(level[id[o]] - level[z]) < Math.abs(level[to] - level[z]))) to = id[o];
    if (to >= 0) { for (const k of zones[z]) { id[k] = to; zones[to].push(k); } zones[z] = []; }
  }
  // Zones hardly a storey apart are one roof.
  for (let go = true; go;) {
    go = false;
    for (let k = 0; k < N && !go; k++) if (id[k] >= 0) for (const o of beside(k)) if (id[o] >= 0 && id[o] !== id[k] && Math.abs(level[id[o]] - level[id[k]]) < 2.6) {
      const a = zones[id[o]].length > zones[id[k]].length ? id[o] : id[k], b = a === id[o] ? id[k] : id[o];
      level[a] = (level[a] * zones[a].length + level[b] * zones[b].length) / (zones[a].length + zones[b].length);
      for (const q of zones[b]) id[q] = a; zones[a].push(...zones[b]); zones[b] = []; go = true; break;
    }
  }
  // Ragged edges, from walls that run across the cells, are smoothed: each cell goes with most of those around it.
  for (let go = 0; go < 3; go++) { const was = id.slice(); for (let k = 0; k < N; k++) if (was[k] >= 0) { const c = new Map<number, number>(), i = k % n, j = (k / n) | 0; for (let b = Math.max(0, j - 1); b <= Math.min(m - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(n - 1, i + 1); a++) { const q = was[b * n + a]; if (q >= 0) c.set(q, (c.get(q) ?? 0) + (a === i && b === j ? 1.5 : 1)); } let best = was[k], most = c.get(best)!; for (const [q, w] of c) if (w > most) { most = w; best = q; } id[k] = best; } }
  zones.forEach((_, z) => { zones[z] = []; }); id.forEach((z, k) => { if (z >= 0) zones[z].push(k); });
  const out: Told["boxes"] = [];
  zones.forEach((g, z) => {
    const on = new Set(g), e = level[z];
    while (on.size && out.length < 160) {
      let best = [0, 0, 0, 0], most = 0;
      for (const k of on) for (let i1 = k % n, i = i1, j = (k / n) | 0, top = m; i1 < n && on.has(j * n + i1); i1++) { let j1 = j; while (j1 < top && on.has(j1 * n + i1)) j1++; top = j1; const a = (i1 - i + 1) * (top - j); if (a > most) { most = a; best = [i, j, i1, top]; } }
      const [i, j, i1, top] = best;
      for (let b = j; b < top; b++) for (let a = i; a <= i1; a++) on.delete(b * n + a);
      out.push({ u0: all.u0 + i * cu, u1: all.u0 + (i1 + 1) * cu, v0: all.v0 + j * cv, v1: all.v0 + top * cv, own: [], roof: { t: "flat", e, r: e, ax: 0, miss: 0, sure: 1, n: most, planes: [[0, 0, e]] } });
    }
  });
  return out;
}
/** `upon`: outlines of buildings that are mapped on top of this one, such as a hotel's towers over its casino. */
function measure(s: Points, ring: P2[], area: number, land: (x: number, z: number) => number, upon: number[][], holes: number[][], steep: boolean): Told | null {
  const flat = ring.flat(), xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]), hits = above(s, (x, z) => within(flat, x, z) && !upon.some((r) => within(r, x, z)), [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], land);
  if (!hits || hits.length / 3 < Math.min(40, area * 0.06)) return null;
  const ang = axis(ring), c = Math.cos(ang), n = Math.sin(ang), U: number[] = [], V: number[] = [], Y: number[] = [];
  for (let i = 0; i < hits.length; i += 3) { U.push(hits[i] * c + hits[i + 1] * n); V.push(-hits[i] * n + hits[i + 1] * c); Y.push(hits[i + 2]); }
  const over = (b: Box): [Roof | null, number[]] => {
    const u: number[] = [], v: number[] = [], y: number[] = [], rim = Math.min(0.4, Math.min(b.u1 - b.u0, b.v1 - b.v0) * 0.1);
    for (let i = 0; i < U.length; i++) if (U[i] > b.u0 + rim && U[i] < b.u1 - rim && V[i] > b.v0 + rim && V[i] < b.v1 - rim) { u.push(U[i] - b.u0); v.push(V[i] - b.v0); y.push(Y[i]); }
    if (y.length > 220) { const s = Math.ceil(y.length / 220), thin = (a: number[]) => a.filter((_, i) => i % s === 0); return [fit(thin(u), thin(v), thin(y), b.u1 - b.u0, b.v1 - b.v0), y]; }
    return [fit(u, v, y, b.u1 - b.u0, b.v1 - b.v0), y];
  };
  const got = boxes(ring, ang), u0 = Math.min(...ring.map(([x, z]) => x * c + z * n)), u1 = Math.max(...ring.map(([x, z]) => x * c + z * n)), v0 = Math.min(...ring.map(([x, z]) => -x * n + z * c)), v1 = Math.max(...ring.map(([x, z]) => -x * n + z * c));
  // A single roof often covers an outline of several rectangles.
  const all4 = { u0, v0, u1, v1 }, whole = over(all4)[0];
  const out: Told["boxes"] = [], todo = got ?? [{ u0, v0, u1, v1 }];
  for (let b = todo.shift(); b; b = todo.shift()) {
    const [roof, own] = over(b), w = b.u1 - b.u0, d = b.v1 - b.v0;
    // A garage one storey high beside two storeys, or a tower on a wide base: cut where the halves fit best on their own.
    if (roof && roof.miss > 0.34 && roof.n > 26 && out.length + todo.length < (area > 1500 ? 14 : 9)) {
      let best = roof.miss * (roof.n > 80 && area > 400 ? 0.86 : 0.68), cut: [Box, Box] | null = null;
      for (const [len, along] of [[w, true], [d, false]] as const) for (let k = 1, cuts = len > 40 ? 20 : 10; k < cuts; k++) {
        const t = (len * k) / cuts; if (t < 3 || len - t < 3) continue;
        const a = along ? { ...b, u1: b.u0 + t } : { ...b, v1: b.v0 + t }, z = along ? { ...b, u0: b.u0 + t } : { ...b, v0: b.v0 + t }, p = over(a)[0], q = over(z)[0];
        if (!p || !q || p.n < 9 || q.n < 9 || Math.abs((p.e + p.r) - (q.e + q.r)) < 2.4) continue;
        const m = (p.miss * p.n + q.miss * q.n) / (p.n + q.n);
        if (m < best) { best = m; cut = [a, z]; }
      }
      if (cut) { todo.unshift(...cut); continue; }
    }
    out.push({ ...b, roof, own });
  }
  if (steep) for (const b of out) if (b.roof) mansard(b, b.roof, U, V, Y, (u, v) => within(flat, u * c - v * n, u * n + v * c));
  const size = (b: Box) => (b.u1 - b.u0) * (b.v1 - b.v0);
  out.sort((a, b) => size(b) - size(a));
  let low = 1e9, sloped = 0, all = 0;
  for (const [x, z] of ring) low = Math.min(low, land(x, z));
  for (const b of out) if (b.roof) { all += size(b); if (b.roof.t !== "flat") sloped += size(b); }
  if (!out[0].roof || !all) return null;
  // Vents and plant rooms stand on the level that most of a flat roof has; on a building in steps the upper part counts.
  const main = out[0].roof;
  const med = [...Y].sort((a, b) => a - b)[Y.length >> 1] - low;
  // A crown over a shed looks like nothing a roof could be.
  const sure = Math.max(out.reduce((a, b) => a + (b.roof ? b.roof.sure * b.roof.n : 0), 0) / out.reduce((a, b) => a + (b.roof?.n ?? 0), 0), whole?.sure ?? 0);
  if (area > 6000 && sure < (area > 20000 ? 0.75 : 0.6)) {
    const back = (u: number, v: number) => [u * c - v * n, u * n + v * c] as const, cut = (cell: number) => terraces(U, V, Y, all4, cell, 6, (u, v) => !within(flat, ...back(u, v)), (u, v) => holes.some((r) => within(r, ...back(u, v))));
    let steps = cut(area > 20000 ? 8 : 5);
    if (steps.length > 60) steps = cut(area > 20000 ? 11 : 7.5);
    steps.sort((a, b) => size(b) - size(a));
    if (steps.length > 1 && steps.length < 160) return { ang, one: null, sure, boxes: steps, h: Math.max(2.2, [...Y].sort((a, b) => a - b)[Math.floor(Y.length * 0.3)] - low), sloped: false, odd: true, steps: true };
  }
  // On a roof the next point lies about as high; in a crown it may lie metres lower.
  let calm = 0; const some = Math.min(Y.length, 150);
  if (area < 500) for (let i = 0; i < some; i++) { let d = 1e9, dy = 9; for (let j = 0; j < Y.length; j++) if (j !== i) { const q = (U[i] - U[j]) ** 2 + (V[i] - V[j]) ** 2; if (q < d) { d = q; dy = Math.abs(Y[i] - Y[j]); } } if (dy < 0.6) calm++; }
  // Or most of them share one level, under parapets and beside light wells.
  const near = new Map<number, number>(); let crest = 0;
  for (const y of Y) for (const k of [Math.floor(y), Math.floor(y) - 1]) { const q = (near.get(k) ?? 0) + 1; near.set(k, q); crest = Math.max(crest, q); }
  if (area < 500 && sure < 0.26 && calm < some * 0.48 && crest < Y.length * 0.42 || area < 70 && med > 6.5 && sure < 0.6 && calm < some * 0.7) return null;
  // A narrow bay with hardly a point of its own carries on the roof beside it.
  for (const b of out) if (!b.roof || b.roof.n < 10 && Math.min(b.u1 - b.u0, b.v1 - b.v0) < 3) {
    const o = out.find((q) => q !== b && q.roof && q.roof.n >= 10 && Math.min(q.u1, b.u1) - Math.max(q.u0, b.u0) > -0.2 && Math.min(q.v1, b.v1) - Math.max(q.v0, b.v0) > -0.2);
    if (o) { const r = o.roof!, du = b.u0 - o.u0, dv = b.v0 - o.v0, planes = r.planes.map(([x, y, c]): [number, number, number] => [x, y, c + x * du + y * dv]), y = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => Math.min(...planes.map((k) => k[0] * i * (b.u1 - b.u0) + k[1] * j * (b.v1 - b.v0) + k[2]))); 
      // A lean-to against two storeys: its few points tell that it is lower.
      const mine = b.own.sort((p, q) => p - q)[b.own.length >> 1], step = b.own.length > 2 && Math.abs(mine - y.reduce((p, q) => p + q, 0) / 4) > 1;
      b.roof = step ? { t: "flat", e: mine, r: mine, ax: r.ax, miss: 0, sure: 1, n: b.own.length, planes: [[0, 0, mine]] } : { ...r, planes, e: Math.min(...y), r: Math.max(...y) }; }
  }
  Y.sort((a, b) => a - b);
  const mid = sloped > all * 0.4 ? Y[Y.length >> 1] : main.miss < 0.7 ? main.e : Y[Math.floor(Y.length * 0.7)];
  const n0 = out.reduce((a, b) => a + (b.roof?.n ?? 0), 0), each = out.reduce((a, b) => a + (b.roof ? b.roof.miss * b.roof.n : 0), 0) / n0;
  const one = whole && whole.t !== "flat" && (out.length === 1 || whole.miss < Math.max(0.2, each * 1.12)) ? { ...all4, roof: whole } : null;
  if (one) sloped = all;
  for (const b of out) b.own = [];
  return { ang, one, sure, boxes: out, h: Math.max(2.2, mid - low), sloped: sloped > all * 0.4, odd: !got };
}

/** Height of a neighbour that is not there. Zero would do on dry land, but Jericho, Death Valley and half of Holland lie below the sea. */
const NONE = -9999;
export function homes(list: House[], roads: Road[], land: (x: number, z: number) => number, cover: (x: number, z: number) => number, seen: boolean, lat: number, lon: number, shops: Spot[], laser: Points | null = null, aged: ((x: number, z: number) => [old: number, mid: number]) | null = null): Part[] {
  const style = regionOf(lat, lon), W = style.ways, out: Part[] = [], west = !W && lon < -102, sw = style.roofShape === "flat";
  // Level roofs on houses are the rule around Santa Fe and Taos, common in Tucson and the rest of New Mexico, and rare in Phoenix and Las Vegas.
  const level = lat > 35.3 && lat < 36.9 && lon > -106.6 && lon < -105 ? 0.88 : lon > -109.05 ? 0.38 : lat < 32.6 ? 0.42 : 0.07;
  const rings = list.map((b) => tidy(b.ring)), grid = new Map<number, number[]>(), key = (x: number, z: number) => Math.floor(x / 12) * 4096 + Math.floor(z / 12);
  rings.forEach((r, k) => {
    const xs = r.map((p) => p[0]), zs = r.map((p) => p[1]);
    for (let i = Math.floor((Math.min(...xs) - 1) / 12); i <= (Math.max(...xs) + 1) / 12; i++) for (let j = Math.floor((Math.min(...zs) - 1) / 12); j <= (Math.max(...zs) + 1) / 12; j++) { const q = i * 4096 + j, g = grid.get(q); if (g) g.push(k); else grid.set(q, [k]); }
  });
  // Measured roofs, where the survey has them. Landmarks keep what is mapped or known of them.
  const told = list.map((b, i) => { const t = laser && !b.part && !b.solid && !b.own && b.min < 1 && b.base === undefined && rings[i].length > 2 && !(b.tags.height && b.h > 40 && /tower|monument|church|cathedral/.test(b.kind)) ? measure(laser, rings[i], b.area, land, b.area < 400 ? [] : list.flatMap((o, j) => (j !== i && o.area < b.area * 0.8 && within(b.ring, o.cx, o.cz) ? [rings[j].flat()] : [])), (b.yards ?? []).map((y) => [...y]), !!W) : null; return t && !t.steps && b.h && b.area > 6000 && t.sure < 0.6 ? null : t; });
  if (laser) list = list.map((b, i) => (told[i] ? { ...b, h: told[i]!.h } : b));
  const at = (x: number, z: number, not: number) => { for (const k of grid.get(key(x, z)) ?? []) if (k !== not && !(not >= 0 && list[k].own && list[k].own === list[not].own) && within(rings[k].flat(), x, z)) return k; return -1; };
  const named = roads.filter((r) => r.rank > 0 && r.kind !== "motorway" && r.sub !== "link");
  // Which building each business is in.
  const trade = new Map<number, Spot[]>();
  for (const s of shops) {
    let k = at(s.x, s.z, -1), near = 14;
    if (k < 0) for (let dx = -12; dx <= 12; dx += 12) for (let dz = -12; dz <= 12; dz += 12) for (const c of grid.get(key(s.x + dx, s.z + dz)) ?? []) { const r = rings[c].flat(); for (let i = 0; i < r.length; i += 2) { const e = Float64Array.of(r[i], r[i + 1], r[(i + 2) % r.length], r[(i + 3) % r.length]), d = toSegment(s.x, s.z, e, 2); if (d < near && list[c].area > 60) { near = d; k = c; } } }
    if (k >= 0) { const g = trade.get(k); if (g) g.push(s); else trade.set(k, [s]); }
  }

  list.forEach((b, me) => {
    const ring = rings[me], n = ring.length, real = b.yards && !told[me]?.steps ? null : told[me]; // around a courtyard only the height is taken over
    if (n < 3 || b.solid || b.kind === "bridge" || b.kind === "bridge_structure" || b.tags.is_underground === true) return;
    const h1 = (k: number) => hash(b.id, k), own = trade.get(me) ?? [];
    let low = 1e9, high = -1e9;
    for (const [x, z] of ring) { const y = land(x, z); low = Math.min(low, y); high = Math.max(high, y); }
    if (b.base !== undefined) low = b.base;
    // The nearest named street decides which way a building faces.
    let street: Road | null = null, near = 90, sx = 0, sz = 0;
    for (const r of named) for (let i = 2; i < r.line.length; i += 2) {
      const ax = r.line[i - 2], az = r.line[i - 1], dx = r.line[i] - ax, dz = r.line[i + 1] - az, t = Math.max(0, Math.min(1, ((b.cx - ax) * dx + (b.cz - az) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(b.cx - ax - dx * t, b.cz - az - dz * t) - r.half;
      if (d < near) { near = d; street = r; sx = ax + dx * t; sz = az + dz * t; }
    }
    const walls = ring.map((p, i) => {
      const q = ring[(i + 1) % n], dx = q[0] - p[0], dz = q[1] - p[1], len = Math.hypot(dx, dz) || 1e-6, nx = dz / len, nz = -dx / len, mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
      const beside = at(mx + nx * 0.6, mz + nz * 0.6, me), to = street ? (nx * (sx - mx) + nz * (sz - mz)) / (Math.hypot(sx - mx, sz - mz) || 1) : 0;
      return { p, q, len, nx, nz, mx, mz, beside, to, d: street ? Math.hypot(sx - mx, sz - mz) - street.half : 99 };
    });
    const party = walls.filter((w) => w.beside >= 0 && w.len > 4).length;

    const row = party >= 2 && b.area <= 520;
    const kind = b.kind, shed = SHED.has(kind) || (!HOMEY.has(kind) && b.area < 46), big = b.area > 520;
    const busy = !MUSEUM.test(b.id) && (own.length > 0 && !HOMEY.has(kind) || /retail|commercial|supermarket|store|restaurant|mall/.test(kind));
    let h = b.h || (b.floors ? b.floors * 3.1 + 0.8 : 0);
    const home = !shed && !busy && !b.part && (HOMEY.has(kind) || (!kind || kind === "residential" || kind === "outbuilding") && b.area < 460) && h < 11.5 && b.area < 700;
    if (!h) h = W ? (shed ? 2.8 : W.rise[0]) : shed ? 3 : home ? (west || b.area < 90 ? 4.6 : 7) : busy ? 5.6 : big ? 7 : 6;
    if (!real && !W && row && HOMEY.has(kind) || !W && row && !kind && b.area > 46 && b.area < 260) h = Math.max(h, b.floors ? 0 : lon > -80 && lat > 38.5 ? 9.2 : 6.3);
    const glass = String(b.tags.facade_material ?? "").includes("glass"), mat = String(b.tags.facade_material ?? "");
    // A casino of many wings is painted like the tower that is mapped on it.
    const kin = real?.steps && !b.tags.facade_color ? list.find((o) => o !== b && o.tags.facade_color && !String(o.tags.facade_material ?? "").includes("glass") && within(b.ring, o.cx, o.cz)) : null, wc = chalk(hex((kin ?? b).tags.facade_color));
    const base: Omit<Part, "p" | "f" | "t" | "a" | "e" | "r" | "y"> = {
      id: b.id, g: 0, name: b.name || undefined, rc: hex(b.tags.roof_color) || b.roof || undefined, wc: wc || undefined, mat: mat || undefined, c: W && /mosque|religious|shrine|temple|synagogue|monastery|ruins|castle|fort|monument|tomb|cathedral|basilica|chapel/.test(kind) && !/wall|kotel|הכותל|muralla|mura /i.test(b.name) ? "shrine" : W && /wall|kotel|הכותל/i.test(b.name) ? "wall" : home ? "house" : busy ? "retail" : kind === "" ? (h > 11 || b.area > 700 ? "commercial" : "") : kind === "outbuilding" ? "shed" : kind, n: b.floors || undefined, rm: String(b.tags.roof_material ?? "") || undefined,
    };
    if (party && b.area <= 520 && !b.part) base.row = 1;
    if (aged && !W) { const [old, mid] = aged(b.cx, b.cz), k = h1(61); base.age = k < old ? 0 : k < old + mid ? 1 : 2; }
    if (W) {
      const grand = CIVIC.test(kind) || /church|chapel|cathedral|mosque|temple|synagogue|shrine|castle|ruins|palace|fort|monastery/.test(kind);
      const tint = (v: string) => { const k = 0.94 + h1(31) * 0.12; return [0, 2, 4].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(v.slice(i, i + 2), 16) * k))).toString(16).padStart(2, "0")).join(""); };
      const from = h > W.rise[0] * 1.35 || big ? W.tall : W.walls, [c, m] = from[Math.floor(h1(30) * from.length)];
      if (!wc && !mat) { base.wc = grand && !/holy|stone/.test(W.walls[0][1]) ? tint("d8ccb4") : tint(c); base.mat = grand ? "stone" : m; }
      else if (!wc) base.wc = paintOf("", mat) || tint(c);
      else if (!mat) base.mat = m === "wood" ? "stucco" : m;
      if (glass) { base.mat = mat; if (!wc) base.wc = undefined; }
    }
    base.g = Math.max(low + 0.12, Math.min(high + 0.15, low + 1.1 + (high - low) * 0.5));
    // On a slope, shops and town houses open level with their own street, whatever the ground does behind them.
    if ((busy || row || W) && high - low > 0.7) { const face = walls.filter((w) => w.beside < 0 && w.to > 0.62 && w.len > 2.5).sort((m, k) => m.d - k.d || k.len - m.len), near = face.filter((w) => w.d < face[0].d + 2.5); if (near.length) { let y = 0, l = 0; for (const w of near) { y += land(w.mx, w.mz) * w.len; l += w.len; } base.g = Math.max(low + 0.05, Math.min(high + 0.15, y / l + 0.12)); } }
    // A house stands on a pad cut into its slope: the eaves tell how low the floor lies.
    if (real) base.g = Math.max(low + 0.12, Math.min(base.g, (real.one?.roof ?? real.boxes[0].roof!).e - 2.45));
    const g = base.g!;
    if (MUSEUM.test(b.id)) base.c = "warehouse";
    if (W && base.c !== "shrine" && base.c !== "wall" && h > 9 && h < 60 && !glass && !MUSEUM.test(b.id) && /palace|theat|opera|entertainment|museum|government|townhall|town_hall|courthouse|parliament|public|civic|train_station|library/.test(kind)) base.c = "civic";
    if (b.tags.arcade) base.win = "arcade", base.wc ??= "cdbd9c", base.mat ??= "stone";
    if (b.min > 2) base.mh = b.min, base.g = low + b.min;
    const plain = (ringP: P2[], top: number, t: Part["t"], ridge: number, extra: Partial<Part> = {}): Part => {
      const f: number[] = [];
      ringP.forEach((p, i) => {
        const w = walls.length === ringP.length ? walls[i] : null, q = ringP[(i + 1) % ringP.length], mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, other = w?.beside ?? -1;
        const facing = w ? w.to > 0.62 && w.d < 60 && w.beside < 0 : false, nh = other >= 0 && (W || list[other].area > 60) ? land(list[other].cx, list[other].cz) + (list[other].h || 6) - 0.3 : NONE;
        f.push(facing ? 1 : 0, nh, land(mx, mz));
      });
      if (b.yards && ringP === ring) for (const y of b.yards) { const q = tidy(y); if (q.length < 3) continue; (extra.h ??= []).push(q.flatMap(([x, z]) => [Math.round(x * 100), Math.round(z * 100)])); for (const [x, z] of q) f.push(0, NONE, land(x, z)); }
      return { ...base, p: ringP.flatMap(([x, z]) => [Math.round(x * 100), Math.round(z * 100)]), y: low, a: 0, e: top, r: ridge, t, f, ...extra };
    };

    /** One volume for each measured rectangle. A lower one leans its roof on the higher; where two meet, only what rises above the other is wall. */
    function blocks(list2: Told["boxes"], ang: number, level: boolean): void {
      const ca = Math.cos(ang), sa = Math.sin(ang), back = (u: number, v: number): P2 => [u * ca - v * sa, u * sa + v * ca], flat = ring.flat(), facade = home && !row ? entrance(walls, cover, street, land, seen) : null, main = list2[0].roof!;
      const top = (q: Told["boxes"][number]) => { const r = q.roof ?? main, e = Math.max(g + (shed ? 1.9 : 2.2), r.e); return { e, up: e - r.e, r: r.t === "flat" || level ? e : r.r + e - r.e, t: level || !q.roof ? "flat" as const : r.t, ax: q.roof ? r.ax : (q.u1 - q.u0 >= q.v1 - q.v0 ? 0 : 1) as 0 | 1 }; };
      const tops = list2.map(top), from = out.length, cut = ring.map(([x, z]): P2 => [x * ca + z * sa, -x * sa + z * ca]);
      list2.forEach((r, k) => {
        const T = tops[k]; let { u0, u1, v0, v1 } = r;
        // A wing's ridge runs on into the slope it meets.
        if (T.t !== "flat") for (let o = 0; o < list2.length; o++) if (o !== k) {
          const O = list2[o], P = tops[o], span = T.ax === 0 ? v1 - v0 : u1 - u0; if (P.t === "flat" || T.t === "shed" || P.ax === T.ax || P.r < T.r - 0.3 || Math.abs(P.e - T.e) > 1.1) continue;
          const lapU = Math.min(r.u1, O.u1) - Math.max(r.u0, O.u0), lapV = Math.min(r.v1, O.v1) - Math.max(r.v0, O.v0), deep = Math.min(span / 2 + 0.4, (P.ax === 0 ? O.v1 - O.v0 : O.u1 - O.u0) / 2);
          if (T.ax === 1 && lapU > 1) { if (Math.abs(r.v1 - O.v0) < 0.1) v1 = r.v1 + deep; else if (Math.abs(r.v0 - O.v1) < 0.1) v0 = r.v0 - deep; }
          if (T.ax === 0 && lapV > 1) { if (Math.abs(r.u1 - O.u0) < 0.1) u1 = r.u1 + deep; else if (Math.abs(r.u0 - O.u1) < 0.1) u0 = r.u0 - deep; }
        }
        // Outlines that are not all right angles keep their own edges.
        const q: P2[] = real!.odd ? trim(cut, r).map(([u, v]) => back(u, v)) : [back(u0, v0), back(u1, v0), back(u1, v1), back(u0, v1)], f: number[] = [];
        if (q.length < 3) return;
        const extra = doors(q, facade);
        q.forEach((p, i) => {
          const z = q[(i + 1) % q.length], mx = (p[0] + z[0]) / 2, mz = (p[1] + z[1]) / 2, len = Math.hypot(z[0] - p[0], z[1] - p[1]), nx = (z[1] - p[1]) / len, nz = -(z[0] - p[0]) / len;
          // Hidden only as far up as whatever stands against the whole length of this side.
          let by = -1, hide = 1e9;
          for (const t of [0.04, 0.27, 0.5, 0.73, 0.96]) {
            const x = p[0] + (z[0] - p[0]) * t + nx * 0.4, y = p[1] + (z[1] - p[1]) * t + nz * 0.4, ux = x * ca + y * sa, vx = -x * sa + y * ca;
            const o = within(flat, x, y) ? list2.findIndex((o, a) => a !== k && ux > o.u0 && ux < o.u1 && vx > o.v0 && vx < o.v1) : -1;
            if (o < 0) hide = NONE; else { by = o; hide = Math.min(hide, tops[o].e); }
          }
          const to = street ? (nx * (sx - mx) + nz * (sz - mz)) / (Math.hypot(sx - mx, sz - mz) || 1) : 0, other = by >= 0 ? -1 : at(mx + nx * 0.5, mz + nz * 0.5, me);
          f.push(by >= 0 && hide > NONE ? 2 : to > 0.62 ? 1 : 0, by >= 0 ? hide : other >= 0 && list[other].area > (W ? 30 : 60) ? land(list[other].cx, list[other].cz) + (list[other].h || 5) - 1.5 : NONE, land(mx, mz));
        });
        if (home && extra.dw == null) extra.dw = -1;
        out.push({ ...base, p: q.flatMap(([x, z]) => [Math.round(x * 100), Math.round(z * 100)]), y: low, a: ang, ax: T.ax, e: T.e, r: T.r, t: T.t, pl: T.t === "flat" ? undefined : lay(r.roof!, ang, r.u0, r.v0, T.up), f, ...extra });
      });
      if (busy && own.length && out.length > from) {
        const made = out.slice(from), p = made.reduce((a, b) => (b.f.some((v, i) => i % 3 === 0 && v === 1) && (b.e < a.e || !a.f.some((v, i) => i % 3 === 0 && v === 1)) ? b : a));
        front(p, own, walls, land);
        for (const o of made) if (o !== p) Object.assign(o, { sb: p.sb, sx: p.sx, sz: p.sz, name: p.name, shop: p.shop, sf: p.sf });
      }
    }

    const city = h > 11.5 || big || b.part || busy || row || !!base.mh;
    const church = /church|chapel|cathedral|temple/.test(kind), barn = /barn|farm|stable/.test(kind);
    const roofTag = String(b.tags.roof_shape ?? "");
    // Abroad most sloping roofs go unmapped; how common they are goes by the country, except on very wide or very tall buildings.
    const sloping = !!W && !roofTag && !b.yards && !b.part && b.min < 1 && h < 24 && b.area < 1100 && !/industrial|warehouse|office|supermarket|hangar|roof|mosque|ruins|stadium|parking/.test(kind) && (church && !sw || h1(33) < W.slope[city ? 1 : 0]);
    const pitched = real ? real.sloped : !b.yards && (W ? sloping || /gabl|hip|gambrel|mansard|saltbox|pyramid/.test(roofTag) : /gabl|hip|gambrel|mansard|saltbox|pyramid/.test(roofTag) || (!roofTag && !(sw && !church && !(home && !row && h1(34) > level)) && (church || barn || (home && !row) || (shed && b.area > 10) || (!city && b.area < 420 && !/school|industrial|office/.test(kind)))));
    if (W && !base.rc) base.rc = pitched ? W.roofs[Math.floor(h1(34) * W.roofs.length)] : W.tops[Math.floor(h1(34) * W.tops.length)];
    if (!pitched) {
      const tall = W ? h > 27 : b.area < 900 && !/office|hotel/.test(kind) && !glass ? h > 23 || b.floors > 6 : h > 13.5 || b.floors >= 5;
      if (tall && !b.floors) base.n = Math.max(3, Math.round(h / 3.6));
      if (tall && !church && !W) base.win = real?.steps && !/office/.test(kind) && !glass ? "punched" : glass || (!mat && h > 60 && h1(4) < 0.4) || /office/.test(kind) && h1(4) < 0.5 ? "curtain" : h1(5) < 0.24 && !(lon > -78 && lat > 38) ? "ribbon" : "punched";
      if (W && !glass) { if (base.win === "arcade") { /* keeps its arches */ } else if (tall && !church && !/shrine|wall|civic/.test(base.c ?? "")) base.win = /office/.test(kind) && h > 32 ? "ribbon" : "punched"; }
      else {
      const pale = wc ? "" : paintOf("", mat) || (CIVIC.test(kind) || !kind && b.area > 900 && list.some((o) => o.area > 400 && CIVIC.test(o.kind) && Math.hypot(o.cx - b.cx, o.cz - b.cz) < 120) ? "d8d1c1" : "");
      if (pale && !/brick|glass|wood/.test(mat)) { base.wc = pale; base.mat = "stone"; }
      else if (tall && !church && !wc) {
        const old = base.win === "punched", c = old ? (lon > -90 && lat > 38 ? ["b8a98f", "8c6a57", "c4b498", "9a8570", "7f5a4a", "ada598", "a57a63", "cbbfa9"] : ["c9bda8", "b5a893", "d3cabb", "a89c8c", "9d7a66"]) : base.win === "curtain" ? ["6f8792", "7f939a", "5e737c", "8a979a", "59666c"] : ["b9b3a6", "a7a59f", "c4bfb3", "8f8a82"];
        base.gm = 1; base.wc = c[Math.floor(h1(6) * c.length)];
        base.mat = !old ? "concrete" : /^(8c|7f|a5|9d)/.test(base.wc) ? "brick" : "concrete";
      } else if (!mat && !wc && (!home || row) && h > 6 && !sw) base.gm = 1, base.mat = lon > -100 && h1(7) < 0.7 ? "brick" : "stucco";
      }
      // Steps in a flat roof: each level stands on its own.
      const steps = real && real.boxes.every((q) => q.roof) ? real.boxes : [];
      if (steps.length > 1 && Math.max(...steps.map((q) => q.roof!.e)) - Math.min(...steps.map((q) => q.roof!.e)) > 1.2) { blocks(steps, real!.ang, true); return; }
      const p = plain(ring, low + b.min * 0 + Math.max(2.5, h), "flat", low + Math.max(2.5, h));
      if (busy && own.length) front(p, own, walls, land);
      if (home && row) p.c = "terrace";
      out.push(p);
      return;
    }
    if (real?.one) {
      const o = real.one, pl = lay(o.roof, real.ang, o.u0, o.v0, g + (shed ? 1.9 : 2.2) - o.roof.e), facade = home && !row ? entrance(walls, cover, street, land, seen) : null, up = Math.max(0, g + (shed ? 1.9 : 2.2) - o.roof.e);
      out.push(plain(ring, o.roof.e + up, o.roof.t, o.roof.r + up, { a: real.ang, ax: o.roof.ax, pl, ...doors(ring, facade), ...(home && (facade?.door == null) ? { dw: -1 } : {}) }));
      return;
    }
    if (real && (!real.odd || real.boxes.length > 1)) { blocks(real.boxes, real.ang, false); return; }
    const ang = axis(ring), rects = boxes(ring, ang), hip = /hip|pyr/.test(roofTag) || (!roofTag && home && (style.roofShape === "hip" && h1(8) < 0.75 || sw && !W && h1(8) < 0.5));
    const pitch = W ? (church ? Math.max(0.6, W.pitch) : W.pitch) : church ? 1.1 : barn ? 0.62 : home || shed ? (style.roofShape === "hip" || west || sw ? 0.4 : 0.62) : 0.4;
    // One storey or two: the surveyed height is that of the roof's middle.
    const eave = (span: number) => { if (shed) return Math.min(3, Math.max(2.2, h - span * pitch * 0.25)); const raw = h - Math.min(4.6, (span / 2) * pitch) * 0.55; if (W) return Math.max(2.6, raw); return home ? (b.floors ? b.floors * 2.75 : (b.rank >= 0 ? b.rank : h1(12)) < LOW[style.id] ? 2.75 : raw > 8.2 ? 8.2 : 5.5) : Math.max(2.8, raw); };
    const ca = Math.cos(ang), sa = Math.sin(ang), back = (u: number, v: number): P2 => [u * ca - v * sa, u * sa + v * ca];
    const facade = home && !row ? entrance(walls, cover, street, land, seen) : null;
    // Where both the height and the roof's share of it are mapped, they hold.
    const rh = Number(b.tags.roof_height) || 0, share = !home && !shed && b.h > 0 && rh > 0.8 && rh < b.h * 0.75 ? rh : 0;
    if (!rects) {
      // An odd outline keeps its walls under a low roof along its longer side.
      const U = ring.map(([x, z]) => x * ca + z * sa), V = ring.map(([x, z]) => -x * sa + z * ca), du = Math.max(...U) - Math.min(...U), dv = Math.max(...V) - Math.min(...V), span = Math.min(du, dv), one = real?.boxes[0].roof, e = one ? Math.max(g + 2.2, one.e) : share ? low + b.h - share : g + eave(span);
      out.push(plain(ring, e, "hip", one ? Math.max(e + 0.2, one.r) : e + (share || Math.min(3.4, (span / 2) * pitch)), { a: ang, ax: du > dv ? 0 : 1, ...(one && one.t === "hip" && one.planes.length > 1 && real!.boxes.length === 1 ? { pl: lay(one, real!.ang, real!.boxes[0].u0, real!.boxes[0].v0, e - one.e) } : {}), ...facade }));
      return;
    }
    const main = rects[0], mainSpan = Math.min(main.u1 - main.u0, main.v1 - main.v0), top = share ? low + b.h - share : g + eave(mainSpan);
    rects.forEach((r, k) => {
      const w = r.u1 - r.u0, d = r.v1 - r.v0, span = Math.min(w, d), wing = k > 0;
      let ax: 0 | 1 = w >= d ? 0 : 1; // the ridge runs along the longer side
      if (W && row && !wing && street && Math.max(w, d) < Math.min(w, d) * 2.6) { const f = walls.reduce((a, o) => (o.to * o.len > a.to * a.len ? o : a)), along = Math.abs(f.nx * ca + f.nz * sa) > 0.7 ? 1 : 0; ax = (W.gable ? 1 - along : along) as 0 | 1; }
      let { u0, u1, v0, v1 } = r;
      if (wing) {
        // A wing's roof runs on until it meets the slope it leans against.
        for (const o of rects.slice(0, k)) {
          const lapU = Math.min(u1, o.u1) - Math.max(u0, o.u0), lapV = Math.min(v1, o.v1) - Math.max(v0, o.v0), deep = Math.min(span / 2 + 0.4, Math.min(o.u1 - o.u0, o.v1 - o.v0) / 2);
          if (Math.abs(r.v1 - o.v0) < 0.1 && lapU > 1) { v1 = r.v1 + deep; ax = 1; break; }
          if (Math.abs(r.v0 - o.v1) < 0.1 && lapU > 1) { v0 = r.v0 - deep; ax = 1; break; }
          if (Math.abs(r.u1 - o.u0) < 0.1 && lapV > 1) { u1 = r.u1 + deep; ax = 0; break; }
          if (Math.abs(r.u0 - o.u1) < 0.1 && lapV > 1) { u0 = r.u0 - deep; ax = 0; break; }
        }
      }
      const across = ax === 0 ? v1 - v0 : u1 - u0, e = wing && home && r.u1 - r.u0 < 7.5 && top - g > 4 && w * d < 45 ? g + 2.75 : top, ridge = e + (share ? share * Math.min(1, across / mainSpan) : Math.min(church ? 9 : 4.6, (across / 2) * pitch));
      const q: P2[] = [back(u0, v0), back(u1, v0), back(u1, v1), back(u0, v1)], f: number[] = [];
      let extra: Partial<Part> = {};
      q.forEach((p, i) => {
        const z = q[(i + 1) % 4], mx = (p[0] + z[0]) / 2, mz = (p[1] + z[1]) / 2, len = Math.hypot(z[0] - p[0], z[1] - p[1]), nx = (z[1] - p[1]) / len, nz = -(z[0] - p[0]) / len;
        const inside = wing && within(ring.flat(), mx + nx * 0.5, mz + nz * 0.5), to = street ? (nx * (sx - mx) + nz * (sz - mz)) / (Math.hypot(sx - mx, sz - mz) || 1) : 0, other = inside ? -1 : at(mx + nx * 0.5, mz + nz * 0.5, me);
        f.push(to > 0.62 && !inside ? 1 : 0, inside ? 999 : other >= 0 && list[other].area > (W ? 30 : 60) ? land(list[other].cx, list[other].cz) + (list[other].h || 5) - 1.5 : NONE, land(mx, mz));
        if (facade) {
          const on = (x: number, y: number) => { const t = ((x - p[0]) * (z[0] - p[0]) + (y - p[1]) * (z[1] - p[1])) / (len * len); return t > -0.02 && t < 1.02 && Math.abs((x - p[0]) * nx + (y - p[1]) * nz) < 0.75 ? t * len : -1; };
          if (facade.gx != null && extra.gx == null && on(facade.gx, facade.gz!) >= 0) extra = { ...extra, gw: i, gx: facade.gx, gz: facade.gz, gs: facade.gs };
          const t = facade.door ? on(facade.door[0], facade.door[1]) : -1;
          if (t >= 0 && extra.dw == null) extra = { ...extra, dw: i, da: t };
        }
      });
      if (home && extra.dw == null) extra.dw = -1;
      const hipped = hip && !wing || (hip && across > 5 && h1(20 + k) < 0.5);
      out.push({ ...base, p: q.flatMap(([x, z]) => [Math.round(x * 100), Math.round(z * 100)]), y: low, a: ang, ax, m: 0.5, e, r: ridge, t: hipped ? "hip" : "gable", f, ...extra });
    });
  });
  close(out);
  return out;
}

/** What stands against each wall, checked against the volumes as they were really built. A wall is left out only where
 *  another building covers it over its whole length; anywhere else one could look right through the house. */
function close(parts: Part[]): void {
  const C = 10, grid = new Map<number, number[]>(), rings = parts.map((p) => { const r: P2[] = []; for (let i = 0; i < p.p.length; i += 2) r.push([p.p[i] / 100, p.p[i + 1] / 100]); return r; }), flat = rings.map((r) => r.flat());
  const roofs = parts.map((p, k): [number, number, number][] => {
    if (p.pl) return Array.from({ length: p.pl.length / 3 }, (_, i) => [p.pl![i * 3], p.pl![i * 3 + 1], p.pl![i * 3 + 2]]);
    if (p.t === "flat") return [[0, 0, p.e]];
    const c = Math.cos(p.a), s = Math.sin(p.a), U = rings[k].map(([x, z]) => x * c + z * s), V = rings[k].map(([x, z]) => -x * s + z * c), u: P2 = [c, s], v: P2 = [-s, c], [T, t, O, o] = p.ax === 1 ? [U, u, V, v] as const : [V, v, U, u] as const;
    const t0 = Math.min(...T), t1 = Math.max(...T), w = t1 - t0 || 1, up = p.r - p.e, m = p.m ?? 0.5, face = (a: P2, k2: number, from: number): [number, number, number] => [a[0] * k2, a[1] * k2, p.e - k2 * from];
    if (p.t === "shed") return [face(t, up / w, t0)];
    return [face(t, up / (m * w), t0), face(t, -up / ((1 - m) * w), t1), ...(p.t === "hip" ? [face(o, up / (w / 2), Math.min(...O)), face(o, -up / (w / 2), Math.max(...O))] : [])];
  });
  rings.forEach((r, k) => {
    const x = r.map((q) => q[0]), z = r.map((q) => q[1]);
    for (let i = Math.floor(Math.min(...x) / C); i <= Math.floor(Math.max(...x) / C); i++) for (let j = Math.floor(Math.min(...z) / C); j <= Math.floor(Math.max(...z) / C); j++) { const q = i * 4096 + j, g = grid.get(q); if (g) g.push(k); else grid.set(q, [k]); }
  });
  /** How high other buildings reach at a point, if they stand on the ground there. */
  const cover = (x: number, z: number, me: number, y: number) => {
    let h = NONE;
    for (const k of grid.get(Math.floor(x / C) * 4096 + Math.floor(z / C)) ?? []) if (k !== me && !parts[k].mh && !parts[k].h?.length && parts[k].y < y + 1.5 && within(flat[k], x, z)) h = Math.max(h, Math.min(...roofs[k].map((q) => q[0] * x + q[1] * z + q[2])));
    return h;
  };
  parts.forEach((p, me) => {
    const r = rings[me]; let area = 0; r.forEach((a, i) => { const b = r[(i + 1) % r.length]; area += a[0] * b[1] - b[0] * a[1]; });
    const side = area > 0 ? 1 : -1;
    r.forEach((a, i) => {
      if (!(p.f[i * 3 + 1] > NONE)) return;
      const b = r[(i + 1) % r.length], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1, nx = (dz / len) * side * 0.12, nz = (-dx / len) * side * 0.12, n = Math.max(2, Math.ceil(len / 0.9)); let h = 1e9;
      for (let k = 0; k <= n && h > NONE; k++) { const t = Math.max(0.05, Math.min(len - 0.05, (k / n) * len)) / len; h = Math.min(h, cover(a[0] + dx * t + nx, a[1] + dz * t + nz, me, p.y)); }
      p.f[i * 3 + 1] = h; if (h <= NONE && p.f[i * 3] === 2) p.f[i * 3] = 0;
    });
  });
}

/** The part of an outline that lies inside a rectangle. */
function trim(p: P2[], b: Box): P2[] {
  for (const [k, at, side] of [[0, b.u0, 1], [0, b.u1, -1], [1, b.v0, 1], [1, b.v1, -1]] as const) {
    const out: P2[] = [];
    p.forEach((a, i) => { const c = p[(i + 1) % p.length], da = (a[k] - at) * side, dc = (c[k] - at) * side; if (da >= 0) out.push(a); if (da > 0 !== dc > 0 && Math.abs(da - dc) > 1e-9) { const t = da / (da - dc); out.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]); } });
    p = out;
  }
  return p.filter((a, i) => { const c = p[(i + 1) % p.length]; return Math.hypot(a[0] - c[0], a[1] - c[1]) > 0.1; });
}
/** Planes measured over a turned rectangle, in the frame of the piece. */
function lay(roof: Roof, ang: number, u0: number, v0: number, up: number): number[] {
  const c = Math.cos(ang), s = Math.sin(ang);
  return roof.planes.flatMap(([a, b, h]) => [a * c - b * s, a * s + b * c, h - a * u0 - b * v0 + Math.max(0, up)]);
}
/** Finds the walls that the garage and the front door are on. */
function doors(q: P2[], facade: (Partial<Part> & { door?: P2 }) | null): Partial<Part> {
  let out: Partial<Part> = {};
  if (facade) q.forEach((p, i) => {
    const z = q[(i + 1) % q.length], len = Math.hypot(z[0] - p[0], z[1] - p[1]) || 1e-6, nx = (z[1] - p[1]) / len, nz = -(z[0] - p[0]) / len;
    const on = (x: number, y: number) => { const t = ((x - p[0]) * (z[0] - p[0]) + (y - p[1]) * (z[1] - p[1])) / (len * len); return t > -0.02 && t < 1.02 && Math.abs((x - p[0]) * nx + (y - p[1]) * nz) < 0.75 ? t * len : -1; };
    if (facade.gx != null && out.gx == null && on(facade.gx, facade.gz!) >= 0) out = { ...out, gw: i, gx: facade.gx, gz: facade.gz, gs: facade.gs };
    const t = facade.door ? on(facade.door[0], facade.door[1]) : -1;
    if (t >= 0 && out.dw == null) out = { ...out, dw: i, da: t };
  });
  return out;
}

/** White walls as mapped are never as bright as white light. */
function chalk(s: string): string { const v = [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)); return s && Math.min(...v) > 225 ? "ebe7df" : s; }
function hex(v: unknown): string { const s = String(v ?? "").replace("#", "").toLowerCase(); return /^[0-9a-f]{6}$/.test(s) ? s : paintOf(s, ""); }

interface Wall { p: P2; q: P2; len: number; nx: number; nz: number; mx: number; mz: number; beside: number; to: number; d: number }
/** The garage is where paving runs from the street right up to a wall; the front door is on what remains. */
function entrance(walls: Wall[], cover: (x: number, z: number) => number, street: Road | null, land: (x: number, z: number) => number, seen: boolean): (Partial<Part> & { door?: P2 }) | null {
  void land;
  if (!street) return { dw: -1 };
  const face = walls.filter((w) => w.to > 0.62 && w.len > 1.8 && w.beside < 0);
  if (!face.length) return { dw: -1 };
  const best: { w: Wall; at: number; wide: number } = { w: face[0], at: 0, wide: 0 };
  if (seen) for (const w of face) if (w.len > 2.8 && w.d > 3 && w.d < 45) {
    let from = -1;
    for (let t = 0.3; t <= w.len + 0.5; t += 0.5) {
      let ok = false;
      if (t < w.len) {
        const x = w.p[0] + ((w.q[0] - w.p[0]) * t) / w.len, z = w.p[1] + ((w.q[1] - w.p[1]) * t) / w.len;
        let hit = 0, n = 0;
        for (let o = 1.2; o < Math.min(w.d, 14); o += 0.9) { const c = cover(x + w.nx * o, z + w.nz * o); n++; if (c === ASPHALT || c === CONCRETE) hit++; }
        ok = n > 0 && hit / n > 0.82;
      }
      if (ok && from < 0) from = t;
      if (!ok && from >= 0) { const wide = t - from; if (wide > best.wide) { best.w = w; best.at = from + wide / 2 - 0.25; best.wide = wide; } from = -1; }
    }
  }
  const out: Partial<Part> & { door?: P2 } = {}, spot = (w: Wall, t: number): P2 => [w.p[0] + ((w.q[0] - w.p[0]) * t) / w.len, w.p[1] + ((w.q[1] - w.p[1]) * t) / w.len];
  let garage: Wall | null = null;
  if (best.wide > 2.3 && best.wide < 11) { garage = best.w; const half = best.wide > 4.4 ? 2.7 : 1.55, t = Math.max(half, Math.min(best.w.len - half, best.at)); [out.gx, out.gz] = spot(best.w, t); out.gs = Math.min(best.wide, 5.5); }
  // The longest forward wall with room beside the garage.
  const front = face.map((w) => ({ w, room: w === garage ? w.len - (out.gs! > 4 ? 5.4 : 3.1) : w.len })).sort((a, b) => b.room - b.w.d * 0.25 - (a.room - a.w.d * 0.25))[0];
  if (front.room > 1.3) {
    const w = front.w;
    if (w === garage) { const t = best.at, before = t - (out.gs! > 4 ? 2.7 : 1.55), after = w.len - before - (out.gs! > 4 ? 5.4 : 3.1); out.door = spot(w, before > after ? before - Math.min(1.4, before / 2) : w.len - after + Math.min(1.4, after / 2)); }
    else out.door = spot(w, w.len * (w.len > 7 ? 0.42 : 0.5));
  }
  return out;
}

/** The Anne Frank House has a front of its own in fronts.ts, not a shop's. */
const MUSEUM = /^e6ea860d/;
/** Puts each business's name over a bay on the wall that faces its street or car park. */
function front(p: Part, own: Spot[], walls: Wall[], land: (x: number, z: number) => number): void {
  own = own.filter((s) => !/anne fran[kf]/i.test(s.name)); if (!own.length) return; // the museum, listed again under a slip of the pen
  const wide = (n: string) => Math.min(5.4, shopSignWidth(shopSignLines(n))), boards: number[] = [];
  const face = walls.filter((w) => w.len > 4 && w.beside < 0).sort((a, b) => (b.to > 0.5 ? 1 : 0) * 50 + b.len - ((a.to > 0.5 ? 1 : 0) * 50 + a.len));
  if (!face.length) return;
  const bays: number[] = [];
  for (const s of own.slice(0, 10)) {
    let best = face[0], score = 1e9, at = 0;
    for (const w of face) { const t = Math.max(2, Math.min(w.len - 2, (s.x - w.p[0]) * (w.q[0] - w.p[0]) / w.len + (s.z - w.p[1]) * (w.q[1] - w.p[1]) / w.len)), x = w.p[0] + ((w.q[0] - w.p[0]) * t) / w.len, z = w.p[1] + ((w.q[1] - w.p[1]) * t) / w.len, d = Math.hypot(s.x - x, s.z - z) - (w.to > 0.5 ? 12 : 0); if (d < score) { score = d; best = w; at = t; } }
    if (own.length === 1) at = best.len / 2;
    const x = best.p[0] + ((best.q[0] - best.p[0]) * at) / best.len, z = best.p[1] + ((best.q[1] - best.p[1]) * at) / best.len;
    if (bays.some((_, i) => i % 2 === 0 && Math.hypot(bays[i] - x, bays[i + 1] - z) < Math.max(5, (boards[i / 2] + wide(s.name)) / 2 + 0.3))) continue;
    boards.push(wide(s.name));
    if (!bays.length) { p.name = s.name; p.sx = x; p.sz = z; }
    bays.push(x, z);
    s.dir = (Math.atan2(best.nx, -best.nz) * 180) / Math.PI;
    s.x = x + best.nx * 0.2; s.z = z + best.nz * 0.2; s.kind = bays.length > 2 ? "wall" : "used"; s.up = shopFasciaY(p.g!, p.e, p.n) - land(x, z);
  }
  p.sb = bays; p.shop = 1; p.sf = 1;
}
