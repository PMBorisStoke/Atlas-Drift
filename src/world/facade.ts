import * as THREE from "three";
import { hash } from "../geo";
import { sign } from "./signs";
import { finish, Mat, MeshBuilder, type Finish, type V3 } from "../render/mesh";

export interface Panes { across: number; up: number; down: number }

export interface Look {
  wall: Finish;
  trim: Finish;
  base?: Finish;
  door: Finish;
  /** Garage doors, where they differ from the front door. */ garage?: Finish;
  shutter?: Finish;
  /** Cornice height in metres; 0 for a plain eave. */
  cornice: number;
  corniceFinish?: Finish;
  lintel: "stone" | "arch" | "hood" | "wood" | "none";
  lintelFinish?: Finish;
  /** Top of a flat-roofed wall, where it isn't just a thin cap, and the roof beams that show below it. */
  coping?: Finish;
  vigas?: Finish;
  panes: Panes;
  /** Window frames and glazing bars, where they are not white. */
  sash?: Finish;
  winW: number;
  winH: number;
  /** A house from before the Second World War, with upright sash windows. */ old?: boolean;
  /** Usual distance between windows, and how far a balcony stands out. */ pitch?: number; deep?: number;
  /** Shopfront joinery; absent means the ground floor has ordinary windows. */
  shop?: Finish;
  awning?: Finish;
}

export interface Opening {
  /** Centre along the wall, sill height above the floor band, size. */
  at: number; sill: number; w: number; h: number;
  kind: "window" | "door" | "shop" | "arch" | "garage" | "curtain";
  panes?: Panes;
  shutters?: boolean; /** a railing or balcony before it */ rail?: boolean;
  /** round-headed */ round?: boolean; /** an open archway, dark inside */ open?: boolean;
  glass?: number; // 0 home, 1 shop, 2 never lit
}

export interface Band { y0: number; y1: number; open: Opening[]; wall?: Finish; /** projecting string course at the top of the band */ course?: number; courseFinish?: Finish; /** a pattern of windows in place of single ones */ grid?: { mat: Mat; bays: number; rows: number } }

/** Glass panes with the extra attributes the interior shader needs. */
export class GlassBuilder {
  pos: number[] = []; nor: number[] = []; win: number[] = []; room: number[] = []; idx: number[] = [];
  pane(o: V3, r: V3, n: V3, w: number, h: number, seed: number, kind: number): void {
    const b = this.pos.length / 3;
    for (const [x, y] of [[0, 0], [w, 0], [w, h], [0, h]]) {
      this.pos.push(o[0] + r[0] * x, o[1] + y, o[2] + r[2] * x);
      this.nor.push(n[0], n[1], n[2]);
      this.win.push(x, y, w, h);
      this.room.push(seed, kind);
    }
    this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  /** A pane cut to any outline, given as points on the wall. */
  shape(pts: [number, number][], at: (x: number, y: number) => V3, n: V3, seed: number, kind: number): void {
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
    const b = this.pos.length / 3;
    for (const [x, y] of pts) { this.pos.push(...at(x, y)); this.nor.push(...n); this.win.push(x - x0, y - y0, w, h); this.room.push(seed, kind); }
    for (let i = 1; i < pts.length - 1; i++) this.idx.push(b, b + i, b + i + 1);
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute("win", new THREE.BufferAttribute(new Float32Array(this.win), 4));
    g.setAttribute("room", new THREE.BufferAttribute(new Float32Array(this.room), 2));
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.idx), 1) : new THREE.BufferAttribute(new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    return g;
  }
}

const SASH = finish(Mat.Plain, "#e9e6dd");
const VOID = finish(Mat.Plain, "#2b2620");
const METAL = finish(Mat.Plain, "#24272a");

/** Draws one straight wall. `o` is its lower-left corner seen from outside, `r` runs right, `n` faces out. */
export class WallPen {
  constructor(readonly m: MeshBuilder, private g: GlassBuilder, readonly o: V3, readonly r: V3, readonly n: V3, readonly len: number, private near: boolean, private seed: number, readonly look: Look) {}

  p(x: number, y: number, z = 0): V3 {
    return [this.o[0] + this.r[0] * x + this.n[0] * z, y, this.o[2] + this.r[2] * x + this.n[2] * z];
  }

