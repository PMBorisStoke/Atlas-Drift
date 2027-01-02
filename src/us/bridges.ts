import { EARTH, ground, vector, type Feature } from "./data";

/** Bridges and tunnels are long: they are read from a map square of sixteen kilometres, so that every small square agrees on their course. */
interface Piece { id: string; line: Float64Array; at: Float64Array; from: number; to: number; level: number; link: boolean; chain?: Chain; start: number; flip: boolean; foot: boolean; /** a small street */ minor: boolean }
interface Chain { list: Piece[]; len: number; y?: Promise<{ y: Float64Array; step: number }>; open: [boolean, boolean]; /** for walkers only, and not above a street */ foot?: boolean }
export interface Whole { line: Float64Array; at: Float64Array; pieces: Piece[]; gone: [number, number][] }
type Mark = { values?: string[]; between?: [number, number] }[];
const json = <T,>(v: unknown, d: T): T => { try { return typeof v === "string" ? JSON.parse(v) as T : d; } catch { return d; } };

/** Running lengths in metres of a line given in fractions of the world. */
function lengths(l: Float64Array, k: number): Float64Array { const s = new Float64Array(l.length / 2); for (let i = 1; i < s.length; i++) s[i] = s[i - 1] + Math.hypot(l[i * 2] - l[i * 2 - 2], l[i * 2 + 1] - l[i * 2 - 1]) * k; return s; }
function pointAt(l: Float64Array, at: Float64Array, s: number): [number, number] {
  let i = 1; while (i < at.length - 1 && at[i] < s) i++;
  const t = Math.max(0, Math.min(1, (s - at[i - 1]) / (at[i] - at[i - 1] || 1)));
  return [l[i * 2 - 2] + (l[i * 2] - l[i * 2 - 2]) * t, l[i * 2 - 1] + (l[i * 2 + 1] - l[i * 2 - 1]) * t];
}
/** How far along a line the point nearest to (x, y) lies. */
function along(l: Float64Array, at: Float64Array, x: number, y: number): number {
  let best = 1e9, s = 0;
  for (let i = 1; i < at.length; i++) { const ax = l[i * 2 - 2], ay = l[i * 2 - 1], dx = l[i * 2] - ax, dy = l[i * 2 + 1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1e-30))), d = Math.hypot(x - ax - dx * t, y - ay - dy * t); if (d < best) { best = d; s = at[i - 1] + (at[i] - at[i - 1]) * t; } }
  return s;
}

