import * as THREE from "three";
import { clamp, hash } from "../geo";
import { glassMaterial, surfaceMaterial } from "../render/materials";
import { finish, Mat, MeshBuilder, rgb, type Finish, type V2, type V3 } from "../render/mesh";
import { GlassBuilder, WallPen, type Band, type Look, type Opening } from "./facade";
import { bandsOf, dressWall, HEROES, wallOf, type Hero } from "./heroes";
import { signMesh } from "./signs";

/** One roofed volume from tools/buildings.py. Complex buildings are several of these with one id. */
export interface Part {
  id: string; p: number[]; y: number; t: "flat" | "shed" | "gable" | "hip"; a: number; e: number; r: number; f: number[];
  ax?: number; m?: number; n?: number; name?: string; rc?: string; c?: string;
}

export interface Solid {
  part: Part; ring: V2[]; planes: [number, number, number][]; seed: number; cx: number; cz: number; area: number; town: boolean; hero?: Hero; /** carries the building's extra pieces */ first?: boolean;
}

const CHUNK = 128;
const NEAR = matchMedia("(pointer: coarse)").matches ? 55 : 85;

export class Buildings {
  readonly group = new THREE.Group();
  readonly solids: Solid[] = [];
  private chunks: { x: number; z: number; r: number; solids: Solid[]; far?: THREE.Group; near?: THREE.Group }[] = [];
  private wall = surfaceMaterial();
  private glass = glassMaterial();

  addTile(parts: Part[]): Solid[] {
    // Where the real massing is known from photos it replaces the shapes fitted to the lidar.
    const known = new Set<string>();
    const list = parts.flatMap((p) => {
      const own = HEROES[p.id]?.parts;
      if (!own) return [p];
      if (known.has(p.id)) return [];
      known.add(p.id);
      return own.map((q): Part => ({ ...q, id: p.id, a: 0, f: q.p.map(() => 0), rc: p.rc }));
    });
    const fresh = list.map(solid);
    const drawn = new Set<string>();
    for (const s of fresh) if (s.hero?.build && !drawn.has(s.part.id)) { s.first = true; drawn.add(s.part.id); }
    const map = new Map<string, Solid[]>();
    for (const s of fresh) {
      this.solids.push(s);
      const k = `${Math.floor(s.cx / CHUNK)},${Math.floor(s.cz / CHUNK)}`;
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(s);
    }
    for (const list of map.values()) {
      const x = list.reduce((a, s) => a + s.cx, 0) / list.length;
      const z = list.reduce((a, s) => a + s.cz, 0) / list.length;
      this.chunks.push({ x, z, r: Math.max(...list.map((s) => Math.hypot(s.cx - x, s.cz - z) + Math.sqrt(s.area))), solids: list });
    }
    this.grid = null;
    return fresh;
  }

  /** Visits roof heights on a grid. */
  each(s: Solid, step: number, put: (x: number, z: number, y: number) => void): void {
    const xs = s.ring.map((p) => p[0]), zs = s.ring.map((p) => p[1]);
    for (let x = Math.ceil(Math.min(...xs) / step) * step; x <= Math.max(...xs); x += step)
      for (let z = Math.ceil(Math.min(...zs) / step) * step; z <= Math.max(...zs); z += step) if (inside(s.ring, x, z)) put(x, z, top(s, x, z));
  }