  /** A pen for one face of a bay or bow window, from (x0, z0) to (x1, z1) in front of this wall. */
  facet(x0: number, z0: number, x1: number, z1: number, look = this.look): WallPen {
    const L = Math.hypot(x1 - x0, z1 - z0), c = (x1 - x0) / L, s = (z1 - z0) / L, { r, n } = this;
    return new WallPen(this.m, this.g, this.p(x0, 0, z0), [r[0] * c + n[0] * s, 0, r[2] * c + n[2] * s], [n[0] * c - r[0] * s, 0, n[2] * c - r[2] * s], L, this.near, this.seed + x0, look);
  }

  rect(x0: number, y0: number, x1: number, y1: number, f: Finish, z = 0): void {
    if (x1 - x0 < 0.005 || y1 - y0 < 0.005) return;
    this.m.quad(this.p(x0, y0, z), this.p(x1, y0, z), this.p(x1, y1, z), this.p(x0, y1, z), f, [x0, y0]);
  }

  /** A block standing proud of the wall from z0 to z1. */
  block(x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, f: Finish, skip = "b"): void {
    this.m.box(this.p((x0 + x1) / 2, y0, (z0 + z1) / 2), this.r, this.n, x1 - x0, y1 - y0, z1 - z0, f, skip);
  }

  band(b: Band, look: Look): void {
    const wall = b.wall ?? look.wall;
    if (b.grid) {
      const i = this.m.uv.length, { bays, rows, mat } = b.grid;
      this.rect(0, b.y0, this.len, b.y1, { mat, color: wall.color });
      const uv = this.m.uv, y0 = b.y0;
      for (let k = i; k < uv.length; k += 2) { uv[k] = (uv[k] / this.len) * bays; uv[k + 1] = ((uv[k + 1] - y0) / (b.y1 - y0)) * rows; }
      return;
    }
    const open = b.open.filter((q) => q.at - q.w / 2 > 0.05 && q.at + q.w / 2 < this.len - 0.05).sort((a, c) => a.at - c.at);
    if (!this.near) {
      this.rect(0, b.y0, this.len, b.y1, wall);
      for (const q of open) this.sketch(q, b, look);
      return;
    }
    let x = 0;
    for (const q of open) {
      const l = q.at - q.w / 2;
      const r = q.at + q.w / 2;
      const s = b.y0 + q.sill;
      const t = Math.min(s + q.h, b.y1 - 0.02);
      if (l < x) continue;
      this.rect(x, b.y0, l, b.y1, wall);
      this.rect(l, b.y0, r, s, q.kind === "shop" ? look.shop ?? wall : wall);
      this.rect(l, t, r, b.y1, wall);
      this.opening(q, l, r, s, t, look, wall);
      x = r;
    }
    this.rect(x, b.y0, this.len, b.y1, wall);
    if (b.course) this.block(0, b.y1 - b.course, this.len, b.y1, 0, b.courseFinish ? 0.22 : 0.06, b.courseFinish ?? look.lintelFinish ?? look.trim);
  }

  /** Closes the corners above a round arch. */
  private corners(l: number, r: number, t: number, f: Finish, z: number, n: number): void {
    const R = (r - l) / 2, c = (l + r) / 2, y = (x: number) => t - R + Math.sqrt(Math.max(0, R * R - (x - c) ** 2));
    for (let i = 0; i < n; i++) { const a = l + ((r - l) * i) / n, b = l + ((r - l) * (i + 1)) / n; this.m.quad(this.p(a, y(a), z), this.p(b, y(b), z), this.p(b, t + 0.01, z), this.p(a, t + 0.01, z), f, [a, t - R]); }
  }

  /** Far away, an opening is just its frame colour and a pane just proud of the wall. */
  sketch(q: Opening, b: Band, look: Look): void {
    const l = q.at - q.w / 2, r = q.at + q.w / 2, s = b.y0 + q.sill, t = Math.min(s + q.h, b.y1 - 0.02);
    if (q.kind === "garage" || q.kind === "door") return this.rect(l, s, r, t, q.kind === "garage" ? look.garage ?? look.door : look.door, 0.02);
    if (q.round) {
      if (q.open) this.rect(l, s, r, t, VOID, 0.02); else this.g.pane(this.p(l, s, 0.02), this.r, this.n, r - l, t - s, this.seed * 97 + l, 0);
      this.corners(l, r, t, b.wall ?? look.wall, 0.04, 4);
      return;
    }
    const e = q.kind === "shop" || q.kind === "curtain" ? 0.12 : 0.09;
    this.rect(l - e, s - e, r + e, t + e * 1.6, q.kind === "shop" || q.kind === "curtain" ? look.shop ?? look.trim : look.trim, 0.02);
    this.g.pane(this.p(l, s, 0.04), this.r, this.n, r - l, t - s, hash(Math.round(this.seed * 1000), Math.round(l * 100), Math.round(s * 100)) * 97 + 1, q.glass ?? (q.kind === "shop" ? 1 : 0));
  }