/** Joins the bridges of consecutive streets end to end. `k` turns world fractions into metres. */
export function book(list: { id: string; line: Float64Array; q: Feature }[], k: number, edge: (x: number, y: number) => boolean): Map<string, Whole> {
  const out = new Map<string, Whole>(), all: Piece[] = [];
  for (const { id, line, q } of list) {
    const marks = json<Mark>(q.tags.road_flags, []), at = lengths(line, k), L = at[at.length - 1], w: Whole = { line, at, pieces: [], gone: [] }, levels = json<{ value: number; between?: [number, number] }[]>(q.tags.level_rules, []);
    for (const m of marks) {
      const [a, b] = m.between ?? [0, 1];
      if (m.values?.includes("is_tunnel")) w.gone.push([a * L, b * L]);
      if (!m.values?.includes("is_bridge")) continue;
      const last = w.pieces[w.pieces.length - 1];
      if (last && Math.abs(last.to - a * L) < 3) { last.to = b * L; continue; }
      const level = Math.max(1, ...levels.filter((v) => (v.between?.[0] ?? 0) < b - 1e-6 && (v.between?.[1] ?? 1) > a + 1e-6).map((v) => v.value));
      w.pieces.push({ id, line, at, from: a * L, to: b * L, level: Math.min(4, level), link: q.tags.subclass === "link", start: 0, flip: false, foot: /^(footway|path|steps|pedestrian)$/.test(String(q.tags.class)), minor: /^(unclassified|residential|living_street|service|track)$/.test(String(q.tags.class)) });
    }
    if (!w.pieces.length && !w.gone.length) continue;
    all.push(...w.pieces);
    const had = out.get(id);
    if (!had || had.at[had.at.length - 1] < L) out.set(id, w);
  }
  const ends = new Map<string, [Piece, 0 | 1][]>(), cell = 14 / k, end = (p: Piece, e: 0 | 1) => pointAt(p.line, p.at, e ? p.to : p.from), heading = (p: Piece, e: 0 | 1) => { const a = end(p, e), b = pointAt(p.line, p.at, e ? Math.max(p.from, p.to - 15) : Math.min(p.to, p.from + 15)), l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [(a[0] - b[0]) / l, (a[1] - b[1]) / l]; };
  for (const p of all) for (const e of [0, 1] as const) { const [x, y] = end(p, e), key = `${Math.floor(x / cell)},${Math.floor(y / cell)}`, g = ends.get(key); if (g) g.push([p, e]); else ends.set(key, [[p, e]]); }
  const next = (p: Piece, e: 0 | 1): [Piece, 0 | 1] | null => {
    const [x, y] = end(p, e), h = heading(p, e); let best: [Piece, 0 | 1] | null = null, score = -0.75;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [o, f] of ends.get(`${Math.floor(x / cell) + i},${Math.floor(y / cell) + j}`) ?? []) {
      if (o === p || o.chain) continue;
      const [a, b] = end(o, f), g = heading(o, f), d = g[0] * h[0] + g[1] * h[1];
      if (Math.hypot(a - x, b - y) < cell && d < score) { score = d; best = [o, f]; }
    }
    return best;
  };
  for (const p of all) if (!p.chain) {
    const c: Chain = { list: [p], len: 0, open: [false, false] }; p.chain = c;
    const flips = new Map<Piece, boolean>([[p, false]]);
    let at: Piece = p, e: 0 | 1 = 1;
    for (let n; (n = next(at, e)); ) { n[0].chain = c; flips.set(n[0], n[1] === 1); c.list.push(n[0]); at = n[0]; e = n[1] ? 0 : 1; }
    const last: [Piece, 0 | 1] = [at, e];
    at = p; e = 0;
    for (let n; (n = next(at, e)); ) { n[0].chain = c; flips.set(n[0], n[1] === 0); c.list.unshift(n[0]); at = n[0]; e = n[1] ? 0 : 1; }
    c.foot = c.list.every((q) => q.foot);
    for (const q of c.list) { q.flip = flips.get(q)!; q.start = c.len; c.len += q.to - q.from; }
    c.open = [edge(...end(at, e)), edge(...end(...last))];
  }
  return out;
}

/** The stretches of a line inside a square of the map, in fractions of the square. */
function inside(p: Float64Array): number[][] {
  const out: number[][] = []; let run: number[] | null = null;
  for (let i = 2; i < p.length; i += 2) {
    const ax = p[i - 2], ay = p[i - 1], dx = p[i] - ax, dy = p[i + 1] - ay; let t0 = 0, t1 = 1;
    for (const [d, q] of [[-dx, ax], [dx, 1 - ax], [-dy, ay], [dy, 1 - ay]]) { if (Math.abs(d) < 1e-12) { if (q < 0) t1 = -1; } else if (d < 0) t0 = Math.max(t0, q / d); else t1 = Math.min(t1, q / d); }
    if (t0 > t1) { run = null; continue; }
    if (!run || t0 > 0) out.push((run = [ax + dx * t0, ay + dy * t0]));
    run.push(ax + dx * t1, ay + dy * t1); if (t1 < 1) run = null;
  }
  return out.filter((r) => r.length >= 4 && r.some((v, i) => i > 1 && Math.abs(v - r[i % 2]) > 1e-9));
}
/** A street's whole line, followed from square to square, in fractions of the world: the map says where its bridges are by shares of that. Null where it can't be followed. */
export async function wholeLine(id: string, z: number, x: number, y: number): Promise<Float64Array | null> {
  const n = 2 ** z, runs: number[][] = [], seen = new Set<string>(), todo: [number, number][] = [[x, y]], E = 1e-6;
  while (todo.length) {
    const [tx, ty] = todo.pop()!, key = `${tx}/${ty}`; if (seen.has(key)) continue; if (seen.size >= 24) return null; seen.add(key);
    const ls = await vector("transportation", z, tx, ty).catch(() => null); if (!ls) return null;
    for (const q of ls.find((l) => l.name === "segment")?.list ?? []) if (q.type === 2 && String(q.tags.id) === id) for (const p of q.parts) for (const r of inside(p)) {
      for (const i of [0, r.length - 2]) { if (r[i] < E) todo.push([tx - 1, ty]); if (r[i] > 1 - E) todo.push([tx + 1, ty]); if (r[i + 1] < E) todo.push([tx, ty - 1]); if (r[i + 1] > 1 - E) todo.push([tx, ty + 1]); }
      runs.push(r.map((v, i) => (v + (i % 2 ? ty : tx)) / n));
    }
  }
  // Squares round their points to a grid of their own, so ends meet within a metre or so.
  const near = 1e-3 / n, meet = (a: number[], b: number[]) => Math.hypot(a[a.length - 2] - b[0], a[a.length - 1] - b[1]) < near, first = runs.findIndex((r) => !runs.some((o) => o !== r && meet(o, r)));
  if (first < 0) return null;
  const line = runs.splice(first, 1)[0];
  while (runs.length) { const i = runs.findIndex((r) => meet(line, r)); if (i < 0) return null; line.push(...runs.splice(i, 1)[0].slice(2)); }
  return Float64Array.from(line);
}