  /** Slides a circle along walls. */
  resolve(p: { x: number; z: number }, radius: number): void {
    for (const s of this.near(p.x, p.z)) {
      const n = s.ring.length;
      let best = Infinity, bx = 0, bz = 0;
      for (let i = 0; i < n; i++) {
        const a = s.ring[i], b = s.ring[(i + 1) % n];
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const t = clamp(((p.x - a[0]) * dx + (p.z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        const qx = a[0] + dx * t, qz = a[1] + dz * t, d = Math.hypot(p.x - qx, p.z - qz);
        if (d < best) { best = d; bx = qx; bz = qz; }
      }
      const within = inside(s.ring, p.x, p.z);
      if (!within && best >= radius) continue;
      const k = (within ? -1 : 1) / (best || 1e-6);
      const ux = (p.x - bx) * k, uz = (p.z - bz) * k;
      p.x = bx + ux * radius; p.z = bz + uz * radius;
    }
  }

  private grid: Map<string, Solid[]> | null = null;
  private near(x: number, z: number): Solid[] {
    if (!this.grid) {
      this.grid = new Map();
      for (const s of this.solids) {
        const xs = s.ring.map((p) => p[0]), zs = s.ring.map((p) => p[1]);
        for (let i = Math.floor((Math.min(...xs) - 1) / 16); i <= Math.floor((Math.max(...xs) + 1) / 16); i++)
          for (let j = Math.floor((Math.min(...zs) - 1) / 16); j <= Math.floor((Math.max(...zs) + 1) / 16); j++) {
            const k = `${i},${j}`;
            const c = this.grid.get(k);
            if (c) c.push(s); else this.grid.set(k, [s]);
          }
      }
    }
    return this.grid.get(`${Math.floor(x / 16)},${Math.floor(z / 16)}`) ?? [];
  }

  update(x: number, z: number, budget: number): void {
    const order = this.chunks.map((c) => ({ c, d: Math.hypot(c.x - x, c.z - z) - c.r })).sort((a, b) => a.d - b.d);
    for (const { c, d } of order) {
      const near = d < NEAR || (!!c.near?.visible && d < NEAR * 1.15);
      if (near && !c.near && budget-- > 0) this.group.add((c.near = this.bake(c.solids, true)));
      else if (!near && !c.far && budget-- > 0) this.group.add((c.far = this.bake(c.solids, false)));
      const useNear = near ? !!c.near : !c.far && !!c.near;
      if (c.near) c.near.visible = useNear;
      if (c.far) c.far.visible = !useNear;
      if (c.near && d > NEAR * 3) { // give memory back once well away
        c.near.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        this.group.remove(c.near);
        c.near = undefined;
      }
    }
  }

  private bake(list: Solid[], near: boolean): THREE.Group {
    const m = new MeshBuilder();
    const g = new GlassBuilder();
    for (const s of list) { build(s, m, g, near); if (s.first) s.hero!.build!(m, g, near); }
    const out = new THREE.Group();
    const a = new THREE.Mesh(m.geometry(), this.wall);
    a.castShadow = a.receiveShadow = true;
    out.add(a);
    const words = near ? signMesh(m) : null;
    if (words) out.add(words);
    if (g.idx.length) {
      const b = new THREE.Mesh(g.geometry(), this.glass);
      b.castShadow = b.receiveShadow = true;
      out.add(b);
    }
    return out;
  }
}

/** Every roof here is the lower envelope of a few planes: y = min(a·x + b·z + c). */
function solid(part: Part): Solid {
  const ring: V2[] = [];
  for (let i = 0; i < part.p.length; i += 2) ring.push([part.p[i] / 100, part.p[i + 1] / 100]);
  const ca = Math.cos(part.a), sa = Math.sin(part.a);
  const U = ring.map(([x, z]) => x * ca + z * sa);
  const V = ring.map(([x, z]) => -x * sa + z * ca);
  const uAx: V2 = [ca, sa], vAx: V2 = [-sa, ca];
  const [T, tA, O, oA] = part.ax === 1 ? [U, uAx, V, vAx] : [V, vAx, U, uAx];
  const t0 = Math.min(...T), t1 = Math.max(...T), o0 = Math.min(...O), o1 = Math.max(...O), w = t1 - t0;
  const rise = part.r - part.e;
  const planes: [number, number, number][] = [];
  const slope = (ax: V2, k: number, from: number) => planes.push([ax[0] * k, ax[1] * k, part.e - k * from]);
  if (part.t === "flat") planes.push([0, 0, part.e]);
  else if (part.t === "shed") slope(tA, rise / w, t0);
  else {
    const mid = part.m ?? 0.5;
    slope(tA, rise / (mid * w), t0);
    slope(tA, -rise / ((1 - mid) * w), t1);
    if (part.t === "hip") { slope(oA, rise / (w / 2), o0); slope(oA, -rise / (w / 2), o1); }
  }
  let area = 0, cx = 0, cz = 0;
  ring.forEach(([x, z], i) => { const [a, b] = ring[(i + 1) % ring.length]; area += x * b - a * z; cx += x; cz += z; });
  let seed = 0;
  for (const c of part.id) seed = (seed * 31 + c.charCodeAt(0)) | 0;
  cx /= ring.length; cz /= ring.length;
  return { part, ring, planes, seed, cx, cz, area: Math.abs(area) / 2, town: Math.abs(cx) < 330 && cz > -330 && cz < 420, hero: HEROES[part.id] };
}

const top = (s: Solid, x: number, z: number) => Math.min(...s.planes.map((p) => p[0] * x + p[1] * z + p[2]));

function inside(ring: V2[], x: number, z: number): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
  }
  return hit;
}

function clip(poly: V2[], a: number, b: number, c: number): V2[] { // keep a·x + b·z + c <= 0
  const out: V2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const dp = a * p[0] + b * p[1] + c, dq = a * q[0] + b * q[1] + c;
    if (dp <= 0) out.push(p);
    if (dp < 0 !== dq < 0 && dp !== dq) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return out;
}

const BRICKS = ["#8a5546", "#7d4f43", "#945f4c", "#9c6a55", "#744a40", "#8b594c"];
const SIDING = ["#e4e0d4", "#efece2", "#d9d2bd", "#c3cbc8", "#a9b6b4", "#d8c9a4", "#b7b9ae", "#8d9ba0"];
const TRIMS = ["#ece8dc", "#e7e2d2", "#3c4a41", "#5b2f2a", "#dcd6c6"];
const DOORS = ["#5a2321", "#27403a", "#1f2a3a", "#6a4a2c", "#2c2c2c", "#7b2d26"];
const SHOPS = ["#2d4438", "#33302c", "#5a2622", "#26364a", "#e5e0d0", "#4d3b28"];
const pick = <T,>(list: T[], h: number): T => list[Math.floor(h * list.length) % list.length];

function style(s: Solid): Look {
  const h = (k: number) => hash(s.seed, k);
  const big = s.area > 650;
  const shed = s.area < 50 && s.part.e - s.part.y < 4;
  const brick = big || h(1) < (s.town ? 0.68 : 0.36);
  const trim = finish(Mat.Plain, brick ? pick(TRIMS, h(2)) : "#eeebe2");
  const painted = brick && !big && h(9) < 0.16;
  return {
    wall: brick ? painted ? finish(Mat.PaintedBrick, pick(["#e2ddcf", "#c9b9a0", "#a7a89c"], h(3))) : finish(Mat.Brick, pick(BRICKS, h(3))) : h(4) < 0.12 ? finish(Mat.Plaster, "#d5ccb8") : finish(Mat.Clapboard, pick(SIDING, h(3))),
    trim, door: finish(Mat.Plain, shed ? "#dedacd" : pick(DOORS, h(5))),
    shutter: !big && !shed && h(6) < 0.45 ? finish(Mat.Plain, pick(["#1f2f28", "#20242a", "#3a1e1c", "#2a3b4a"], h(7))) : undefined,
    cornice: s.town && brick && s.part.t !== "gable" ? 0.55 : 0,
    corniceFinish: trim, lintel: brick ? pick(["stone", "arch", "hood"] as const, h(8)) : "wood", lintelFinish: brick ? finish(Mat.Concrete, "#b9b0a0") : trim,
    panes: pick([{ across: 2, up: 1, down: 1 }, { across: 2, up: 2, down: 2 }, { across: 3, up: 2, down: 2 }], h(10)),
    winW: big ? 1.3 : 0.92, winH: big ? 1.8 : 1.62,
    shop: finish(Mat.Plain, pick(SHOPS, h(11))), awning: h(12) < 0.35 ? finish(Mat.Plain, pick(["#23402f", "#5b1f22", "#1f2f4a", "#8a7a5a"], h(13))) : undefined,
  };
}

function build(s: Solid, m: MeshBuilder, g: GlassBuilder, near: boolean): void {
  const { part, ring } = s;
  const look = { ...style(s), ...s.hero?.look };
  const n = ring.length;
  const h = part.e - part.y;
  const flat = part.t === "flat" || (part.t === "shed" && Math.abs(part.r - part.e) < 1.6);
  const shedSize = s.area < 50 && h < 4;
  const parapet = flat && !shedSize ? s.hero?.parapet ?? 0.3 : 0;
  const overhang = flat ? 0 : s.town ? 0.22 : 0.38;
  const roofCol = rgb(`#${part.rc ?? "6b6b6b"}`);
  const roof: Finish = s.hero?.roof ?? { mat: flat ? Mat.Plain : greenish(roofCol) ? Mat.Seam : Mat.Slate, color: roofCol.map((v) => clamp(v * 0.62, 0.012, 0.5)) as V3 };

  for (let i = 0; i < n; i++) {
    const p = ring[i], q = ring[(i + 1) % n];
    const dx = q[0] - p[0], dz = q[1] - p[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.06) continue;
    const party = part.f[i * 2 + 1];
    const nrm: V3 = [dz / len, 0, -dx / len];
    const right: V3 = [-dx / len, 0, -dz / len];
    const info = { part, len, normal: nrm, base: part.y, top: part.e, mid: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as V2 };
    const spec = wallOf(s.hero, info);
    const front = part.f[i * 2] === 1 || !!spec;
    const seed = hash(s.seed, Math.round(p[0] * 10), Math.round(p[1] * 10));
    const pen = new WallPen(m, g, [q[0], 0, q[1]], right, nrm, len, near, seed, look);
    // Roofline above this wall: a few straight pieces
    const cuts = [0, len];
    for (let a = 0; a < s.planes.length; a++)
      for (let b = a + 1; b < s.planes.length; b++) {
        const d = (x: number, z: number) => (s.planes[a][0] - s.planes[b][0]) * x + (s.planes[a][1] - s.planes[b][1]) * z + s.planes[a][2] - s.planes[b][2];
        const d0 = d(q[0], q[1]), d1 = d(p[0], p[1]);
        if (d0 * d1 < 0) cuts.push((len * d0) / (d0 - d1));
      }
    cuts.sort((a, b) => a - b);
    const line = cuts.map((c) => [c, top(s, q[0] + right[0] * c, q[1] + right[2] * c) + parapet] as V2);
    const low = Math.min(...line.map((v) => v[1]));
    const y0 = part.y - 0.6;
    const open = party > low - 0.4;
    if (open && party > Math.max(...line.map((v) => v[1])) - 0.05) continue; // hidden by the neighbour
    const from = Math.max(y0, party > part.y + 1 ? party - 0.4 : y0);
    const body = low;
    if ((from > part.y + 1 && !spec) || len < 1.6) pen.rect(0, from, len, body, look.wall);
    else {
      info.top = body;
      const bands = spec ? bandsOf(spec, info) : layout(s, look, len, front, h, body, seed, shedSize);
      pen.rect(0, y0, len, bands[0]?.y0 ?? body, look.base ?? look.wall);
      for (const b of bands) pen.band(b, look);
      const last = bands.length ? bands[bands.length - 1].y1 : body;
      pen.rect(0, last, len, body, look.wall);
      if (!spec && front && look.awning && bands[0]?.open.some((o) => o.kind === "shop")) pen.awning(0.2, len - 0.2, bands[0].y1 - 0.25, 1.1, look.awning);
      if (spec) dressWall(spec, info, pen);
    }
    for (let k = 0; k < line.length - 1; k++) { // gable triangle or sloping top
      const [a, ya] = line[k], [b, yb] = line[k + 1];
      if (b - a < 0.02) continue;
      if (ya > low + 0.02 && yb > low + 0.02) m.quad(pen.p(a, low), pen.p(b, low), pen.p(b, yb), pen.p(a, ya), look.wall, [a, low]);
      else if (ya > low + 0.02) m.tri(pen.p(a, low), pen.p(b, low), pen.p(a, ya), look.wall, [a, low]);
      else if (yb > low + 0.02) m.tri(pen.p(a, low), pen.p(b, low), pen.p(b, yb), look.wall, [a, low]);
    }
    if (look.cornice && front && from === y0) pen.cornice(low, spec?.cornice ? 0.7 : look.cornice, spec?.cornice ?? look.corniceFinish ?? look.trim);
    else if (parapet) {
      const cap = look.lintelFinish ?? look.trim;
      for (let k = 0; k < line.length - 1; k++) {
        const [a, ya] = line[k], [b, yb] = line[k + 1];
        const t = 0.32;
        m.quad(pen.p(a, ya + 0.06, 0.04), pen.p(b, yb + 0.06, 0.04), pen.p(b, yb + 0.06, -t), pen.p(a, ya + 0.06, -t), cap);
        m.quad(pen.p(a, ya, 0.04), pen.p(b, yb, 0.04), pen.p(b, yb + 0.06, 0.04), pen.p(a, ya + 0.06, 0.04), cap);
        m.quad(pen.p(b, yb - parapet, -t), pen.p(a, ya - parapet, -t), pen.p(a, ya + 0.06, -t), pen.p(b, yb + 0.06, -t), look.wall);
      }
    }
  }

  // Roof planes, carried out past the walls to make the eaves
  const outline = overhang ? ring.map((p, i) => {
    const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n];
    const k = (u: V2, v: V2, party: number): V3 => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [(v[1] - u[1]) / l, -(v[0] - u[0]) / l, party > part.y + 2 ? 0 : overhang]; };
    const n0 = k(a, p, part.f[((i + n - 1) % n) * 2 + 1]), n1 = k(p, b, part.f[i * 2 + 1]);
    const det = n0[0] * n1[1] - n0[1] * n1[0];
    if (Math.abs(det) < 0.15) return [p[0] + n1[0] * n1[2], p[1] + n1[1] * n1[2]] as V2;
    return [p[0] + (n0[2] * n1[1] - n1[2] * n0[1]) / det, p[1] + (n1[2] * n0[0] - n0[2] * n1[0]) / det] as V2;
  }) : ring;
  s.planes.forEach((pl, a) => {
    let poly = outline;
    s.planes.forEach((o, b) => { if (b !== a) poly = clip(poly, pl[0] - o[0], pl[1] - o[1], pl[2] - o[2] - (b > a ? 1e-6 : 0)); });
    if (poly.length < 3) return;
    const nl = Math.hypot(pl[0], 1, pl[1]);
    const nn: V3 = [-pl[0] / nl, 1 / nl, -pl[1] / nl];
    const fall = Math.hypot(pl[0], pl[1]);
    const down: V2 = fall > 0.01 ? [-pl[0] / fall, -pl[1] / fall] : [0, 1];
    const lift = overhang ? 0.05 : 0;
    const tris = THREE.ShapeUtils.triangulateShape(poly.map((v) => new THREE.Vector2(v[0], v[1])), []);
    for (const [dy, f, sign] of overhang ? [[lift, roof, 1], [lift - 0.13, look.trim, -1]] as [number, Finish, number][] : [[lift, roof, 1]] as [number, Finish, number][]) {
      const base = m.pos.length / 3;
      for (const [x, z] of poly) m.vert([x, pl[0] * x + pl[1] * z + pl[2] + dy, z], [nn[0] * sign, nn[1] * sign, nn[2] * sign], x * -down[1] + z * down[0], -(x * down[0] + z * down[1]) * nl, f);
      for (const t of tris) {
        const [A, B, C] = t.map((k) => poly[k]);
        const up = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]) < 0;
        if (up === sign > 0) m.idx.push(base + t[0], base + t[1], base + t[2]);
        else m.idx.push(base + t[0], base + t[2], base + t[1]);
      }
    }
  });
  if (overhang) for (let i = 0; i < n; i++) { // fascia and barge boards
    const p = outline[i], q = outline[(i + 1) % n];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.05) continue;
    const pts: V2[] = [q];
    for (let a = 0; a < s.planes.length; a++) for (let b = a + 1; b < s.planes.length; b++) {
      const d = (v: V2) => (s.planes[a][0] - s.planes[b][0]) * v[0] + (s.planes[a][1] - s.planes[b][1]) * v[1] + s.planes[a][2] - s.planes[b][2];
      const d0 = d(q), d1 = d(p);
      if (d0 * d1 < 0) { const t = d0 / (d0 - d1); pts.push([q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t]); }
    }
    pts.push(p);
    pts.sort((a, b) => Math.hypot(a[0] - q[0], a[1] - q[1]) - Math.hypot(b[0] - q[0], b[1] - q[1]));
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1], ya = top(s, a[0], a[1]) + 0.055, yb = top(s, b[0], b[1]) + 0.055;
      m.quad([a[0], ya - 0.19, a[1]], [b[0], yb - 0.19, b[1]], [b[0], yb, b[1]], [a[0], ya, a[1]], look.trim);
    }
  }
}

