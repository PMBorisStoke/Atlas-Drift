import type { House, Road, Wall } from "./place";
import { countryAt } from "./lands";
import { regionOf } from "./region";

/** Walls and fences between gardens. Hardly any are mapped, so where they run is worked out from the houses and streets,
 *  and what they are made of from what is usual in the region. */
interface Habit { /** share of homes with one */ share: number; kind: "wall" | "wood" | "hedge"; h: number; rgb: string[]; /** around the front garden too: height and make */ front?: [number, "wall" | "wood" | "hedge"]; /** second most common make, and its share */ or?: ["wall" | "wood" | "hedge", number] }
const BLOCK = ["b9aa95", "c4b5a0", "a99a88", "b5a79a", "c9bca8"], PLANK = ["8f7458", "7d6a55", "9a8067", "86796a", "a08566"], GREEN = ["3f5a2c", "465f30", "3a5429"], PLASTER = ["d9d0bf", "cfc4ae", "e2dccd", "c4b79e", "b9b2a5"], BRICK = ["8f5a45", "9a6650", "85523f"];
const US: Record<string, Habit> = {
  socal: { share: 0.96, kind: "wall", h: 1.75, rgb: BLOCK, or: ["wood", 0.15] }, desert: { share: 0.97, kind: "wall", h: 1.8, rgb: BLOCK }, southwest: { share: 0.88, kind: "wall", h: 1.7, rgb: ["b9966f", "a98a66", "c2a27c", "b5a794"], or: ["wood", 0.2] },
  norcal: { share: 0.92, kind: "wood", h: 1.8, rgb: PLANK }, pnw: { share: 0.8, kind: "wood", h: 1.75, rgb: PLANK }, texas: { share: 0.92, kind: "wood", h: 1.8, rgb: PLANK }, mountain: { share: 0.8, kind: "wood", h: 1.75, rgb: PLANK },
  florida: { share: 0.5, kind: "wood", h: 1.75, rgb: [...PLANK, "e4e2da", "e4e2da"] }, southeast: { share: 0.4, kind: "wood", h: 1.75, rgb: PLANK }, plains: { share: 0.6, kind: "wood", h: 1.75, rgb: PLANK }, midwest: { share: 0.35, kind: "wood", h: 1.7, rgb: [...PLANK, "e4e2da"] },
  chicago: { share: 0.7, kind: "wood", h: 1.75, rgb: PLANK }, northeast: { share: 0.28, kind: "wood", h: 1.6, rgb: [...PLANK, "e4e2da"], or: ["hedge", 0.2] },
};
const both = (share: number, h: number, front: number, rgb = PLASTER, or?: Habit["or"]): Habit => ({ share, kind: "wall", h, rgb, front: [front, "wall"], or });
const ABROAD: [string, Habit][] = [
  ["GB IE", { share: 0.93, kind: "wood", h: 1.75, rgb: PLANK, front: [0.85, "wall"], or: ["hedge", 0.15] }], ["JP", both(0.8, 1.3, 1.2, ["b5b3ad", "a9a7a2", "c4c1b8"], ["hedge", 0.2])],
  ["DE AT CH LU LI CZ SK HU PL SI", { share: 0.8, kind: "hedge", h: 1.6, rgb: GREEN, front: [1.1, "hedge"], or: ["wood", 0.3] }], ["NL BE DK", { share: 0.85, kind: "wood", h: 1.75, rgb: PLANK, front: [0.8, "hedge"], or: ["hedge", 0.4] }],
  ["FR", { share: 0.85, kind: "hedge", h: 1.7, rgb: GREEN, front: [1.5, "wall"], or: ["wall", 0.35] }], ["SE NO FI IS EE LV LT CA", { share: 0.35, kind: "wood", h: 1.2, rgb: PLANK, or: ["hedge", 0.4] }], ["RU UA BY RO BG MD RS KZ", { share: 0.9, kind: "wood", h: 1.8, rgb: [...PLANK, "5f7a6a", "7a4a3a"], front: [1.8, "wood"] }],
  ["AU NZ", { share: 0.94, kind: "wood", h: 1.8, rgb: [...PLANK, "8a8f88", "b5aa92"], or: ["wall", 0.12] }], ["ZA NA BW ZW KE NG", both(0.95, 1.9, 1.9)], ["IL PS JO LB SY", both(0.9, 1.5, 1.4, ["d3c5a6", "cfbf9d", "d9cbab"])],
  ["EG SA AE QA KW BH OM YE IQ IR AF PK LY TN DZ MA SD", both(0.95, 2.1, 2.1, PLASTER)], ["IT ES PT GR HR MT CY TR AL", both(0.85, 1.6, 1.4, PLASTER, ["hedge", 0.3])], ["MX GT HN SV NI CR PA CO VE EC PE BO CL AR UY PY BR DO CU", both(0.94, 2, 1.9, [...PLASTER, ...BRICK])],
  ["IN BD LK NP TH VN ID PH MY MM KH LA", both(0.88, 1.7, 1.6)], ["CN KR TW", both(0.8, 1.9, 1.9, [...PLASTER, ...BRICK])],
];
function habit(lat: number, lon: number): Habit {
  const c = countryAt(lat, lon) || "US";
  if (c === "US" && lat < 23) return { share: 0.7, kind: "wall", h: 1.3, rgb: ["8d8a86", "a39d94", "6f6a66"], front: [1, "wall"], or: ["hedge", 0.4] };
  return c === "US" ? US[regionOf(lat, lon).id] ?? US.midwest : ABROAD.find(([l]) => l.split(" ").includes(c))?.[1] ?? both(0.8, 1.7, 1.6);
}

