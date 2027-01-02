import { cladOf } from "./clad";
import { dressWalls } from "./walls";
import { pool } from "./basin";
import { gates } from "./torii";
import { gear } from "./gear";
import type { Guide } from "./guides";
import { ground } from "./data";
import { wildOf as W0 } from "./wild";
import { climbs, level, rims, stair, type Level } from "./terrace";
import { banks, barge, quays } from "./quay";
import { ASPHALT, CONCRETE, CUT, GREEN, place, PX, SOIL, toSegment, WATER, within, Z, type Arches, type House, type Place, type Wall, type Pylon, type Cable, type Road, type Spot } from "./place";
import { countryAt, keepsLeft, PACE, waysOf, yellow } from "./lands";
import { homes, tidy } from "./homes";
import { ages } from "./ages";
import { align, gridded, survey, surveyed } from "./survey";
import { cliffs } from "./petra";
import { HARBOUR } from "./harbour";
import { piers, TRIUMPHS } from "./rome";
import { stops as ancientStops } from "./ancient";
import { hallStops, openings } from "./halls";
import { frontFloors, frontStops } from "./fronts";
import { oldFloors } from "./grounds";
import { rubble } from "./masada";
import { span as jettySpan } from "./jetty";
import { sculpt, shellStops } from "./sculpt";
import { SHELLS } from "./made";
import type { Part } from "../world/buildings";

/** Triangles ready to draw. `a` holds four small numbers per corner whose meaning depends on the sheet. */
export interface Sheet { pos: Float32Array; nor: Int8Array; a: Float32Array; idx: Uint32Array }
export interface Deck { p: number[]; y: number[]; /** planks */ wood?: boolean }
export interface Piece {
  x: number; y: number; size: number; lat: number;
  /** ground height every size/64 metres, and the distance to the nearest kerb every size/256 */ h: Float32Array; edge: Float32Array; kerb: Uint8Array;
  /** the level of canal water, on the same grid as `h` */ pool: Float32Array | null; /** terraces and stairs one can stand on */ levels: Level[];
  soil: Sheet; road: Sheet; paint: Sheet; deck: Sheet | null; art: Sheet | null; cuts: [string, Sheet][]; stones: Sheet | null; /** walls that stop a walker: two ends, half the thickness, top */ bars: Float32Array; /** how closed in the ground is, 0 to 255 */ near: Uint8Array; decks: Deck[];
  cover: Uint8Array; tint: Uint8Array; parts: Part[]; trees: Float32Array;
  /** footpaths, squares and lanes for walkers */ walks: Float32Array[]; /** the same with the pavements, each led by half its width, below nought where paved: no grass grows there */ trod: Float32Array[];
  shops: Spot[]; guides: Guide[]; vents: Spot[]; signals: number[]; stops: number[]; signs: { x: number; z: number; a: number; name: string; other: string }[]; lamps: number[]; streets: { name: string; line: Float32Array; half: number; rank: number; oneway: boolean; /** usual speed, metres a second */ pace: number }[];
}

export const N = 64, SUB = 4, M = N * SUB, KERB = 0.13;
const TEX = 512;

export class Build {
  pos: number[] = []; nor: number[] = []; a: number[] = []; idx: number[] = [];
  v(x: number, y: number, z: number, n: readonly [number, number, number], a: number, b: number, c: number, d: number): number {
    this.pos.push(x, y, z); this.nor.push(n[0] * 127, n[1] * 127, n[2] * 127); this.a.push(a, b, c, d);
    return this.pos.length / 3 - 1;
  }
  /** Drawings cut into the stone, each on a sheet of its own: `a` is how far along and how far down the drawing a corner lies, and how deep it is cut. */
  cuts: Record<string, Build> = {};
  carve(name: string): Build { return (this.cuts[name] ??= new Build()); }
  done(): Sheet { return { pos: Float32Array.from(this.pos), nor: Int8Array.from(this.nor), a: Float32Array.from(this.a), idx: Uint32Array.from(this.idx) }; }
}

const UP = [0, 1, 0] as const;

/** How to build the houses of a piece anew with measured roofs. */
const again = new Map<string, () => Promise<Roofs | null>>();
export interface Roofs { parts: Part[]; shops: Spot[] }
/** The houses of a piece with the roofs that the laser survey found, or null where it has none. */
export async function roofs(px: number, py: number): Promise<Roofs | null> { const k = `${px}/${py}`, job = again.get(k); again.delete(k); return job ? job() : null; }