  opening(q: Opening, l: number, r: number, s: number, t: number, look: Look, wall: Finish): void {
    const { near } = this;
    const deep = q.open ? 0.6 : q.round ? 0.3 : q.kind === "shop" || q.kind === "curtain" ? 0.16 : wall.mat === Mat.Clapboard ? 0.07 : 0.13;
    const w = r - l;
    const h = t - s;
    const seed = hash(Math.round(this.seed * 1000), Math.round(l * 100), Math.round(s * 100)) * 97 + 1;
    const m = this.m;
    // Reveals
    const side = q.kind === "shop" || q.kind === "curtain" ? look.shop ?? look.trim : wall;
    m.quad(this.p(l, s), this.p(l, s, -deep), this.p(l, t, -deep), this.p(l, t), side);
    m.quad(this.p(r, s, -deep), this.p(r, s), this.p(r, t), this.p(r, t, -deep), side);
    m.quad(this.p(l, t, -deep), this.p(r, t, -deep), this.p(r, t), this.p(l, t), side);
    if (s > 0) m.quad(this.p(l, s), this.p(r, s), this.p(r, s, -deep), this.p(l, s, -deep), look.trim);
    const fr = q.kind === "shop" || q.kind === "curtain" ? look.shop ?? look.trim : look.trim;

    if (q.round) {
      this.corners(l, r, t, wall, 0, 8);
      if (q.open) { this.rect(l, s, r, t, VOID, -deep); return; }
    }
    if (q.kind === "garage") {
      this.rect(l, s, r, t, look.garage ?? look.door, -deep);
      if (near) this.frame(l - 0.1, s, r + 0.1, t + 0.1, 0.1, look.trim, 0, 0.03);
      if (near) for (let i = 1; i < 4; i++) this.rect(l + 0.05, s + (h * i) / 4 - 0.015, r - 0.05, s + (h * i) / 4 + 0.015, finish(Mat.Plain, "#8d8b85"), -deep + 0.008);
      return;
    }
    if (q.kind === "door") {
      if (q.glass) {
        this.g.pane(this.p(l, s, -deep), this.r, this.n, w, h, seed, 1);
        this.frame(l, s, r, t, 0.07, look.shop ?? look.trim, -deep, 0.05);
        if (w > 1.2) this.block(l + w / 2 - 0.025, s, l + w / 2 + 0.025, t, -deep, -deep + 0.04, look.shop ?? look.trim);
        return;
      }
      const lightH = h > 2.5 ? h - 2.2 : 0;
      const top = t - lightH;
      this.rect(l, s, r, top, look.door, -deep);
      if (lightH) this.g.pane(this.p(l + 0.05, top + 0.06, -deep), this.r, this.n, w - 0.1, lightH - 0.1, seed, q.glass ?? 0);
      if (near) {
        this.frame(l, s, r, t, 0.07, fr, -deep, 0.05);
        if (lightH) this.block(l, top - 0.03, r, top + 0.05, -deep, -deep + 0.06, fr);
        const dark: Finish = { mat: Mat.Plain, color: [look.door.color[0] * 0.72, look.door.color[1] * 0.72, look.door.color[2] * 0.72] };
        const leaf = w > 1.35 ? 2 : 1;
        for (let k = 0; k < leaf; k++) {
          const a = l + 0.07 + ((w - 0.14) * k) / leaf;
          const b = l + 0.07 + ((w - 0.14) * (k + 1)) / leaf;
          const mid = (a + b) / 2;
          for (const [y0, y1] of [[0.18, 0.78], [0.95, 1.95]])
            for (const [x0, x1] of [[a + 0.09, mid - 0.04], [mid + 0.04, b - 0.09]]) this.rect(x0, s + y0, x1, Math.min(top - 0.1, s + y1), dark, -deep + 0.006);
          this.block(b - 0.1, s + 0.98, b - 0.05, s + 1.06, -deep, -deep + 0.06, finish(Mat.Plain, "#b08d3e"));
        }
      }
      if (look.lintel !== "none") this.lintel(l, r, t, look);
      return;
    }
    if (q.kind === "shop" || q.kind === "curtain") {
      this.g.pane(this.p(l, s, -deep), this.r, this.n, w, h, seed, q.glass ?? (q.kind === "curtain" ? 2 : 1));
      this.frame(l, s, r, t, q.kind === "curtain" ? 0.045 : 0.08, fr, -deep, 0.06);
      if (q.kind === "curtain") {
        const n = Math.max(1, Math.round(w / 1.45));
        for (let i = 1; i < n; i++) this.block(l + (w * i) / n - 0.02, s, l + (w * i) / n + 0.02, t, -deep, -deep + 0.04, fr);
        if (h > 2.2) this.block(l, s + h * 0.62 - 0.02, r, s + h * 0.62 + 0.02, -deep, -deep + 0.04, fr);
      } else {
        const tr = t - Math.min(0.55, h * 0.2);
        this.block(l, tr - 0.03, r, tr + 0.03, -deep, -deep + 0.05, fr);
        const n = Math.max(1, Math.round(w / 1.9));
        for (let i = 1; i < n; i++) this.block(l + (w * i) / n - 0.025, s, l + (w * i) / n + 0.025, t, -deep, -deep + 0.05, fr);
      }
      return;
    }
    // Sash window
    const sash = look.sash ?? SASH;
    this.g.pane(this.p(l, s, -deep), this.r, this.n, w, h, seed, q.glass ?? 0);
    if (near) {
      this.frame(l, s, r, t, 0.055, sash, -deep, 0.045);
      const pn = q.panes ?? look.panes;
      const slide = !pn.up; // a slider: one tall pane beside another
      const mid = slide ? t : s + (h * pn.down) / (pn.up + pn.down);
      const z = -deep + 0.012;
      if (slide) for (let i = 1; i < pn.across; i++) this.rect(l + (w * i) / pn.across - 0.03, s, l + (w * i) / pn.across + 0.03, t, sash, z + 0.012);
      else this.rect(l, mid - 0.025, r, mid + 0.025, sash, z + 0.012);
      for (let i = 1; i < pn.across; i++) this.rect(l + (w * i) / pn.across - 0.011, s, l + (w * i) / pn.across + 0.011, t, sash, z);
      for (let i = 1; i < pn.down; i++) this.rect(l, s + ((mid - s) * i) / pn.down - 0.011, r, s + ((mid - s) * i) / pn.down + 0.011, sash, z);
      for (let i = 1; i < pn.up; i++) this.rect(l, mid + ((t - mid) * i) / pn.up - 0.011, r, mid + ((t - mid) * i) / pn.up + 0.011, sash, z);
      this.block(l - 0.08, s - 0.09, r + 0.08, s, 0, 0.09, look.lintelFinish ?? look.trim);
      if (look.shutter && q.shutters !== false) {
        const sw = Math.min(0.5, w * 0.48);
        for (const x0 of [l - sw - 0.03, r + 0.03]) if (x0 > 0 && x0 + sw < this.len) {
          this.block(x0, s, x0 + sw, t, 0.005, 0.045, look.shutter);
          const d: Finish = { mat: Mat.Plain, color: [look.shutter.color[0] * 0.6, look.shutter.color[1] * 0.6, look.shutter.color[2] * 0.6] };
          for (const [a, b] of [[0.06, 0.47], [0.53, 0.94]]) this.rect(x0 + 0.05, s + h * a, x0 + sw - 0.05, s + h * b, d, 0.05);
        }
      }
    } else this.frame(l, s, r, t, 0.06, sash, -deep, 0.02);
    if (q.rail) {
      const out = look.deep ?? 0.3, a = Math.max(0.02, l - (out > 0.5 ? 0.45 : 0.12)), b = Math.min(this.len - 0.02, r + (out > 0.5 ? 0.45 : 0.12)), top = s + 1, solid = out > 0.9 && this.seed % 1 < 0.6;
      this.block(a, s - 0.14, b, s, 0, out, look.lintelFinish ?? look.trim);
      if (solid) { this.block(a, s, b, top, out - 0.08, out, wall); this.block(a, s, a + 0.08, top, 0, out - 0.08, wall); this.block(b - 0.08, s, b, top, 0, out - 0.08, wall); }
      else {
        this.block(a, top - 0.05, b, top, out - 0.05, out, METAL); this.block(a, top - 0.05, a + 0.04, top, 0, out - 0.05, METAL); this.block(b - 0.04, top - 0.05, b, top, 0, out - 0.05, METAL);
        if (near) for (let k = 0, n = Math.round((b - a) / 0.17); k <= n; k++) { const x = a + ((b - a - 0.024) * k) / n; this.rect(x, s, x + 0.024, top - 0.05, METAL, out - 0.02); }
      }
    }
    if (look.lintel !== "none") this.lintel(l, r, t, look);
  }