type P2 = [number, number];
const HOME = /^(house|detached|residential|bungalow|semidetached_house|terrace|dwelling_house|)$/;
const hash = (s: string, k: number) => { let h = k * 374761393; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const span = (r: Float64Array, x: number, z: number): P2 => { let a = 1e9, b = -1e9; for (let i = 0; i < r.length; i += 2) { const v = r[i] * x + r[i + 1] * z; a = Math.min(a, v); b = Math.max(b, v); } return [a, b]; };
const holds = (r: Float64Array, x: number, z: number) => { let q = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) q = !q; return q; };

interface Edge { a: P2; b: P2; own: string; front: boolean; /** how far it may move to where the photo shows a boundary */ slide?: number }
/** Half way between two houses is only a guess. From the air a wall, or the change from one garden to the next, shows as a
 *  straight line: each boundary moves to the clearest one within reach, and those that run on from one another move together. */
function settle(list: Edge[], tone: (x: number, z: number) => number, house: (x: number, z: number) => boolean, swim: (x: number, z: number) => boolean): void {
  const S = 0.5, H = 18, dir = list.map(({ a, b }) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; });
  const mid = (v: number[]) => { v.sort((p, q) => p - q); return v[v.length >> 1]; };
  const meet = (v: P2, k: number) => { const { a } = list[k], [x, z, l] = dir[k], t = (v[0] - a[0]) * x + (v[1] - a[1]) * z; return t > -0.7 && t < l + 0.7 && Math.abs(-(v[0] - a[0]) * z + (v[1] - a[1]) * x) < 0.7; };
  const C = 40, grid = new Map<number, number[]>(), key = (x: number, z: number) => Math.floor(x / C) * 4096 + Math.floor(z / C), near = (p: P2) => { const o = new Set<number>(); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const k of grid.get(key(p[0] + i * C, p[1] + j * C)) ?? []) o.add(k); return o; };
  list.forEach(({ a, b }, k) => { for (const p of [a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as P2]) { const q = key(p[0], p[1]), g = grid.get(q); if (!g) grid.set(q, [k]); else if (!g.includes(k)) g.push(k); } });
  const joins = list.map(({ a, b }, i) => [a, b].map((v) => [...near(v)].filter((k) => k !== i && Math.abs(dir[i][0] * dir[k][1] - dir[i][1] * dir[k][0]) > 0.35 && meet(v, k))));
  // How strong a line the photo shows at each distance to the side.
  const curve = list.map(({ a, slide }, k) => {
    const [x, z, l] = dir[k], c = new Float32Array(2 * H + 1).fill(-1); if (!slide || slide < 0.5 || l < 6) return null;
    for (let d = -H; d <= H; d++) if (Math.abs(d) * S <= slide) {
      const step: number[] = [], ridge: number[] = []; let hit = 0, pool = 0;
      for (let t = 1.2; t < l - 1; t += 1) { const at = (o: number) => tone(a[0] + x * t - z * (d * S + o), a[1] + z * t + x * (d * S + o)), p = at(-1.4), q = at(1.4), m = at(0); step.push(p - q); ridge.push(m - (p + q) / 2); if (house(a[0] + x * t - z * d * S, a[1] + z * t + x * d * S)) hit++; if (swim(a[0] + x * t - z * d * S, a[1] + z * t + x * d * S)) pool++; }
      if (hit > 1 || pool) { if (pool) c[d + H] = -9; continue; }
      const even = (v: number[]) => { const m = mid(v.slice()), same = v.filter((q) => Math.sign(q) === Math.sign(m) && Math.abs(q) > 2).length / v.length; return Math.abs(m) * Math.max(0, same - 0.45) * 1.8; };
      c[d + H] = Math.max(even(step), 1.25 * even(ridge)) - Math.abs(d) * S * 0.22;
    }
    return c;
  });
  const move = new Float32Array(list.length), done = new Set<number>();
  list.forEach((_, k) => {
    if (!curve[k] || done.has(k)) return;
    const run = [k]; done.add(k);
    for (let i = 0; i < run.length && run.length < 14; i++) for (const v of [list[run[i]].a, list[run[i]].b]) for (const o of near(v)) if (!done.has(o) && curve[o]) {
      const [x, z] = dir[run[i]], [p, q] = dir[o], side = (w: P2) => Math.abs(-(w[0] - v[0]) * z + (w[1] - v[1]) * x); if (Math.abs(x * q - z * p) > 0.06 || side(list[o].a) > 1.6 || side(list[o].b) > 1.6 || Math.min(Math.hypot(list[o].a[0] - v[0], list[o].a[1] - v[1]), Math.hypot(list[o].b[0] - v[0], list[o].b[1] - v[1])) > 7) continue;
      done.add(o); run.push(o);
    }
    const [x, z] = dir[k], sum = new Float32Array(2 * H + 1); let all = 0;
    for (const o of run) { const f = dir[o][0] * x + dir[o][1] * z > 0 ? 1 : -1, c = curve[o]!; all += dir[o][2]; for (let d = -H; d <= H; d++) sum[d + H] += c[f * d + H] * dir[o][2]; }
    let best = H; for (let d = 0; d <= 2 * H; d++) if (sum[d] > sum[best]) best = d;
    if (sum[H] / all > -3 && sum[best] / all < 3.2 || sum[best] / all < -1.5 || sum[best] - sum[H] < 1.4 * all) return;
    for (const o of run) move[o] = (best - H) * S * (dir[o][0] * x + dir[o][1] * z > 0 ? 1 : -1);
  });
  const was = list.map(({ a, b }) => [a, b] as const);
  list.forEach((e, k) => { const [x, z] = dir[k], m = move[k], to = (p: P2): P2 => [p[0] - z * m, p[1] + x * m]; e.a = to(e.a); e.b = to(e.b); });
  // Corners stay closed: an end that met another boundary runs up to where that one now is.
  list.forEach((e, i) => ([0, 1] as const).forEach((n) => {
    const k = joins[i][n].find((o) => move[o] !== 0) ?? -1; if (k < 0) return;
    const [x, z] = dir[i], [p, q] = dir[k], o = was[k][0], ox = o[0] - q * move[k], oz = o[1] + p * move[k], v = n ? e.b : e.a, den = x * q - z * p, t = ((ox - v[0]) * q - (oz - v[1]) * p) / den, w: P2 = [v[0] + x * t, v[1] + z * t];
    if (Math.abs(t) > 12) return; const u = n ? e.a : e.b; if (((w[0] - u[0]) * x + (w[1] - u[1]) * z) * (n ? 1 : -1) < 0.8) return;
    if (n) e.b = w; else e.a = w;
  }));
}