export async function piece(px: number, py: number): Promise<Piece> {
  const tx = Math.floor(px / CUT), ty = Math.floor(py / CUT);
  void heights(px, py).catch(() => {}); // on its way while the map comes in
  const P = await place(tx, ty);
  const size = P.size / CUT, ox = (px - tx * CUT) * size, oz = (py - ty * CUT) * size;
  const raw = await heights(px, py);
  await footing(P, tx, ty);
  await still(P, tx, ty, raw, px - tx * CUT, py - ty * CUT);
  const step = size / N, fine = size / M, quay = banks(P, raw, N, PAD, ox, oz, step, countryAt(P.lat, P.lon));

  // Streets near this piece, in its own coordinates.
  const move = (r: Road): Road => ({ ...r, line: r.line.map((v, i) => v - (i % 2 ? oz : ox)), arch: r.arch && { ...r.arch, x: r.arch.x - ox, z: r.arch.z - oz } });
  const close = (r: Road, pad: number) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < r.line.length; i += 2) { a = Math.min(a, r.line[i]); b = Math.max(b, r.line[i]); c = Math.min(c, r.line[i + 1]); d = Math.max(d, r.line[i + 1]); } return b > -pad && a < size + pad && d > -pad && c < size + pad; };
  const all = P.roads.map(move).filter((r) => close(r, 60)), roads = all.filter((r) => !r.bridge), bridges = all.filter((r) => r.bridge);
  const paths = P.paths.map(move).filter((r) => close(r, 12));

  // --- The ground is levelled across each street and eased into the land beside it. ---
  const wide = N + 1 + 2 * PAD, h = raw.slice(), acc = new Float32Array(wide * wide), wt = new Float32Array(wide * wide);
  const rawAt = (x: number, z: number) => bilinear(raw, wide, x / step + PAD, z / step + PAD);
  for (const r of roads) {
    const reach = r.half + 1.5 + step;
    const pts = along(r.line, 5), y = pts.map(([x, z]) => rawAt(x, z)), k = r.rank >= 3 ? 5 : 3;
    const flat = y.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - k); j <= Math.min(y.length - 1, i + k); j++) { s += y[j]; n++; } return s / n; });
    // Ends keep the land's own height so that streets meet.
    const got = new Map<number, [number, number]>();
    pts.forEach(([x, z], i) => {
      const i0 = Math.max(0, Math.ceil((x - reach) / step) + PAD), i1 = Math.min(wide - 1, Math.floor((x + reach) / step) + PAD), j0 = Math.max(0, Math.ceil((z - reach) / step) + PAD), j1 = Math.min(wide - 1, Math.floor((z + reach) / step) + PAD);
      const t = Math.min(1, Math.min(i, pts.length - 1 - i) / 4), v = y[i] + (flat[i] - y[i]) * t;
      for (let j = j0; j <= j1; j++) for (let a = i0; a <= i1; a++) { const d = Math.hypot((a - PAD) * step - x, (j - PAD) * step - z), q = j * wide + a, was = got.get(q); if (d < reach && (!was || d < was[0])) got.set(q, [d, v]); }
    });
    for (const [q, [d, v]] of got) { const w = Math.min(1, (reach - d) / step) * (1 + r.rank); acc[q] += v * w; wt[q] += w; }
  }
  for (let q = 0; q < h.length; q++) if (wt[q]) h[q] += (acc[q] / wt[q] - h[q]) * Math.min(1, wt[q]);
  // Nothing sticks up through a bridge: the survey is too coarse to know a small stream runs lower than the road.
  for (const r of bridges) if (!r.board) {
    const pts = along(r.line, 2), L = pts.length ? pts[pts.length - 1][4] || 1 : 1, D = r.deck!, reach = r.half + 1 + step * 0.7;
    for (const [x, z, , , s] of pts) {
      const k = (s / L) * (D.length - 1), q = Math.min(D.length - 2, Math.floor(k)), end = Math.min(s, L - s), top = D[q] + (D[q + 1] - D[q]) * (k - q) - 0.12 - Math.min(1.3, end * 0.22);
      for (let j = Math.max(0, Math.ceil((z - reach) / step) + PAD); j <= Math.min(wide - 1, Math.floor((z + reach) / step) + PAD); j++) for (let i = Math.max(0, Math.ceil((x - reach) / step) + PAD); i <= Math.min(wide - 1, Math.floor((x + reach) / step) + PAD); i++) if (Math.hypot((i - PAD) * step - x, (j - PAD) * step - z) < reach) h[j * wide + i] = Math.min(h[j * wide + i], top);
    }
  }
  // The survey sees a pyramid as a hill. The ground under it is level; the pyramid itself is drawn on top.
  for (const b of P.houses) if (b.solid && b.area > 300 && b.tags.roof_shape === "pyramidal" && b.h > 12) {
    const ring = b.ring.map((v, i) => v - (i % 2 ? oz : ox)), cx = b.cx - ox, cz = b.cz - oz, R = Math.sqrt(b.area) * 0.78 + 90;
    if (cx < -R || cz < -R || cx > size + R || cz > size + R) continue;
    for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) { const x = (i - PAD) * step, z = (j - PAD) * step; if (Math.hypot(x - cx, z - cz) > R) continue; let d = 1e9; if (within(ring, x, z)) d = 0; else for (let k = 0; k < ring.length; k += 2) { const e = (k + 2) % ring.length; d = Math.min(d, toSegment(x, z, Float64Array.of(ring[k], ring[k + 1], ring[e], ring[e + 1]), 2)); } if (d < 90) h[j * wide + i] = Math.min(h[j * wide + i], b.foot! + Math.max(0, d - 12) * 0.1); }
  }
  // The survey is too coarse for the floors of some great ruins, which lie in hollows or were cleared level.
  // A table mountain ends in a cliff, which the survey from space rounds off: near its edge the top is as high as further in.
  for (const g of oldFloors(P.x, P.y, P.size)) if (g.mesa) { const ring = g.ring.map((v, q) => v - (q % 2 ? oz : ox)), was = h.slice(), R = g.mesa; for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) { const x = (i - PAD) * step, z = (j - PAD) * step; if (!within(ring, x, z)) continue; let d = 1e9, px = 0, pz = 0; for (let k = 0; k < ring.length; k += 2) { const e = (k + 2) % ring.length, ax = ring[k], az = ring[k + 1], dx = ring[e] - ax, dz = ring[e + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), l = Math.hypot(x - ax - dx * t, z - az - dz * t); if (l < d) { d = l; px = ax + dx * t; pz = az + dz * t; } } if (d < R) { const f = R / Math.max(d, 0.5), u = Math.max(0, Math.min(wide - 1, Math.round((px + (x - px) * f) / step) + PAD)), v = Math.max(0, Math.min(wide - 1, Math.round((pz + (z - pz) * f) / step) + PAD)); if (within(ring, (u - PAD) * step, (v - PAD) * step)) h[j * wide + i] = Math.max(h[j * wide + i], was[v * wide + u] - 0.5); } } }
  for (const g of oldFloors(P.x, P.y, P.size)) if (g.y != null) { const ring = g.ring.map((v, q) => v - (q % 2 ? oz : ox)); for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) if (within(ring, (i - PAD) * step, (j - PAD) * step)) h[j * wide + i] = g.y; }
  const H = (i: number, j: number) => h[(j + PAD) * wide + i + PAD];
  const nrm = (x: number, z: number): [number, number, number] => {
    const e = step, g = (a: number, b: number) => bilinear(h, wide, a / step + PAD, b / step + PAD), dx = (g(x + e, z) - g(x - e, z)) / (2 * e), dz = (g(x, z + e) - g(x, z - e)) / (2 * e), l = Math.hypot(dx, 1, dz);
    return [-dx / l, 1 / l, -dz / l];
  };
  const land = (x: number, z: number) => plane(H, x / step, z / step);

  // --- Distance to the nearest kerb on a fine grid; corners between streets are rounded off. ---
  const W = M + 1, F = new Float32Array(W * W).fill(12), F2 = new Float32Array(W * W).fill(12), dirOf = new Float32Array(W * W), who = new Int16Array(W * W).fill(-1), side = new Uint8Array(W * W);
  const stamp = (x0: number, z0: number, x1: number, z1: number, half: number, ri: number) => {
    const R = half + 12, dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1e-9, ang = Math.atan2(dz, dx);
    for (let j = Math.max(0, Math.ceil((Math.min(z0, z1) - R) / fine)); j <= Math.min(M, (Math.max(z0, z1) + R) / fine); j++)
      for (let i = Math.max(0, Math.ceil((Math.min(x0, x1) - R) / fine)); i <= Math.min(M, (Math.max(x0, x1) + R) / fine); i++) {
        const x = i * fine, z = j * fine, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / l2)), d = Math.hypot(x - x0 - dx * t, z - z0 - dz * t) - half, q = j * W + i;
        if (d > 12) continue;
        const turn = Math.abs(Math.sin(ang - dirOf[q])) > 0.45;
        if (d < F[q]) { if (who[q] >= 0 && turn && F[q] < F2[q]) F2[q] = F[q]; F[q] = d; who[q] = ri; dirOf[q] = ang; side[q] = (x - x0) * dz - (z - z0) * dx > 0 ? 0 : 1; }
        else if (turn && d < F2[q]) F2[q] = d;
      }
  };
  roads.forEach((r, ri) => {
    for (let i = 2; i < r.line.length; i += 2) stamp(r.line[i - 2], r.line[i - 1], r.line[i], r.line[i + 1], r.half, ri);
    for (const e of [0, 1]) if (r.bulb[e]) { const i = e ? r.line.length - 2 : 0; stamp(r.line[i], r.line[i + 1], r.line[i] + 0.01, r.line[i + 1], r.bulb[e], ri); }
  });
  for (let q = 0; q < F.length; q++) if (F2[q] < 11) {
    const k = roads[who[q]]?.rank >= 2 ? 11 : 5, d = Math.max(0, k - Math.abs(F[q] - F2[q]));
    F[q] -= (d * d) / (4 * k);
  }
  // The crossing at Shibuya is one open roadway from kerb to kerb, not five streets with islands between them.
  const k14s = 2 ** 14, sx = (((139.7005 + 180) / 360) * k14s - P.x) * P.size - ox, sz = ((0.5 - Math.asinh(Math.tan((35.6595 * Math.PI) / 180)) / (2 * Math.PI)) * k14s - P.y) * P.size - oz;
  if (Math.hypot(sx, sz) < 1200) {
    const ring = [[-25, -12], [-29, 7], [-18, 16], [9, 22], [22, 26], [26, -4], [22, -13], [5, -19]].map(([x, z]) => [x + sx, z + sz]), n = ring.length, street = roads.reduce((b, r, i) => (r.rank > (roads[b]?.rank ?? -1) ? i : b), 0);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const x = i * fine, z = j * fine; if (Math.hypot(x - sx, z - sz) > 60) continue;
      let d = 1e9, inn = false;
      for (let e = 0, f = n - 1; e < n; f = e++) { const [ax, az] = ring[f], [bx, bz] = ring[e], t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2))); d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az))); if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inn = !inn; }
      const q = j * W + i, v = (inn ? -d : d) - 2; if (v < F[q]) { F[q] = v; if (who[q] < 0) who[q] = street; }
    }
  }
  const kerb = new Uint8Array(W * W);
  // How strongly a corner belongs to a street with kerbs, and where its sidewalk starts.
  const kinds = (x: number, z: number) => { const i = Math.floor(((x + ox) / P.size) * PX), j = Math.floor(((z + oz) / P.size) * PX); return i < 0 || j < 0 || i >= PX || j >= PX ? GREEN : P.cover[j * PX + i]; };
  /** Kerb height: low where a drive or alley crosses it, which shows as paving on both sides of the walk. */
  const rise = (x: number, z: number, r: Road | undefined, g: number) => {
    if (!r?.urban || !P.seen) return r?.urban ? KERB : 0;
    const e = fine, gx = bilinear(F, W, (x + e) / fine, z / fine) - bilinear(F, W, (x - e) / fine, z / fine), gz = bilinear(F, W, x / fine, (z + e) / fine) - bilinear(F, W, x / fine, (z - e) / fine), l = Math.hypot(gx, gz) || 1;
    let n = 0;
    for (const o of g >= 0 ? [g + 2.6, g + 3.8] : [1.2, 2.6]) { const c = kinds(x + (gx / l) * o, z + (gz / l) * o); if (c === ASPHALT || c === CONCRETE) n++; }
    return n === 2 && r.rank <= 3 ? 0.03 : KERB;
  };
  const styled = (q: number): [number, number] => { const r = roads[who[q]]; return r ? [r.urban ? 1 : 0, r.urban ? r.walk[side[q]] : -1] : [0, -1]; };
  for (let q = 0; q < kerb.length; q++) kerb[q] = styled(q)[0];

  // --- Ground and street surfaces: triangles are cut exactly along the kerb. ---
  const soil = new Build(), road = new Build();
  const G = new Map<number, number>();
  const corner = (i: number, j: number) => {
    const k = j * W + i; let v = G.get(k);
    if (v === undefined) { const x = i * fine, z = j * fine, [u, g] = styled(k), f = F[k]; G.set(k, v = soil.v(x, land(x, z) + (u && f < 12 ? (f < 1.6 ? rise(x, z, roads[who[k]], g) : KERB) * Math.max(0, Math.min(1, (12 - f) / 5)) : 0), z, nrm(x, z), f, 9, u, g)); }
    return v;
  };
  const R0 = new Map<number, number>();
  const onRoad = (i: number, j: number) => { const k = j * W + i; let v = R0.get(k); if (v === undefined) { const x = i * fine, z = j * fine, r = roads[who[k]]; R0.set(k, v = road.v(x, land(x, z), z, nrm(x, z), F[k], r?.paved === false ? 1 : 0, r?.rank ?? 0, r?.urban ? 1 : 0)); } return v; };
  const cutTri = (t: [number, number][]) => {
    const f = t.map(([i, j]) => F[j * W + i]), inside = f.map((v) => v < 0);
    const n = inside.filter(Boolean).length;
    if (!n) { soil.idx.push(...t.map(([i, j]) => corner(i, j))); return; }
    if (n === 3) { road.idx.push(...t.map(([i, j]) => onRoad(i, j))); return; }
    const outP: number[] = [], inP: number[] = [], seam: [number, number, number, number][] = [];
    for (let k = 0; k < 3; k++) {
      const a = t[k], b = t[(k + 1) % 3], fa = f[k], fb = f[(k + 1) % 3];
      if (fa < 0) inP.push(onRoad(a[0], a[1])); else outP.push(corner(a[0], a[1]));
      if (fa < 0 !== fb < 0) {
        const s = fa / (fa - fb || -1e-9), x = (a[0] + (b[0] - a[0]) * s) * fine, z = (a[1] + (b[1] - a[1]) * s) * fine, q = fa < 0 ? b[1] * W + b[0] : a[1] * W + a[0], [u, g] = styled(q), y = land(x, z), nn = nrm(x, z), r = roads[who[q]], up = rise(x, z, r, g);
        outP.push(soil.v(x, y + up, z, nn, 0, 9, u, g));
        inP.push(road.v(x, y, z, nn, 0, r?.paved === false ? 1 : 0, r?.rank ?? 0, r?.urban ? 1 : 0));
        seam.push([x, y, z, up]);
      }
    }
    for (let k = 1; k + 1 < outP.length; k++) soil.idx.push(outP[0], outP[k], outP[k + 1]);
    for (let k = 1; k + 1 < inP.length; k++) road.idx.push(inP[0], inP[k], inP[k + 1]);
    // The kerb's face, looking at the street.
    if (seam.length === 2 && styled(t[inside.indexOf(false)][1] * W + t[inside.indexOf(false)][0])[0]) {
      const o = t[inside.indexOf(true)], [a, b] = seam, l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      let nx = (b[2] - a[2]) / l, nz = -(b[0] - a[0]) / l;
      const turn = nx * (o[0] * fine - a[0]) + nz * (o[1] * fine - a[2]) < 0;
      if (turn) { nx = -nx; nz = -nz; }
      const nn = [nx, 0.2, nz] as const, v = [soil.v(a[0], a[1] - 0.02, a[2], nn, 0.01, 9, 1, -1), soil.v(b[0], b[1] - 0.02, b[2], nn, 0.01, 9, 1, -1), soil.v(b[0], b[1] + b[3], b[2], nn, 0.01, 9, 1, -1), soil.v(a[0], a[1] + a[3], a[2], nn, 0.01, 9, 1, -1)];
      soil.idx.push(...(turn ? [v[0], v[1], v[2], v[0], v[2], v[3]] : [v[1], v[0], v[3], v[1], v[3], v[2]]));
    }
  };
  const sized = new Uint8Array(M * M), cell = (I: number, J: number, S: number) => { for (let b = 0; b < S; b++) for (let a = 0; a < S; a++) sized[(J + b) * M + I + a] = S; cutTri([[I, J], [I, J + S], [I + S, J]]); cutTri([[I + S, J], [I, J + S], [I + S, J + S]]); };
  /** Large triangles where the distances run evenly, small ones along kerbs, corners and footpaths. */
  const even = (I: number, J: number, S: number) => {
    const q0 = J * W + I, a = q0, b = q0 + S, c = q0 + S * W, d = c + S;
    for (let y = 0; y <= S; y++) for (let x = 0; x <= S; x++) {
      const q = q0 + y * W + x, p = x / S, r = y / S, lin = (D: Float32Array) => (p + r <= 1 ? D[a] + (D[b] - D[a]) * p + (D[c] - D[a]) * r : D[d] + (D[c] - D[d]) * (1 - p) + (D[b] - D[d]) * (1 - r));
      if (Math.sign(F[q]) !== Math.sign(F[a])) return false;
      if (F[q] > -1 && F[q] < 4.6 ? Math.abs(lin(F) - F[q]) > 0.1 : (F[q] > 0 ? lin(F) < 4.4 : lin(F) > -0.8)) return false;
      if (F[q] > 0 && F[q] < 4.6 && who[q] >= 0 && who[a] >= 0 && (who[q] !== who[a] || side[q] !== side[a]) && String(styled(q)) !== String(styled(a))) return false;
    }
    return true;
  };
  const split = (I: number, J: number, S: number) => {
    if (S === 1 || even(I, J, S)) { cell(I, J, S); return; }
    const h2 = S / 2;
    split(I, J, h2); split(I + h2, J, h2); split(I, J + h2, h2); split(I + h2, J + h2, h2);
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let low = 99, most = -99;
    for (let b = 0; b <= SUB; b++) for (let a = 0; a <= SUB; a++) { const q = (j * SUB + b) * W + i * SUB + a; low = Math.min(low, F[q]); most = Math.max(most, F[q]); }
    if (low > 11.99 || most < 0) { cell(i * SUB, j * SUB, SUB); continue; }
    split(i * SUB, j * SUB, SUB);
  }
  // A skirt hides hairline gaps between neighbouring pieces.
  for (const [i0, j0, di, dj] of [[0, 0, 1, 0], [M, M, -1, 0], [0, M, 0, -1], [M, 0, 0, 1]]) for (let k = 0; k < M; k += SUB) {
    const at = (t: number) => { const x = (i0 + di * t) * fine, z = (j0 + dj * t) * fine, q = (j0 + dj * t) * W + i0 + di * t; return [x, land(x, z), z, F[q]] as const; }, a = at(k), b = at(k + SUB);
    const v = [soil.v(a[0], a[1], a[2], UP, a[3], 9, 0, -1), soil.v(b[0], b[1], b[2], UP, b[3], 9, 0, -1), soil.v(b[0], b[1] - 2.5, b[2], UP, b[3], 9, 0, -1), soil.v(a[0], a[1] - 2.5, a[2], UP, a[3], 9, 0, -1)];
    soil.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]);
  }

  const country = countryAt(P.lat, P.lon) || "US";
  const signals: number[] = [], stops: number[] = [], lamps: number[] = [], signs: Piece["signs"] = [];
  /** How far the pavement lies above the land at a corner of the ground's triangles. */
  const raised = (i: number, j: number) => { const k = j * W + i, [u, g] = styled(k), f = F[k]; return u && f < 12 ? (f < 0 ? 0 : f < 1.6 ? rise(i * fine, j * fine, roads[who[k]], g) : KERB) * Math.max(0, Math.min(1, (12 - f) / 5)) : 0; };
  /** Lays a flat convex shape on the ground, cut along the very triangles the ground is made of, so that no grass or asphalt breaks through. */
  const drape = (m: Build, shape: [number, number][], up: number, dye: (x: number, z: number) => [number, number, number, number], walk = false) => {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of shape) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const cut = (p: [number, number][], a: number, b: number, c: number) => { const o: [number, number][] = []; for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length], d = a * q[0] + b * q[1] - c, e = a * r[0] + b * r[1] - c; if (d >= 0) o.push(q); if (d >= 0 !== e >= 0) { const t = d / (d - e); o.push([q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]); } } return o; };
    const lim = (v: number) => Math.max(0, Math.min(M - 1, Math.floor(v / fine))), i1 = lim(x1), j1 = lim(z1), done = new Set<number>();
    for (let j = lim(z0); j <= j1; j++) for (let i = lim(x0); i <= i1; i++) {
      const S = walk ? sized[j * M + i] || SUB : SUB, I = Math.floor(i / S) * S, J = Math.floor(j / S) * S, k = J * M + I; if (done.has(k)) continue; done.add(k);
      const a = I * fine, b = J * fine, w = S * fine;
      let p = shape; if (x0 < a) p = cut(p, 1, 0, a); if (x1 > a + w) p = cut(p, -1, 0, -a - w); if (z0 < b) p = cut(p, 0, 1, b); if (z1 > b + w) p = cut(p, 0, -1, -b - w); if (p.length < 3) continue;
      const h = walk ? [raised(I, J), raised(I + S, J), raised(I, J + S), raised(I + S, J + S)] : [0, 0, 0, 0];
      for (const s of [1, -1]) {
        const t = cut(p, -s, -s, -s * (a + b + w)); if (t.length < 3) continue;
        const v = t.map(([x, z]) => { const u = (x - a) / w, q = (z - b) / w, e = s > 0 ? h[0] + (h[1] - h[0]) * u + (h[2] - h[0]) * q : h[3] + (h[2] - h[3]) * (1 - u) + (h[1] - h[3]) * (1 - q), [A, B, C, D] = dye(x, z); return m.v(x, land(x, z) + e + up, z, UP, A, B, C, D); });
        let turn = 0; for (let n = 0; n < t.length; n++) { const c = t[n], d = t[(n + 1) % t.length]; turn += c[0] * d[1] - d[0] * c[1]; }
        for (let n = 1; n + 1 < v.length; n++) if (turn < 0) m.idx.push(v[0], v[n], v[n + 1]); else m.idx.push(v[0], v[n + 1], v[n]);
      }
    }
  };
  const paint = new Build(), edgeAt = (x: number, z: number) => bilinear(F, W, x / fine, z / fine);
  const inSquare = (x: number, z: number) => x >= 0 && z >= 0 && x < size && z < size;
  // The great crossing of Shibuya: the ways around it are its crossings too, and broad.
  const scramble = country === "JP" && Math.hypot(P.lat - 35.6595, P.lon - 139.7005) < 0.02;
  mark(roads, P.spots.map((s) => ({ ...s, x: s.x - ox, z: s.z - oz })), paint, land, inSquare, { signals, stops, signs, lamps }, edgeAt, country, drape, paths.filter((r) => r.sub === "crosswalk" || scramble && r.kind === "footway" && !r.sub).map((r) => r.line), scramble ? 2.6 : 1.6);
  // In sand and on bare tawny earth a path is the same stuff trodden hard, and a paved one is dusted with it.
  const worn = (x: number, z: number, paved: boolean): [number, number, number, number] | null => {
    const cell = (v: number) => Math.max(0, Math.min(127, Math.floor((v / P.size) * 128))), i = cell(z + oz) * 128 + cell(x + ox), c = [0, 1, 2].map((k) => (P.tint[i * 3 + k] / 255) ** 2.2), sand = (P.sand?.[i] ?? 0) / 255;
    const dry = Math.max(sand, paved ? 0 : c[0] > c[1] * 1.12 && c[1] > c[2] * 1.15 ? 0.6 : 0); if (dry < 0.1) return null;
    const own = paved ? [0.33, 0.315, 0.28] : [0.3, 0.255, 0.19], t = dry * (paved ? 0.6 : 0.9);
    return [4, ...own.map((v, k) => v * (1 - t) + Math.min(0.62, c[k] * 0.92) * t)] as [number, number, number, number];
  };
  // Footpaths lie on top of the ground and stop at the kerb.
  // Where a trodden trail meets a paved walk, the paving lies on top.
  for (const r of [...paths].sort((a, b) => Number(a.paved) - Number(b.paved))) {
    if (r.sub === "crosswalk" || r.sub === "crossing") continue;
    const pts = along(r.line, 2), reach = r.half; let last: { x: number; z: number; l: [number, number]; r: [number, number] } | null = null;
    pts.forEach(([x, z, dx, dz]) => {
      if (!inSquare(x, z) || edgeAt(x, z) < 0.25) { last = null; return; }
      const now = { x, z, l: [x - dz * reach, z + dx * reach] as [number, number], r: [x + dz * reach, z - dx * reach] as [number, number] };
      if (last) { const a = last; if (Math.hypot(x - a.x, z - a.z) > 0.05) drape(paint, [a.l, now.l, now.r, a.r], r.paved ? 0.026 : 0.02, (u, v) => worn(u, v, r.paved) ?? (r.paved ? [2, 0.33, 0.315, 0.28] : [4, 0.3, 0.255, 0.19]), true); }
      last = now;
    });
  }
  const bars: number[] = [];
  // The side spans of Tower Bridge hang from its chains.
  // Roadways that hang without piers: the Tower Bridge and the Sydney Harbour Bridge.
  const k14 = 2 ** 14, hung = [[51.5055157, -0.0753639, 135], [HARBOUR.lat, HARBOUR.lon, 284]].map(([la, lo, r]): [number, number, number] => [(((lo + 180) / 360) * k14 - P.x) * P.size - ox, ((0.5 - Math.asinh(Math.tan((la * Math.PI) / 180)) / (2 * Math.PI)) * k14 - P.y) * P.size - oz, r]).find((t) => Math.hypot(t[0], t[1]) < 9000) ?? null;
  const { deck, decks } = spans(country, bridges, (x, z) => quay?.wet(x, z) ? quay.level(x, z) - 0.5 : land(Math.max(-4, Math.min(size + 4, x)), Math.max(-4, Math.min(size + 4, z))), inSquare, paint, P.pylons.map((p) => ({ ...p, x: p.x - ox, z: p.z - oz })), P.cables.map((c) => ({ ...c, x0: c.x0 - ox, z0: c.z0 - oz, x1: c.x1 - ox, z1: c.z1 - oz })), bars, P.benches.map((l) => l.map((v, i) => v - (i % 2 ? oz : ox))), hung);
  // Lamps on a bridge stand on its deck, not in the river.
  const dry = new Set<number>();
  for (let i = 0; i < lamps.length; i += 3) for (const d of decks) for (let k = 1; k < d.y.length; k++) { const ax = d.p[k * 3 - 3], az = d.p[k * 3 - 2], dx = d.p[k * 3] - ax, dz = d.p[k * 3 + 1] - az, t = Math.max(0, Math.min(1, ((lamps[i] - ax) * dx + (lamps[i + 2] - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(lamps[i] - ax - dx * t, lamps[i + 2] - az - dz * t) < d.p[k * 3 + 2] + 2.8) { dry.add(i); lamps[i + 1] = Math.max(lamps[i + 1], d.y[k - 1] + (d.y[k] - d.y[k - 1]) * t); } }

  const stones = tombs(P, ox, oz, size, land, inSquare);
  const cover = texture(P, ox, oz, size), tint = shade(P, px - tx * CUT, py - ty * CUT);
  // What stands on a bridge that the map draws too narrow would end up in the river.
  const texels = Math.round(Math.sqrt(cover.length / 4)), wet = (x: number, z: number) => cover[(Math.max(0, Math.min(texels - 1, Math.floor((z / size) * texels))) * texels + Math.max(0, Math.min(texels - 1, Math.floor((x / size) * texels)))) * 4 + 3] > 120;
  for (let i = lamps.length - 3; i >= 0; i -= 3) if (!dry.has(i) && (wet(lamps[i], lamps[i + 2]) || quay?.wet(lamps[i], lamps[i + 2]))) lamps.splice(i, 3);
  const mine = P.houses.filter((b) => b.cx >= ox && b.cx < ox + size && b.cz >= oz && b.cz < oz + size).map((b): House => ({ ...b, ring: b.ring.map((v, i) => v - (i % 2 ? oz : ox)), yards: b.yards?.map((r) => r.map((v, i) => v - (i % 2 ? oz : ox))), cx: b.cx - ox, cz: b.cz - oz }));
  // A palace reaches far beyond this square; the ground under its ends comes from the survey.
  const ground0 = await ground(Z, tx, ty), wideLand = (x: number, z: number) => (x > -4 && z > -4 && x < size + 4 && z < size + 4 ? land(x, z) : bilinear(ground0, 256, ((x + ox) / P.size) * 256 - 0.5, ((z + oz) / P.size) * 256 - 0.5));
  const floors = new Map<string, number>();
  for (const b of mine) if (b.own) { let y = floors.get(b.own) ?? 1e9; for (let i = 0; i < b.ring.length; i += 2) y = Math.min(y, wideLand(b.ring[i], b.ring[i + 1])); floors.set(b.own, y); }
  for (const b of mine) if (b.own) b.base = floors.get(b.own);
  const art = new Build();
  if (quay) quays(P, quay, soil, art, ox, oz, size, step, N, (x, z) => { const f = edgeAt(x, z), k = kerb[Math.max(0, Math.min(M, Math.round(z / fine))) * W + Math.max(0, Math.min(M, Math.round(x / fine)))]; return land(x, z) + (k && f > 0 && f < 12 ? KERB * Math.max(0, Math.min(1, (12 - f) / 5)) : 0); }, inSquare, country);
  for (let i = mine.length - 1; i >= 0; i--) if (quay && (mine[i].kind === "houseboat" || mine[i].area < 420 && !mine[i].part && quay.wet(mine[i].cx, mine[i].cz))) { const b = mine[i]; mine.splice(i, 1); if (b.area > 12) barge(art, b, quay.level(b.cx, b.cz)); }
  openings(mine);
  const steps = climbs(mine), levels: Level[] = [];
  for (const b of mine) if (b.solid) {
    const r = tidy(b.ring), low = b.foot ?? (b.id === "front-humility" ? land(b.cx - 0.9, b.cz) : undefined) ?? b.base ?? land(b.cx, b.cz);
    if (r.length < 3) continue;
    if (steps.has(b)) {
      const marble = country === "CN" && !b.tags.facade_color;
      if (marble) Object.assign(b, { tags: { ...b.tags, facade_color: "#ddd7ca", roof_color: stair(b) ? "#d3ccbe" : "#b3aca0" } });
      if (stair(b)) b.tags = { ...b.tags, steps: true };
      sculpt(art, b, r, low); levels.push(level(b, low)); rims(b, low, [...steps], bars, marble ? art : null, [0.72, 0.7, 0.65]);
      continue;
    }
    sculpt(art, b, r, low);
    const dressing = b.tags.form ? undefined : cladOf(b.id, b.own);
    if (dressing) dressWalls(art, b, r, low, dressing, (p, q) => [p, q].every(([x, z]) => { const u = x + ox, v = z + oz; return u < -1 || v < -1 || u > P.size + 1 || v > P.size + 1; }));
    const own = hallStops(b, r, low) ?? ancientStops(b, r, low);
    if (own) bars.push(...own);
    else if (b.tags.form === "front") { bars.push(...frontStops(b, low)); levels.push(...frontFloors(b, low)); }
    else if (SHELLS[b.id]) { r.forEach(([x, z], i) => { const q = r[(i + 1) % r.length]; bars.push(x, z, q[0], q[1], 0.05, low + 8.8); }); levels.push({ ring: b.ring, a: low + 9, b: 0, c: 0 }); bars.push(...shellStops(b, low)); }
    else if (b.min < 2 && b.h > 1 && b.area > 0.8 && !/^(eiffel|wheel|arcade|chain|cavemouth|stone|tomb|triumph|front)$/.test(String(b.tags.form))) r.forEach(([x, z], i) => { const q = r[(i + 1) % r.length]; bars.push(x, z, q[0], q[1], 0.05, low + b.h); });
  }
  for (const b of mine) if (b.tags.form === "triumph") for (const [u0, u1] of piers(b.id)) { const c = Math.cos((Number(b.tags.turn) * Math.PI) / 180), s = Math.sin((Number(b.tags.turn) * Math.PI) / 180); bars.push(b.cx + c * u0, b.cz + s * u0, b.cx + c * u1, b.cz + s * u1, TRIUMPHS[b.id].d / 2 + 0.8, land(b.cx, b.cz) + b.h); }
  if (P.cliffs.length) {
    const fronts = P.houses.filter((b) => b.tags.form === "tomb").map((b) => ({ x: b.cx - ox, z: b.cz - oz, turn: Number(b.tags.turn), half: Number(b.tags.wide) / 2, h: b.h }));
    for (const f of fronts) if (inSquare(f.x, f.z)) { const c = Math.cos((f.turn * Math.PI) / 180) * f.half, s = Math.sin((f.turn * Math.PI) / 180) * f.half; bars.push(f.x - c, f.z - s, f.x + c, f.z + s, 0.8, land(f.x, f.z) + f.h); }
    cliffs(art, P.cliffs.map((c) => ({ ...c, line: c.line.map((v, i) => v - (i % 2 ? oz : ox)) })), wideLand, inSquare, fronts, bars);
  }
  for (const l of P.swims) { let a = 0, b = 0; for (let i = 0; i < l.length; i += 2) { a += l[i]; b += l[i + 1]; } if (inSquare(a / (l.length / 2) - ox, b / (l.length / 2) - oz)) pool(l.map((v, i) => v - (i % 2 ? oz : ox)), soil, art, wideLand, bars); }
  for (const w of P.walls) fence(art, w, ox, oz, land, inSquare, [...all, ...paths], bars);
  if (P.gear.length) {
    const near = P.houses.filter((b) => b.min < 2 && b.cx > ox - 150 && b.cz > oz - 150 && b.cx < ox + size + 150 && b.cz < oz + size + 150).map((b) => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < b.ring.length; i += 2) { x0 = Math.min(x0, b.ring[i]); x1 = Math.max(x1, b.ring[i]); z0 = Math.min(z0, b.ring[i + 1]); z1 = Math.max(z1, b.ring[i + 1]); } return { r: b.ring, x0, z0, x1, z1 }; });
    const walks = paths.filter((r) => r.sub !== "crosswalk" && r.sub !== "crossing" && r.sub !== "sidewalk"), roads = all.filter((r) => r.rank > 0);
    const over = (x: number, z: number) => { let h = -1e9; for (const d of decks) for (let i = 1; i < d.y.length; i++) { const ax = d.p[i * 3 - 3], az = d.p[i * 3 - 2], dx = d.p[i * 3] - ax, dz = d.p[i * 3 + 1] - az, q = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - ax - dx * q, z - az - dz * q) < d.p[i * 3 + 2]) h = Math.max(h, d.y[i - 1] + (d.y[i] - d.y[i - 1]) * q); } return h; };
    gear(art, P.gear.map((g) => ({ ...g, x: g.x - ox, z: g.z - oz })).filter((g) => inSquare(g.x, g.z)), {
      bars, country, lat: P.lat, lon: P.lon, edge: edgeAt,
      free: (x, z) => inSquare(x, z) && (!wet(x, z) || over(x, z) > -1e8) && !near.some((b) => x + ox > b.x0 && x + ox < b.x1 && z + oz > b.z0 && z + oz < b.z1 && within(b.r, x + ox, z + oz)),
      top: (x, z) => {
        const y = land(x, z), f = edgeAt(x, z), k = kerb[Math.max(0, Math.min(M, Math.round(z / fine))) * W + Math.max(0, Math.min(M, Math.round(x / fine)))];
const h = over(x, z); if (h > y) return h;
        return y + (k && f < 12 ? KERB * Math.max(0, Math.min(1, (12 - f) / 5)) : 0);
      },
      way: (x, z, street) => {
        let d = 14, b: [Road, number] | null = null;
        for (const r of street ? roads : [...walks, ...roads]) for (let i = 2; i < r.line.length; i += 2) { const q = toSegment(x, z, r.line, i) - (r.rank > 0 && !street ? -4 : 0); if (q < d) { d = q; b = [r, i]; } }
        if (!b) return null;
        const [r, i] = b, ax = r.line[i - 2], az = r.line[i - 1], ex = r.line[i] - ax, ez = r.line[i + 1] - az, q = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), dx = ax + ex * q - x, dz = az + ez * q - z, l = Math.hypot(dx, dz) || 1;
        return { dx: dx / l, dz: dz / l, d: l };
      },
    });
  }
  if (country === "JP") gates(art, (a, b) => { const n = 2 ** (Z + 2); return [(((b + 180) / 360) * n - px) * size, (((1 - Math.asinh(Math.tan((a * Math.PI) / 180)) / Math.PI) / 2) * n - py) * size]; }, land, inSquare, bars);
  const lon = ((px + 0.5) / 2 ** (Z + 2)) * 360 - 180;
  const shops = P.shops.filter((s) => s.x >= ox && s.z >= oz && s.x < ox + size && s.z < oz + size).map((s) => ({ ...s, x: s.x - ox, z: s.z - oz }));
  const top = (Math.atan(Math.sinh(Math.PI * (1 - (2 * py) / 2 ** (Z + 2)))) * 180) / Math.PI, age = country === "US" ? ages(top, lon).then((f) => f && ((x: number, z: number) => f(top - z / 111320, lon + (x - size / 2) / (111320 * Math.cos((top * Math.PI) / 180))))) : null;
  // The laser survey comes later, once the visitor is near; the same houses are then built anew.
  const fresh = () => shops.map((s) => ({ ...s })), first = shops.map((s) => ({ ...s })), aged = await age, parts = homes(mine, roads, wideLand, kinds, P.seen, P.lat, lon, first, null, aged);
  if (surveyed(country)) { again.set(`${px}/${py}`, async () => { const rings = mine.filter((b) => b.area > 14).map((b) => b.ring), p = await (country === "US" ? survey(Z + 2, px, py, size, rings) : gridded(country, Z + 2, px, py, size, rings, wideLand)); if (!p) return null; align(p, rings, size); const s = fresh(); return { parts: homes(mine, roads, wideLand, kinds, P.seen, P.lat, lon, s, p, aged), shops: s.filter((q) => q.kind === "wall") }; }); for (const k of again.keys()) { if (again.size <= 20) break; again.delete(k); } }
  const trees = plant(P, ox, oz, size, land, edgeAt, mine, P.lat, lon);
  const streets = all.filter((r) => r.rank > 0 || r.kind === "service").map((r) => ({ name: r.name, line: Float32Array.from(r.line), half: r.half, rank: r.rank, oneway: r.oneway, pace: (r.speed || (country === "US" ? [15, 15, 25, 30, 35, 40, 55, 65] : PACE.map((v) => v / 1.609))[r.rank]) * 0.447 }));
  const level2 = quay ? new Float32Array((N + 1) ** 2) : null; if (quay && level2) for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) level2[j * (N + 1) + i] = quay.level(i * step, j * step);
  const hh = new Float32Array((N + 1) ** 2);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) hh[j * (N + 1) + i] = H(i, j);
  return { trod: paths.filter((r) => r.sub !== "crosswalk" && r.sub !== "crossing").map((r) => Float32Array.from([r.paved ? -r.half : r.half, ...r.line])), levels, pool: level2, x: px, y: py, size, lat: P.lat, h: hh, edge: F, kerb, soil: soil.done(), road: road.done(), paint: paint.done(), deck, decks, stones, art: art.idx.length ? art.done() : null, cuts: Object.entries(art.cuts).map(([k, b]) => [k, b.done()] as [string, Sheet]), bars: Float32Array.from(bars), near: closeness(P, ox, oz, size, trees), cover, tint, parts, trees, shops: first.filter((s) => s.kind === "wall"), guides: P.guides.filter((g) => inSquare(g.x - ox, g.z - oz)).map((g) => { let [x, z] = [g.x - ox, g.z - oz]; const a = ((g.heading + 90) * Math.PI) / 180, side = keepsLeft(country) ? -1 : 1; for (let i = 0; i < 12 && edgeAt(x, z) < 0.7; i++) { x -= Math.sin(a) * 0.6 * side; z += Math.cos(a) * 0.6 * side; } return { ...g, x, z }; }).filter((g) => edgeAt(g.x, g.z) >= 0.7 && !P.houses.some((h) => !h.min && within(h.ring, g.x + ox, g.z + oz))), vents: P.spots.filter((s) => (s.kind === "geyser" || s.kind === "hot_spring") && inSquare(s.x - ox, s.z - oz)).map((s) => ({ ...s, x: s.x - ox, z: s.z - oz })), signals, stops, signs, lamps, streets, walks: [...paths.filter((r) => r.sub !== "crosswalk" && r.sub !== "crossing").map((r) => Float32Array.from(r.line)), ...P.open.filter((l) => l[0] > ox - 80 && l[1] > oz - 80 && l[0] < ox + size + 80 && l[1] < oz + size + 80).map((l) => Float32Array.from(l, (v, i) => v - (i % 2 ? oz : ox)))] };
}

