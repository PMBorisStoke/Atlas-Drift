import * as THREE from "three";
import { inside, pushOut } from "./solids";
import { clamp, hash } from "../geo";
import { glassMaterial, surfaceMaterial } from "../render/materials";
import { finish, Mat, MeshBuilder, rgb, type Finish, type V2, type V3 } from "../render/mesh";
import { GlassBuilder, WallPen, type Band, type Look, type Opening } from "./facade";
import { bandsOf, dressWall, HEROES, wallOf, type Hero } from "./heroes";
import { LANDMARKS } from "./landmarks";
import { CHAMBERSBURG } from "./chambersburg";
import { signMesh } from "./signs";
import { retailFloors, shopFasciaY, shopSignBand, shopSignLines, shopSignWidth } from "./shopsign";
import { regionOf } from "../us/region";
import { draw, mannerOf, mixOf, oldShare, TERRACES, type Stuff } from "../us/manners";
import { panels } from "../us/lands";

/** One roofed volume from tools/buildings.py. Complex buildings are several of these with one id. */
export interface Part {
  /** `f` holds three numbers per wall: 1 where it faces a street, 2 where it meets another volume of the same building, height of the neighbour it touches, highest ground at its foot. */
  id: string; p: number[]; y: number; t: "flat" | "shed" | "gable" | "hip"; a: number; e: number; r: number; f: number[];
  /** ground floor level; `y` is the lowest ground around the walls */ g?: number; ax?: number; m?: number; n?: number; name?: string; rc?: string; c?: string;
  /** courtyard rings, clockwise, each a flat `[x, z, …]` in centimetres */ h?: number[][];
  /** wall colour sampled at bake time */ wc?: string; mat?: string; shop?: number;
  brand?: string; amenity?: string; office?: string; cuisine?: string;
  /** roof material, window pattern, storefront, and part base height above ground */   rm?: string; win?: string; sf?: number; mh?: number;
  /** Garage wall index, garage centre and front-door centre along that wall, in metres. */ gw?: number; ga?: number; da?: number; gx?: number; gz?: number; /** Width of the paving up to the garage, and the wall with the front door (-1 none), both seen in the survey. */ gs?: number; dw?: number;
  /** Measured roof planes instead of `t`, `a`, `ax` and `m`: a, b, c of y = a·x + b·z + c, one after the other. */ pl?: number[];
  /** Built before 1940 (0), by 1979 (1) or since (2): the shares are the census tract's, which house is chance. */ age?: number;
  /** Built against a neighbour. */ row?: number; /** The wall's colour and material are a guess, not mapped. */ gm?: number;
  /** Explicit flat roof tag, kept so inferred suburban houses are not flattened. */ rf?: number;
  /** Storefront bay centres, flat `[x, z, …]` in metres, on the wall facing the lot or street. */ sb?: number[];
  /** Building-name storefront bay, in metres. */ sx?: number; sz?: number;
  /** Mapped entrance steps, flat `[x, z, step_count, …]`. */ es?: number[];
}

export interface Solid {
  part: Part; ring: V2[]; holes: V2[][]; planes: [number, number, number][]; seed: number; cx: number; cz: number; area: number; town: boolean; hero?: Hero; /** carries the building's extra pieces */ first?: boolean;
}

const KNOWN: Record<string, Hero> = { ...HEROES, ...CHAMBERSBURG, ...LANDMARKS };
export let GETTYSBURG = true;
export let LOOK: "gettysburg" | "adobe" | "clapboard" | "brick" | "mixed" = "gettysburg";
/** Outside the United States ordinary buildings of many storeys have rows of windows, not bands of glass. */
let ABROAD = false;
export let SITE = { lat: 39.8309, lon: -77.2311 };
export function setBuildingLook(gettysburg: boolean, look: typeof LOOK = "mixed", lat = SITE.lat, lon = SITE.lon): void {
  GETTYSBURG = gettysburg;
  LOOK = gettysburg ? "gettysburg" : look;
  SITE = { lat, lon };
  ABROAD = !gettysburg && !!regionOf(lat, lon).ways;
  if (!gettysburg) for (const k of Object.keys(KNOWN)) delete KNOWN[k];
  else Object.assign(KNOWN, HEROES, CHAMBERSBURG, LANDMARKS);
}
const CHUNK = 128;
const TOWER: Record<string, Mat> = { punched: Mat.Punched, ribbon: Mat.Ribbon, curtain: Mat.Curtain };
/** Past this the haze has swallowed all but the largest roofs. */
const HAZE = 2000;
const NEAR = matchMedia("(pointer: coarse)").matches ? 55 : 85;

let WALL: THREE.Material | null = null, GLASS: THREE.Material | null = null;

export class Buildings {
  readonly group = new THREE.Group();
  readonly solids: Solid[] = [];
  private chunks: { x: number; z: number; r: number; solids: Solid[]; far?: THREE.Group; near?: THREE.Group }[] = [];
  private wall = WALL ??= surfaceMaterial();
  private glass = GLASS ??= glassMaterial();

  /** Gives everything back; used for places left behind. */
  free(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.group.clear();
    this.chunks = [];
    this.work = null;
  }
  /** Whether all that is close has been drawn. */
  /** Whether every building is up in one form or the other. */
  get up(): boolean { return this.chunks.every((c) => c.near || c.far); }
  /** Whether anything has been drawn yet. */
  get begun(): boolean { return !!this.work || this.chunks.some((c) => c.near || c.far); }
  done(x: number, z: number): boolean { return this.chunks.every((c) => c.near || c.far && Math.hypot(c.x - x, c.z - z) - c.r >= NEAR); }