/** `barred` tells where no garden can be, such as water or asphalt. */
export function yards(houses: House[], roads: Road[], mapped: Wall[], size: number, lat: number, lon: number, barred: (x: number, z: number) => boolean, tone: ((x: number, z: number) => number) | null = null, swim: (x: number, z: number) => boolean = () => false): Wall[] {
  const rule = habit(lat, lon), C = 24, key = (x: number, z: number) => Math.floor(x / C) * 4096 + Math.floor(z / C);
  const put = <T,>(m: Map<number, T[]>, k: number, v: T) => { const g = m.get(k); if (!g) m.set(k, [v]); else if (g[g.length - 1] !== v) g.push(v); };
  const near = new Map<number, number[]>(), ways = new Map<number, [Road, number][]>(), fixed = new Map<number, [number, number, number, number][]>();
  houses.forEach((b, i) => { if (!b.part && b.kind !== "roof") put(near, key(b.cx, b.cz), i); });
  const run = (l: ArrayLike<number>, f: (x: number, z: number, i: number) => void) => { for (let i = 2; i < l.length; i += 2) { const n = Math.ceil(Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]) / 12) || 1; for (let k = 0; k <= n; k++) f(l[i - 2] + ((l[i] - l[i - 2]) * k) / n, l[i - 1] + ((l[i + 1] - l[i - 1]) * k) / n, i); } };
  for (const r of roads) if (!r.bridge && (r.rank > 0 || r.sub === "alley")) { let last = -1, li = 0; run(r.line, (x, z, i) => { const k = key(x, z); if (k !== last || li !== i) put(ways, k, [r, i]); last = k; li = i; }); }
  for (const w of mapped) { let last = -1, li = 0; run(w.line, (x, z, i) => { const k = key(x, z); if (k !== last || li !== i) put(fixed, k, [w.line[i - 2], w.line[i - 1], w.line[i], w.line[i + 1]]); last = k; li = i; }); }
  const around = <T,>(m: Map<number, T[]>, x: number, z: number, n: number): T[] => { const out: T[] = [], i = Math.floor(x / C), j = Math.floor(z / C); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const g = m.get((i + a) * 4096 + j + b); if (g) out.push(...g); } return out; };
  const foot = (x: number, z: number, ax: number, az: number, bx: number, bz: number): [number, number, number] => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), px = ax + dx * t, pz = az + dz * t; return [Math.hypot(x - px, z - pz), px, pz]; };
  /** From the middle of a street to where a garden may begin. */
  const verge = (r: Road) => r.half + (r.sub === "alley" ? 0.5 : r.urban ? Math.max(0, r.walk[0], r.walk[1]) + 1.95 : 1.5);

  interface Lot { u: P2; f: P2; on: boolean; ring: Float64Array }
  const lots = houses.map((b): Lot | null => {
    if (b.part || b.solid || !HOME.test(b.kind) || b.area < 45 || b.area > 480 || b.h > 11 || (b.floors ?? 0) > 3) return null;
    let best = 0, a = 0; const r = b.ring; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length, d = Math.hypot(r[j] - r[i], r[j + 1] - r[i + 1]); if (d > best) { best = d; a = Math.atan2(r[j + 1] - r[i + 1], r[j] - r[i]); } }
    let d = 60, fx = 0, fz = 0;
    for (const [w, i] of around(ways, b.cx, b.cz, 2)) { if (w.sub === "alley" || !w.name) continue; const [e, x, z] = foot(b.cx, b.cz, w.line[i - 2], w.line[i - 1], w.line[i], w.line[i + 1]); if (e - w.half < d) { d = e - w.half; fx = x - b.cx; fz = z - b.cz; } }
    if (d >= 60) return null;
    const u: P2 = [Math.cos(a), Math.sin(a)], p = fx * u[0] + fz * u[1], q = -fx * u[1] + fz * u[0];
    return { u, f: Math.abs(p) > Math.abs(q) ? [u[0] * Math.sign(p), u[1] * Math.sign(p)] : [-u[1] * Math.sign(q), u[0] * Math.sign(q)], on: hash(b.id, 71) < rule.share, ring: r };
  });

  const lines = new Map<string, { n: P2; t: number; runs: [number, number][]; own: string; front: boolean; slide: number }>(), loose: Edge[] = [], room = new Map<string, number>();
  lots.forEach((lot, i) => {
    if (!lot || !lot.on) return;
    const b = houses[i], [fx, fz] = lot.f, sx = -fz, sz = fx, along = span(b.ring, fx, fz), across = span(b.ring, sx, sz), others = around(near, b.cx, b.cz, 2).filter((j) => j !== i && Math.hypot(houses[j].cx - b.cx, houses[j].cz - b.cz) < 46);
    if (others.filter((j) => lots[j]).length < 3 || b.cx < 6 || b.cz < 6 || b.cx > size - 6 || b.cz > size - 6) return;
    const front = rule.front ? along[1] + 9 : along[1] - Math.min(3.5, (along[1] - along[0]) * 0.3), back = along[0] - 12, left = across[0] - 6, right = across[1] + 6;
    type Side = { n: P2; t: number; kind: string };
    const corner = (f: number, s: number): P2 => [fx * f + sx * s, fz * f + sz * s];
    let poly: { p: P2; side: Side }[] = [ // each corner, with the side that starts there
      { p: corner(front, left), side: { n: [fx, fz], t: front, kind: "front" } }, { p: corner(front, right), side: { n: [sx, sz], t: right, kind: "end" } },
      { p: corner(back, right), side: { n: [-fx, -fz], t: -back, kind: "end" } }, { p: corner(back, left), side: { n: [-sx, -sz], t: -left, kind: "end" } }];
    const clip = (n: P2, t: number, kind: string) => {
      const out: typeof poly = [], m = poly.length;
      for (let k = 0; k < m; k++) {
        const a = poly[k], c = poly[(k + 1) % m], da = a.p[0] * n[0] + a.p[1] * n[1] - t, dc = c.p[0] * n[0] + c.p[1] * n[1] - t;
        const cut = (): P2 => { const q = da / (da - dc); return [a.p[0] + (c.p[0] - a.p[0]) * q, a.p[1] + (c.p[1] - a.p[1]) * q]; };
        if (da <= 0) { out.push(a); if (dc > 0) out.push({ p: cut(), side: { n, t, kind } }); } else if (dc <= 0) out.push({ p: cut(), side: a.side });
      }
      poly = out;
    };
    for (const j of others) {
      const o = houses[j]; if (o.area < 40 || o.area < 60 && !lots[j]) continue; // a shed stands in the garden
      // Halfway between two houses, squared up with one of them so that both agree.
      const by = lots[j] && houses[j].id < b.id ? lots[j]!.u : lot.u, dirs: P2[] = [by, [-by[0], -by[1]], [-by[1], by[0]], [by[1], -by[0]]];
      let n: P2 | null = null, t = 0, gap = -0.6;
      for (const d of dirs) { const mine = span(b.ring, d[0], d[1])[1], its = span(o.ring, d[0], d[1])[0]; if (its - mine > gap) { gap = its - mine; n = d; t = (its + mine) / 2; } }
      if (n && gap < 32) { const k = `${Math.min(i, j)}|${Math.max(i, j)}`; clip(n, t, k); room.set(k, Math.min(9, gap / 2 - 0.9)); }
    }
    const seen = new Set<Road>();
    for (const [w] of around(ways, b.cx, b.cz, 2)) {
      if (seen.has(w)) continue; seen.add(w);
      let d = 1e9, px = 0, pz = 0; for (let k = 2; k < w.line.length; k += 2) { const e = foot(b.cx, b.cz, w.line[k - 2], w.line[k - 1], w.line[k], w.line[k + 1]); if (e[0] < d) [d, px, pz] = e; }
      if (d < 3 || d > 45) continue;
      const n: P2 = [(px - b.cx) / d, (pz - b.cz) / d]; clip(n, px * n[0] + pz * n[1] - verge(w), n[0] * fx + n[1] * fz > 0.7 ? "street front" : "street");
    }
    const m = poly.length; if (m < 3) return;
    for (let k = 0; k < m; k++) {
      const { p, side } = poly[k], q = poly[(k + 1) % m].p, len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 0.8) continue;
      if (side.kind === "front" && !rule.front) {
        // Short returns from the side of the lot to the house; the front garden stays open.
        const at = (v: P2) => v[0] * sx + v[1] * sz; let lo = 1e9, hi = -1e9;
        for (let e = 0; e < b.ring.length; e += 2) { const g = (e + 2) % b.ring.length, da = b.ring[e] * fx + b.ring[e + 1] * fz - side.t, dc = b.ring[g] * fx + b.ring[g + 1] * fz - side.t; if (da > 0 !== dc > 0) { const w = da / (da - dc), v = at([b.ring[e] + (b.ring[g] - b.ring[e]) * w, b.ring[e + 1] + (b.ring[g + 1] - b.ring[e + 1]) * w]); lo = Math.min(lo, v); hi = Math.max(hi, v); } }
        const ends = [at(p), at(q)].sort((x, y) => x - y);
        if (hi > lo) for (const [x, y] of [[ends[0], lo], [hi, ends[1]]]) if (y - x > 0.5) loose.push({ a: corner(side.t, x), b: corner(side.t, y), own: b.id, front: false });
      } else if (side.kind.includes("|")) {
        let l = lines.get(side.kind); if (!l) lines.set(side.kind, l = { n: side.n, t: side.t, runs: [], own: b.id, front: false, slide: room.get(side.kind) ?? 0 });
        const s = [-l.n[1] * p[0] + l.n[0] * p[1], -l.n[1] * q[0] + l.n[0] * q[1]].sort((x, y) => x - y);
        l.runs.push([s[0], s[1]]);
      } else {
        const ahead = side.kind === "street front" || side.kind === "front";
        if (!ahead) loose.push({ a: p, b: q, own: b.id, front: false, slide: side.kind === "end" ? 5 : 4 });
        else { // a gate for the car or the visitor
          const g = Math.min(len * 0.5, hash(b.id, 72) < 0.6 ? 3 : 1.2) / len, c = 0.2 + hash(b.id, 73) * 0.6, on = (w: number): P2 => [p[0] + (q[0] - p[0]) * w, p[1] + (q[1] - p[1]) * w];
          for (const [x, y] of [[0, c - g / 2], [c + g / 2, 1]]) if ((y - x) * len > 0.5) loose.push({ a: on(x), b: on(y), own: b.id, front: true });
        }
      }
    }
  });
  for (const { n, t, runs, own, slide } of lines.values()) {
    runs.sort((a, b) => a[0] - b[0]);
    let [a, b] = runs[0]; const put2 = () => loose.push({ a: [n[0] * t - n[1] * a, n[1] * t + n[0] * a], b: [n[0] * t - n[1] * b, n[1] * t + n[0] * b], own, front: false, slide });
    for (const [x, y] of runs.slice(1)) if (x > b + 0.3) { put2(); a = x; b = y; } else b = Math.max(b, y);
    put2();
  }

  if (tone) settle(loose, tone, (x, z) => around(near, x, z, 1).some((j) => holds(houses[j].ring, x, z)), swim);
  const out: Wall[] = [];
  for (const { a, b, own, front } of loose) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(len / 1.5));
    const clear = (x: number, z: number) => x > 0 && z > 0 && x < size && z < size && !barred(x, z)
      && !around(ways, x, z, 1).some(([w, i]) => foot(x, z, w.line[i - 2], w.line[i - 1], w.line[i], w.line[i + 1])[0] < verge(w) - 0.4)
      && !around(near, x, z, 1).some((j) => holds(houses[j].ring, x, z)) && !around(fixed, x, z, 1).some((w) => foot(x, z, ...w)[0] < 1.6);
    const other = rule.or && hash(own, 74) < rule.or[1], kind = front && rule.front ? rule.front[1] : other ? rule.or![0] : rule.kind, h = front && rule.front ? rule.front[0] : rule.h;
    // Neighbours in one development mostly share a colour.
    const tone = Math.floor(hash(`${Math.floor(a[0] / 160)},${Math.floor(a[1] / 160)}`, 75) * 97) + (hash(own, 76) < 0.2 ? 1 : 0), list = kind === "hedge" ? GREEN : kind === "wood" ? rule.kind === "wood" ? rule.rgb : PLANK : rule.kind === "wall" ? rule.rgb : kind === "wall" ? BRICK : PLASTER;
    const add = (s: number, e: number) => { if ((e - s) * len / k > 0.7) out.push({ line: Float64Array.of(a[0] + ((b[0] - a[0]) * s) / k, a[1] + ((b[1] - a[1]) * s) / k, a[0] + ((b[0] - a[0]) * e) / k, a[1] + ((b[1] - a[1]) * e) / k), kind: kind === "wood" ? "wood" : kind === "hedge" ? "hedge" : "wall", h, thick: kind === "hedge" ? 0.7 : kind === "wood" ? 0.07 : 0.17, rgb: list[tone % list.length], yard: true, smooth: PLASTER.includes(list[tone % list.length]) }); };
    let from = -1;
    for (let i = 0; i < k; i++) { const w = (i + 0.5) / k, ok = clear(a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w); if (ok && from < 0) from = i; if (!ok && from >= 0) { add(from, i); from = -1; } }
    if (from >= 0) add(from, k);
  }
  return out;
}
