import { shopFasciaY, shopSignLines, shopSignWidth } from "../world/shopsign";
import { ASPHALT, CIVIC, CONCRETE, toSegment, within, type House, type Road, type Spot } from "./place";
import type { Part } from "../world/buildings";
import { regionOf } from "./region";
import { paintOf } from "./sculpt";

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

/** Height of a neighbour that is not there. Zero would do on dry land, but Jericho, Death Valley and half of Holland lie below the sea. */
const NONE = -9999;
export function homes(list: House[], roads: Road[], land: (x: number, z: number) => number, cover: (x: number, z: number) => number, seen: boolean, lat: number, lon: number, shops: Spot[]): Part[] {
  const style = regionOf(lat, lon), W = style.ways, out: Part[] = [], west = !W && lon < -102, sw = style.roofShape === "flat";
  // Level roofs on houses are the rule around Santa Fe and Taos, common in Tucson and the rest of New Mexico, and rare in Phoenix and Las Vegas.
  const level = lat > 35.3 && lat < 36.9 && lon > -106.6 && lon < -105 ? 0.88 : lon > -109.05 ? 0.38 : lat < 32.6 ? 0.42 : 0.07;
  const rings = list.map((b) => tidy(b.ring)), grid = new Map<number, number[]>(), key = (x: number, z: number) => Math.floor(x / 12) * 4096 + Math.floor(z / 12);
  rings.forEach((r, k) => {
    const xs = r.map((p) => p[0]), zs = r.map((p) => p[1]);
    for (let i = Math.floor((Math.min(...xs) - 1) / 12); i <= (Math.max(...xs) + 1) / 12; i++) for (let j = Math.floor((Math.min(...zs) - 1) / 12); j <= (Math.max(...zs) + 1) / 12; j++) { const q = i * 4096 + j, g = grid.get(q); if (g) g.push(k); else grid.set(q, [k]); }
  });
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
    const ring = rings[me], n = ring.length;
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
    const busy = own.length > 0 && !HOMEY.has(kind) || /retail|commercial|supermarket|store|restaurant|mall/.test(kind);
    let h = b.h || (b.floors ? b.floors * 3.1 + 0.8 : 0);
    const home = !shed && !busy && !b.part && (HOMEY.has(kind) || (!kind || kind === "residential" || kind === "outbuilding") && b.area < 460) && h < 11.5 && b.area < 700;
    if (!h) h = W ? (shed ? 2.8 : W.rise[0]) : shed ? 3 : home ? (west || b.area < 90 ? 4.6 : 7) : busy ? 5.6 : big ? 7 : 6;
    if (!W && row && HOMEY.has(kind) || !W && row && !kind && b.area < 260) h = Math.max(h, b.floors ? 0 : lon > -80 && lat > 38.5 ? 9.2 : 6.3);
    const glass = String(b.tags.facade_material ?? "").includes("glass"), wc = chalk(hex(b.tags.facade_color)), mat = String(b.tags.facade_material ?? "");
    const base: Omit<Part, "p" | "f" | "t" | "a" | "e" | "r" | "y"> = {
      id: b.id, g: 0, name: b.name || undefined, rc: hex(b.tags.roof_color) || b.roof || undefined, wc: wc || undefined, mat: mat || undefined, c: W && /mosque|religious|shrine|temple|synagogue|monastery|ruins|castle|fort|monument|tomb|cathedral|basilica|chapel/.test(kind) && !/wall|kotel|הכותל|muralla|mura /i.test(b.name) ? "shrine" : W && /wall|kotel|הכותל/i.test(b.name) ? "wall" : home ? "house" : busy ? "retail" : kind === "" ? (h > 11 || b.area > 700 ? "commercial" : "") : kind === "outbuilding" ? "shed" : kind, n: b.floors || undefined, rm: String(b.tags.roof_material ?? "") || undefined,
    };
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
    const g = base.g!;
    if (W && base.c !== "shrine" && base.c !== "wall" && h > 9 && h < 60 && !glass && /palace|theat|opera|entertainment|museum|government|townhall|town_hall|courthouse|parliament|public|civic|train_station|library/.test(kind)) base.c = "civic";
    if (b.tags.arcade) base.win = "arcade", base.wc ??= "cdbd9c", base.mat ??= "stone";
    if (b.min > 2) base.mh = b.min, base.g = low + b.min;
    const plain = (ringP: P2[], top: number, t: Part["t"], ridge: number, extra: Partial<Part> = {}): Part => {
      const f: number[] = [];
      ringP.forEach((p, i) => {
        const w = walls.length === ringP.length ? walls[i] : null, q = ringP[(i + 1) % ringP.length], mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, other = w?.beside ?? -1;
        const facing = w ? w.to > 0.62 && w.d < 60 && w.beside < 0 : false, nh = other >= 0 ? land(list[other].cx, list[other].cz) + (list[other].h || 6) - 0.3 : NONE;
        f.push(facing ? 1 : 0, nh, land(mx, mz));
      });
      if (b.yards && ringP === ring) for (const y of b.yards) { const q = tidy(y); if (q.length < 3) continue; (extra.h ??= []).push(q.flatMap(([x, z]) => [Math.round(x * 100), Math.round(z * 100)])); for (const [x, z] of q) f.push(0, NONE, land(x, z)); }
      return { ...base, p: ringP.flatMap(([x, z]) => [Math.round(x * 100), Math.round(z * 100)]), y: low, a: 0, e: top, r: ridge, t, f, ...extra };
    };

    const city = h > 11.5 || big || b.part || busy || row || !!base.mh;
    const church = /church|chapel|cathedral|temple/.test(kind), barn = /barn|farm|stable/.test(kind);
    const roofTag = String(b.tags.roof_shape ?? "");
    // Abroad most sloping roofs go unmapped; how common they are goes by the country, except on very wide or very tall buildings.
    const sloping = !!W && !roofTag && !b.yards && !b.part && b.min < 1 && h < 24 && b.area < 1100 && !/industrial|warehouse|office|supermarket|hangar|roof|mosque|ruins|stadium|parking/.test(kind) && (church && !sw || h1(33) < W.slope[city ? 1 : 0]);
    const pitched = !b.yards && (W ? sloping || /gabl|hip|gambrel|mansard|saltbox|pyramid/.test(roofTag) : /gabl|hip|gambrel|mansard|saltbox|pyramid/.test(roofTag) || (!roofTag && !(sw && !church && !(home && !row && h1(34) > level)) && (church || barn || (home && !row) || (shed && b.area > 10) || (!city && b.area < 420 && !/school|industrial|office/.test(kind)))));
    if (W && !base.rc) base.rc = pitched ? W.roofs[Math.floor(h1(34) * W.roofs.length)] : W.tops[Math.floor(h1(34) * W.tops.length)];
    if (!pitched) {
      const tall = W ? h > 27 : h > 13.5 || (b.floors >= 5);
      if (tall && !b.floors) base.n = Math.max(3, Math.round(h / 3.6));
      if (tall && !church && !W) base.win = glass || (!mat && h > 60 && h1(4) < 0.4) || /office/.test(kind) && h1(4) < 0.5 ? "curtain" : h1(5) < 0.24 && !(lon > -78 && lat > 38) ? "ribbon" : "punched";
      if (W && !glass) { if (base.win === "arcade") { /* keeps its arches */ } else if (tall && !church && !/shrine|wall|civic/.test(base.c ?? "")) base.win = /office/.test(kind) && h > 24 ? "ribbon" : "punched"; }
      else {
      const pale = wc ? "" : paintOf("", mat) || (CIVIC.test(kind) || !kind && b.area > 900 && list.some((o) => o.area > 400 && CIVIC.test(o.kind) && Math.hypot(o.cx - b.cx, o.cz - b.cz) < 120) ? "d8d1c1" : "");
      if (pale && !/brick|glass|wood/.test(mat)) { base.wc = pale; base.mat = "stone"; }
      else if (tall && !church && !wc) {
        const old = base.win === "punched", c = old ? (lon > -90 && lat > 38 ? ["b8a98f", "8c6a57", "c4b498", "9a8570", "7f5a4a", "ada598", "a57a63", "cbbfa9"] : ["c9bda8", "b5a893", "d3cabb", "a89c8c", "9d7a66"]) : base.win === "curtain" ? ["6f8792", "7f939a", "5e737c", "8a979a", "59666c"] : ["b9b3a6", "a7a59f", "c4bfb3", "8f8a82"];
        base.wc = c[Math.floor(h1(6) * c.length)];
        base.mat = !old ? "concrete" : /^(8c|7f|a5|9d)/.test(base.wc) ? "brick" : "concrete";
      } else if (!mat && !wc && (!home || row) && h > 6 && !sw) base.mat = lon > -100 && h1(7) < 0.7 ? "brick" : "stucco";
      }
      const p = plain(ring, low + b.min * 0 + Math.max(2.5, h), "flat", low + Math.max(2.5, h));
      if (busy && own.length) front(p, own, walls, land);
      if (home && row) p.c = "terrace";
      out.push(p);
      return;
    }
    const ang = axis(ring), rects = boxes(ring, ang), hip = /hip|pyr/.test(roofTag) || (!roofTag && home && (style.roofShape === "hip" && h1(8) < 0.75 || sw && !W && h1(8) < 0.5));
    const pitch = W ? (church ? Math.max(0.6, W.pitch) : W.pitch) : church ? 1.1 : barn ? 0.62 : home || shed ? (style.roofShape === "hip" || west || sw ? 0.4 : 0.62) : 0.4;
    // One storey or two: the surveyed height is that of the roof's middle.
    const eave = (span: number) => { if (shed) return Math.min(3, Math.max(2.2, h - span * pitch * 0.25)); const raw = h - Math.min(4.6, (span / 2) * pitch) * 0.55; if (W) return Math.max(2.6, raw); return home ? (b.floors ? b.floors * 2.75 : (b.rank >= 0 ? b.rank : h1(12)) < LOW[style.id] ? 2.75 : raw > 8.2 ? 8.2 : 5.5) : Math.max(2.8, raw); };
    const ca = Math.cos(ang), sa = Math.sin(ang), back = (u: number, v: number): P2 => [u * ca - v * sa, u * sa + v * ca];
    const facade = home && !row ? entrance(walls, cover, street, land, seen) : null;
    // Where both the height and the roof's share of it are mapped, they hold.
    const rh = Number(b.tags.roof_height) || 0, told = !home && !shed && b.h > 0 && rh > 0.8 && rh < b.h * 0.75 ? rh : 0;
    if (!rects) {
      // An odd outline keeps its walls under a low roof along its longer side.
      const U = ring.map(([x, z]) => x * ca + z * sa), V = ring.map(([x, z]) => -x * sa + z * ca), du = Math.max(...U) - Math.min(...U), dv = Math.max(...V) - Math.min(...V), span = Math.min(du, dv), e = told ? low + b.h - told : g + eave(span);
      out.push(plain(ring, e, "hip", e + (told || Math.min(3.4, (span / 2) * pitch)), { a: ang, ax: du > dv ? 0 : 1, ...facade }));
      return;
    }
    const main = rects[0], mainSpan = Math.min(main.u1 - main.u0, main.v1 - main.v0), top = told ? low + b.h - told : g + eave(mainSpan);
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
      const across = ax === 0 ? v1 - v0 : u1 - u0, e = wing && home && r.u1 - r.u0 < 7.5 && top - g > 4 && w * d < 45 ? g + 2.75 : top, ridge = e + (told ? told * Math.min(1, across / mainSpan) : Math.min(church ? 9 : 4.6, (across / 2) * pitch));
      const q: P2[] = [back(u0, v0), back(u1, v0), back(u1, v1), back(u0, v1)], f: number[] = [];
      let extra: Partial<Part> = {};
      q.forEach((p, i) => {
        const z = q[(i + 1) % 4], mx = (p[0] + z[0]) / 2, mz = (p[1] + z[1]) / 2, len = Math.hypot(z[0] - p[0], z[1] - p[1]), nx = (z[1] - p[1]) / len, nz = -(z[0] - p[0]) / len;
        const inside = wing && within(ring.flat(), mx + nx * 0.5, mz + nz * 0.5), to = street ? (nx * (sx - mx) + nz * (sz - mz)) / (Math.hypot(sx - mx, sz - mz) || 1) : 0, other = inside ? -1 : at(mx + nx * 0.5, mz + nz * 0.5, me);
        f.push(to > 0.62 && !inside ? 1 : 0, inside ? 999 : other >= 0 && list[other].area > 30 ? land(list[other].cx, list[other].cz) + (list[other].h || 5) - 1.5 : NONE, land(mx, mz));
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

/** Puts each business's name over a bay on the wall that faces its street or car park. */
function front(p: Part, own: Spot[], walls: Wall[], land: (x: number, z: number) => number): void {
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