  private frame(l: number, s: number, r: number, t: number, w: number, f: Finish, z: number, d: number): void {
    if (!this.near) {
      this.rect(l, t - w, r, t, f, z + d); this.rect(l, s, r, s + w, f, z + d);
      return;
    }
    this.block(l, s, l + w, t, z, z + d, f, "blu");
    this.block(r - w, s, r, t, z, z + d, f, "bru");
    this.block(l + w, t - w, r - w, t, z, z + d, f, "blrt");
    this.block(l + w, s, r - w, s + w, z, z + d, f, "blru");
  }

  private lintel(l: number, r: number, t: number, look: Look): void {
    const f = look.lintelFinish ?? look.trim;
    if (!this.near && look.lintel !== "stone") return;
    if (look.lintel === "stone") this.block(l - 0.12, t, r + 0.12, t + 0.24, 0, 0.025, f);
    else if (look.lintel === "wood") this.block(l - 0.07, t, r + 0.07, t + 0.12, 0, 0.035, look.trim);
    else if (look.lintel === "hood") {
      this.block(l - 0.1, t, r + 0.1, t + 0.2, 0, 0.05, f);
      this.block(l - 0.16, t + 0.2, r + 0.16, t + 0.3, 0, 0.13, f);
    } else {
      const n = 6;
      const w = r - l + 0.2;
      for (let i = 0; i < n; i++) {
        const a = i / n;
        const b = (i + 1) / n;
        const y = (k: number) => t - 0.02 + Math.sin(k * Math.PI) * 0.13;
        this.m.quad(this.p(l - 0.1 + w * a, y(a), 0.03), this.p(l - 0.1 + w * b, y(b), 0.03), this.p(l - 0.1 + w * b, y(b) + 0.2, 0.03), this.p(l - 0.1 + w * a, y(a) + 0.2, 0.03), f);
      }
    }
  }