const books = new Map<string, Promise<Map<string, Whole>>>(), ZB = 11;
export function bigBook(z: number, x: number, y: number): Promise<Map<string, Whole>> {
  const d = z - ZB, X = x >> d, Y = y >> d, key = `${X}/${Y}`;
  let b = books.get(key);
  if (!b) {
    books.set(key, b = vector("transportation", ZB, X, Y).then((ls) => {
      const n = 2 ** ZB, k = EARTH * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - (2 * (Y + 0.5)) / n)))), list: { id: string; line: Float64Array; q: Feature }[] = [];
      for (const q of ls.find((l) => l.name === "segment")?.list ?? []) if (q.type === 2 && typeof q.tags.road_flags === "string") for (const p of q.parts) list.push({ id: String(q.tags.id), line: p.map((v, i) => (v + (i % 2 ? Y : X)) / n), q });
      return book(list, k, (a, c) => { const u = a * n - X, v = c * n - Y; return u < 0.002 || v < 0.002 || u > 0.998 || v > 0.998; });
    }));
    b.catch(() => books.delete(key));
    if (books.size > 6) books.delete(books.keys().next().value!);
  }
  return b;
}

export async function land(x: number, y: number, z: number): Promise<number> {
  const n = 2 ** z, u = x * n, v = y * n, h = await ground(z, Math.floor(u), Math.floor(v));
  return h[Math.min(255, Math.floor((v % 1) * 256)) * 256 + Math.min(255, Math.floor((u % 1) * 256))];
}

