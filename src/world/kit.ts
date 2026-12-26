import * as THREE from "three";
import { finish, Mat, type Finish, type MeshBuilder, type V2, type V3 } from "../render/mesh";
import { WallPen, type GlassBuilder, type Look, type Opening } from "./facade";
import type { Hero } from "./heroes";

/**
 * A small kit for landmark buildings redrawn from photographs. Each one is laid out in its own frame: `u` along
 * `yaw`, `v` a quarter turn clockwise from it (both in metres on the ground), heights above the ground floor.
 * Walls are named by the way they face: "+u", "-u", "+v", "-v".
 */
export type Way = "+u" | "-u" | "+v" | "-v";
/** `at` is the plan coordinate along the wall, `y` the sill above the floor. A "panel" is a flat board or shutter, a "gap" a dark void. */
export interface Hole { at: number; y: number; w: number; h: number; kind?: Opening["kind"] | "panel" | "gap"; shutters?: boolean; fill?: Finish; panes?: Opening["panes"] }
export interface Block {
  u: [number, number]; v: [number, number];
  /** Roof line across the block, [position, height]; across `v` unless `ridge` is "v". */
  roof: V2[]; ridge?: "u" | "v";
  wall: Finish; /** another finish below a height */ base?: [number, Finish]; /** and above one */ gable?: [number, Finish];
  open?: Partial<Record<Way, Hole[]>>; /** walls left out, for porches and where blocks meet */ skip?: Way[];
  /** how far the roof runs past the eaves and the gables */ eave?: number; verge?: number;
  /** the walls start here instead of below ground */ from?: number; cover?: Finish; upright?: boolean;
}

const DARK = finish(Mat.Plain, "#15140f");
const above = (poly: V2[], h: number, keep: 1 | -1): V2[] => poly.flatMap((p, i) => {
  const q = poly[(i + 1) % poly.length], a = (p[1] - h) * keep, b = (q[1] - h) * keep, out: V2[] = a >= 0 ? [p] : [];
  if (a * b < 0) out.push([p[0] + ((q[0] - p[0]) * a) / (a - b), h]);
  return out;
});

export class Plan {
  constructor(readonly x: number, readonly z: number, readonly yaw: number, readonly floor: number, private m: MeshBuilder, private g: GlassBuilder, readonly near: boolean, readonly look: Look, readonly cover: Finish) {}
  private get c() { return Math.cos((this.yaw * Math.PI) / 180); }
  private get s() { return Math.sin((this.yaw * Math.PI) / 180); }
  at(u: number, v: number, h: number): V3 { return [this.x + u * this.c - v * this.s, this.floor + h, this.z + u * this.s + v * this.c]; }
  dir(way: Way): V3 { const k = way[0] === "+" ? 1 : -1; return way[1] === "u" ? [this.c * k, 0, this.s * k] : [-this.s * k, 0, this.c * k]; }

  box(u: number, v: number, h: number, du: number, dh: number, dv: number, f: Finish, skip = ""): void { this.m.box(this.at(u, v, h), this.dir("+u"), this.dir("+v"), du, dh, dv, f, skip); }
  post(u: number, v: number, h0: number, h1: number, w: number, f: Finish): void { this.box(u, v, h0, w, h1 - h0, w, f); }
  chimney(u: number, v: number, h0: number, h1: number, du: number, dv: number, f: Finish): void { this.box(u, v, h0, du, h1 - h0, dv, f); this.box(u, v, h1 - 0.22, du + 0.12, 0.14, dv + 0.12, f); }

  /** Turned work: columns, domes, urns. Profile is [radius, height above the floor]. */
  lathe(u: number, v: number, profile: V2[], f: Finish, seg = 16): void { this.m.lathe(this.at(u, v, 0), profile, f, this.near ? seg : Math.min(seg, 10)); }