const PAD = 3;
/** Heights at the corners of a piece's 64 by 64 cells, with a margin. */
async function heights(px: number, py: number): Promise<Float32Array> {
  const gx = px * 64, gy = py * 64, wide = N + 1 + 2 * PAD, out = new Float32Array(wide * wide), got = new Map<string, Float32Array>();
  const x0 = Math.floor((gx - PAD - 1) / 256), x1 = Math.floor((gx + 64 + PAD) / 256), y0 = Math.floor((gy - PAD - 1) / 256), y1 = Math.floor((gy + 64 + PAD) / 256), jobs: Promise<unknown>[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) jobs.push(ground(Z, x, y).then((h) => got.set(`${x},${y}`, h)));
  await Promise.all(jobs);
  const at = (x: number, y: number) => got.get(`${x >> 8},${y >> 8}`)![(y & 255) * 256 + (x & 255)];
  for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) { const x = gx + i - PAD, y = gy + j - PAD; out[j * wide + i] = (at(x, y) + at(x - 1, y) + at(x, y - 1) + at(x - 1, y - 1)) / 4; }
  return out;
}

/** Open water lies level: the survey of heights keeps humps where bridge towers and ships stood. */
async function still(P: Place, tx: number, ty: number, raw: Float32Array, cx: number, cy: number): Promise<void> {
  const h = await ground(Z, tx, ty), q = PX / 256, wide = N + 1 + 2 * PAD, wet: number[] = [], isWet = (i: number, j: number) => P.cover[Math.max(0, Math.min(PX - 1, Math.round((j + 0.5) * q))) * PX + Math.max(0, Math.min(PX - 1, Math.round((i + 0.5) * q)))] === WATER;
  for (let j = 0; j < 256; j += 2) for (let i = 0; i < 256; i += 2) if (isWet(i, j)) wet.push(h[j * 256 + i]);
  if (wet.length < 1200) return;
  wet.sort((a, b) => a - b);
  const low = wet[Math.floor(wet.length * 0.12)], mid = wet[wet.length >> 1];
  // Tower footings are drawn as towers, not as islands.
  const base = (top: number) => { const s = P.size / 256; for (const p of P.pylons) for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) { const u = cx * N + i - PAD, v = cy * N + j - PAD, k = j * wide + i; if (raw[k] > top && Math.hypot(u * s - p.x, v * s - p.z) < p.wide + 45 && [[9, 0], [-9, 0], [0, 9], [0, -9]].filter(([a, b]) => isWet(u + a, v + b)).length > 1) raw[k] = top; } };
  // A bank is lower where it meets the water than a cell further in; otherwise the water would seem to climb it.
  const shore = (y: number, on: (u: number, v: number) => boolean) => { for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) { const u = cx * N + i - PAD, v = cy * N + j - PAD, k = j * wide + i; if (raw[k] > y + 0.8 && raw[k] < y + 5 && !on(u, v) && (on(u + 1, v) || on(u - 1, v) || on(u, v + 1) || on(u, v - 1) || on(u + 1, v + 1) || on(u - 1, v - 1) || on(u + 1, v - 1) || on(u - 1, v + 1))) raw[k] = y + 0.8; } };
  // The sea is surveyed to its bed in places.
  if (mid < 1.6 && mid > -60 && (mid - low > 1.6 || Math.abs(mid) < 1.6)) { for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) if (isWet(cx * N + i - PAD, cy * N + j - PAD)) raw[j * wide + i] = 0.2; shore(0.2, isWet); base(1.5); return; }
  if (mid - low > 1.6) return;
  // Only the one great water: a pool in a courtyard above a river keeps its own height.
  const main = new Uint8Array(65536);
  for (let s = 0; s < 65536; s++) if (!main[s] && isWet(s & 255, s >> 8)) {
    const body = [s]; main[s] = 1;
    for (let k = 0; k < body.length; k++) { const c = body[k], i = c & 255, j = c >> 8; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) { const u = i + a, v = j + b, o = v * 256 + u; if (u >= 0 && v >= 0 && u < 256 && v < 256 && !main[o] && isWet(u, v)) { main[o] = 1; body.push(o); } } }
    if (body.length < 400) for (const c of body) main[c] = 2;
  }
  const great = (u: number, v: number) => main[Math.max(0, Math.min(255, v)) * 256 + Math.max(0, Math.min(255, u))] === 1;
  for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) { const k = j * wide + i; if (raw[k] > mid + 0.25 && great(cx * N + i - PAD, cy * N + j - PAD)) raw[k] = mid + 0.25; }
  if (!P.canal) shore(mid + 0.25, great);
  base(mid + 1.5);
}