/** Height of the roadway along a chain: from bank to bank, high enough over what lies below, never steeper than a street can be. */
function profile(c: Chain): Promise<{ y: Float64Array; step: number }> {
  return (c.y ??= (async () => {
    const n = Math.max(2, Math.min(400, Math.ceil(c.len / 8) + 1)), step = c.len / (n - 1), z = c.len > 7000 ? 12 : 14, need = new Float64Array(n), pts: [number, number, number][] = [];
    let k = 0;
    for (let i = 0; i < n; i++) { const s = i * step; while (k < c.list.length - 1 && s > c.list[k].start + c.list[k].to - c.list[k].from) k++; const p = c.list[k], t = s - p.start; pts.push([...pointAt(p.line, p.at, p.flip ? p.to - t : p.from + t), p.level]); }
    const g = await Promise.all(pts.map(([x, y]) => land(x, y, z).catch(() => 0)));
    const y0 = g[0], y1 = g[n - 1], low = [...g].sort((a, b) => a - b)[n >> 1];
    // Long crossings of open water leave room for ships; causeways and viaducts stay low.
    const ship = !c.foot && !c.list.every((p) => p.foot || p.minor) && c.len > 500 && c.len < 3600 && g.filter((v) => v < low + 1.5 && v > low - 1.5).length > n * 0.4 && Math.min(y0, y1) - Math.min(...g) < 60 ? Math.min(38, c.len * 0.021) : 0;
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const s = i * step, base = y0 + ((y1 - y0) * s) / c.len, over = c.len > 40 ? (c.foot && c.len < 200 ? 2.2 : 5.4 * pts[i][2]) : 0.15, mid = Math.sin((Math.PI * s) / c.len);
      need[i] = Math.max(0, g[i] + Math.max(over, 0) - base, ship ? low + ship * Math.min(1, mid * 1.6) - base : 0);
      y[i] = base;
    }
    if (!c.open[0]) need[0] = 0;
    if (!c.open[1]) need[n - 1] = 0;
    const steep = 0.065 * step, d = need.slice();
    for (let i = 1; i < n; i++) d[i] = Math.max(d[i], d[i - 1] - steep);
    for (let i = n - 2; i >= 0; i--) d[i] = Math.max(d[i], d[i + 1] - steep);
    for (let i = 0; i < n; i++) { const a = c.open[0] ? 1e9 : i * step, b = c.open[1] ? 1e9 : (n - 1 - i) * step; d[i] = Math.min(d[i], Math.min(a, b) * 0.09); }
    for (let r = 0; r < 3; r++) for (let i = 1; i < n - 1; i++) d[i] = (d[i - 1] + 2 * d[i] + d[i + 1]) / 4;
    for (let i = 0; i < n; i++) y[i] += d[i];
    return { y, step };
  })());
}

/** Height of the roadway of the nearest bridge within thirty metres of a point, in fractions of the world. */
export async function deckNear(big: Map<string, Whole>, x: number, y: number, k: number): Promise<number | null> {
  let best: { p: Piece; u: number } | null = null, near = 30;
  for (const w of big.values()) for (const p of w.pieces) {
    const u = Math.max(p.from, Math.min(p.to, along(p.line, p.at, x, y))), [a, b] = pointAt(p.line, p.at, u), d = Math.hypot(a - x, b - y) * k;
    if (d < near) { near = d; best = { p, u }; }
  }
  if (!best) return null;
  const { p, u } = best, { y: h, step } = await profile(p.chain!), t = Math.max(0, Math.min(h.length - 1.0001, (p.start + (p.flip ? p.to - u : u - p.from)) / step)), i = Math.floor(t);
  return h[i] + (h[i + 1] - h[i]) * (t - i);
}

/** Cuts one drawn line where bridges and tunnels begin. Lengths are fractions of the line; heights are given evenly along each bridge. */
export async function cuts(w: Whole, part: Float64Array): Promise<{ a: number; b: number; deck: Float64Array | null }[]> {
  const n = part.length, u0 = along(w.line, w.at, part[0], part[1]), u1 = along(w.line, w.at, part[n - 2], part[n - 1]), span = u1 - u0;
  if (Math.abs(span) < 0.5) return [];
  const out: { a: number; b: number; deck: Float64Array | null }[] = [], frac = (u: number) => Math.max(0, Math.min(1, (u - u0) / span));
  for (const [s, t] of w.gone) { const a = frac(s), b = frac(t); if (Math.abs(a - b) > 1e-4) out.push({ a: Math.min(a, b), b: Math.max(a, b), deck: null }); }
  for (const p of w.pieces) {
    const fa = frac(p.from), fb = frac(p.to), a = Math.min(fa, fb), b = Math.max(fa, fb);
    if (b - a < 1e-4) continue;
    const { y, step } = await profile(p.chain!), m = Math.max(2, Math.ceil(((b - a) * Math.abs(span)) / 5) + 1), deck = new Float64Array(m);
    for (let i = 0; i < m; i++) { const u = u0 + (a + ((b - a) * i) / (m - 1)) * span, s = p.start + (p.flip ? p.to - u : u - p.from), k = Math.max(0, Math.min(y.length - 1.0001, s / step)), j = Math.floor(k); deck[i] = y[j] + (y[j + 1] - y[j]) * (k - j); }
    out.push({ a, b, deck });
  }
  return out.sort((p, q) => p.a - q.a);
}