  /** Bracketed cornice along the top of a wall. */
  cornice(y: number, h: number, f: Finish, x0 = -0.05, x1 = this.len + 0.05): void {
    this.block(x0, y - h, x1, y - h * 0.62, 0, 0.1, f);
    this.block(x0, y - h * 0.62, x1, y - h * 0.2, 0, 0.2, f);
    this.block(x0 - 0.1, y - h * 0.2, x1 + 0.1, y + 0.04, 0, 0.42, f);
    if (this.near && h > 0.4) {
      const n = Math.max(2, Math.round((x1 - x0) / 0.8));
      for (let i = 0; i <= n; i++) {
        const x = x0 + 0.12 + ((x1 - x0 - 0.24) * i) / n;
        this.block(x - 0.06, y - h * 0.72, x + 0.06, y - h * 0.2, 0.2, 0.36, f);
      }
    }
  }

  awning(x0: number, x1: number, y: number, out: number, f: Finish, drop = 0.75): void {
    if (x1 - x0 > 7.2) {
      const mid = (x0 + x1) / 2;
      this.awning(x0, mid, y, out, f, drop);
      this.awning(mid, x1, y, out, f, drop);
      return;
    }
    const lo = y - drop;
    const m = this.m;
    const a = this.p(x0, y, 0.03), b = this.p(x1, y, 0.03), c = this.p(x1, lo, out), d = this.p(x0, lo, out);
    m.quad(d, c, b, a, f);
    m.quad(a, b, c, d, f);
    const c2 = this.p(x1, lo - 0.22, out), d2 = this.p(x0, lo - 0.22, out);
    m.quad(d2, c2, c, d, f);
    m.quad(d, c, c2, d2, f);
    m.tri(this.p(x0, lo, 0.03), d, a, f); m.tri(a, d, this.p(x0, lo, 0.03), f);
    m.tri(c, this.p(x1, lo, 0.03), b, f); m.tri(b, this.p(x1, lo, 0.03), c, f);
  }