const greenish = (c: V3) => c[1] > c[0] * 1.25 && c[1] > c[2] * 1.05;

/** Windows and doors for buildings without a facade of their own yet, sized from the real wall. */
function layout(s: Solid, look: Look, len: number, front: boolean, h: number, body: number, seed: number, shedSize: boolean): Band[] {
  const y = s.part.y;
  if (shedSize) {
    const garage = len > 2.8 && s.area > 16 && hash(s.seed, 40) < 0.7 && seed < 0.4;
    return [{ y0: y, y1: body, open: garage ? [{ at: len / 2, sill: 0, w: Math.min(len - 0.7, len > 5.4 ? 4.8 : 2.5), h: Math.min(2.1, body - y - 0.25), kind: "garage" }] : len > 2 && seed > 0.7 ? [{ at: len / 2, sill: 0, w: 0.9, h: 2, kind: "door" }] : [] }];
  }
  const shop = s.town && front && s.area > 55 && Math.abs(s.cz) < 150 && Math.abs(s.cx) < 170;
  const floors = Math.max(1, Math.round((h - (shop ? 0.9 : 0.4)) / (s.area > 650 ? 3.7 : 3.05)));
  const first = floors === 1 ? body - y : shop ? Math.min(3.9, h * 0.42) : (body - y) / floors;
  const pitch = s.area > 650 ? 3.4 : 2.35;
  const count = Math.max(1, Math.floor((len - 0.7) / pitch));
  const bands: Band[] = [];
  const sparse = !front && !s.part.f.some((v, i) => i % 2 === 0 && v === 1) ? 0.15 : front ? 0 : 0.4;
  for (let f = 0; f < floors; f++) {
    const y0 = f === 0 ? y : y + first + ((body - y - first) * (f - 1)) / (floors - 1);
    const y1 = f === 0 ? y + first : y + first + ((body - y - first) * f) / (floors - 1);
    const open: Opening[] = [];
    const bandH = y1 - y0;
    if (f === 0 && shop && len > 3.4) {
      const units = Math.max(1, Math.round(len / 7));
      const u = len / units;
      for (let k = 0; k < units; k++) {
        const c = u * k + u / 2;
        const side = (u - 1.5) / 2 - 0.35;
        open.push({ at: c, sill: 0.12, w: 1.05, h: 2.75, kind: "door", glass: 1 });
        if (side > 0.8) for (const d of [-1, 1]) open.push({ at: c + d * (0.72 + side / 2), sill: 0.55, w: side, h: Math.min(2.45, bandH - 1), kind: "shop" });
      }
    } else for (let k = 0; k < count; k++) {
      const at = (len * (k + 0.5)) / count;
      const isDoor = f === 0 && front && k === Math.floor(count * (hash(s.seed, 21) < 0.5 ? 0 : 0.5));
      if (isDoor) { open.push({ at, sill: 0.35, w: 1, h: Math.min(2.6, bandH - 0.5), kind: "door" }); continue; }
      if (hash(s.seed, Math.round(at * 10) + Math.round(seed * 997), front ? 1 : f) < sparse) continue;
      const wh = Math.min(look.winH, bandH - 1.05);
      if (wh > 0.6) open.push({ at, sill: Math.min(0.85, bandH * 0.28), w: look.winW, h: wh, kind: "window" });
    }
    bands.push({ y0, y1, open });
  }
  return bands;
}