  /** Another frame on the same site: its own origin (given in this one) and turned by `by` degrees. */
  turn(u: number, v: number, by: number): Plan { const o = this.at(u, v, 0); return new Plan(o[0], o[2], this.yaw + by, this.floor, this.m, this.g, this.near, this.look, this.cover); }
  /** The frame of a wall running from a to b with the outside on the right hand of someone walking it on a map: use its "+v" face. */
  side(a: V2, b: V2): Plan { return this.turn(a[0], a[1], (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI); }
  /** A free quad, both faces, corners as [u, v, height]. */
  sheet(a: V3, b: V3, c: V3, d: V3, f: Finish): void { this.both(this.at(...a), this.at(...b), this.at(...c), this.at(...d), f); }
  /** A level deck over a polygon. */
  deck(ring: V2[], h: number, f: Finish): void { this.m.poly(ring.map(([u, v]) => { const q = this.at(u, v, 0); return [q[0], q[2]]; }), [], () => this.floor + h, f); }

  /** A hipped roof over a rectangle, its ridge along the longer side. */
  hip(u0: number, u1: number, v0: number, v1: number, eave: number, top: number, f: Finish): void {
    const w = u1 - u0, d = v1 - v0, k = Math.min(w, d) / 2, long = w > d, um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
    const A = long ? this.at(u0 + k, vm, top) : this.at(um, v0 + k, top), B = long ? this.at(u1 - k, vm, top) : this.at(um, v1 - k, top);
    const [nw, ne, se, sw] = [this.at(u0, v0, eave), this.at(u1, v0, eave), this.at(u1, v1, eave), this.at(u0, v1, eave)];
    if (long) { this.m.quad(sw, se, B, A, f); this.m.quad(ne, nw, A, B, f); this.m.tri(nw, sw, A, f); this.m.tri(se, ne, B, f); }
    else { this.m.quad(se, ne, A, B, f); this.m.quad(nw, sw, B, A, f); this.m.tri(ne, nw, A, f); this.m.tri(sw, se, B, f); }
  }

  /** The inside of a passage running along `v`, under a line of [u, height]. */
  tunnel(line: V2[], v0: number, v1: number, f: Finish): void {
    for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]]; this.both(this.at(a[0], v0, a[1]), this.at(a[0], v1, a[1]), this.at(b[0], v1, b[1]), this.at(b[0], v0, b[1]), f); }
  }

  /** A slice of a disc standing on a wall face; angles run from the right hand side seen from outside. */
  disc(way: Way, d: number, at: number, y: number, r: number, f: Finish, a0 = 0, a1 = Math.PI * 2): void {
    const isU = way[1] === "u", k = way === "+v" || way === "-u" ? 1 : -1, n = Math.max(1, Math.round((a1 - a0) / 0.32));
    const q = (a: number): V3 => { const s = at + Math.cos(a) * r * k, h = y + Math.sin(a) * r; return isU ? this.at(d, s, h) : this.at(s, d, h); }, c: V3 = isU ? this.at(d, at, y) : this.at(at, d, y);
    for (let i = 0; i < n; i++) this.m.tri(c, q(a0 + ((a1 - a0) * i) / n), q(a0 + ((a1 - a0) * (i + 1)) / n), f);
  }

  /** The arched band over a ring of `n` columns. */
  arcade(u: number, v: number, r: number, n: number, spring: number, top: number, f: Finish): void {
    const s = 6, at = (a: number, h: number) => this.at(u + Math.cos(a) * r, v + Math.sin(a) * r, h), rise = (t: number) => spring + Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) * (top - spring) * 0.82;
    for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) {
      const a = ((i + j / s) / n) * Math.PI * 2, b = ((i + (j + 1) / s) / n) * Math.PI * 2;
      this.both(at(a, rise(j / s)), at(b, rise((j + 1) / s)), at(b, top), at(a, top), f);
    }
  }

  /** A flat wall `d` along its own axis. Outline and holes are [plan coordinate, height]. */
  wall(way: Way, d: number, outline: V2[], f: Finish, holes: Hole[] = [], upright = false, look = this.look): void {
    const isU = way[1] === "u", k = way === "+v" || way === "-u" ? 1 : -1; // which way the plan coordinate runs, seen from outside
    const xs = outline.map((p) => p[0]), lo = Math.min(...xs), hi = Math.max(...xs), start = k > 0 ? lo : hi, n = this.dir(way), len = hi - lo;
    const o = isU ? this.at(d, start, -this.floor) : this.at(start, d, -this.floor), r = this.dir(isU ? (k > 0 ? "+v" : "-v") : k > 0 ? "+u" : "-u");
    const pen = new WallPen(this.m, this.g, o, r, n, len, this.near, Math.abs(d * 0.137 + lo * 0.31) % 1, look), X = (a: number) => (a - start) * k;
    const flat = (q: Hole) => q.kind === "panel" || q.kind === "gap";
    const cut = this.near ? holes.filter((q) => q.kind !== "panel") : [];
    const line = outline.map(([a, h]) => new THREE.Vector2(X(a), h)), rings = cut.map((q) => { const l = X(q.at) - q.w / 2, e = l + q.w; return [[l, q.y], [e, q.y], [e, q.y + q.h], [l, q.y + q.h]].map(([a, h]) => new THREE.Vector2(a, h)); });
    const pts = [line, ...rings].flat(), base = this.m.pos.length / 3;
    for (const p of pts) this.m.vert(pen.p(p.x, this.floor + p.y), n, upright ? p.y : p.x, upright ? p.x : p.y, f);
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(line, rings)) {
      const [A, B, C] = [pts[a], pts[b], pts[c]], left = (B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y) > 0;
      if (left) this.m.idx.push(base + a, base + b, base + c); else this.m.idx.push(base + a, base + c, base + b);
    }
    for (const q of holes) {
      const l = X(q.at) - q.w / 2, e = l + q.w, y = this.floor + q.y, t = y + q.h;
      if (q.kind === "panel") { // boards on the face, framed
        if (this.near) pen.block(l, y, e, t, 0, 0.05, q.fill ?? look.door); else pen.rect(l, y, e, t, q.fill ?? look.door, 0.05);
      } else if (q.kind === "gap") {
        if (!this.near) pen.rect(l, y, e, t, q.fill ?? DARK, 0.03);
        else { const D = -0.35; pen.rect(l, y, e, t, q.fill ?? DARK, D); for (const [a, b, c, g] of [[l, y, l, t], [e, t, e, y], [l, t, e, t], [e, y, l, y]]) this.m.quad(pen.p(a, b, D), pen.p(c, g, D), pen.p(c, g), pen.p(a, b), f); }
      } else {
        const at: Opening = { at: X(q.at), sill: q.y, w: q.w, h: q.h, kind: q.kind ?? "window", shutters: q.shutters, panes: q.panes };
        if (this.near) pen.opening(at, l, e, y, t, look, f); else pen.sketch(at, { y0: this.floor, y1: this.floor + 99, open: [] }, look);
      }
      if (flat(q)) continue;
    }
  }

  block(b: Block): void {
    const [u0, u1] = b.u, [v0, v1] = b.v, turn = b.ridge === "v", [p0, p1] = turn ? b.u : b.v, line = b.roof, from = b.from ?? -2.2;
    const h = (p: number) => { for (let i = 1; i < line.length; i++) if (p <= line[i][0] || i === line.length - 1) { const [a, c] = [line[i - 1], line[i]]; return a[1] + ((c[1] - a[1]) * (p - a[0])) / (c[0] - a[0]); } return 0; };
    const sides: [Way, number, V2[]][] = [], rect = (a: number, c: number, t: number): V2[] => [[a, from], [c, from], [c, t], [a, t]];
    const end: V2[] = [[p0, from], [p1, from], [p1, h(p1)], ...line.filter((q) => q[0] > p0 + 0.01 && q[0] < p1 - 0.01).reverse(), [p0, h(p0)]];
    if (turn) sides.push(["+v", v1, end], ["-v", v0, end], ["+u", u1, rect(v0, v1, h(u1))], ["-u", u0, rect(v0, v1, h(u0))]);
    else sides.push(["+u", u1, end], ["-u", u0, end], ["+v", v1, rect(u0, u1, h(v1))], ["-v", v0, rect(u0, u1, h(v0))]);
    for (const [way, d, shape] of sides) {
      if (b.skip?.includes(way)) continue;
      const layers: [V2[], Finish][] = [];
      let rest = shape;
      if (b.base) { layers.push([above(rest, b.base[0], -1), b.base[1]]); rest = above(rest, b.base[0], 1); }
      if (b.gable) { layers.push([above(rest, b.gable[0], 1), b.gable[1]]); rest = above(rest, b.gable[0], -1); }
      layers.push([rest, b.wall]);
      for (const [poly, f] of layers) {
        if (poly.length < 3) continue;
        const ys = poly.map((q) => q[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
        if (y1 - y0 < 0.02) continue;
        this.wall(way, d, poly, f, b.open?.[way]?.filter((q) => q.y + q.h / 2 > y0 && q.y + q.h / 2 <= y1), b.upright && f === b.wall);
      }
    }
    if (line.length < 2) return;
    const ev = b.eave ?? 0.3, vg = b.verge ?? 0.25, [a0, a1] = turn ? [v0 - vg, v1 + vg] : [u0 - vg, u1 + vg], f = b.cover ?? this.cover;
    const P = (p: number, a: number, y: number) => (turn ? this.at(p, a, y) : this.at(a, p, y));
    const first = line[0], last = line[line.length - 1], slope = (i: number, j: number) => (line[j][1] - line[i][1]) / (line[j][0] - line[i][0]);
    const run: V2[] = [[first[0] - ev, first[1] - ev * slope(0, 1)], ...line.slice(1, -1), [last[0] + ev, last[1] + ev * slope(line.length - 2, line.length - 1)]];
    for (let i = 0; i < run.length - 1; i++) {
      const [p, y] = run[i], [q, z] = run[i + 1], up = 0.06, lo = -0.1, T = this.look.trim;
      const face = (A: V3, B: V3, C: V3, D: V3, g: Finish, sky: boolean) => { // wound to face up or down whichever way the plan turns
        const n = (B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2]) > 0;
        if (n === sky) this.m.quad(A, B, C, D, g); else this.m.quad(B, A, D, C, g);
      };
      const low = y <= z; // start from the eave so that the courses run level
      if (low) face(P(p, a0, y + up), P(p, a1, y + up), P(q, a1, z + up), P(q, a0, z + up), f, true); else face(P(q, a0, z + up), P(q, a1, z + up), P(p, a1, y + up), P(p, a0, y + up), f, true);
      face(P(p, a0, y + lo), P(p, a1, y + lo), P(q, a1, z + lo), P(q, a0, z + lo), T, false);
      for (const a of [a0, a1]) { const [A, B, C, D] = [P(p, a, y + lo), P(q, a, z + lo), P(q, a, z + up), P(p, a, y + up)]; this.m.quad(A, B, C, D, T); this.m.quad(B, A, D, C, T); }
      if (i === 0) this.both(P(p, a0, y + lo), P(p, a1, y + lo), P(p, a1, y + up), P(p, a0, y + up), T);
      if (i === run.length - 2) this.both(P(q, a0, z + lo), P(q, a1, z + lo), P(q, a1, z + up), P(q, a0, z + up), T);
    }
  }
  private both(a: V3, b: V3, c: V3, d: V3, f: Finish): void { this.m.quad(a, b, c, d, f); this.m.quad(b, a, d, c, f); }

  /** A picket fence or a railing between two points. */
  rail(u0: number, v0: number, u1: number, v1: number, h: number, top: number, f: Finish): void {
    const l = Math.hypot(u1 - u0, v1 - v0), a = this.at(u0, v0, 0), b = this.at(u1, v1, 0), r: V3 = [(b[0] - a[0]) / l, 0, (b[2] - a[2]) / l], d: V3 = [-r[2], 0, r[0]], mid = (y: number): V3 => [(a[0] + b[0]) / 2, this.floor + y, (a[2] + b[2]) / 2];
    this.m.box(mid(h + top - 0.08), r, d, l, 0.08, 0.08, f, ""); this.m.box(mid(h + 0.12), r, d, l, 0.06, 0.05, f, "");
    if (this.near) for (let t = 0.12; t < l; t += 0.24) this.m.box([a[0] + r[0] * t, this.floor + h + 0.12, a[2] + r[2] * t], r, d, 0.035, top - 0.18, 0.035, f, "bu");
  }
}

/** A landmark drawn wholly by `draw`; `solid` lists the footprints that stop a walker, as [u0, u1, v0, v1, height]. */
export function redrawn(x: number, z: number, yaw: number, floor: number, look: Look, cover: Finish, solid: [number, number, number, number, number][], draw: (p: Plan) => void): Hero {
  const c = Math.cos((yaw * Math.PI) / 180), s = Math.sin((yaw * Math.PI) / 180), at = (u: number, v: number) => [Math.round((x + u * c - v * s) * 100), Math.round((z + u * s + v * c) * 100)];
  return {
    bare: true,
    parts: solid.map(([u0, u1, v0, v1, h]) => ({ p: [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)].flat(), y: floor - 1, g: floor, t: "flat" as const, e: floor + h, r: floor + h })),
    build: (m, g, near) => draw(new Plan(x, z, yaw, floor, m, g, near, look, cover)),
  };
}