function bilinear(a: Float32Array, w: number, u: number, v: number): number {
  const n = a.length / w; u = Math.max(0, Math.min(w - 1.001, u)); v = Math.max(0, Math.min(n - 1.001, v));
  const i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j, k = j * w + i;
  return (a[k] * (1 - p) + a[k + 1] * p) * (1 - q) + (a[k + w] * (1 - p) + a[k + w + 1] * p) * q;
}
/** Height on the two triangles of a grid cell, exactly as drawn. */
export function plane(H: (i: number, j: number) => number, u: number, v: number): number {
  const i = Math.max(-2, Math.min(N + 1, Math.floor(u))), j = Math.max(-2, Math.min(N + 1, Math.floor(v))), p = u - i, q = v - j;
  const b = H(i + 1, j), c = H(i, j + 1);
  if (p + q <= 1) { const a = H(i, j); return a + (b - a) * p + (c - a) * q; }
  const d = H(i + 1, j + 1);
  return d + (c - d) * (1 - p) + (b - d) * (1 - q);
}

/** Points every few metres with the direction of travel. */
export function along(l: Float64Array, gap: number): [number, number, number, number, number][] {
  const out: [number, number, number, number, number][] = [];
  let s = 0, next = 0;
  for (let i = 2; i < l.length; i += 2) {
    const dx = l[i] - l[i - 2], dz = l[i + 1] - l[i - 1], d = Math.hypot(dx, dz);
    if (d < 1e-6) continue;
    for (; next <= s + d; next += gap) { const t = (next - s) / d; out.push([l[i - 2] + dx * t, l[i - 1] + dz * t, dx / d, dz / d, next]); }
    s += d;
    if (i === l.length - 2 && out.length && s - out[out.length - 1][4] > 0.3) out.push([l[i], l[i + 1], dx / d, dz / d, s]);
  }
  return out;
}

const YELLOW = 1, WHITE = 0;
/** The level a pyramid stands on: the lowest ground just outside it. */
async function footing(P: Place, tx: number, ty: number): Promise<void> {
  const list = P.houses.filter((b) => b.foot === undefined && b.solid && b.area > 300 && b.tags.roof_shape === "pyramidal" && b.h > 12);
  const open = P.houses.filter((b) => b.kind === "shelter" && b.solid && b.own && b.foot === undefined);
  if (!list.length && !open.length) return;
  const g = await ground(Z, tx, ty), at = (x: number, z: number) => g[Math.max(0, Math.min(255, Math.floor((z / P.size) * 256))) * 256 + Math.max(0, Math.min(255, Math.floor((x / P.size) * 256)))];
  for (const b of list) { const v: number[] = []; for (let i = 0; i < b.ring.length; i += 2) v.push(at(b.cx + (b.ring[i] - b.cx) * 1.4, b.cz + (b.ring[i + 1] - b.cz) * 1.4)); v.sort((p, q) => p - q); b.foot = v[1] ?? v[0]; }
  // An open roof keeps its headroom at the uphill end, and each post reaches down to its own ground.
  const decks = new Map<string, number>();
  for (const b of open) if (b.min > 0) { let hi = -1e9, sum = 0; for (let i = 0; i < b.ring.length; i += 2) { const y = at(b.ring[i], b.ring[i + 1]); hi = Math.max(hi, y); sum += y; } b.foot = Math.min(hi, sum / (b.ring.length / 2) + 2.5); decks.set(b.own!, b.foot + b.min); }
  for (const b of open) if (!(b.min > 0)) { const under = decks.get(b.own!); if (under === undefined) continue; b.foot = at(b.cx, b.cz) - 0.8; b.h = under - b.foot; }
}

/** Walls and hedges, each stretch on its own footing; town walls carry battlements. */
function fence(m: Build, w: Wall, ox: number, oz: number, land: (x: number, z: number) => number, mine: (x: number, z: number) => boolean, ways: Road[], bars: number[]): void {
  const c = [0, 2, 4].map((i) => (parseInt(w.rgb.slice(i, i + 2), 16) / 255) ** 2.2 * 0.92), stuff = w.kind === "hedge" || w.smooth ? 2 : w.kind === "wood" ? 4 : 3, put = (x: number, y: number, z: number, n: [number, number, number]) => m.v(x, y, z, n, stuff, c[0], c[1], c[2]);
  const block = (ax: number, az: number, bx: number, bz: number, half: number, y0: number, ya: number, yb: number) => {
    const l = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / l, uz = (bz - az) / l, nx = -uz, nz = ux;
    for (const s of [1, -1]) { const n: [number, number, number] = [nx * s, 0, nz * s], x = nx * half * s, z = nz * half * s, v = [put(ax + x, y0, az + z, n), put(bx + x, y0, bz + z, n), put(bx + x, yb, bz + z, n), put(ax + x, ya, az + z, n)]; if (s > 0) m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); else m.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); }
    const t = [put(ax + nx * half, ya, az + nz * half, [0, 1, 0]), put(bx + nx * half, yb, bz + nz * half, [0, 1, 0]), put(bx - nx * half, yb, bz - nz * half, [0, 1, 0]), put(ax - nx * half, ya, az - nz * half, [0, 1, 0])];
    m.idx.push(t[0], t[1], t[2], t[0], t[2], t[3]);
    if (!w.yard) for (const [x, z, y, s] of [[ax, az, ya, -1], [bx, bz, yb, 1]]) { const n: [number, number, number] = [ux * s, 0, uz * s], v = [put(x + nx * half, y0, z + nz * half, n), put(x - nx * half, y0, z - nz * half, n), put(x - nx * half, y, z - nz * half, n), put(x + nx * half, y, z + nz * half, n)]; m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); }
  };
  if (w.yard) { const x = (w.line[0] + w.line[2]) / 2 - ox, z = (w.line[1] + w.line[3]) / 2 - oz, r = Math.hypot(w.line[2] - w.line[0], w.line[3] - w.line[1]) / 2; if (!mine(x, z) && !mine(x - r, z) && !mine(x + r, z) && !mine(x, z - r) && !mine(x, z + r)) return; }
  const pts = along(w.line.map((v, i) => v - (i % 2 ? oz : ox)), w.kind === "city" ? 5 : w.yard ? 3 : 4), foot = pts.map(([x, z, dx, dz]) => { const o = w.kind === "wall" || w.kind === "hedge" || w.kind === "wood" ? 0.4 : 3, a = land(x - dz * o, z + dx * o), b = land(x + dz * o, z - dx * o); return [Math.min(a, b), Math.max(a, b)]; });
  const top = foot.map(([lo, hi]) => (w.kind === "retain" ? Math.max(hi + 0.5, lo + (w.h || 0)) : w.kind === "city" ? Math.max(lo + w.h, hi + 3) : (lo + hi) / 2 + w.h));
  // Garden walls run on in one piece as long as the ground does.
  let from = -1; const flush = (to: number) => { if (from >= 0) { const [ax, az] = pts[from], [bx, bz] = pts[to]; block(ax, az, bx, bz, w.thick / 2, Math.min(foot[from][0], foot[to][0]) - 0.6, top[from], top[to]); bars.push(ax, az, bx, bz, w.thick / 2, Math.min(top[from], top[to])); from = -1; } };
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    if (w.yard && from >= 0 && (i - from > 5 || Math.abs(top[i] - top[i - 1] - (top[i - 1] - top[from]) / (i - 1 - from || 1)) > 0.08 && i - 1 > from)) flush(i - 1);
    if (!mine((ax + bx) / 2, (az + bz) / 2)) { flush(i - 1); continue; }
    // A street or path through a wall is a gate.
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, reach = Math.hypot(bx - ax, bz - az) / 2, gate = ways.some((r) => { for (let k = 2; k < r.line.length; k += 2) { const ex = r.line[k] - r.line[k - 2], ez = r.line[k + 1] - r.line[k - 1], l = Math.hypot(ex, ez) || 1; if (Math.abs((ex * (bz - az) - ez * (bx - ax)) / l) > reach * 0.7 && toSegment(mx, mz, r.line, k) < reach * 0.8 + Math.min(r.half, 2) * 0.4) return true; } return false; });
    if (w.yard) { if (gate) flush(i - 1); else { if (from < 0) from = i - 1; if (i === pts.length - 1) flush(i); } continue; }
    if (gate && (w.kind !== "city" || top[i] - foot[i][1] < 5)) continue;
    if (w.rubble) { if (!gate) rubble(m, ax, az, bx, bz, w.thick / 2, Math.min(foot[i - 1][0], foot[i][0]) - 0.6, top[i - 1], top[i]); } else block(ax, az, bx, bz, w.thick / 2, gate ? Math.max(foot[i - 1][1], foot[i][1]) + 4.2 : Math.min(foot[i - 1][0], foot[i][0]) - 0.6, top[i - 1], top[i]);
    if (!gate) bars.push(ax, az, bx, bz, w.thick / 2, Math.min(top[i - 1], top[i]));
    if (w.kind === "city" && !w.plain) for (const t of [0.1, 0.6]) { const x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = top[i - 1] + (top[i] - top[i - 1]) * t; block(x, z, x + (bx - ax) * 0.3, z + (bz - az) * 0.3, w.thick / 2, y - 0.3, y + 1.1, y + 1.1); }
  }
}