  addTile(parts: Part[]): Solid[] {
    // Where the real massing is known from photos it replaces the shapes fitted to the lidar.
    const known = new Set<string>();
    const list = parts.flatMap((p) => {
      const own = KNOWN[p.id]?.parts;
      if (!own) return [p];
      if (known.has(p.id)) return [];
      known.add(p.id);
      return own.map((q): Part => ({ a: 0, ...q, id: p.id, f: q.p.flatMap((_, i) => (i % 2 ? [] : [facing(parts, p.id, q.p, i), 0, q.g ?? q.y])), rc: p.rc }));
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

  /** The building over a point, courtyards left out. */
  over(x: number, z: number): Solid | undefined { return this.near(x, z).find((s) => (s.part.mh ?? 0) < 3 && inside(s.ring, x, z) && !s.holes.some((h) => inside(h, x, z))); }
  /** Slides a circle along walls. */
  /** With `y`, the level one stands on, what floats overhead or lies buried below does not stop anyone. */
  resolve(p: { x: number; z: number }, radius: number, y?: number): void {
    for (const s of this.near(p.x, p.z)) if (y === undefined || !(s.part.r < y + 0.4) && !((s.part.mh ?? 0) > 0 && (s.part.g ?? s.part.y) > y + 1.9)) pushOut(s.ring, p, radius);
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

  /** A block being drawn, a few buildings a frame, so that nobody feels it. */
  private work: { c: Buildings["chunks"][number]; near: boolean; m: MeshBuilder; g: GlassBuilder; i: number } | null = null;
  /** Draws what has come close. Says whether it had anything to do. */
  update(x: number, z: number, budget: number): boolean {
    const all = budget > 100;
    if (this.work && budget > 0) { if (!this.carry(all ? 1e9 : 5)) return true; budget--; if (!all) return true; }
    const start = (c: Buildings["chunks"][number], near: boolean) => { this.work = { c, near, m: new MeshBuilder(), g: new GlassBuilder(), i: 0 }; return this.carry(all ? 1e9 : 5); };
    let did = false;
    const order = this.chunks.map((c) => ({ c, d: Math.hypot(c.x - x, c.z - z) - c.r })).sort((a, b) => a.d - b.d);
    for (const { c, d } of order) {
      const near = d < NEAR || (!!c.near?.visible && d < NEAR * 1.15);
      if (this.work) break;
      if (near && !c.near && budget-- > 0) { did = true; start(c, true); }
      else if (!near && !c.far && budget-- > 0) { did = true; start(c, false); }
      const useNear = near ? !!c.near : !c.far && !!c.near;
      if (c.near) c.near.visible = useNear;
      if (c.far) c.far.visible = !useNear && d < HAZE;
      if (c.near && d > NEAR * 3) { // give memory back once well away
        c.near.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        this.group.remove(c.near);
        c.near = undefined;
      }
    }
    return did;
  }

  /** Goes on with the block at hand for so many milliseconds. True once it stands. */
  private carry(ms: number): boolean {
    const w = this.work!, list = w.c.solids, t = performance.now();
    while (w.i < list.length) { const s = list[w.i++]; if (!s.hero?.bare) build(s, w.m, w.g, w.near); if (s.first) s.hero!.build!(w.m, w.g, w.near); if (w.i < list.length && performance.now() - t > ms) return false; }
    if (ms < 100 && performance.now() - t > ms) return false; // handing it over is a frame's work of its own
    this.work = null;
    const o = this.finish(w.m, w.g, w.near);
    if (w.near) { w.c.near = o; if (w.c.far) w.c.far.visible = false; } else w.c.far = o;
    this.group.add(o);
    return true;
  }
  private finish(m: MeshBuilder, g: GlassBuilder, near: boolean): THREE.Group {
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

/** Whether wall `i` of a redrawn outline runs along a mapped wall that faces a street. */
function facing(parts: Part[], id: string, p: number[], i: number): number {
  const wall = (q: number[], k: number) => { const n = q.length, a = [q[k], q[k + 1]], b = [q[(k + 2) % n], q[(k + 3) % n]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, u: (b[0] - a[0]) / l, v: (b[1] - a[1]) / l }; };
  const w = wall(p, i);
  return parts.some((o) => o.id === id && o.p.some((_, k) => { if (k % 2 || o.f[(k / 2) * 3] !== 1) return false; const e = wall(o.p, k); return e.u * w.u + e.v * w.v > 0.9 && Math.abs((e.x - w.x) * w.v - (e.z - w.z) * w.u) < 450 && Math.hypot(e.x - w.x, e.z - w.z) < 1200; })) ? 1 : 0;
}

function ringOf(p: number[]): V2[] {
  const ring: V2[] = [];
  for (let i = 0; i < p.length; i += 2) ring.push([p[i] / 100, p[i + 1] / 100]);
  return ring;
}

function signedArea(ring: V2[]): number {
  let area = 0;
  ring.forEach(([x, z], i) => { const [a, b] = ring[(i + 1) % ring.length]; area += x * b - a * z; });
  return area / 2;
}

/** Outer rings stay counter-clockwise so extruded walls keep outward normals; holes stay clockwise. */
function orientRing(ring: V2[], f: number[] | undefined, ccw: boolean): { ring: V2[]; f?: number[] } {
  if (ring.length < 3) return { ring, f };
  const wantPositive = ccw;
  if ((signedArea(ring) > 0) === wantPositive) return { ring, f };
  const reversed = ring.slice().reverse();
  if (!f || f.length < ring.length * 3) return { ring: reversed, f };
  const edges: number[][] = [];
  for (let i = 0; i < ring.length; i++) edges.push([f[i * 3], f[i * 3 + 1], f[i * 3 + 2]]);
  edges.reverse();
  const nf: number[] = [];
  for (const e of edges) nf.push(e[0], e[1], e[2]);
  return { ring: reversed, f: nf };
}

/** Every roof here is the lower envelope of a few planes: y = min(a·x + b·z + c). */
function solid(part: Part): Solid {
  const raw = ringOf(part.p);
  const oriented = orientRing(raw, part.f, true);
  const ring = oriented.ring;
  if (oriented.ring !== raw) {
    const n = raw.length;
    const gw = part.gw == null ? undefined : (n - 2 - part.gw + n) % n;
    let ga = part.ga, da = part.da;
    if (part.gw != null && (ga != null || da != null)) {
      const p = raw[part.gw], q = raw[(part.gw + 1) % n];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (ga != null) ga = len - ga;
      if (da != null) da = len - da;
    }
    let dw = part.dw;
    if (dw != null && dw >= 0) {
      const p = raw[dw], q = raw[(dw + 1) % n];
      if (part.da != null) da = Math.hypot(q[0] - p[0], q[1] - p[1]) - part.da;
      dw = (n - 2 - dw + n) % n;
    }
    part = { ...part, f: oriented.f ?? part.f, gw, ga, da, dw };
  } else if (oriented.f) part = { ...part, f: oriented.f };
  const holes: V2[][] = [];
  const holeF: number[] = [];
  let fOff = ring.length * 3;
  for (const hp of part.h ?? []) {
    const raw = ringOf(hp);
    const slice = part.f.length >= fOff + raw.length * 3 ? part.f.slice(fOff, fOff + raw.length * 3) : undefined;
    const o = orientRing(raw, slice, false);
    holes.push(o.ring);
    if (o.f) holeF.push(...o.f);
    fOff += raw.length * 3;
  }
  if (holeF.length) part = { ...part, f: [...part.f.slice(0, ring.length * 3), ...holeF] };
  const ca = Math.cos(part.a), sa = Math.sin(part.a);
  const U = ring.map(([x, z]) => x * ca + z * sa);
  const V = ring.map(([x, z]) => -x * sa + z * ca);
  const uAx: V2 = [ca, sa], vAx: V2 = [-sa, ca];
  const [T, tA, O, oA] = part.ax === 1 ? [U, uAx, V, vAx] : [V, vAx, U, uAx];
  const t0 = Math.min(...T), t1 = Math.max(...T), o0 = Math.min(...O), o1 = Math.max(...O), w = t1 - t0;
  const rise = part.r - part.e;
  const planes: [number, number, number][] = [];
  const slope = (ax: V2, k: number, from: number) => planes.push([ax[0] * k, ax[1] * k, part.e - k * from]);
  if (part.pl) for (let i = 0; i < part.pl.length; i += 3) planes.push([part.pl[i], part.pl[i + 1], part.pl[i + 2]]);
  else if (part.t === "flat") planes.push([0, 0, part.e]);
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
  const footprint = Math.abs(area) / 2;
  const houseCls = ["house", "detached", "residential", "bungalow", "semidetached_house", "terrace"].includes(part.c ?? "");
  const town = GETTYSBURG ? Math.abs(cx) < 330 && cz > -330 && cz < 420 : !houseCls && (["commercial", "retail", "apartments", "industrial", "warehouse", "school", "church", "office", "roof"].includes(part.c ?? "") || !!part.shop || ["restaurant", "cafe", "fast_food", "bank", "pharmacy", "fuel"].includes(part.amenity ?? "") || ((part.c ?? "yes") === "yes" && footprint > 460) || footprint > 560);
  return { part, ring, holes, planes, seed, cx, cz, area: Math.abs(area) / 2, town, hero: KNOWN[part.id] };
}

const top = (s: Solid, x: number, z: number) => Math.min(...s.planes.map((p) => p[0] * x + p[1] * z + p[2]));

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

function archetype(s: Solid): "shop" | "fuel" | "house" | "block" | "church" | "warehouse" | "plain" {
  if (s.part.dw != null && !GETTYSBURG) return "house";
  if (!GETTYSBURG && TOWER[s.part.win ?? ""]) return "block";
  const c = s.part.c ?? "", a = s.part.amenity ?? "";
  if (c === "roof" || a === "fuel") return "fuel";
  if (c === "church" || c === "shrine" || a === "place_of_worship") return "church";
  if (c === "warehouse" || c === "industrial") return "warehouse";
  if (s.part.shop || s.part.sf || ["retail", "commercial"].includes(c) || ["restaurant", "cafe", "fast_food", "bank", "pharmacy"].includes(a) || s.part.office) return "shop";
  const rise = s.part.e - (s.part.g ?? s.part.y);
  if (ABROAD) return (["house", "detached", "residential", "bungalow", "semidetached_house", "terrace", "shed", "garage"].includes(c) && rise < 9.5) ? "house" : "plain";
  if (["apartments", "office", "hotel"].includes(c) || (s.part.n ?? 0) >= 3) return "block";
  if (!GETTYSBURG && (rise >= 11 || (s.part.t === "flat" && s.area >= 220 && rise >= 7.5) || s.part.win === "curtain") && !(LOOK === "adobe" && !(s.part.mat || "").includes("glass"))) return "block";
  if (["house", "detached", "residential", "bungalow", "semidetached_house", "terrace", "shed", "garage"].includes(c) || (!s.town && s.area < 460 && (s.part.n ?? 0) < 3 && (GETTYSBURG || rise < 9.5))) return "house";
  return "plain";
}

/** Northern New Mexico, where downtown building rules ask for earth-coloured stucco, flat roofs and parapets. */
const pueblo = () => !GETTYSBURG && LOOK === "adobe" && SITE.lat > 34.8 && SITE.lat < 37 && SITE.lon > -107 && SITE.lon < -105;
const ADOBE = ["#b98f68", "#a97f5a", "#c49c74", "#b38763", "#bd9a78", "#a8805f", "#c7a27e"];
const TIMBER = finish(Mat.Wood, "#6a4a31");

/** Which of the two local styles, and the colours, are chosen from the building's id: no open source records them. */
function puebloStyle(s: Solid, base: Look, h: (k: number) => number): Look {
  const tagged = (s.part.mat || "").toLowerCase();
  if (tagged && !/adobe|stucco|plaster/.test(tagged)) return base;
  const wall = finish(Mat.Plaster, pick(ADOBE, h(3)));
  const territorial = h(15) < 0.38;              // brick coping and white joinery; otherwise rounded parapets and beam ends
  const paint = finish(Mat.Plain, territorial ? "#ebe6d9" : pick(["#6a4a31", "#7a573b", "#4f7f83", "#e4ddcc"], h(2)));
  return {
    ...base, wall, trim: paint, cornice: 0, shutter: undefined,
    lintel: territorial ? "hood" : "stone", lintelFinish: territorial ? paint : TIMBER,
    coping: territorial ? finish(Mat.Brick, "#8d4f3c") : wall,
    vigas: !territorial && s.area > 60 && h(16) < 0.55 ? TIMBER : undefined,
    winW: 1, winH: 1.4, shop: finish(Mat.Plain, territorial ? "#e4ddcc" : pick(["#6a4a31", "#59402c", "#4f7f83"], h(11))),
    awning: h(12) < 0.18 ? base.awning : undefined,
  };
}

function style(s: Solid): Look {
  const h = (k: number) => hash(s.seed, k);
  const kind = archetype(s);
  const big = s.area > 650 || kind === "block" || kind === "warehouse";
  const shed = s.area < 50 && s.part.e - (s.part.g ?? s.part.y) < 4;
  const region = GETTYSBURG ? null : regionOf(SITE.lat, SITE.lon);
  const adobe = LOOK === "adobe" || region?.id === "southwest" || region?.id === "desert";
  const mat = (s.part.mat || "").toLowerCase();
  const brickLook = String(LOOK) === "brick";
  const glass = mat.includes("glass");
  const metal = mat.includes("metal") || mat.includes("steel") || mat.includes("tin");
  const concrete = mat.includes("concrete") || mat.includes("cement");
  const brick = GETTYSBURG ? big || h(1) < (s.town ? 0.68 : 0.36) : !adobe && !glass && !metal && (mat.includes("brick") || (!mat && (brickLook || (region?.wallMats[0] === "brick" && h(1) < 0.62) || big && brickLook)));
  const stone = !glass && !metal && (mat.includes("stone") || mat.includes("lime") || (!mat && region?.wallMats.includes("stone") && h(14) < 0.22));
  const wood = !glass && !metal && !concrete && (mat.includes("wood") || mat.includes("clap") || mat.includes("timber") || (!brick && !adobe && !stone && !mat && (LOOK === "clapboard" || region?.wallMats[0] === "wood")));
  const trim = finish(Mat.Plain, brick ? pick(TRIMS, h(2)) : "#eeebe2");
  const painted = brick && !big && h(9) < 0.16;
  const plaster = adobe ? pick(region?.wallCols.map((c) => `#${c}`) ?? ["#c4a882", "#d2b48c", "#cbb892", "#b8956a", "#d8c4a0"], h(3)) : pick((region?.wallCols ?? ["d8cfc0"]).map((c) => `#${c}`), h(3));
  const sampled = !GETTYSBURG && s.part.wc && usableWall(`#${s.part.wc}`) ? `#${s.part.wc}` : "";
  const wall = GETTYSBURG
    ? (adobe ? finish(Mat.Plaster, plaster) : brick ? painted ? finish(Mat.PaintedBrick, pick(["#e2ddcf", "#c9b9a0", "#a7a89c"], h(3))) : finish(Mat.Brick, pick(BRICKS, h(3))) : LOOK === "clapboard" || h(4) < 0.12 ? finish(LOOK === "clapboard" ? Mat.Clapboard : Mat.Plaster, LOOK === "clapboard" ? pick(SIDING, h(3)) : "#d5ccb8") : finish(Mat.Clapboard, pick(SIDING, h(3))))
    : glass ? finish(Mat.Plain, sampled || (s.part.wc && !usableWall(`#${s.part.wc}`) && parseInt(s.part.wc, 16) < 0x555555 ? "#2d343a" : "#8aa0aa"))
    : metal ? finish(Mat.Seam, sampled || "#8a8d8c")
    : concrete ? finish(Mat.Concrete, sampled || "#b0aaa0")
    : adobe && !glass || mat.includes("stucco") || mat.includes("adobe") || mat.includes("plaster") ? finish(Mat.Plaster, sampled || plaster)
    : stone ? finish(Mat.Ashlar, sampled || plaster)
    : brick ? finish(painted || sampled ? Mat.PaintedBrick : Mat.Brick, sampled || (painted ? pick(["#e2ddcf", "#c9b9a0", "#a7a89c"], h(3)) : pick(region?.id === "chicago" ? ["#8a4034", "#7a3b32", "#945044", "#6e3830"] : BRICKS, h(3))))
    : wood ? finish(Mat.Clapboard, sampled || pick(SIDING, h(3)))
    : finish(Mat.Plaster, sampled || plaster);
  const edge = region?.ways ? { mat: Mat.Plain, color: wall.color.map((v) => Math.min(1, v * 0.9 + 0.03)) as V3 } : trim;
  const shutterP = region?.shutters ?? 0.45;
  const plain: Look = {
    wall,
    trim: edge, door: finish(Mat.Plain, shed ? "#dedacd" : pick(DOORS, h(5))),
    shutter: !big && !shed && h(6) < shutterP ? finish(Mat.Plain, pick(["#1f2f28", "#20242a", "#3a1e1c", "#2a3b4a"], h(7))) : undefined,
    cornice: GETTYSBURG ? (s.town && brick && s.part.t !== "gable" ? 0.55 : 0) : adobe && s.part.t === "flat" ? 0.32 : s.town && s.part.t !== "gable" ? 0.5 : 0,
    corniceFinish: edge, lintel: brick ? pick(["stone", "arch", "hood"] as const, h(8)) : adobe ? "none" : "wood", lintelFinish: brick ? finish(Mat.Concrete, "#b9b0a0") : edge,
    panes: pick([{ across: 2, up: 1, down: 1 }, { across: 2, up: 2, down: 2 }, { across: 3, up: 2, down: 2 }], h(10)),
    winW: big ? 1.3 : LOOK === "clapboard" || wood ? 1.08 : 0.92, winH: big ? 1.8 : LOOK === "clapboard" || wood ? 1.78 : 1.62,
    shop: finish(Mat.Plain, pick(SHOPS, h(11))), awning: (GETTYSBURG ? h(12) < 0.35 : (kind === "shop" || s.town || !!s.part.shop) && h(12) < 0.62) ? finish(Mat.Plain, pick(["#23402f", "#5b1f22", "#1f2f4a", "#8a7a5a"], h(13))) : undefined,
  };
  if (region && !region.ways && kind === "house") plain.old = s.part.age !== undefined ? s.part.age === 0 : h(42) < oldShare(SITE.lat, SITE.lon, region.id);
  if (s.part.dw != null && kind === "house" && plain.old) plain.garage = finish(Mat.Plain, pick(["#efece4", "#e9e2d2", "#d9cdb6"], h(17)));
  if (s.part.dw != null && kind === "house" && !plain.old) {
    plain.garage = finish(Mat.Plain, pick(["#efece4", "#e9e2d2", "#efece4", "#d9cdb6", "#c9b99c", "#7a5c44"], h(17)));
    plain.shutter = undefined;
    plain.lintel = "none";
    plain.trim = finish(Mat.Plain, pick(["#f1eee6", "#efe8d8", "#e6dcc6", "#8a6a50", "#6d5a4a"], h(18)));
  }
  if (region?.ways && !glass) {
    const v = panels(region.ways), dim = 0.92 + h(19) * 0.16;
    plain.winW = v.w * dim; plain.winH = v.h * dim; plain.pitch = v.pitch * (0.92 + h(20) * 0.2); plain.sash = finish(Mat.Plain, pick(v.frame, h(22))); plain.deep = v.deep;
    plain.panes = v.sash ? pick([{ across: 1, up: 1, down: 1 }, { across: 2, up: 1, down: 1 }, { across: 2, up: 2, down: 2 }], h(10)) : { across: 2, up: 0, down: 1 };
    plain.shutter = !shed && v.leaves && h(6) < v.leaves[0] ? finish(Mat.Plain, pick(v.leaves[1], h(7))) : undefined;
    if (v.bare) plain.lintel = "none";
  }
  if (region && !region.ways && !adobe && !shed) local(s, plain, kind, h, mat, !!sampled);
  return pueblo() ? puebloStyle(s, plain, h) : plain;
}

const STUFF: Record<Stuff, [Mat, string[]]> = { brick: [Mat.Brick, BRICKS], painted: [Mat.PaintedBrick, ["#e2ddcf", "#c9b9a0", "#a7a89c"]], wood: [Mat.Clapboard, SIDING], stucco: [Mat.Plaster, ["#d8cfc0", "#e2d6c4"]], stone: [Mat.Ashlar, ["#b9b2a2"]], concrete: [Mat.Concrete, ["#b0aaa0"]], metal: [Mat.Seam, ["#a4a9a8"]] };
/** What the city is known for, where the map does not say what a building is made of. */
function local(s: Solid, look: Look, kind: ReturnType<typeof archetype>, h: (k: number) => number, tagged: string, coloured: boolean): void {
  const rise = s.part.e - (s.part.g ?? s.part.y), m = mannerOf(SITE.lat, SITE.lon), home = kind === "house";
  if (kind === "fuel" || rise > 27 || TOWER[s.part.win ?? ""] || tagged.includes("glass")) return;
  const row = !!s.part.row, own = m && kind !== "church" && kind !== "warehouse" && s.area < 1500;
  if (!own && home && !(row && look.old && SITE.lon > -91.5 && SITE.lat > 36.5)) return;
  const terrace = !own && home && row && look.old && SITE.lon > -91.5 && SITE.lat > 36.5;
  const mix = terrace ? TERRACES : own ? home && !row ? m.homes : !row && kind === "block" || s.area > 420 ? m.blocks ?? m.rows : m.rows : mixOf(kind, SITE.lon < -102);
  let brick = look.wall.mat === Mat.Brick || look.wall.mat === Mat.PaintedBrick;
  if (s.part.gm || !tagged && !coloured) {
    const d = draw(mix, h(31), h(32)), [mat, cols] = STUFF[d.stuff];
    look.wall = finish(mat, d.colour ?? pick(cols, h(33)));
    brick = d.stuff === "brick" || d.stuff === "painted";
    look.lintel = brick || d.stuff === "stone" ? pick(["stone", "arch", "hood"] as const, h(8)) : d.stuff === "wood" ? "wood" : "none";
    look.lintelFinish = brick ? finish(Mat.Concrete, "#b9b0a0") : look.trim;
  }
  if (terrace) look.cornice = s.part.t === "flat" && h(36) < 0.85 ? 0.5 : 0;
  if (!own) return;
  const modern = s.part.dw != null && !look.old;
  if (m.trim && !modern) { look.trim = finish(Mat.Plain, pick(m.trim, h(34))); if (!brick) look.lintelFinish = look.trim; }
  const [share, colours] = m.shutters ?? [0.1, ["#20242a"]];
  look.shutter = s.area < 420 && rise < 16 && !modern && h(35) < share ? finish(Mat.Plain, pick(colours, h(7))) : undefined;
  if (m.doors) look.door = finish(Mat.Plain, pick(m.doors, h(5)));
  if (row || kind !== "house") {
    if (m.lintel) look.lintel = look.wall.mat === Mat.Clapboard ? "wood" : pick(m.lintel, h(8));
    look.cornice = s.part.t === "flat" && (row || s.area < 900) && h(36) < (m.cornice ?? 0) ? 0.45 + h(37) * 0.2 : 0;
    look.corniceFinish = m.crown ? finish(Mat.Plain, pick(m.crown, h(38))) : look.trim;
    if (m.win && s.area < 600) { look.winW = m.win[0] * (0.95 + h(39) * 0.1); look.winH = m.win[1] * (0.95 + h(40) * 0.1); }
  }
}

function wallLoop(s: Solid, ring: V2[], f0: number, m: MeshBuilder, g: GlassBuilder, near: boolean, look: Look, floor: number, h: number, parapet: number, shedSize: boolean, hole: boolean): void {
  const { part } = s;
  const n = ring.length;
  const skirt = GETTYSBURG ? 0.6 : 1.5;
  for (let i = 0; i < n; i++) {
    const p = ring[i], q = ring[(i + 1) % n];
    const dx = q[0] - p[0], dz = q[1] - p[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.06) continue;
    const fi = (f0 + i) * 3;
    const party = part.f[fi + 1] ?? 0, ground = part.f[fi + 2] ?? part.y;
    const nrm: V3 = [dz / len, 0, -dx / len];
    const right: V3 = [-dx / len, 0, -dz / len];
    const info = { part, len, normal: nrm, base: floor, top: part.e, mid: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as V2 };
    const spec = hole ? undefined : wallOf(s.hero, info);
    const front = !hole && (part.f[fi] === 1 || !!spec || bayOnWall(s, i));
    const seed = hash(s.seed, Math.round(p[0] * 10), Math.round(p[1] * 10));
    const pen = new WallPen(m, g, [q[0], 0, q[1]], right, nrm, len, near, seed, look);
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
    m.span = [Math.max(Math.min(ground, floor), floor - 4), low];
    const y0 = GETTYSBURG ? part.y - skirt : part.mh ? (part.g ?? part.y) : Math.min(part.y, ground) - 0.4;
    // Party height 0 means "no neighbour" in Gettysburg, where eaves sit above zero. Baked towns
    // subtract median elevation, so a missing neighbour must be tested against this building's base.
    const neighbour = party > part.y + 1;
    const open = neighbour && party > low - 0.4;
    if (open && party > Math.max(...line.map((v) => v[1])) - 0.05 && (GETTYSBURG || !front)) continue;
    const from = Math.max(y0, neighbour ? party - 0.4 : y0);
    const body = low;
    if ((part.f[fi] === 2 || !GETTYSBURG && !!part.mh && !spec && body - from > 6) && from > part.y + 1 && body - from > 1.9 && len > 2) {
      // The part of a taller volume that shows above a lower one of the same building keeps its windows.
      let y = from;
      for (const b of layout(s, look, len, false, h, body, seed, shedSize, ground, i)) {
        if (b.y1 < from + 0.7) continue;
        const y0 = Math.max(y, b.y0);
        if (y0 > y) pen.rect(0, y, len, y0, look.wall);
        pen.band({ ...b, y0, open: b.open.filter((o) => o.kind !== "door" && o.kind !== "garage" && b.y0 + o.sill > y0 + 0.3).map((o) => ({ ...o, sill: b.y0 + o.sill - y0 })) }, look);
        y = b.y1;
      }
      pen.rect(0, y, len, body, look.wall);
    } else if ((from > part.y + 1 && !spec) || len < 1.6) pen.rect(0, from, len, body, look.wall);
    else {
      info.top = body;
      const bands = spec ? bandsOf(spec, info) : s.hero?.fill ? s.hero.fill(len, floor, body, ground, front) : layout(s, look, len, front, h, body, seed, shedSize, ground, i);
      if (!GETTYSBURG && !spec) for (const b of bands) for (const o of b.open) if (o.kind === "door" && !mappedSteps(s, pen, o.at)) o.sill = ground - b.y0;
      pen.rect(0, y0, len, bands[0]?.y0 ?? body, look.base ?? look.wall);
      for (const b of bands) pen.band(b, look);
      if (!spec && near) for (const b of bands) for (const o of b.open) if (o.kind === "door") {
        const mapped = GETTYSBURG ? 0 : mappedSteps(s, pen, o.at);
        if (GETTYSBURG) pen.stoop(o.at, o.w, b.y0 + o.sill, ground);
        else if (mapped) pen.stoop(o.at, o.w, b.y0 + o.sill, b.y0 + o.sill - mapped * 0.17, mapped);
      }
      const last = bands.length ? bands[bands.length - 1].y1 : body;
      pen.rect(0, last, len, body, look.wall);
      if (GETTYSBURG && !spec && !s.hero && front && look.awning && bands[0]?.open.some((o) => o.kind === "shop")) pen.awning(0.2, len - 0.2, bands[0].y1 - 0.25, 1.1, look.awning);
      if (!GETTYSBURG && !spec && !s.hero && front && look.awning && bands[0]?.open.some((o) => o.kind === "shop" || o.kind === "door")) {
        // One canopy per entrance. A single awning across a long retail wall reads as a beam into the sky.
        const band = shopSignBand(floor, body, s.part.n);
        const yAwning = Math.min(band.y0 - 0.08, floor + 2.92);
        const doors = bands[0].open.filter((o) => o.kind === "door").sort((a, b) => a.at - b.at);
        const spots = doors.length ? doors : bands[0].open.filter((o) => o.kind === "shop");
        for (const o of spots) {
          const half = Math.min(3.05, Math.max(1.25, o.w / 2 + 1.45));
          const x0 = Math.max(0.18, o.at - half), x1 = Math.min(len - 0.18, o.at + half);
          if (x1 - x0 > 0.8 && yAwning > floor + 2.2) pen.awning(x0, x1, yAwning, 0.92, look.awning, 0.42);
        }
      }
      if (!GETTYSBURG && !spec && !s.hero && front && near) dressFront(s, pen, len, floor, body, look, i);
      if (spec) dressWall(spec, info, pen);
    }
    for (let k = 0; k < line.length - 1; k++) {
      const [a, ya] = line[k], [b, yb] = line[k + 1];
      if (b - a < 0.02) continue;
      if (ya > low + 0.02 && yb > low + 0.02) m.quad(pen.p(a, low), pen.p(b, low), pen.p(b, yb), pen.p(a, ya), look.wall, [a, low]);
      else if (ya > low + 0.02) m.tri(pen.p(a, low), pen.p(b, low), pen.p(a, ya), look.wall, [a, low]);
      else if (yb > low + 0.02) m.tri(pen.p(a, low), pen.p(b, low), pen.p(b, yb), look.wall, [a, low]);
    }
    if (look.cornice && front && from === y0) pen.cornice(low, spec?.cornice ? 0.7 : look.cornice, spec?.cornice ?? look.corniceFinish ?? look.trim);
    else if (parapet && look.coping) {
      // A thick wall top: rounded plaster, or a brick course standing a little proud.
      const brick = look.coping !== look.wall, t = 0.42, out = brick ? 0.07 : 0, up = brick ? 0.22 : 0.09;
      for (let k = 0; k < line.length - 1; k++) {
        const [a, ya] = line[k], [b, yb] = line[k + 1], f = look.coping, r = brick ? 0 : 0.1;
        m.quad(pen.p(a, ya, out), pen.p(b, yb, out), pen.p(b, yb + up - r * 0.4, out - r), pen.p(a, ya + up - r * 0.4, out - r), f);
        m.quad(pen.p(a, ya + up - r * 0.4, out - r), pen.p(b, yb + up - r * 0.4, out - r), pen.p(b, yb + up, -t / 2), pen.p(a, ya + up, -t / 2), f);
        m.quad(pen.p(a, ya + up, -t / 2), pen.p(b, yb + up, -t / 2), pen.p(b, yb + up - r, -t), pen.p(a, ya + up - r, -t), f);
        m.quad(pen.p(b, yb - parapet, -t), pen.p(a, ya - parapet, -t), pen.p(a, ya + up - r, -t), pen.p(b, yb + up - r, -t), look.wall);
        if (brick) m.quad(pen.p(b, yb, 0), pen.p(a, ya, 0), pen.p(a, ya, out), pen.p(b, yb, out), f);
      }
      if (near && look.vigas && !hole && from <= part.y + 1 && len > 3) {
        const n = Math.floor((len - 0.8) / 1.15), y = low - parapet - 0.32;
        for (let k = 0; k <= n; k++) { const x = len / 2 + (k - n / 2) * 1.15; pen.block(x - 0.09, y, x + 0.09, y + 0.18, 0, 0.42, look.vigas); }
      }
    } else if (parapet) {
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
  m.span = null;
}

function build(s: Solid, m: MeshBuilder, g: GlassBuilder, near: boolean): void {
  const { part, ring } = s;
  const look = { ...style(s), ...s.hero?.look };
  const n = ring.length;
  const floor = part.g ?? part.y;
  const h = part.e - floor;
  // On a house a nearly level roof is a patio cover or a low wing with eaves, not a parapet.
  const home = part.dw != null && !GETTYSBURG;
  const flat = !home && part.t === "flat" || !home && (part.t === "shed" && Math.abs(part.r - part.e) < 1.6);
  const shedSize = s.area < 50 && h < 4;
  const parapet = flat && !shedSize ? s.hero?.parapet ?? (look.coping ? 0.55 : LOOK === "adobe" ? 0.42 : 0.3) : 0;
  const overhang = flat ? 0 : s.town ? 0.22 : 0.38;
  const roofCol = rgb(`#${part.rc ?? (LOOK === "adobe" ? "c4a882" : "6b6b6b")}`);
  const roofMat = (part.rm || "").toLowerCase();
  const roofLayer = roofMat.includes("metal") || roofMat.includes("steel") ? Mat.Seam
    : roofMat.includes("concrete") ? Mat.Concrete
    : roofMat.includes("wood") || roofMat.includes("thatch") ? Mat.Wood
    : roofMat.includes("glass") ? Mat.Plain
    : roofMat === "tile" ? Mat.Slate
    : flat ? Mat.Plain : greenish(roofCol) ? Mat.Seam : Mat.Slate;
  const roof: Finish = s.hero?.roof ?? { mat: roofLayer, color: roofCol.map((v) => clamp(v * 0.62, 0.012, 0.5)) as V3 };

  wallLoop(s, ring, 0, m, g, near, look, floor, h, parapet, shedSize, false);
  let f0 = n;
  for (const hole of s.holes) {
    wallLoop(s, hole, f0, m, g, near, look, floor, h, parapet, shedSize, true);
    f0 += hole.length;
  }

  // Roof planes, carried out past the walls to make the eaves
  const outline = overhang ? ring.map((p, i) => {
    const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n];
    const k = (u: V2, v: V2, party: number): V3 => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [(v[1] - u[1]) / l, -(v[0] - u[0]) / l, party > part.y + 2 ? 0 : overhang]; };
    const n0 = k(a, p, part.f[((i + n - 1) % n) * 3 + 1]), n1 = k(p, b, part.f[i * 3 + 1]);
    const det = n0[0] * n1[1] - n0[1] * n1[0];
    if (Math.abs(det) < 0.15) return [p[0] + n1[0] * n1[2], p[1] + n1[1] * n1[2]] as V2;
    const ox = p[0] + (n0[2] * n1[1] - n1[2] * n0[1]) / det, oz = p[1] + (n1[2] * n0[0] - n0[2] * n1[0]) / det;
    // A near-parallel corner can throw the eave metres away and loft a fascia into the sky.
    if (Math.hypot(ox - p[0], oz - p[1]) > overhang + 0.85) return [p[0] + n1[0] * n1[2], p[1] + n1[1] * n1[2]] as V2;
    return [ox, oz] as V2;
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
    const punch = !overhang && s.holes.length > 0 && poly.length === ring.length;
    const tris = THREE.ShapeUtils.triangulateShape(poly.map((v) => new THREE.Vector2(v[0], v[1])), punch ? s.holes.map((hole) => hole.map((v) => new THREE.Vector2(v[0], v[1]))) : []);
    for (const [dy, f, sign] of overhang ? [[lift, roof, 1], [lift - 0.13, look.trim, -1]] as [number, Finish, number][] : [[lift, roof, 1]] as [number, Finish, number][]) {
      const base = m.pos.length / 3;
      const roofPts = punch ? [...poly, ...s.holes.flat()] : poly;
      for (const [x, z] of roofPts) m.vert([x, pl[0] * x + pl[1] * z + pl[2] + dy, z], [nn[0] * sign, nn[1] * sign, nn[2] * sign], x * -down[1] + z * down[0], -(x * down[0] + z * down[1]) * nl, f);
      for (const t of tris) {
        const [A, B, C] = t.map((k) => roofPts[k]);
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
const usableWall = (hex: string) => {
  const c = rgb(hex);
  const lum = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  return lum > 0.025 && lum < 0.86;
};

/** Distance along a wall as WallPen draws it: origin at the wall end, running back toward the start. */
function penAt(s: Solid, wall: number, x: number, z: number, len: number): number {
  const ring = s.ring, p = ring[wall], q = ring[(wall + 1) % ring.length];
  if (!p || !q) return len * 0.72;
  const dx = p[0] - q[0], dz = p[1] - q[1], L2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - q[0]) * dx + (z - q[1]) * dz) / L2));
  return Math.max(0.7, Math.min(len - 0.7, t * len));
}

/** Windows and doors for buildings without a facade of their own yet, sized from the real wall. */
function layout(s: Solid, look: Look, len: number, front: boolean, h: number, body: number, seed: number, shedSize: boolean, ground: number, wall = -1): Band[] {
  const y = s.part.g ?? s.part.y;
  /** How far the ground at this wall stands above the floor inside; negative where the land falls away. */
  const up = ground - y;
  const kind = GETTYSBURG ? "plain" : archetype(s);
  if (s.part.win === "arcade") {
    // Arches one above another, as on amphitheatres: about seven metres to a bay, and a plain attic on the highest walls.
    const deep = body - y, n = Math.max(1, Math.round((deep > 40 ? deep - 14 : deep) / 11.4)), high = (deep > 40 ? deep - 14 : deep) / n, bays = Math.max(1, Math.round(len / 6.8)), out: Band[] = [];
    for (let f = 0; f < n; f++) out.push({ y0: y + f * high, y1: y + (f + 1) * high, open: len < 3.4 ? [] : Array.from({ length: bays }, (_, k) => ({ at: ((k + 0.5) * len) / bays, sill: f ? 1.2 : 0.1, w: Math.min(4.3, (len / bays) * 0.64), h: Math.min(7, high - 2.6), kind: "arch" as const, round: true, open: true })) });
    if (deep > 40) out.push({ y0: y + n * high, y1: body, open: len < 3.4 ? [] : Array.from({ length: Math.ceil(bays / 2) }, (_, k) => ({ at: ((k + 0.5) * len) / Math.ceil(bays / 2), sill: 5, w: 1.1, h: 1.7, kind: "window" as const })) });
    return out;
  }
  if (s.part.c === "wall") return [{ y0: y, y1: body, open: [] }];
  if (!GETTYSBURG && TOWER[s.part.win ?? ""] && len > 2.4) {
    const deep = body - y, storeys = Math.max(2, s.part.n && Math.abs(deep / s.part.n - 3.6) < 1.1 ? s.part.n : Math.round(deep / 3.5)), first = deep > 22 ? 4.6 : 3.9, open: Opening[] = [];
    if (front && len > 4) {
      const n = Math.max(1, Math.round(len / 6.5)), u = len / n, d = Math.floor(hash(s.seed, 21) * n);
      for (let k = 0; k < n; k++) open.push(k === d ? { at: (k + 0.5) * u, sill: 0.05, w: Math.min(2.6, u - 1), h: 2.9, kind: "door", glass: 1 } : { at: (k + 0.5) * u, sill: 0.45, w: u - 0.9, h: first - 1.35, kind: "shop" });
    }
    return [{ y0: y, y1: y + first, open }, { y0: y + first, y1: body - 0.4, open: [], grid: { mat: TOWER[s.part.win!], bays: Math.max(1, Math.round(len / (s.part.win === "punched" ? 2.5 : 1.6))), rows: storeys - 1 } }];
  }
  if (shedSize) {
    const garage = Math.abs(up) < 0.4 && len > 2.8 && s.area > 16 && hash(s.seed, 40) < 0.7 && seed < 0.4;
    return [{ y0: y, y1: body, open: garage ? [{ at: len / 2, sill: Math.max(0, up), w: Math.min(len - 0.7, len > 5.4 ? 4.8 : 2.5), h: Math.min(2.1, body - y - 0.25), kind: "garage" }] : len > 2 && seed > 0.7 && up > -0.4 && up < 0.5 ? [{ at: len / 2, sill: Math.max(0, up), w: 0.9, h: 2, kind: "door" }] : [] }];
  }
  if (!GETTYSBURG && kind === "warehouse" && front) {
    const bays = Math.max(1, Math.floor((len - 1.2) / 4.2));
    return [{ y0: y, y1: body, open: Array.from({ length: bays }, (_, k) => ({ at: ((k + 0.5) * len) / bays, sill: 0.08, w: Math.min(3.4, len / bays - 0.5), h: Math.min(3.4, body - y - 0.3), kind: "garage" as const })) }];
  }
  if (ABROAD && kind === "church") {
    // Thick walls with a few tall windows high up, and one great door on the street.
    const high = body - y, n = high > 4.5 ? Math.max(len > 5 ? 1 : 0, Math.floor(len / 7.5)) : 0, open: Opening[] = [], sill = Math.max(2.4, high * 0.42), tall = Math.min(5.2, high * 0.36);
    if (front && len > 5) open.push({ at: len / 2, sill: 0.1, w: Math.min(2.4, len * 0.25), h: Math.min(4, high * 0.45), kind: "door", round: high > 6 });
    for (let k = 0; k < n; k++) { const at = ((k + 0.5) * len) / n; if (front && Math.abs(at - len / 2) < 2.4 && sill < 5) continue; open.push({ at, sill, w: Math.min(1.5, tall * 0.42), h: tall, kind: "arch", round: true }); }
    return [{ y0: y, y1: body, open }];
  }
  if (!GETTYSBURG && kind === "church" && front) {
    return [{ y0: y, y1: body, open: [
      { at: len / 2, sill: 0.1, w: Math.min(1.6, len * 0.28), h: Math.min(2.8, body - y - 0.8), kind: "door" },
      { at: len * 0.22, sill: 1.1, w: 0.7, h: Math.min(2.4, body - y - 1.6), kind: "arch" },
      { at: len * 0.78, sill: 1.1, w: 0.7, h: Math.min(2.4, body - y - 1.6), kind: "arch" },
    ] }];
  }
  if (!GETTYSBURG && retailBuilding(s) && len > 3.2) return retailLayout(s, look, len, front, body, wall);
  if (!GETTYSBURG && kind === "house" && s.part.dw != null) return homeLayout(s, look, len, front, body, seed, wall);
  if (!GETTYSBURG && kind === "house" && len > 3.2) {
    const region = regionOf(SITE.lat, SITE.lon);
    const tract = region.id === "socal" || region.id === "florida" || region.id === "desert";
    const floors = Math.max(1, Math.min(2, Math.round((body - y) / 3.15)));
    const bands: Band[] = [];
    for (let f = 0; f < floors; f++) {
      const y0 = y + ((body - y) * f) / floors;
      const y1 = y + ((body - y) * (f + 1)) / floors;
      const open: Opening[] = [];
      const garageHere = s.part.gx != null && s.part.gz != null && (() => {
        const ring = s.ring, p = ring[wall], q = ring[(wall + 1) % ring.length];
        if (!p || !q) return false;
        const dx = q[0] - p[0], dz = q[1] - p[1], L2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((s.part.gx! - p[0]) * dx + (s.part.gz! - p[1]) * dz) / L2));
        return Math.hypot(s.part.gx! - (p[0] + dx * t), s.part.gz! - (p[1] + dz * t)) < 0.8;
      })();
      if (f === 0 && (front || s.part.gw === wall || garageHere) && len > 3.4) {
        const below = !!s.part.row && len > 5.4 && hash(s.seed, 41) < (mannerOf(SITE.lat, SITE.lon)?.garage ?? 0), planned = s.part.gw === wall || garageHere || below;
        // WallPen measures openings from the wall end; driveway plans measure from the wall start.
        const fromStart = (at: number) => Math.max(0.7, Math.min(len - 0.7, len - at));
        const doorAt = planned && s.part.da != null ? fromStart(s.part.da) : len * (hash(s.seed, 21) < 0.5 ? 0.32 : 0.42);
        const garageAt = planned && s.part.gx != null && s.part.gz != null
          ? penAt(s, wall, s.part.gx, s.part.gz, len)
          : planned && s.part.ga != null ? fromStart(s.part.ga) : len * 0.72;
        open.push({ at: doorAt, sill: 0.12, w: 1.05, h: Math.min(2.15, Math.max(1.9, y1 - y0 - 0.35)), kind: "door" });
        if (planned) open.push({ at: garageAt, sill: 0.05, w: Math.min(tract ? 4.4 : 2.8, Math.max(2.4, len * 0.34)), h: Math.min(2.15, Math.max(1.9, y1 - y0 - 0.28)), kind: "garage" });
        for (const at of [len * 0.14, len * 0.5, len * 0.86]) {
          if (Math.abs(at - doorAt) > 1.35 && (!planned || Math.abs(at - garageAt) > 2.3)) open.push({ at, sill: 0.9, w: look.winW, h: Math.min(look.winH, y1 - y0 - 1.15), kind: "window", shutters: !!look.shutter });
        }
      } else if (f === 0 && front && len > 2.2) {
        open.push({ at: len * 0.5, sill: 0.12, w: 1.05, h: Math.min(2.15, Math.max(1.9, y1 - y0 - 0.35)), kind: "door" });
        for (const at of [len * 0.22, len * 0.78]) {
          if (Math.abs(at - len * 0.5) > 1.35) open.push({ at, sill: 0.9, w: look.winW, h: Math.min(look.winH, y1 - y0 - 1.15), kind: "window", shutters: !!look.shutter });
        }
      } else {
        const count = Math.max(1, Math.min(front ? 4 : 3, Math.floor((len - 1.1) / 3.1)));
        for (let k = 0; k < count; k++) {
          const at = (len * (k + 0.5)) / count;
          open.push({ at, sill: f === 0 ? 0.9 : 0.75, w: look.winW, h: Math.min(look.winH, y1 - y0 - 1.05), kind: "window", shutters: !!look.shutter && front });
        }
      }
      bands.push({ y0, y1, open });
    }
    return bands;
  }
  const adobeLook = !GETTYSBURG && (LOOK === "adobe" || regionOf(SITE.lat, SITE.lon).look === "adobe");
  const taggedGlass = (s.part.mat || "").includes("glass");
  const tall = !GETTYSBURG && (kind === "block" || (s.part.n ?? 0) >= 4 || body - y > 13 || ["office", "hotel", "apartments"].includes(s.part.c ?? ""));
  // Walk-ups and other small blocks have single windows; bands of glass are for offices.
  const walkup = s.area < 900 && body - y < 24 && !taggedGlass && s.part.c !== "office";
  if (tall && !walkup && !ABROAD && len > 2.4 && !(adobeLook && !taggedGlass)) {
    const floors = Math.max(2, Math.round((body - y) / 3.35));
    const bands: Band[] = [];
    for (let f = 0; f < floors; f++) {
      const y0 = y + ((body - y) * f) / floors;
      const y1 = y + ((body - y) * (f + 1)) / floors;
      const open: Opening[] = [];
      const bandH = y1 - y0;
      if (f === 0 && front && len > 4) {
        open.push({ at: len / 2, sill: 0.06, w: Math.min(3.2, len * 0.32), h: Math.min(3.1, bandH - 0.28), kind: "door", glass: 1 });
        const pane = Math.min(3.4, (len - 4.2) / 2);
        if (pane > 0.9) {
          open.push({ at: len * 0.2, sill: 0.18, w: pane, h: Math.min(2.7, bandH - 0.45), kind: "shop" });
          open.push({ at: len * 0.8, sill: 0.18, w: pane, h: Math.min(2.7, bandH - 0.45), kind: "shop" });
        }
      } else {
        const curtain = taggedGlass || (s.part.n ?? 0) >= 6 || body - y > 18;
        if (curtain) {
          const pier = 0.42;
          const w = Math.max(1.6, len - pier * 2);
          open.push({ at: len / 2, sill: 0.28, w, h: Math.min(bandH - 0.55, 2.85), kind: "curtain", glass: 2 });
        } else {
          const w = Math.max(1.8, len - 0.7);
          open.push({ at: len / 2, sill: 0.95, w, h: Math.min(1.55, bandH - 1.25), kind: "curtain", glass: 2 });
        }
      }
      bands.push({ y0, y1, open });
    }
    return bands;
  }
  const shop = !s.hero && (kind === "shop" || !!s.part.sf || !!s.part.shop) && front && s.area > 55 && (GETTYSBURG ? Math.abs(s.cz) < 150 && Math.abs(s.cx) < 170 : kind !== "house" && kind !== "church" && kind !== "warehouse");
  const civic = s.part.c === "civic";
  const floors = Math.max(1, Math.round((h - (shop ? 0.9 : 0.4)) / (civic ? 6.2 : s.area > 650 ? 3.7 : 3.05)));
  const first = floors === 1 ? body - y : shop ? Math.min(3.9, h * 0.42) : (body - y) / floors;
  const pitch = civic ? 4.2 : look.pitch ?? (s.area > 650 ? 3.4 : 2.35);
  const count = Math.max(1, Math.floor((len - 0.7) / pitch));
  const bands: Band[] = [];
  const sparse = !front && !s.part.f.some((v, i) => i % 3 === 0 && v === 1) ? 0.15 : front ? 0 : 0.4;
  if (up < -1.9) { // the slope leaves a full storey of the basement in the open
    const open: Opening[] = [], tall = -up;
    for (let k = 0; k < count; k++) {
      const at = (len * (k + 0.5)) / count;
      if (k === 0 && tall > 2.2) open.push({ at, sill: 0.05, w: 0.95, h: 2.02, kind: "door" });
      else if (hash(s.seed, k, 51) > 0.35) open.push({ at, sill: 0.8, w: look.winW, h: Math.min(1.3, tall - 1.05), kind: "window", shutters: false });
    }
    bands.push({ y0: ground, y1: y, open });
  }
  const drive = !!s.part.row && front && !shop && len > 5.4 && first > 2.6 && Math.abs(up) < 0.8 && hash(s.seed, 41) < (GETTYSBURG ? 0 : mannerOf(SITE.lat, SITE.lon)?.garage ?? 0);
  const sunk = up > 0.12, walkout = up < -1.4;
  for (let f = 0; f < floors; f++) {
    const y0 = f === 0 ? y : y + first + ((body - y - first) * (f - 1)) / (floors - 1);
    const y1 = f === 0 ? y + first : y + first + ((body - y - first) * f) / (floors - 1);
    const open: Opening[] = [];
    const bandH = y1 - y0;
    if (f === 0 && shop && len > 3.4 && up < 0.6) {
      const lift = Math.max(0, up - 0.05);
      const units = Math.max(1, Math.round(len / 7));
      const u = len / units;
      for (let k = 0; k < units; k++) {
        const c = u * k + u / 2;
        const side = (u - 1.5) / 2 - 0.35;
        open.push({ at: c, sill: 0.12 + lift, w: 1.05, h: 2.75 - lift, kind: "door", glass: 1 });
        if (side > 0.8) for (const d of [-1, 1]) open.push({ at: c + d * (0.72 + side / 2), sill: 0.55 + lift, w: side, h: Math.min(2.45, bandH - 1) - lift, kind: "shop" });
      }
    } else if (f === 0 && drive) {
      open.push({ at: len * 0.24, sill: Math.max(0.12, up + 0.12), w: 1.1, h: Math.min(2.2, bandH - 0.5 - Math.max(0, up)), kind: "door" }, { at: len * 0.68, sill: Math.max(0.03, up), w: 2.6, h: Math.min(2.2, bandH - 0.4 - Math.max(0, up)), kind: "garage" });
    } else for (let k = 0; k < count; k++) {
      const at = (len * (k + 0.5)) / count;
      const isDoor = f === 0 && front && !walkout && bandH - up > 2.1 && k === Math.floor(count * (hash(s.seed, 21) < 0.5 ? 0 : 0.5));
      if (isDoor) { const sill = sunk ? up + 0.12 : 0.35; open.push({ at, sill, w: 1, h: Math.min(2.6, bandH - sill - 0.12), kind: "door" }); continue; }
      if (hash(s.seed, Math.round(at * 10) + Math.round(seed * 997), front ? 1 : f) < sparse) continue;
      const wh = Math.min(look.winH, bandH - 1.05);
      const sill = Math.min(0.85, bandH * 0.28), raise = f === 0 ? Math.max(0, up + 0.2 - sill) : 0; // never below the lawn
      if (civic) open.push({ at, sill: Math.max(0.9, up + 0.3), w: 1.7, h: Math.max(1.4, Math.min(4, bandH - 2)), kind: "arch", round: bandH > 4.5 && f === (floors > 2 ? 1 : 0) });
      else if (look.pitch && f > 0) open.push(upper(s, look, at, k, front, bandH, f));
      else if (wh - raise > 0.45) open.push({ at, sill: sill + raise, w: look.winW, h: wh - raise, kind: "window" });
    }
    bands.push({ y0, y1, open });
  }
  return bands;
}

/** A house whose garage, drive and street side are known: wide openings toward the street and the garden, few at the sides. */
function homeLayout(s: Solid, look: Look, len: number, front: boolean, body: number, seed: number, wall: number): Band[] {
  const { part } = s, y = part.g ?? part.y;
  const floors = Math.max(1, Math.min(3, Math.round((body - y) / 2.9)));
  const bands: Band[] = [];
  for (let f = 0; f < floors; f++) {
    const y0 = y + ((body - y) * f) / floors, y1 = y + ((body - y) * (f + 1)) / floors, tall = y1 - y0;
    const open: Opening[] = [], used: [number, number][] = [];
    const add = (o: Opening) => { open.push(o); used.push([o.at - o.w / 2, o.at + o.w / 2]); };
    if (f === 0 && part.gw === wall && part.gx != null && part.gz != null) {
      const w = Math.min((part.gs ?? 3) > 4 ? 4.88 : 2.6, len - 0.5);
      add({ at: Math.max(w / 2 + 0.2, Math.min(len - w / 2 - 0.2, penAt(s, wall, part.gx, part.gz, len))), sill: 0.03, w, h: Math.min(2.15, tall - 0.25), kind: "garage" });
    }
    if (f === 0 && part.dw === wall && part.da != null) add({ at: Math.max(0.65, Math.min(len - 0.65, len - part.da)), sill: 0.12, w: 0.96, h: Math.min(2.05, tall - 0.2), kind: "door" });
    // Windows go where the garage and the door leave room.
    used.sort((a, b) => a[0] - b[0]);
    let from = 0;
    for (const [a, b] of [...used, [len, len] as [number, number]]) {
      const room = a - from, n = Math.max(1, Math.round(room / (look.old ? 2.7 : front ? 4.2 : 4.6)));
      if (room > 1.7) for (let k = 0; k < n; k++) {
        const at = from + (room * (k + 0.5)) / n, r = hash(s.seed, Math.round(at * 7) + Math.round(seed * 997), f + 60);
        if (!front && r < 0.3) continue;
        if (look.old) { // single upright sashes, one above another
          const h = Math.min(look.winH, tall - 1.05);
          if (room / n > look.winW + 0.4) open.push({ at, sill: Math.max(0.55, Math.min(2.35, tall - 0.3) - h), w: look.winW, h, kind: "window", shutters: !!look.shutter && front && room / n > look.winW * 2 + 0.3 });
          continue;
        }
        const patio = f === 0 && !front && r > 0.86 && room / n > 3.6;
        const w = Math.min(room / n - 0.8, patio ? 2.4 : front ? (r > 0.5 ? 2.3 : 1.7) : r > 0.6 ? 1.5 : 0.9);
        if (w < 0.5) continue;
        const h = patio ? 2.03 : front ? 1.3 : r > 0.6 ? 1.15 : 0.9;
        open.push({ at, sill: patio ? 0.1 : Math.max(0.5, Math.min(2.08, tall - 0.3) - h), w, h: Math.min(h, tall - 0.8), kind: "window", shutters: false, panes: { across: w > 1.9 && !patio ? 3 : w > 0.8 ? 2 : 1, up: 0, down: 1 } });
      }
      from = Math.max(from, b);
    }
    bands.push({ y0, y1, open });
  }
  return bands;
}

/** Fascia sign, porch, canopy posts and steeple cues that make a front read as the real use. */
function mappedSteps(s: Solid, pen: WallPen, at: number): number {
  const es = s.part.es ?? [];
  for (let i = 0; i + 2 < es.length; i += 3) {
    const p = pen.p(at, 0, 0.2);
    if (Math.hypot(p[0] - es[i], p[2] - es[i + 1]) < 2.2) return es[i + 2];
  }
  return 0;
}

/** Shops built for the car since the 1960s are one tall storey behind a blank parapet. Higher walls belong to older shops in town, with storeys above. */
function oneTall(s: Solid): boolean {
  return !GETTYSBURG && LOOK === "mixed" && (s.part.n ?? 1) < 2 && s.area > (ABROAD ? 600 : 150) && s.part.e - (s.part.g ?? s.part.y) < (ABROAD ? 8 : s.area > 1200 ? 11 : mannerOf(SITE.lat, SITE.lon) && s.part.row ? 5.6 : 7.6);
}

function retailBuilding(s: Solid): boolean {
  const c = s.part.c ?? "", a = s.part.amenity ?? "";
  return !!(s.part.shop || s.part.sf || s.part.sb?.length || ["retail", "commercial", "supermarket"].includes(c) || ["restaurant", "cafe", "fast_food", "bank", "pharmacy"].includes(a));
}

function bayOnPoint(s: Solid, wall: number, x: number, z: number): boolean {
  const ring = s.ring, p = ring[wall], q = ring[(wall + 1) % ring.length];
  if (!p || !q) return false;
  const dx = q[0] - p[0], dz = q[1] - p[1], L2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / L2));
  return Math.hypot(x - (p[0] + dx * t), z - (p[1] + dz * t)) < 0.7;
}

function bayOnWall(s: Solid, wall: number): boolean {
  const ring = s.ring, p = ring[wall], q = ring[(wall + 1) % ring.length];
  if (!p || !q || !s.part.sb) return false;
  for (let i = 0; i + 1 < s.part.sb.length; i += 2) {
    const x = s.part.sb[i], z = s.part.sb[i + 1];
    const dx = q[0] - p[0], dz = q[1] - p[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / L2));
    if (Math.hypot(x - (p[0] + dx * t), z - (p[1] + dz * t)) < 0.7) return true;
  }
  return false;
}

/** A window above the ground floor abroad, now and then behind a railing. */
function upper(s: Solid, look: Look, at: number, k: number, front: boolean, bandH: number, f: number): Opening {
  const railed = front && !!look.deep && hash(s.seed, 23) < (panels(regionOf(SITE.lat, SITE.lon).ways!).rail ?? 0) && (look.deep < 0.6 || (k + (hash(s.seed, 24) < 0.5 ? f : 0)) % 2 === 0);
  return railed ? { at, sill: 0.14, w: look.winW, h: Math.min(2.3, bandH - 0.55), kind: "window", rail: true } : { at, sill: Math.min(0.85, bandH * 0.28), w: look.winW, h: Math.min(look.winH, bandH - 1.05), kind: "window" };
}

function retailLayout(s: Solid, look: Look, len: number, front: boolean, body: number, wall: number): Band[] {
  const y = s.part.g ?? s.part.y;
  const floors = oneTall(s) ? 1 : retailFloors(s.part.n, body - y);
  const first = floors === 1 ? body - y : Math.min(3.8, (body - y) * 0.48);
  const bands: Band[] = [];
  for (let f = 0; f < floors; f++) {
    const y0 = f === 0 ? y : y + first + ((body - y - first) * (f - 1)) / Math.max(1, floors - 1);
    const y1 = f === 0 ? y + first : y + first + ((body - y - first) * f) / Math.max(1, floors - 1);
    const open: Opening[] = [];
    const bandH = y1 - y0;
    if (f === 0 && (front || bayOnWall(s, wall)) && len > 3.4) {
      const bays = bayAts(s, wall, len);
      const units = Math.max(1, Math.round(len / 7));
      const spots = bays.length ? bays : Array.from({ length: units }, (_, k) => ((k + 0.5) * len) / units);
      for (const c of spots) {
        open.push({ at: c, sill: 0.08, w: 1.15, h: Math.min(2.7, bandH - 0.35), kind: "door", glass: 1 });
        const side = Math.min(2.2, Math.max(0.9, len / spots.length / 2 - 1.1));
        for (const d of [-1, 1]) {
          const at = c + d * (0.85 + side / 2);
          if (at > 0.6 && at < len - 0.6) open.push({ at, sill: 0.42, w: side, h: Math.min(2.35, bandH - 0.7), kind: "shop" });
        }
      }
    } else if (f > 0) {
      const own = !look.pitch && s.area < 900 && !!mannerOf(SITE.lat, SITE.lon), count = Math.max(1, look.pitch || own ? Math.floor((len - 0.7) / (look.pitch ?? 2.3)) : Math.min(front ? 5 : 3, Math.floor((len - 1.1) / 3.2)));
      for (let k = 0; k < count; k++) {
        const at = (len * (k + 0.5)) / count;
        if (look.pitch) open.push(upper(s, look, at, k, front, bandH, f));
        else if (own) { if (front || hash(s.seed, wall, k + 70) < 0.6) open.push({ at, sill: Math.min(0.8, bandH * 0.26), w: look.winW, h: Math.min(look.winH, bandH - 1.05), kind: "window" }); }
        else open.push({ at, sill: 0.85, w: 1.15, h: Math.min(1.45, bandH - 1.2), kind: "window" });
      }
    } else if (look.pitch && len > 3.4) {
      // Sides and backs along lanes abroad: a door now and then, and windows here and there.
      const count = Math.max(1, Math.floor((len - 0.7) / look.pitch)), way = len > 7 && Math.abs((s.part.f[wall * 3 + 2] ?? y) - y) < 0.45 ? Math.floor(hash(s.seed, wall, 27) * count) : -1;
      for (let k = 0; k < count; k++) {
        const at = (len * (k + 0.5)) / count;
        if (k === way) open.push({ at, sill: 0.12, w: 1.1, h: Math.min(2.3, bandH - 0.4), kind: "door" });
        else if (hash(s.seed, wall, k + 70) < 0.55 && bandH > 2.5) open.push({ at, sill: 1, w: look.winW, h: Math.min(look.winH, bandH - 1.3), kind: "window" });
      }
    }
    bands.push({ y0, y1, open });
  }
  return bands;
}

function bayAts(s: Solid, wall: number, len: number): number[] {
  const out: number[] = [];
  const sb = s.part.sb ?? [];
  for (let i = 0; i + 1 < sb.length; i += 2) {
    const ring = s.ring, p = ring[wall], q = ring[(wall + 1) % ring.length];
    if (!p || !q) continue;
    const dx = q[0] - p[0], dz = q[1] - p[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((sb[i] - p[0]) * dx + (sb[i + 1] - p[1]) * dz) / L2));
    if (Math.hypot(sb[i] - (p[0] + dx * t), sb[i + 1] - (p[1] + dz * t)) < 0.7) out.push(penAt(s, wall, sb[i], sb[i + 1], len));
  }
  return out.sort((a, b) => a - b);
}

function dressFront(s: Solid, pen: WallPen, len: number, floor: number, body: number, look: Look, wall: number): void {
  const kind = archetype(s);
  const label = (s.part.brand || s.part.name || "").trim();
    if ((kind === "shop" || retailBuilding(s)) && len > 4) {
    const fascia = shopSignBand(floor, body, s.part.n);
    pen.block(0.15, fascia.y0, len - 0.15, fascia.y1, 0.02, 0.16, look.shop ?? look.trim);
    const nameHere = label && s.part.sx != null && s.part.sz != null && bayOnPoint(s, wall, s.part.sx, s.part.sz);
    if (label && (nameHere || s.part.sx == null)) {
      const lines = shopSignLines(label);
      const board = Math.min(len - 0.6, shopSignWidth(lines, len - 0.6));
      const at = nameHere ? penAt(s, wall, s.part.sx!, s.part.sz!, len) : len / 2;
      pen.sign(lines, at, shopFasciaY(floor, body, s.part.n), board, Math.max(0.42, lines.length > 1 ? 0.7 : 0.42), "#1d2a2e", "#f3eee2", false, 0.18);
    }
  }
  if (kind === "house" && len > 4.2) {
    const region = GETTYSBURG ? null : regionOf(SITE.lat, SITE.lon);
    const porch = (s.part.dw == null || look.old && s.part.dw === wall) && !(mannerOf(SITE.lat, SITE.lon) && s.part.row) && (GETTYSBURG || hash(s.seed, 44) < (region?.porch ?? 0.5));
    if (porch) {
      // On old houses it often runs along the whole front; otherwise it shelters the door.
      const whole = look.old && !GETTYSBURG && s.part.gw !== wall && hash(s.seed, 45) < 0.6, at = s.part.dw === wall && s.part.da != null ? Math.max(1.4, Math.min(len - 1.4, len - s.part.da)) : len / 2, half = whole ? len / 2 - 0.15 : s.part.dw === wall ? Math.min(1.5, len * 0.22) : len * 0.22, c = whole ? len / 2 : at;
      pen.block(c - half, floor, c + half, floor + 0.12, 0, whole ? 1.9 : 1.35, look.trim);
      pen.block(c - half + 0.1, floor + 2.25, c + half - 0.1, floor + 2.38, 0, whole ? 1.95 : 1.4, look.trim);
      for (const x of whole ? [-1, -0.34, 0.34, 1].map((k) => c + k * (half - 0.2)) : [c - half * 0.82, c + half * 0.82]) pen.block(x - 0.06, floor, x + 0.06, floor + 2.28, whole ? 1.7 : 1.15, whole ? 1.83 : 1.28, look.trim);
    }
  }
  if (kind === "church" && s.part.c !== "shrine") {
    pen.block(len / 2 - 0.35, body, len / 2 + 0.35, body + 2.4, -0.2, 0.5, look.wall);
    pen.block(len / 2 - 0.08, body + 2.4, len / 2 + 0.08, body + 3.3, 0.05, 0.18, look.trim);
  }
  if (kind === "fuel") {
    for (const x of [1.1, len - 1.1]) pen.block(x - 0.12, floor, x + 0.12, body, 0.4, 0.64, finish(Mat.Plain, "#d8d4cc"));
  }
  if (kind === "block") {
    pen.block(0, floor, len, floor + 0.55, 0, 0.08, look.lintelFinish ?? look.trim);
  }
}