  /**
   * An opening laid on the wall instead of cut into it, for arches and fanlights. `rise` is the height of the
   * curved head above the straight sides; `fill` a door colour, "glass", or null for a fanlight; `bars` divides it.
   */
  overlay(x: number, y: number, w: number, h: number, rise: number, fill: Finish | "glass" | null, frame: Finish, bars: number, z = 0): void {
    const outline = (e: number): [number, number][] => {
      const a = w / 2 + e, out: [number, number][] = [[x - a, y - e * 0.6], [x + a, y - e * 0.6]];
      if (!rise) return [...out, [x + a, y + h + e], [x - a, y + h + e]];
      for (let i = 0; i <= 12; i++) { const t = (i / 12) * Math.PI; out.push([x + Math.cos(t) * a, y + h + Math.sin(t) * (rise + e)]); }
      return out;
    };
    const fan = (pts: [number, number][], d: number, f: Finish) => {
      const b = this.m.pos.length / 3;
      for (const [u, v] of pts) this.m.vert(this.p(u, v, d), this.n, u, v, f);
      for (let i = 1; i < pts.length - 1; i++) this.m.idx.push(b, b + i, b + i + 1);
    };
    fan(outline(0.12), z + 0.03, frame);
    if (fill === "glass" || fill === null) this.g.shape(outline(0), (u, v) => this.p(u, v, z + 0.045), this.n, x * 7.3 + y, 0);
    else fan(outline(0), z + 0.045, fill);
    if (!this.near) return;
    if (fill === "glass" && h > 1.2) this.rect(x - w / 2, y + h * 0.5 - 0.025, x + w / 2, y + h * 0.5 + 0.025, frame, z + 0.06);
    for (let i = 1; i < bars; i++) {
      const u = -w / 2 + (w * i) / bars, top = rise * Math.sqrt(1 - Math.pow((2 * u) / w, 2));
      this.rect(x + u - 0.02, y, x + u + 0.02, y + h + top, frame, z + 0.06);
    }
  }

  /** Steps from the ground up to a door. */
  stoop(at: number, w: number, sill: number, ground: number, count = 0): void {
    const rise = sill - ground;
    if (rise < 0.16 || rise > 3.6) return;
    const n = Math.max(1, count || Math.round(rise / 0.17)), f = finish(Mat.Concrete, "#aca598");
    this.block(at - w / 2 - 0.18, ground - 0.08, at + w / 2 + 0.18, sill - 0.02, 0.02, 0.42, f);
    for (let i = 1; i <= n; i++) {
      const top = sill - (rise * (i - 1)) / n;
      const out0 = 0.42 + (i - 1) * 0.28, out1 = 0.42 + i * 0.28;
      this.block(at - w / 2 - 0.12, ground - 0.06, at + w / 2 + 0.12, top - rise / n, out0, out1, f);
    }
  }

  /** Lettering on the wall. */
  sign(lines: string[], x: number, y: number, w: number, h: number, back: string, fore: string, turn = false, z = 0.26): void {
    sign(this.m, lines, this.p(x, y, z), this.r, w, h, back, fore, turn);
  }

  /** A tall sign standing out from the wall, lettered on both faces. */
  blade(text: string, x: number, y: number, w: number, h: number, back: string, fore: string): void {
    this.block(x - 0.08, y, x + 0.08, y + h, 0.15, 0.15 + w, { mat: Mat.Plain, color: [0.02, 0.05, 0.035] }, "");
    const c = this.p(x, y + h / 2, 0.15 + w / 2), r = this.r, n = this.n;
    sign(this.m, [text], [c[0] + r[0] * 0.09, c[1], c[2] + r[2] * 0.09], [-n[0], 0, -n[2]], w, h, back, fore, true);
    sign(this.m, [text], [c[0] - r[0] * 0.09, c[1], c[2] - r[2] * 0.09], [n[0], 0, n[2]], w, h, back, fore, true);
  }

  /** A downlight or bracket lamp body. */
  fitting(x: number, y: number): void {
    this.block(x - 0.06, y, x + 0.06, y + 0.3, 0.02, 0.16, METAL);
  }
}