/** Lane lines, stop lines and crosswalks; signals, stop signs and street names at the corners. */
function mark(roads: Road[], spots: Spot[], m: Build, land: (x: number, z: number) => number, mine: (x: number, z: number) => boolean, out: Pick<Piece, "signals" | "stops" | "signs" | "lamps">, edge: (x: number, z: number) => number, country: string, drape: (m: Build, shape: [number, number][], up: number, dye: (x: number, z: number) => [number, number, number, number]) => void, ways: Float64Array[] = [], broad = 1.6): void {
  const us = country === "US" || country === "CA", H = keepsLeft(country) ? -1 : 1, mid = yellow(country) ? YELLOW : WHITE;
  const strip = (x0: number, z0: number, x1: number, z1: number, half: number, col: number) => {
    const l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = (-(z1 - z0) / l) * half, nz = ((x1 - x0) / l) * half;
    drape(m, [[x0 + nx, z0 + nz], [x1 + nx, z1 + nz], [x1 - nx, z1 - nz], [x0 - nx, z0 - nz]], 0.012, () => [col, 0, 0, 0]);
  };
  // Where streets meet: every other street's edge, looked up quickly.
  const main = roads.filter((r) => r.rank >= 1 || r.kind === "service" && !["driveway", "parking_aisle"].includes(r.sub));
  const cell = 24, grid = new Map<number, [Road, number][]>(), key = (x: number, z: number) => Math.floor(x / cell) * 4096 + Math.floor(z / cell);
  for (const r of main) for (let i = 2; i < r.line.length; i += 2) {
    const a = [r.line[i - 2], r.line[i]].sort((p, q) => p - q), b = [r.line[i - 1], r.line[i + 1]].sort((p, q) => p - q);
    for (let u = Math.floor((a[0] - 14) / cell); u <= (a[1] + 14) / cell; u++) for (let v = Math.floor((b[0] - 14) / cell); v <= (b[1] + 14) / cell; v++) { const k = u * 4096 + v; let g = grid.get(k); if (!g) grid.set(k, g = []); g.push([r, i]); }
  }
  const crossing = (r: Road, x: number, z: number, dx: number, dz: number, least = 1) => {
    for (const [o, i] of grid.get(key(x, z)) ?? []) {
      if (o === r || o.rank < least) continue;
      const ex = o.line[i] - o.line[i - 2], ez = o.line[i + 1] - o.line[i - 1], l = Math.hypot(ex, ez) || 1;
      if (Math.abs(dx * ez - dz * ex) / l < 0.4) continue;
      if (toSegment(x, z, o.line, i) < o.half + 1.5) return o;
    }
    return null;
  };
  const lights = spots.filter((s) => s.kind === "traffic_signals"), signs = spots.filter((s) => s.kind === "stop"), walks = spots.filter((s) => s.kind === "crossing" || s.kind === "pedestrian_crossing");
  const signalAt = (x: number, z: number, d: number) => lights.some((s) => Math.hypot(s.x - x, s.z - z) < d);
  for (const r of main) {
    if (!r.paved || r.kind === "service" || r.kind === "living_street") continue;
    const pts = along(r.line, 3), two = !r.oneway, lane = 3.4, each = Math.max(1, Math.floor(((two ? r.half : r.half * 2) - (r.kind === "motorway" ? 4 : r.rank >= 4 ? 0.6 : 2)) / lane));
    const lined = r.rank >= 3 || r.kind === "motorway" || r.kind === "trunk" || r.sub === "link" || (!r.urban && r.kind === "unclassified" && r.half > 3.4);
    const clear = pts.map(([x, z, dx, dz]) => !crossing(r, x, z, dx, dz, 1));
    if (lined) for (let i = 1; i < pts.length; i++) {
      if (!clear[i] || !clear[i - 1]) continue;
      const [ax, az, adx, adz, s] = pts[i - 1], [bx, bz, bdx, bdz] = pts[i];
      if (!mine((ax + bx) / 2, (az + bz) / 2)) continue;
      const line = (o: number, c: number, w = 0.06) => strip(ax - adz * o, az + adx * o, bx - bdz * o, bz + bdx * o, w, c), dash = Math.round(s / 3) % 4 === 0;
      if (two) { if (us) { line(-0.11, YELLOW, 0.05); line(0.11, YELLOW, 0.05); } else if (dash || Math.round(s / 3) % 4 === 1 && r.urban || each > 1) line(0, mid); for (let k = 1; k < each; k++) if (dash) { line(k * lane + 0.1, WHITE); line(-k * lane - 0.1, WHITE); } }
      else { const w = each * lane, left = r.kind === "motorway" ? Math.min(1.4, r.half - w / 2) : r.half - w / 2; line((-r.half + left * 0.8) * (us ? 1 : H), us ? YELLOW : WHITE); for (let k = 1; k < each; k++) if (dash) line((-r.half + left + k * lane) * H, WHITE); }
      if (!r.urban) line(two ? r.half - 0.4 : Math.min(r.half - 0.4, -r.half + 1.4 + each * lane), WHITE);
      if (!r.urban && two) line(-r.half + 0.4, WHITE);
    }
    // Stop lines, signs and signals where this street arrives at another.
    for (const back of [false, true]) {
      if (back && r.oneway) continue; // traffic only arrives at the far end
      const list = back ? pts.slice().reverse() : pts, open = back ? clear.slice().reverse() : clear;
      for (let i = 1; i < list.length; i++) if (open[i - 1] && !open[i]) {
        const [x, z, ux, uz] = list[i - 1], q = back ? -1 : 1, dx = ux * q, dz = uz * q, o = crossing(r, list[i][0], list[i][1], ux, uz)!;
        if (!mine(x, z) || !o) continue;
        const rx = -dz * H, rz = dx * H, lit = signalAt(x + dx * o.half, z + dz * o.half, o.half + r.half + 12), halt = signs.some((s) => Math.hypot(s.x - x, s.z - z) < 14) || (us && !lit && r.urban && o.rank > r.rank);
        if (!lit && !halt) continue;
        const near = two ? 0.2 : -r.half + 0.4;
        strip(x + rx * near, z + rz * near, x + rx * (r.half - 0.3), z + rz * (r.half - 0.3), 0.2, WHITE);
        // Out to the kerb on the right-hand side.
        let e = r.half; while (e < r.half + 12 && edge(x + rx * e, z + rz * e) < 0.7) e += 0.4;
        const sx = x + rx * e, sz = z + rz * e, a = Math.atan2(-dx, dz);
        if (lit) {
          // The mast stands on the far corner and reaches back over the lanes it serves.
          const fx = x + dx * (o.half * 2 + 4), fz = z + dz * (o.half * 2 + 4); let g = r.half; while (g < r.half + 14 && edge(fx + rx * g, fz + rz * g) < 0.8) g += 0.4;
          if (!us && country !== "JP" && country !== "KR" && country !== "MX") { if (r.rank >= 1) out.signals.push(sx, land(sx, sz) + KERB, sz, a, 0, 1); }
          else if (r.rank >= 2) out.signals.push(fx + rx * g, land(fx, fz) + KERB, fz + rz * g, a, H * Math.min(9, g + 1), each);
        } else out.stops.push(sx, land(sx, sz) + KERB, sz, a);
        if (us && r.name && o.name) out.signs.push({ x: sx + dx * 0.6, z: sz + dz * 0.6, a, name: o.name, other: r.name });
        i += 3;
      }
    }
  }
  // Mapped crosswalks, ladder style, across the street they lie on.
  // Where the map draws the way people cross, at whatever slant, the bars follow it from kerb to kerb.
  const drawn: number[] = [];
  for (const w of ways) {
    const p = along(w, 0.9), n = p.length; let run: number[] = [];
    for (let i = 0; i <= n; i++) {
      if (i < n && edge(p[i][0], p[i][1]) < -0.35) { run.push(i); continue; }
      if (run.length > 3) { const [x, z] = p[run[run.length >> 1]]; if (signalAt(x, z, 42)) for (const k of run) { const [a, b, dx, dz] = p[k]; drawn.push(a, b); if (mine(a, b)) strip(a + dz * broad, b - dx * broad, a - dz * broad, b + dx * broad, 0.23, WHITE); } }
      run = [];
    }
  }
  for (const c of walks) {
    if (!mine(c.x, c.z)) continue;
    let near = false; for (let i = 0; i < drawn.length && !near; i += 2) near = Math.hypot(drawn[i] - c.x, drawn[i + 1] - c.z) < 5; if (near) continue;
    let best: Road | null = null, dir = [1, 0], d = 4;
    for (const [r, i] of grid.get(key(c.x, c.z)) ?? []) { const t = toSegment(c.x, c.z, r.line, i); if (t < d && r.rank > 0) { d = t; best = r; const l = Math.hypot(r.line[i] - r.line[i - 2], r.line[i + 1] - r.line[i - 1]) || 1; dir = [(r.line[i] - r.line[i - 2]) / l, (r.line[i + 1] - r.line[i - 1]) / l]; } }
    if (!best || !signalAt(c.x, c.z, 40) && best.rank < 3) continue;
    const [dx, dz] = dir;
    for (let o = -best.half + 0.5; o < best.half - 0.3; o += 1.1) { const x = c.x - dz * o, z = c.z + dx * o; strip(x - dx * 1.3, z - dz * 1.3, x + dx * 1.3, z + dz * 1.3, 0.28, WHITE); }
  }
  for (const s of spots) if (s.kind === "street_lamp" && mine(s.x, s.z) && edge(s.x, s.z) > 0.2) out.lamps.push(s.x, land(s.x, s.z) + 0.1, s.z);
}

/** A watchtower on the Great Wall: the way runs through it, with arched windows to both sides and battlements on top. */
function tower(m: Build, r: Road, land: (x: number, z: number) => number, mine: (x: number, z: number) => boolean, bars: number[]): void {
  const cx = (r.line[0] + r.line[2]) / 2, cz = (r.line[1] + r.line[3]) / 2, R = r.half, ux = (r.line[2] - r.line[0]) / (R * 2), uz = (r.line[3] - r.line[1]) / (R * 2), y = r.deck![0];
  if (!mine(cx, cz)) return;
  type V = [number, number, number];
  const at = (u: number, v: number, h: number): V => [cx + ux * u - uz * v, h, cz + uz * u + ux * v], stone: V = [0.27, 0.24, 0.2], dark: V = [0.02, 0.02, 0.022];
  const face = (q: V[], n: V, c: V, k = 3) => { const e = [0, 1, 2].map((i) => q[1][i] - q[0][i]), f = [0, 1, 2].map((i) => q[2][i] - q[0][i]), o = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2], v = q.map((p) => m.v(p[0], p[1], p[2], n, k, c[0], c[1], c[2])); for (let i = 2; i < v.length; i++) if (o > 0) m.idx.push(v[0], v[i - 1], v[i]); else m.idx.push(v[0], v[i], v[i - 1]); };
  const box = (u0: number, u1: number, v0: number, v1: number, h0: number, h1: number, c = stone, k = 3) => {
    const nu: V = [ux, 0, uz], nv: V = [-uz, 0, ux], neg = (n: V): V => [-n[0], 0, -n[2]];
    face([at(u1, v0, h0), at(u1, v1, h0), at(u1, v1, h1), at(u1, v0, h1)], nu, c, k); face([at(u0, v0, h0), at(u0, v1, h0), at(u0, v1, h1), at(u0, v0, h1)], neg(nu), c, k);
    face([at(u0, v1, h0), at(u1, v1, h0), at(u1, v1, h1), at(u0, v1, h1)], nv, c, k); face([at(u0, v0, h0), at(u1, v0, h0), at(u1, v0, h1), at(u0, v0, h1)], neg(nv), c, k);
    face([at(u0, v0, h1), at(u1, v0, h1), at(u1, v1, h1), at(u0, v1, h1)], [0, 1, 0], c, k); face([at(u0, v0, h0), at(u1, v0, h0), at(u1, v1, h0), at(u0, v1, h0)], [0, -1, 0], c, k);
  };
  const low = Math.min(...[[-R, -R], [R, -R], [R, R], [-R, R], [0, 0]].map(([a, b]) => { const p = at(a, b, 0); return land(p[0], p[2]); })) - 1.5, T = 0.9, H = y + 4.4, door = 1.15;
  box(-R, R, -R, R, low, y);
  for (const s of [-1, 1]) {
    // The two walls along the way, each with three windows, and the two across it, open in the middle.
    const v0 = s > 0 ? R - T : -R, v1 = v0 + T, ws = [-R * 0.55, 0, R * 0.55], half = 0.42;
    box(-R, R, v0, v1, y, y + 1.1); box(-R, R, v0, v1, y + 2.7, H);
    let from = -R; for (const w of [...ws, R + half]) { box(from, w - half, v0, v1, y + 1.1, y + 2.7); from = w + half; }
    const u0 = s > 0 ? R - T : -R, u1 = u0 + T;
    for (const [a, b] of [[-R + T, -door - 1.5], [-door - 0.5, -door], [door, door + 0.5], [door + 1.5, R - T]]) box(u0, u1, a, b, y, y + 2.7);
    box(u0, u1, -door - 1.5, -door - 0.5, y, y + 1.1); box(u0, u1, door + 0.5, door + 1.5, y, y + 1.1); box(u0, u1, -R + T, R - T, y + 2.7, H);
    box(u0 - 0.02, u1 + 0.02, -door, door, y + 2.3, y + 2.7);
  }
  box(-R, R, -R, R, H, H + 0.4); box(-R - 0.18, R + 0.18, -R - 0.18, R + 0.18, H + 0.1, H + 0.3);
  const n = Math.max(3, Math.round((R * 2) / 1.7)), g = (R * 2) / n;
  for (const s of [-1, 1]) { const e0 = s > 0 ? R - 0.45 : -R, e1 = e0 + 0.45; box(-R, R, e0, e1, H + 0.4, H + 1.2); box(e0, e1, -R, R, H + 0.4, H + 1.2); for (let i = 0; i < n; i++) { const a = -R + g * i + g * 0.2, b = a + g * 0.62; box(a, b, e0, e1, H + 1.2, H + 1.95); box(e0, e1, a, b, H + 1.2, H + 1.95); } }
  void dark;
  for (const s of [-1, 1]) { const p = at(-R, s * (R - T / 2), 0), q = at(R, s * (R - T / 2), 0); bars.push(p[0], p[2], q[0], q[2], T / 2, H); for (const e of [-1, 1]) { const a = at(e * (R - T / 2), s * door, 0), b = at(e * (R - T / 2), s * R, 0); bars.push(a[0] + (b[0] - a[0]) * 0.05, a[2] + (b[2] - a[2]) * 0.05, b[0], b[2], 0.12, H); } }
}
/** Planks laid a hand above the ground, bridging what is narrow, and wide enough for the benches that stand along them. */
function boards(m: Build, pts: ReturnType<typeof along>, half: number, land: (x: number, z: number) => number, mine: (x: number, z: number) => boolean, decks: Deck[], benches: Float64Array[]): void {
  const n = pts.length, g = pts.map((p) => land(p[0], p[1])), W = 4, over = (v: number[], f: (...a: number[]) => number) => v.map((_, i) => f(...v.slice(Math.max(0, i - W), i + W + 1)));
  let y = over(over(g, Math.max), Math.min);
  for (let k = 0; k < 2; k++) y = y.map((v, i) => (y[Math.max(0, i - 1)] + 2 * v + y[Math.min(n - 1, i + 1)]) / 4);
  y = y.map((v, i) => Math.max(v + 0.3, g[i] + 0.2));
  const side = [1, -1].map((s) => { const w = pts.map((p) => { let far = half + 0.15; for (const l of benches) for (let i = 2; i < l.length; i += 2) { const d = toSegment(p[0], p[1], l, i); if (d > 7) continue; const c = (((l[i] + l[i - 2]) / 2 - p[0]) * -p[3] + ((l[i + 1] + l[i - 1]) / 2 - p[1]) * p[2]) * s; if (c > 0) far = Math.max(far, d + 0.9); } return far; }); return w.map((v, i) => (w[Math.max(0, i - 1)] + v + w[Math.min(n - 1, i + 1)]) / 3); });
  const P = (i: number, t: number, o: number, h: number): [number, number, number] => { const a = pts[i - 1], b = pts[i], e = (k: 0 | 1 | 2 | 3) => a[k] + (b[k] - a[k]) * t; return [e(0) - e(3) * o, y[i - 1] + (y[i] - y[i - 1]) * t + h, e(1) + e(2) * o]; };
  const at = (i: number, t: number, s: 0 | 1) => (side[s][i - 1] + (side[s][i] - side[s][i - 1]) * t) * (s ? -1 : 1);
  const quad = (A: [number, number, number], B: [number, number, number], C: [number, number, number], D: [number, number, number], nn: readonly [number, number, number], k: number) => { const v = [A, B, C, D].map((t) => m.v(t[0], t[1], t[2], nn, 2, 0.3 * k, 0.262 * k, 0.215 * k)); m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); };
  const p: number[] = [], ys: number[] = [];
  for (let i = 0; i < n; i++) { const c = (side[0][i] - side[1][i]) / 2; p.push(pts[i][0] - pts[i][3] * c, pts[i][1] + pts[i][2] * c, (side[0][i] + side[1][i]) / 2); ys.push(y[i]); }
  if (pts.some(([x, z]) => mine(x, z))) decks.push({ p, y: ys, wood: true });
  for (let i = 1; i < n; i++) {
    const a = pts[i - 1], b = pts[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!mine((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue;
    const N = Math.max(1, Math.round(d / 0.42));
    for (let k = 0; k < N; k++) { const t = k / N, u = (k + 1) / N, tone = 0.86 + ((Math.sin((i * 31 + k) * 12.9898) * 43758.5453) % 1) * 0.14; quad(P(i, t, at(i, t, 0), 0), P(i, u, at(i, u, 0), 0), P(i, u, at(i, u, 1), 0), P(i, t, at(i, t, 1), 0), UP, tone); }
    for (const s of [0, 1] as const) { const o = s ? -1 : 1, q = [P(i, 0, at(i, 0, s), -0.75), P(i, 1, at(i, 1, s), -0.75), P(i, 1, at(i, 1, s), 0), P(i, 0, at(i, 0, s), 0)]; if (s) q.reverse(); quad(q[0], q[1], q[2], q[3], [-a[3] * o, 0, a[2] * o], 0.6); }
  }
}
/** Rows of graves: slabs of pale stone lying side by side, or upright headstones on grass. */
function tombs(P: Place, ox: number, oz: number, size: number, land: (x: number, z: number) => number, mine: (x: number, z: number) => boolean): Sheet | null {
  const m = new Build(), s = PX / P.size, most = 5000;
  for (const g of P.graves) {
    const r = g.rings[0]; let far = 0, a = 0; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const d = Math.hypot(r[i] - r[j], r[i + 1] - r[j + 1]); if (d > far) { far = d; a = Math.atan2(r[i + 1] - r[j + 1], r[i] - r[j]); } x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
    x0 = Math.max(x0, ox); x1 = Math.min(x1, ox + size); z0 = Math.max(z0, oz); z1 = Math.min(z1, oz + size);
    if (x1 < x0 || z1 < z0) continue;
    if (g.flat) a = -0.5; // towards the Temple Mount or across the slope: all one way
    const k = Math.max(1, Math.sqrt(((x1 - x0) * (z1 - z0)) / (g.flat ? 5.5 : 9) / most)), across = (g.flat ? 1.75 : 2.4) * k, down = (g.flat ? 3.1 : 3.8) * k, c = Math.cos(a), d = Math.sin(a), R = Math.hypot(x1 - x0, z1 - z0) / 2, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const u0 = Math.floor((mx * c + mz * d - R) / across), v0 = Math.floor((-mx * d + mz * c - R) / down);
    for (let i = u0; i * across < mx * c + mz * d + R; i++) for (let j = v0; j * down < -mx * d + mz * c + R; j++) {
      const h = (n: number) => { const t = Math.sin(i * 127.1 + j * 311.7 + n * 74.7) * 43758.5453; return t - Math.floor(t); };
      if (h(1) < 0.14) continue;
      const u = i * across + (h(2) - 0.5) * 0.25, v = j * down + (h(3) - 0.5) * 0.3, X = u * c - v * d, Z0 = u * d + v * c, x = X - ox, z = Z0 - oz;
      if (!mine(x, z) || !g.rings.some((q) => within(q, X, Z0))) continue;
      const kind = P.cover[Math.min(PX - 1, Math.floor(Z0 * s)) * PX + Math.min(PX - 1, Math.floor(X * s))];
      if (kind === WATER || [...P.roads, ...P.paths].some((w) => { for (let e = 2; e < w.line.length; e += 2) if (Math.min(w.line[e], w.line[e - 2]) - 6 < X && Math.max(w.line[e], w.line[e - 2]) + 6 > X && Math.min(w.line[e + 1], w.line[e - 1]) - 6 < Z0 && Math.max(w.line[e + 1], w.line[e - 1]) + 6 > Z0 && toSegment(X, Z0, w.line, e) < w.half + 1.2) return true; return false; })) continue;
      const w = g.flat ? 0.45 : 0.24 + h(4) * 0.14, l = g.flat ? 0.95 : 0.07, y = land(x, z), top = y + (g.flat ? 0.3 + h(5) * 0.3 : 0.55 + h(5) * 0.6), t = g.flat ? 0.5 + h(6) * 0.14 : 0.36 + h(6) * 0.24, rgb = [t, t * 0.95, t * (g.flat ? 0.83 : 0.92)];
      const at = (p: number, q: number, Y: number): [number, number, number] => [x + p * c - q * d, Y, z + p * d + q * c];
      const face = (q: [number, number, number][], n: [number, number, number]) => { const o = q.map((p) => m.v(p[0], p[1], p[2], n, 2, rgb[0], rgb[1], rgb[2])); m.idx.push(o[0], o[1], o[2], o[0], o[2], o[3]); };
      face([at(-w, l, top), at(w, l, top), at(w, -l, top), at(-w, -l, top)], [0, 1, 0]);
      face([at(-w, l, y - 0.3), at(w, l, y - 0.3), at(w, l, top), at(-w, l, top)], [-d, 0, c]); face([at(w, -l, y - 0.3), at(-w, -l, y - 0.3), at(-w, -l, top), at(w, -l, top)], [d, 0, -c]);
      face([at(w, l, y - 0.3), at(w, -l, y - 0.3), at(w, -l, top), at(w, l, top)], [c, 0, d]); face([at(-w, -l, y - 0.3), at(-w, l, y - 0.3), at(-w, l, top), at(-w, -l, top)], [-c, 0, -d]);
    }
  }
  return m.idx.length ? m.done() : null;
}
const PATHWAY = /^(footway|path|steps|cycleway|track|bridleway)$/;
/** Bridges run straight from one bank to the other, high enough over any street below. */
/** Masonry arches from pier to pier under a roadway, solid parapets on it, and pointed cutwaters at the foot of each pier. */
function masonry(m: Build, A: Arches, pts: ReturnType<typeof along>, y: number[], h: number, land: (x: number, z: number) => number, mine: (x: number, z: number) => boolean, bars: number[]): void {
  type V = [number, number, number];
  const stone: V = [0.4, 0.35, 0.27], dark: V = [0.26, 0.23, 0.18], face = (v: V[], n: V, c: V) => { const k = v.map((p) => m.v(p[0], p[1], p[2], n, 3, c[0], c[1], c[2])), a = v[0], b = v[1], d = v[2], x = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), yy = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), z = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]), up = x * n[0] + yy * n[1] + z * n[2] > 0; for (let i = 2; i < k.length; i++) if (up) m.idx.push(k[0], k[i - 1], k[i]); else m.idx.push(k[0], k[i], k[i - 1]); };
  const { piers } = A, gaps = piers.slice(1).map((u, i) => u - piers[i]), typical = [...gaps].sort((a, b) => a - b)[gaps.length >> 1], thick = Math.min(3.2, typical * 0.11), beds = new Map<number, number>();
  /** Lowest ground near a place on the bridge, so that arches spring from the water and not from a bump. */
  const bed = (i: number, p: number[], q: number[]) => { let g = beds.get(i); if (g === undefined) beds.set(i, g = Math.min(...[-1, 0, 1].map((o) => land((p[0] + q[0]) / 2 - p[3] * h * o, (p[1] + q[1]) / 2 + p[2] * h * o)))); return g; };
  let old: { q: number[]; y: number; low: number } | null = null;
  const done = new Set<number>();
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.7));
    for (let e = i === 1 ? 0 : 1; e <= n; e++) {
      const t = e / n, q = [0, 1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * t), top = y[i - 1] + (y[i] - y[i - 1]) * t, u = (q[0] - A.x) * A.ux + (q[1] - A.z) * A.uz;
      let k = 0; while (k < piers.length - 2 && u > piers[k + 1]) k++;
      const lo = piers[k] + (k ? thick : 0), hi = piers[k + 1] - (k < piers.length - 2 ? thick : 0), g = Math.min(...[-1, 1].map((o) => land(q[0] - q[3] * h * o, q[1] + q[2] * h * o))), f = (u - (lo + hi) / 2) / ((hi - lo) / 2), water = bed(k * 1000 + Math.round(u / 12), q, q), spring = water + Math.min(1.6, Math.max(0.3, (top - water) * 0.2)), crown = top - 1.1, rise = Math.min(crown - spring, (hi - lo) / 2);
      let low = g - 1.5;
      if (Math.abs(f) < 1 && rise > 0.8) low = Math.max(low, crown - rise + rise * Math.sqrt(1 - f * f));
      if (old && mine((old.q[0] + q[0]) / 2, (old.q[1] + q[1]) / 2)) for (const s of [-1, 1]) {
        const P = (w: number[], o: number, v: number): V => [w[0] - w[3] * o, v, w[1] + w[2] * o], N: V = [-q[3] * s, 0, q[2] * s], o = h * s, inner = (h - 0.4) * s, p = old;
        face([P(p.q, o, p.low), P(q, o, low), P(q, o, top + 0.95), P(p.q, o, p.y + 0.95)], N, stone);
        face([P(p.q, inner, p.y), P(q, inner, top), P(q, inner, top + 0.95), P(p.q, inner, p.y + 0.95)], [-N[0], 0, -N[2]], stone);
        face([P(p.q, inner, p.y + 0.95), P(q, inner, top + 0.95), P(q, o, top + 0.95), P(p.q, o, p.y + 0.95)], [0, 1, 0], stone);
        if (s > 0) { const dx = q[2] * (p.low - low), l = Math.hypot(dx, 0.7) || 1; face([P(p.q, -h, p.low), P(q, -h, low), P(q, h, low), P(p.q, h, p.low)], [(q[2] * (low - p.low)) / l, -0.7 / l, (q[3] * (low - p.low)) / l], dark); }
      }
      for (const j of [k, k + 1]) if (j > 0 && j < piers.length - 1 && !done.has(j) && Math.abs(u - piers[j]) < 0.5) {
        done.add(j); if (!mine(q[0], q[1])) continue;
        for (const s of [-1, 1]) {
          const at = (along2: number, out: number, v: number): V => [q[0] + q[2] * along2 - q[3] * (h + out) * s, v, q[1] + q[3] * along2 + q[2] * (h + out) * s], T = thick + 0.2, R = Math.min(3.4, thick * 1.5), hi2 = Math.min(spring + 1.4, top - 1.4), nn = (c: number): V => { const l = Math.hypot(T, R); return [(q[2] * c * R - q[3] * s * T) / l, 0, (q[3] * c * R + q[2] * s * T) / l]; };
          if (hi2 > g + 0.5) for (const c of [-1, 1]) { face([at(c * T, -0.1, g - 1.5), at(0, R, g - 1.5), at(0, R, hi2), at(c * T, -0.1, hi2)], nn(c), stone); face([at(c * T, -0.1, hi2), at(0, R, hi2), at(0, -0.1, hi2 + 1.6)], [nn(c)[0] * 0.7, 0.7, nn(c)[2] * 0.7], stone); }
          if (A.statues) statue(m, at(0, 0.1, top + 0.95), [q[3] * s, 0, -q[2] * s], [q[2], 0, q[3]]);
        }
      }
      old = { q, y: top, low };
    }
    if (mine((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) for (const s of [-1, 1]) { const o = (h - 0.2) * s; bars.push(a[0] - a[3] * o, a[1] + a[2] * o, b[0] - b[3] * o, b[1] + b[2] * o, -0.2, Math.max(y[i - 1], y[i]) + 1.2); }
  }
}
/** A robed stone figure on a pedestal; which saint or angel it is cannot be told. */
function statue(m: Build, at: [number, number, number], n: [number, number, number], u: [number, number, number]): void {
  const c = [0.3, 0.27, 0.22], ring: [number, number, number][] = [[0, 0.7, 0.62], [1.5, 0.7, 0.62], [1.5, 0.82, 0.74], [1.7, 0.82, 0.74], [1.7, 0.46, 0.4], [2.5, 0.4, 0.34], [3.1, 0.5, 0.36], [3.35, 0.3, 0.26], [3.42, 0.12, 0.12], [3.55, 0.19, 0.2], [3.75, 0.17, 0.19], [3.88, 0.02, 0.02]], K = 8;
  const rows = ring.map(([y, a, b]) => Array.from({ length: K }, (_, i) => { const t = ((i + 0.5) / K) * Math.PI * 2, p = Math.cos(t), q = Math.sin(t), box = y < 1.71 ? 1.25 : 1; return m.v(at[0] + (u[0] * p * a + n[0] * q * b) * box, at[1] + y - 0.02, at[2] + (u[2] * p * a + n[2] * q * b) * box, [u[0] * p + n[0] * q, 0.15, u[2] * p + n[2] * q], 2, c[0], c[1], c[2]); }));
  const flip = u[0] * n[2] - u[2] * n[0] > 0;
  for (let r = 1; r < rows.length; r++) for (let i = 0; i < K; i++) { const j = (i + 1) % K, q = [rows[r - 1][i], rows[r - 1][j], rows[r][j], rows[r][i]]; if (flip) q.reverse(); m.idx.push(q[0], q[2], q[1], q[0], q[3], q[2]); }
}
function spans(country: string, list: Road[], land: (x: number, z: number) => number, mine: (x: number, z: number) => boolean, paint: Build, pylons: Pylon[], cables: Cable[], bars: number[], benches: Float64Array[], hung: [number, number, number] | null): { deck: Sheet | null; decks: Deck[] } {
  const m = new Build(), decks: Deck[] = [], us = country === "US" || country === "CA", mid = yellow(country) ? YELLOW : WHITE, H = us || !keepsLeft(country) ? 1 : -1;
  for (const r of list) {
    const pts = along(r.line, r.kind === "rampart" ? 2 : 4), n = pts.length;
    if (n < 2) continue;
    if (r.kind === "watch") { tower(m, r, land, mine, bars); decks.push({ p: [r.line[0], r.line[1], r.half - 0.8, r.line[2], r.line[3], r.half - 0.8], y: [...r.deck!] }); continue; }
    if (r.board) { boards(m, along(r.line, 2.5), r.half, land, mine, decks, benches); continue; }
    const L = pts[n - 1][4] || 1, D = r.deck!, y = pts.map((q) => { const k = Math.max(0, Math.min(D.length - 1.0001, (q[4] / L) * (D.length - 1))), i = Math.floor(k); return D[i] + (D[i + 1] - D[i]) * (k - i); });
    const foot = PATHWAY.test(r.kind) && r.half < 2.6, h = r.arch ? r.arch.half + 0.5 : r.broad ? r.broad + 0.6 : r.half + (foot ? 0.15 : 0.6), p: number[] = [], ys: number[] = [];
    for (let i = 0; i < n; i++) p.push(pts[i][0], pts[i][1], h), ys.push(y[i]);
    if (pts.some(([x, z]) => mine(x, z))) decks.push({ p, y: ys });
    const colour = 0.62;
    if (r.arch) masonry(m, r.arch, pts, y, h, land, mine, bars);
    for (let i = 1; i < n; i++) {
      const a = pts[i - 1], b = pts[i];
      if (!mine((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue;
      const P = (q: typeof a, o: number, yy: number): [number, number, number] => [q[0] - q[3] * o, yy, q[1] + q[2] * o];
      const quad = (A: [number, number, number], B: [number, number, number], C: [number, number, number], D: [number, number, number], nn: readonly [number, number, number], kind: number, c: number) => { const v = [A, B, C, D].map((t) => m.v(t[0], t[1], t[2], nn, kind, c, 0, 0)); m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); };
      const ya = y[i - 1], yb = y[i];
      // The wider walkway is on the west.
      if (r.jetty) { jettySpan([...a], [...b], ya, yb, a[4], b[4], a[3] < 0 ? -1 : 1, land, (v, nn, c) => { const t = v.map((q) => m.v(q[0], q[1], q[2], nn, 2, c[0], c[1], c[2])); m.idx.push(t[0], t[1], t[2], t[0], t[2], t[3]); }); for (const s of [-7.75 * (a[3] < 0 ? -1 : 1), 4.75 * (a[3] < 0 ? -1 : 1)]) { const c = P(a, -s, 0), d = P(b, -s, 0); bars.push(c[0], c[2], d[0], d[2], -0.05, Math.max(ya, yb) + 1.1); } continue; }
      quad(P(a, h, ya), P(b, h, yb), P(b, -h, yb), P(a, -h, ya), UP, 0, 0);
      if (r.kind === "rampart") {
        const S = (q: typeof a, o: number, yy: number, w: typeof a, v: number, lo: number, lw: number, nn: readonly [number, number, number], c: readonly number[], flip: boolean) => { const t = [P(q, o, yy), P(w, o, v), P(w, o * (lw === lo ? 1 : 1), lw), P(q, o, lo)].map((e) => m.v(e[0], e[1], e[2], nn, 3, c[0], c[1], c[2])); if (flip) m.idx.push(t[0], t[1], t[2], t[0], t[2], t[3]); else m.idx.push(t[0], t[2], t[1], t[0], t[3], t[2]); };
        { const v = [P(a, h, ya), P(b, h, yb), P(b, -h, yb), P(a, -h, ya)].map((t) => m.v(t[0], t[1], t[2], UP, 2, 0.3, 0.28, 0.24)); m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); }
        const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
        if (list.some((t) => { if (t.kind !== "watch") return false; const x = mx - (t.line[0] + t.line[2]) / 2, z = mz - (t.line[1] + t.line[3]) / 2, ux = (t.line[2] - t.line[0]) / (t.half * 2), uz = (t.line[3] - t.line[1]) / (t.half * 2); return Math.abs(x * ux + z * uz) < t.half - 0.4 && Math.abs(-x * uz + z * ux) < t.half; })) continue; // inside a watchtower
        for (const s of [-1, 1]) {
          const nn = [-a[3] * s, 0, a[2] * s] as const, back = [-nn[0], 0, -nn[2]] as const, o = h * s, w = (h - 0.45) * s, A = P(a, o, 0), B = P(b, o, 0), ga = land(A[0], A[2]) - 1.5, gb = land(B[0], B[2]) - 1.5, base = [0.3, 0.27, 0.22], brick = [0.27, 0.24, 0.2];
          if (ga > ya + 0.9 && gb > yb + 0.9) continue; // the hill stands higher here
          S(a, o, ya, b, yb, ga, gb, nn, base, s < 0); S(a, o, ya + 0.95, b, yb + 0.95, ya, yb, nn, brick, s < 0); S(a, w, ya + 0.95, b, yb + 0.95, ya, yb, back, brick, s > 0);
          const top = (p: typeof a, q: typeof a, u: number, v: number) => { const t = [P(p, w, u), P(q, w, v), P(q, o, v), P(p, o, u)]; if (s > 0) t.reverse(); quad(t[0], t[1], t[2], t[3], UP, 1, 0.3); };
          top(a, b, ya + 0.95, yb + 0.95);
          // Battlements.
          const mix = (t: number) => [0, 1, 2, 3, 4].map((e) => a[e] + (b[e] - a[e]) * t) as unknown as typeof a;
          for (const t of [0.16]) { const e = mix(t), f = mix(t + 0.68), u = ya + (yb - ya) * t, v = ya + (yb - ya) * (t + 0.68), hi = Math.max(u, v) + 1.75; S(e, o, hi, f, hi, u + 0.95, v + 0.95, nn, brick, s < 0); S(e, w, hi, f, hi, u + 0.95, v + 0.95, back, brick, s > 0); top(e, f, hi, hi); for (const [g, y0, d] of [[e, u, -1], [f, v, 1]] as const) { const q = [P(g, w, y0 + 0.95), P(g, o, y0 + 0.95), P(g, o, hi), P(g, w, hi)]; if (s * d > 0) q.reverse(); quad(q[0], q[1], q[2], q[3], [a[2] * d, 0, a[3] * d], 1, 0.5); } }
          if (ya - ga > 3) { const c = P(a, (h - 0.2) * s, 0), d = P(b, (h - 0.2) * s, 0); bars.push(c[0], c[2], d[0], d[2], -0.25, Math.max(ya, yb) + 1.6); }
        }
        continue;
      }
      if (foot && !r.arch) { // a light deck with a handrail
        const w = r.paved ? 0.5 : 0.36, bar = (o: number, lo: number, hi: number, k: number) => { const q = P(a, o, ya + lo), t = P(b, o, yb + lo), v = P(b, o, yb + hi), z = P(a, o, ya + hi), nn = [-a[3], 0, a[2]] as const; quad(q, t, v, z, nn, 1, k); quad(t, q, z, v, [-nn[0], 0, -nn[2]], 1, k); };
        quad(P(a, -h, ya - 0.35), P(b, -h, yb - 0.35), P(b, h, yb - 0.35), P(a, h, ya - 0.35), [0, -1, 0], 1, w * 0.7);
        for (const s of [-1, 1]) { bar(h * s, -0.35, 0.06, w); bar(h * s, 1, 1.09, w); bar(h * s, 0.5, 0.55, w); const c = P(b, h * s, yb), e = 0.05, u = [b[2] * e, b[3] * e]; for (const f of [1, -1]) quad([c[0] - u[0] * f, yb, c[2] - u[1] * f], [c[0] + u[0] * f, yb, c[2] + u[1] * f], [c[0] + u[0] * f, yb + 1.05, c[2] + u[1] * f], [c[0] - u[0] * f, yb + 1.05, c[2] - u[1] * f], [-b[3] * f, 0, b[2] * f], 1, w); }
        continue;
      }
      if (!r.arch) quad(P(a, -h, ya - 1.1), P(b, -h, yb - 1.1), P(b, h, yb - 1.1), P(a, h, ya - 1.1), [0, -1, 0], 1, colour);
      if (!r.arch) for (const s of [-1, 1]) {
        const nn = [-a[3] * s, 0, a[2] * s] as const, o = h * s, w = (h - 0.25) * s, up = 0.85;
        const f = (A: number, B: number, C: number, k: readonly [number, number, number], flip: boolean) => { const q: [[number, number, number], [number, number, number], [number, number, number], [number, number, number]] = [P(a, A, ya + B), P(b, A, yb + B), P(b, A, yb + C), P(a, A, ya + C)]; quad(...(flip ? [q[1], q[0], q[3], q[2]] as typeof q : q), k, 1, colour); };
        f(o, -1.1, up, nn, s > 0 ? false : true);
        f(w, 0, up, [-nn[0], 0, -nn[2]], s > 0 ? true : false);
        const t: typeof f extends unknown ? [number, number, number][] : never = [P(a, w, ya + up), P(b, w, yb + up), P(b, o, yb + up), P(a, o, ya + up)];
        quad(...((s > 0 ? [t[3], t[2], t[1], t[0]] : t) as [[number, number, number], [number, number, number], [number, number, number], [number, number, number]]), UP, 1, colour);
      }
      if (r.rank >= 2 && r.paved) {
        const line = (o: number, c: number) => { const w = 0.06, v = [P(a, o + w, ya + 0.015), P(b, o + w, yb + 0.015), P(b, o - w, yb + 0.015), P(a, o - w, ya + 0.015)].map((t) => paint.v(t[0], t[1], t[2], UP, c, 0, 0, 0)); paint.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); };
        const each = Math.max(1, Math.floor(((r.oneway ? r.half * 2 : r.half) - 0.8) / 3.4)), dash = i % 3 === 0;
        if (!r.oneway) { if (us) { line(-0.12, YELLOW); line(0.12, YELLOW); } else if (dash || each > 1) line(0, mid); if (dash) for (let k = 1; k < each; k++) { line(k * 3.4, WHITE); line(-k * 3.4, WHITE); } }
        else { line((-r.half + 0.5) * H, us ? YELLOW : WHITE); line((r.half - 0.5) * H, WHITE); if (dash) for (let k = 1; k < each; k++) line(-r.half + 0.6 + k * 3.4, WHITE); }
      }
      if (!r.arch && !(hung && Math.hypot(b[0] - hung[0], b[1] - hung[1]) < hung[2]) && i % 5 === 0 && y[i] - land(b[0], b[1]) > 3.5 && L > 30 && !cables.some((c) => { const dx = c.x1 - c.x0, dz = c.z1 - c.z0, l = Math.hypot(dx, dz), t = ((b[0] - c.x0) * dx + (b[1] - c.z0) * dz) / l; return t > -8 && t < l - 12 && Math.abs((b[0] - c.x0) * dz - (b[1] - c.z0) * dx) / l < 45; })) for (const s of [-0.55, 0.55]) { // piers
        const c = P(b, r.half * s, 0), g = land(c[0], c[2]) - 1;
        for (const [ux, uz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = (e: number, yy: number): [number, number, number] => [c[0] + ux * 0.55 - uz * e, yy, c[2] + uz * 0.55 + ux * e]; quad(q(0.55, g), q(-0.55, g), q(-0.55, y[i] - 1), q(0.55, y[i] - 1), [ux, 0, uz], 1, colour); }
      }
    }
  }
  type V = [number, number, number];
  // Long benches, as they stand in rows before Old Faithful.
  for (const l of benches) { const q = along(l, 3); for (let i = 1; i < q.length; i++) {
    const a = q[i - 1], b = q[i]; if (!mine((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue;
    const lift = decks.some((d) => { for (let k = 1; k < d.y.length; k++) { const ax = d.p[k * 3 - 3], az = d.p[k * 3 - 2], dx = d.p[k * 3] - ax, dz = d.p[k * 3 + 1] - az, t = Math.max(0, Math.min(1, ((a[0] - ax) * dx + (a[1] - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(a[0] - ax - dx * t, a[1] - az - dz * t) < d.p[k * 3 + 2]) return true; } return false; }) ? 0.3 : 0;
    const y = [a, b].map((p) => land(p[0], p[1]) + lift + 0.46), P = (p: typeof a, o: number, h: number): V => [p[0] - p[3] * o, h, p[1] + p[2] * o], face = (v: V[], n: V, k: number) => { const t = v.map((c) => m.v(c[0], c[1], c[2], n, 2, 0.34 * k, 0.27 * k, 0.2 * k)); m.idx.push(t[0], t[1], t[2], t[0], t[2], t[3]); };
    face([P(a, 0.2, y[0]), P(b, 0.2, y[1]), P(b, -0.2, y[1]), P(a, -0.2, y[0])], [0, 1, 0], 1);
    for (const o of [1, -1]) { const v = [P(a, 0.2 * o, y[0] - 0.09), P(b, 0.2 * o, y[1] - 0.09), P(b, 0.2 * o, y[1]), P(a, 0.2 * o, y[0])]; if (o < 0) v.reverse(); face(v, [-a[3] * o, 0, a[2] * o], 0.7); const f = [P(a, 0.03 * o, y[0] - 0.46), [a[0] - a[3] * 0.03 * o + a[2] * 0.12, y[0] - 0.46, a[1] + a[2] * 0.03 * o + a[3] * 0.12] as V, [a[0] - a[3] * 0.03 * o + a[2] * 0.12, y[0] - 0.05, a[1] + a[2] * 0.03 * o + a[3] * 0.12] as V, P(a, 0.03 * o, y[0] - 0.05)]; if (o < 0) f.reverse(); face(f, [-a[3] * o, 0, a[2] * o], 0.6); }
  } }
  // Towers, with openings where the roads go through.
  const box = (o: V, ax: V, ay: V, az: V, rgb: V) => { // middle, and three half sides
    for (const [n, u, v] of [[ax, ay, az], [ay, az, ax], [az, ax, ay]] as const) for (const s of [1, -1]) {
      const l = Math.hypot(...n), k = [1, 1, -1, -1].map((a, i) => { const b = [1, -1, -1, 1][i] * s; return m.v(o[0] + n[0] * s + u[0] * a + v[0] * b, o[1] + n[1] * s + u[1] * a + v[1] * b, o[2] + n[2] * s + u[2] * a + v[2] * b, [(n[0] * s) / l, (n[1] * s) / l, (n[2] * s) / l], 2, ...rgb); });
      m.idx.push(k[0], k[2], k[1], k[0], k[3], k[2]);
    }
  };
  for (const t of pylons) {
    if (t.done || !mine(t.x, t.z)) continue;
    const ways: [number, number, number][] = [];
    for (const r of list) for (let i = 2; i < r.line.length; i += 2) {
      const ax = r.line[i - 2] - t.x, az = r.line[i - 1] - t.z, bx = r.line[i] - t.x, bz = r.line[i + 1] - t.z, a = -ax * t.uz + az * t.ux, b = -bx * t.uz + bz * t.ux;
      if (a * b > 0 || a === b) continue;
      const k = a / (a - b), o = (ax + (bx - ax) * k) * t.ux + (az + (bz - az) * k) * t.uz, D = r.deck!, f = (i / 2 - 1 + k) / (r.line.length / 2 - 1);
      if (Math.abs(o) < t.wide) ways.push([o - r.half - 0.7, o + r.half + 0.7, D[Math.round(f * (D.length - 1))]]);
    }
    const ax: V = [t.ux, 0, t.uz], g = Math.min(land(Math.max(0, t.x), Math.max(0, t.z)), 2) - 6, road = ways.length ? Math.max(...ways.map((w) => w[2])) : t.h * 0.4, under = (ways.length ? Math.min(...ways.map((w) => w[2])) : road) - 3.5;
    const put = (a: number, b: number, y0: number, y1: number, thick = t.thick) => { if (b - a > 0.3 && y1 - y0 > 0.3) box([t.x + (ax[0] * (a + b)) / 2, (y0 + y1) / 2, t.z + (ax[2] * (a + b)) / 2], [(ax[0] * (b - a)) / 2, 0, (ax[2] * (b - a)) / 2], [0, (y1 - y0) / 2, 0], [-t.uz * thick, 0, t.ux * thick], t.rgb); };
    const W = t.wide, leg = Math.max(2.2, Math.min(W * 0.24, t.stone ? 6 : 4.5));
    if (t.stone) put(-W, W, g, under); else { put(-W, -W + leg, g, under); put(W - leg, W, g, under); put(-W, W, under - 3, under); }
    // Legs stand at both edges, and in any gap between the roads.
    const legs: [number, number][] = [[-W, -W + leg], [W - leg, W]], sorted = [...ways].sort((p, q) => p[0] - q[0]);
    let reach = -W + leg;
    if (t.stone) for (const [a, b] of sorted) { if (a - reach > 1.5 && a > -W + leg + 3) legs.push([reach, a]); reach = Math.max(reach, b); }
    for (const [a, b] of legs) put(a, b, under, t.h);
    const free = t.h - road;
    if (t.stone) put(-W, W, road + free * 0.66, t.h);
    else for (const f of free > 60 ? [0.36, 0.68, 0.95] : [0.5, 0.93]) put(-W, W, road + free * f - free * 0.035, road + free * f + free * 0.035, t.thick * 0.7);
  }
  // Cables hang in a parabola, with a rope down to the road every so often.
  for (const c of cables) {
    const L = Math.hypot(c.x1 - c.x0, c.z1 - c.z0), n = Math.max(6, Math.round(L / 13)), at = (t: number): V => {
      const line = c.y0 + (c.y1 - c.y0) * t, sag = Number.isNaN(c.low) ? (c.y0 - c.y1) * 0.12 : (c.y0 + c.y1) / 2 - c.low;
      return [c.x0 + (c.x1 - c.x0) * t, line - 4 * sag * t * (1 - t), c.z0 + (c.z1 - c.z0) * t];
    };
    for (let i = 0; i < n; i++) {
      const a = at(i / n), b = at((i + 1) / n), o: V = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      if (!mine(o[0], o[2])) continue;
      const d: V = [(b[0] - a[0]) / 2, (b[1] - a[1]) / 2, (b[2] - a[2]) / 2], l = Math.hypot(d[0], d[2]) || 1, r = 0.34, q = Math.hypot(...d);
      box(o, d, [(-d[0] * d[1] * r) / (l * q), (l * r) / q, (-d[2] * d[1] * r) / (l * q)], [(-d[2] / l) * r, 0, (d[0] / l) * r], c.rgb);
      const t = (i + 1) / n, road = c.deck0 + (c.deck1 - c.deck0) * t + (Number.isNaN(c.low) ? 0 : (c.low - 2.5 - (c.deck0 + c.deck1) / 2) * 4 * t * (1 - t)), h = b[1] - road;
      if (h > 1.5) box([b[0], road + h / 2, b[2]], [0.05, 0, 0], [0, h / 2, 0], [0, 0, 0.05], c.rgb);
    }
  }
  return { deck: m.idx.length ? m.done() : null, decks };
}

/** Shares of asphalt, concrete, soil and water on half a thousand points a side; the rest is grass. */
function texture(P: Place, ox: number, oz: number, size: number): Uint8Array {
  const out = new Uint8Array(TEX * TEX * 4), i0 = Math.round((ox / P.size) * PX), j0 = Math.round((oz / P.size) * PX), slot: Record<number, number> = { [ASPHALT]: 0, [CONCRETE]: 1, [SOIL]: 2, [WATER]: 3 };
  void size;
  for (let j = 0; j < TEX; j++) for (let i = 0; i < TEX; i++) { const k = P.cover[(j0 + j) * PX + i0 + i]; if (P.canal?.[(j0 + j) * PX + i0 + i]) out[(j * TEX + i) * 4] = out[(j * TEX + i) * 4 + 3] = 255; else if (k !== GREEN) out[(j * TEX + i) * 4 + slot[k]] = 255; }
  return out;
}
/** Where walls and trees keep the open sky from the ground: their outlines, blurred. */
function closeness(P: Place, ox: number, oz: number, size: number, trees: Float32Array): Uint8Array {
  const n = 256, c = size / n; let a = new Float32Array(n * n);
  for (const b of P.houses) {
    if (b.min > 2.5 || b.h < 1.5) continue;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; const r = b.ring.map((v, i) => (v - (i % 2 ? oz : ox)) / c - 0.5);
    for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
    if (x1 < 0 || z1 < 0 || x0 > n || z0 > n) continue;
    const k = Math.min(1, b.h / 5);
    for (let j = Math.max(0, Math.ceil(z0)); j <= Math.min(n - 1, z1); j++) {
      const xs: number[] = []; for (let i = 0, m = r.length; i < m; i += 2) { const az = r[i + 1], e = (i + 2) % m, bz = r[e + 1]; if (az <= j !== bz <= j) xs.push(r[i] + ((j - az) / (bz - az)) * (r[e] - r[i])); }
      xs.sort((p, q) => p - q);
      for (let i = 1; i < xs.length; i += 2) for (let u = Math.max(0, Math.ceil(xs[i - 1])); u <= Math.min(n - 1, xs[i]); u++) a[j * n + u] = Math.max(a[j * n + u], k);
    }
  }
  for (let t = 0; t < trees.length; t += 6) { const x = trees[t] / c - 0.5, z = trees[t + 2] / c - 0.5, r = Math.max(0.8, (trees[t + 4] * 0.8) / c); for (let j = Math.max(0, Math.floor(z - r)); j <= Math.min(n - 1, z + r); j++) for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(n - 1, x + r); i++) { const d = Math.hypot(i - x, j - z) / r; if (d < 1) a[j * n + i] = Math.max(a[j * n + i], 0.75 * (1 - d * d * 0.6)); } }
  for (let pass = 0; pass < 2; pass++) for (const [s, l] of [[1, n], [n, 1]]) { const b = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * l + i * s; b[k] = (a[k] * 2 + a[i ? k - s : k] + a[i < n - 1 ? k + s : k]) / 4; } a = b; }
  return Uint8Array.from(a, (v) => Math.min(1, v) * 255);
}
function shade(P: Place, cx: number, cy: number): Uint8Array {
  const n = 128 / CUT, out = new Uint8Array((n + 2) ** 2 * 4);
  for (let j = 0; j < n + 2; j++) for (let i = 0; i < n + 2; i++) { const a = Math.max(0, Math.min(127, cx * n + i - 1)), b = Math.max(0, Math.min(127, cy * n + j - 1)); for (let k = 0; k < 3; k++) out[(j * (n + 2) + i) * 4 + k] = P.tint[(b * 128 + a) * 3 + k]; out[(j * (n + 2) + i) * 4 + 3] = P.sand ? P.sand[b * 128 + a] : 0; }
  return out;
}

const rnd = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Trees where the aerial shows a crown: dark, leafy, and as wide as the patch allows. x, y, z, height, radius, kind. */
function plant(P: Place, ox: number, oz: number, size: number, land: (x: number, z: number) => number, edge: (x: number, z: number) => number, houses: House[], lat: number, lon: number): Float32Array {
  const out: number[] = [], wild = W0(lat, lon, land(size / 2, size / 2)), s = PX / P.size, n = TEX, i0 = Math.round(ox * s), j0 = Math.round(oz * s), west = lon < -100, W = waysOf(lat, lon);
  // Close to houses few trees are conifers, and in the heart of a town hardly any.
  const near = new Set<number>(), town = new Set<number>(); if (W) for (const b of houses) { const i = Math.floor(b.cx / 32), j = Math.floor(b.cz / 32); for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const c = (j + v) * 999 + i + u; near.add(c); if (b.h > 13) town.add(c); } }
  const near0 = new Set<number>(); for (const b of houses) { const i = Math.floor(b.cx / 32), j = Math.floor(b.cz / 32); for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) near0.add((j + v) * 999 + i + u); }
  const add = (x: number, z: number, r: number, deep: boolean) => {
    if (edge(x, z) < 0.5) return;
    if (P.cover[Math.max(0, Math.min(PX - 1, Math.round((z + oz) * s))) * PX + Math.max(0, Math.min(PX - 1, Math.round((x + ox) * s)))] === WATER) return; // dark swell is not a tree
    const a = rnd(x, z), palmy = lat < 34.6 && lon < -114 || lat < 28.5 && lon > -83 || lat < 34.05 && lon < -109.8 || lat < 36.6 && lon < -114 || lat < 23, ever = (west ? 0.5 : 0.2) + (lat > 44 ? 0.2 : 0) + (lat > 30 && lat < 36 && lon > -95 ? 0.25 : 0);
    const southern = lon > -97 && lat < (lon > -79 ? 37.5 : 35.3);
    const lone = wild && !near0.has(Math.floor(z / 32) * 999 + Math.floor(x / 32)), kind = lone && lon < -102 ? (r > 3.3 ? wild.wide : wild.small) || (rnd(z, x) < 0.12 && lat > 40 ? 1 : 0) : W ? (a < W.palm && r < 3 ? 2 : rnd(z, x) < W.ever * (W.mild ? 1 : town.has(Math.floor(z / 32) * 999 + Math.floor(x / 32)) ? 0.04 : near.has(Math.floor(z / 32) * 999 + Math.floor(x / 32)) ? 0.3 : 1) ? (W.mild ? 4 : 1) : 0) : palmy ? (r < 2.3 && a < 0.45 ? 2 : 4) : lat < 31 ? (a < 0.6 ? 4 : southern ? 7 : 1) : deep && a < ever + 0.3 || a < ever * 0.5 ? (southern ? 7 : 1) : 0;
    const h = kind === 3 ? 2.2 + r * 0.9 + a * 1.4 : kind === 2 ? 8 + a * 9 : kind === 7 ? 9 + r * 2 + a * 7 : kind === 1 ? 5 + r * 2.3 + a * 5 : 3.2 + r * 1.75 + a * 2.5;
    if (P.high) { let top = 0; const u = Math.round((x + ox) * s), v = Math.round((z + oz) * s), e = Math.max(1, Math.round(r * s * 0.6)); for (let b = -e; b <= e; b++) for (let a = -e; a <= e; a++) if (u + a >= 0 && v + b >= 0 && u + a < PX && v + b < PX) top = Math.max(top, P.high[(v + b) * PX + u + a]); if (top > 2 && top < 70) { const k = Math.max(top, r * 1.25) * (0.95 + a * 0.12); out.push(x, land(x, z), z, k, kind === 2 ? Math.min(r, 2) : r, kind); return; } }
    out.push(x, land(x, z), z, h, kind === 2 ? Math.min(r, 2) : r, kind);
  };
  /** Low plants and boulders where the aerial shows them, of the kinds that grow at this height. */
  const shrubs = () => {
    if (!P.brush || !wild) return;
    const here: number[] = [], B1 = P.brush, trod = new Set<number>();
    for (let i = 0; i < B1.length; i += 3) if (B1[i] >= i0 && B1[i + 1] >= j0 && B1[i] < i0 + n && B1[i + 1] < j0 + n) here.push(i);
    here.sort((a, b) => B1[b + 2] - B1[a + 2]); here.length = Math.min(here.length, 2600);
    for (const p of P.paths) for (let i = 2; i < p.line.length; i += 2) { const L = Math.hypot(p.line[i] - p.line[i - 2], p.line[i + 1] - p.line[i - 1]), k = Math.ceil(L) || 1; for (let q = 0; q <= k; q++) { const x = p.line[i - 2] + ((p.line[i] - p.line[i - 2]) * q) / k - ox, z = p.line[i - 1] + ((p.line[i + 1] - p.line[i - 1]) * q) / k - oz; if (x > -2 && z > -2 && x < size + 2 && z < size + 2) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) trod.add((Math.floor(z) + b) * 4096 + Math.floor(x) + a); } }
    // Sagebrush, grass and creosote are too small for the picture. They fill open ground in drifts, except where it is pale and bare.
    const seen = here.length, extra: number[] = [];
    if (lon < -102 && wild.low[0][0] < 12) for (let k = 0; k < 2600 && seen + extra.length / 3 < 2900; k++) {
      const u = Math.floor(rnd(k, ox + 1) * n), v = Math.floor(rnd(oz + 3, k) * n), i = (j0 + v) * PX + i0 + u, q = (((j0 + v) >> 4) * 128 + ((i0 + u) >> 4)) * 3, l = P.tint[q] * 0.3 + P.tint[q + 1] * 0.59 + P.tint[q + 2] * 0.11;
      if (P.cover[i] !== SOIL || l > 158 || near0.has(Math.floor(v / s / 32) * 999 + Math.floor(u / s / 32)) || Math.sin(u * 0.021 + v * 0.013) + Math.sin(v * 0.027 - u * 0.009) < -0.5) continue;
      extra.push(i0 + u, j0 + v, 0.04);
    }
    const B0 = P.brush, B = new Float32Array(here.length * 3 + extra.length); here.forEach((i, k) => { B[k * 3] = B0[i]; B[k * 3 + 1] = B0[i + 1]; B[k * 3 + 2] = B0[i + 2]; }); B.set(extra, here.length * 3);
    for (let i = 0; i < B.length; i += 3) {
      const u = B[i] - i0 + 0.5, v = B[i + 1] - j0 + 0.5, x = u / s, z = v / s, a = rnd(B[i], B[i + 1]), b = rnd(B[i + 1], B[i]);
      if (edge(x, z) < 1 || trod.has(Math.floor(z) * 4096 + Math.floor(x))) continue;
      const at = B[i + 1] * PX + B[i]; if ([0, -3, 3, -3 * PX, 3 * PX].some((o) => P.cover[at + o] === WATER)) continue;
      const y = land(x, z), slope = Math.hypot(land(x + 2, z) - y, land(x, z + 2) - y) / 2;
      if (slope > 1.15) continue;
      let r = 0.55 + Math.min(1, B[i + 2] * 1.7) * 0.75 + a * 0.35, q = (Math.floor((v + j0) / 16) * 128 + Math.floor((u + i0) / 16)) * 3;
      if (P.cover[B[i + 1] * PX + B[i]] === SOIL && b < 0.04 + slope * 0.5) { const w = 0.8 + a * 0.35, R = r * (0.6 + b * 1.4); out.push(x, y, z, R * (0.7 + a * 0.6), R, 13 + ((Math.min(63, (P.tint[q] * w) >> 2) << 12) | (Math.min(63, (P.tint[q + 1] * w) >> 2) << 6) | Math.min(63, (P.tint[q + 2] * w) >> 2)) / 262144); continue; }
      if (slope < 0.5 && wild.tall && a < wild.tall[1]) { const t = wild.tall[0]; out.push(x, y, z, t === 5 ? 3 + b * 8 : 2.5 + b * 5, t === 5 ? 0.9 + b * 0.5 : 1.4 + b * 1.8, t); continue; }
      if (slope < 0.8 && wild.small === 3 && r > 1.12 && b < 0.6) { out.push(x, y, z, 1.7 + b * 3, r * 1.05, 3); continue; }
      let c = b, kind = wild.low[0][0]; for (const [k, share] of wild.low) if ((c -= share) < 0) { kind = k; break; }
      if (kind === 10) r = Math.min(r, 0.85);
      const h = kind === 15 ? 2.6 + a * 2 : kind === 14 ? r * (1 + a) : kind === 11 ? r * (0.95 + a * 0.5) : kind === 16 ? 0.35 + a * 0.35 : kind === 12 ? r * (0.6 + a * 0.6) : r * (0.55 + a * 0.3);
      out.push(x, y, z, h, kind === 16 ? r * 0.5 : kind === 14 ? r * 0.7 : r, kind);
    }
  };
  for (const t of P.spots) if (t.kind === "tree" && t.x >= ox && t.z >= oz && t.x < ox + size && t.z < oz + size) if (t.name === "cypress") out.push(t.x - ox, land(t.x - ox, t.z - oz), t.z - oz, 4.6 + rnd(t.x, t.z), 0.9, 7); else add(t.x - ox, t.z - oz, 2.6 + rnd(t.x, t.z) * 1.6, false);
  if (P.tree) {
    // How much of the disc around a point is crown, from running totals.
    const w = n + 1, sum = new Int32Array(w * w), used = new Uint8Array(n * n), T = (i: number, j: number) => P.tree![(j0 + j) * PX + i0 + i];
    const hit = new Uint8Array(n * n);
    for (const b of houses) { let x0 = 1e9, x1 = 0, z0 = 1e9, z1 = 0; for (let i = 0; i < b.ring.length; i += 2) { x0 = Math.min(x0, b.ring[i]); x1 = Math.max(x1, b.ring[i]); z0 = Math.min(z0, b.ring[i + 1]); z1 = Math.max(z1, b.ring[i + 1]); } for (let j = Math.max(0, Math.floor(z0 * s)); j <= Math.min(n - 1, z1 * s); j++) for (let i = Math.max(0, Math.floor(x0 * s)); i <= Math.min(n - 1, x1 * s); i++) if (within(b.ring, (i + 0.5) / s, (j + 0.5) / s)) hit[j * n + i] = 1; }
    for (const g of oldFloors(P.x, P.y, P.size)) if (g.clear) { const r = g.ring.map((v, q) => v - (q % 2 ? oz : ox)); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (within(r, (i + 0.5) / s, (j + 0.5) / s)) hit[j * n + i] = 1; }
    for (let j = 0; j < n; j++) for (let i = 0, r = 0; i < n; i++) { r += T(i, j) && !hit[j * n + i] ? 1 : 0; sum[(j + 1) * w + i + 1] = sum[j * w + i + 1] + r; }
    const share = (i: number, j: number, r: number) => { const a = Math.max(0, i - r), b = Math.min(n, i + r + 1), c = Math.max(0, j - r), d = Math.min(n, j + r + 1); return (sum[d * w + b] - sum[c * w + b] - sum[d * w + a] + sum[c * w + a]) / ((b - a) * (d - c)); };
    const woods = share(n >> 1, n >> 1, n >> 1) > 0.45;
    for (const r of woods ? [5, 4, 3, 2] : [6, 5, 4, 3, 2, 1]) for (let j = r; j < n - r; j += 1) for (let i = r + (j % 2); i < n - r; i += 2) {
      if (used[j * n + i] || hit[j * n + i] || !T(i, j) || share(i, j, r) < (r === 1 ? 1 : 0.86)) continue;
      const q = Math.round(r * (woods ? 1.7 : 1.45));
      let clash = false;
      for (const [a, b] of [[q, 0], [-q, 0], [0, q], [0, -q]]) { const u = i + a, v = j + b; if (u >= 0 && v >= 0 && u < n && v < n && used[v * n + u] === 1 && rnd(i, j) < 0.7) { clash = true; break; } }
      if (clash) continue;
      for (let b = Math.max(0, j - q); b <= Math.min(n - 1, j + q); b++) for (let a = Math.max(0, i - q); a <= Math.min(n - 1, i + q); a++) if ((a - i) ** 2 + (b - j) ** 2 <= q * q) used[b * n + a] = 1;
      add((i + 0.5) / s, (j + 0.5) / s, (r + 0.6) / s * 1.12, woods);
      if (out.length > 6 * 2600) { shrubs(); return Float32Array.from(out); }
    }
  }
  shrubs();
  return Float32Array.from(out);
}
