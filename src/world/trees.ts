import * as THREE from "three";
import { clamp, hash, lerp } from "../geo";
import { dressed, leafy } from "../render/materials";
import { rgb, type V3 } from "../render/mesh";

export type Season = "summer" | "autumn" | "winter";
export interface Tree { x: number; y: number; z: number; h: number; r: number; ever: boolean; kind?: number; /** fixed chance, for trees whose coordinates move */ s?: number }

export function seasonAt(d: Date): Season {
  const n = (d.getMonth() + 1) * 100 + d.getDate();
  return n >= 415 && n < 1008 ? "summer" : n >= 1008 && n < 1118 ? "autumn" : "winter";
}

const NEAR = matchMedia("(pointer: coarse)").matches ? 55 : 80;
const VARIANTS = 3;
const ATLAS = matchMedia("(pointer: coarse)").matches ? 168 : 256;
const MAX = 260;

type Rng = () => number;
const rng = (seed: number): Rng => { let i = 0; return () => hash(seed, ++i, 77); };
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Plain coloured triangles. Trees are modelled one unit tall and one in crown radius, then scaled to each measured crown. */
export class Model {
  pos: number[] = []; nor: number[] = []; col: number[] = []; idx: number[] = [];
  vert(p: THREE.Vector3, n: THREE.Vector3, c: V3, k = 1): number {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.col.push(c[0] * k, c[1] * k, c[2] * k);
    return this.pos.length / 3 - 1;
  }
  tube(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, sides: number, c: V3): void {
    const d = b.clone().sub(a).normalize();
    const u = v3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize();
    const w = v3(0, 0, 0).crossVectors(d, u);
    const base = this.pos.length / 3;
    for (let k = 0; k < sides; k++) {
      const t = (k / sides) * Math.PI * 2;
      const n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t));
      this.vert(a.clone().addScaledVector(n, ra), n, c);
      this.vert(b.clone().addScaledVector(n, rb), n, c);
      const j = (k + 1) % sides;
      this.idx.push(base + k * 2, base + j * 2, base + k * 2 + 1, base + k * 2 + 1, base + j * 2, base + j * 2 + 1);
    }
  }
  /** A tapering twig one triangle wide, turned to a random side. */
  twig(a: THREE.Vector3, b: THREE.Vector3, w: number, turn: number, c: V3): void {
    const s = v3(Math.cos(turn), 0, Math.sin(turn)).multiplyScalar(w);
    const n = v3(-s.z, w * 0.7, s.x).normalize();
    const i = this.vert(a.clone().add(s), n, c);
    this.vert(a.clone().sub(s), n, c); this.vert(b, n, c);
    this.idx.push(i, i + 1, i + 2);
  }
  /** A lump of foliage: a dented ball, darker underneath. */
  blob(o: THREE.Vector3, rx: number, ry: number, seed: number, c: V3): void {
    const g = BALL, base = this.pos.length / 3;
    for (let i = 0; i < g.pos.length; i++) {
      const p = g.pos[i];
      const k = 0.8 + 0.36 * hash(seed, i, 5);
      this.vert(v3(o.x + p.x * rx * k, o.y + p.y * ry * k, o.z + p.z * rx * k), v3(p.x, p.y + 0.25, p.z).normalize(), c, 0.72 + 0.34 * p.y + 0.12 * hash(seed, i, 6));
    }
    for (const i of g.idx) this.idx.push(base + i);
  }
  geometry(): THREE.BufferGeometry {
    let rad = 0, top = 0;
    for (let i = 0; i < this.pos.length; i += 3) { rad = Math.max(rad, Math.hypot(this.pos[i], this.pos[i + 2])); top = Math.max(top, this.pos[i + 1]); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    return g.scale(1 / rad, 1 / top, 1 / rad);
  }
}

const BALL = (() => {
  const g = new THREE.IcosahedronGeometry(1, 1).attributes.position;
  const pos: THREE.Vector3[] = [], idx: number[] = [], seen = new Map<string, number>();
  for (let i = 0; i < g.count; i++) {
    const p = v3(g.getX(i), g.getY(i), g.getZ(i)), k = [p.x, p.y, p.z].map((q) => q.toFixed(3)).join();
    if (!seen.has(k)) { seen.set(k, pos.length); pos.push(p); }
    idx.push(seen.get(k)!);
  }
  return { pos, idx };
})();

function broadleaf(seed: number, season: Season, mild = false): THREE.BufferGeometry {
  const r = rng(seed), m = new Model();
  const bark = rgb(["#6f6258", "#7b7068", "#665a50"][seed % 3]), fine = rgb(["#7d6f66", "#887a72", "#75675f"][seed % 3]);
  const leaf = season === "autumn" && !mild ? ["#b5642a", "#c58a35", "#9a4a2a"] : ["#5d7f3a", "#6c8d42", "#527336"];
  const bare = season === "winter" && !mild;
  const ends: THREE.Vector3[] = [];
  const grow = (a: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, level: number) => {
    const steps = level === 0 ? 5 : 2;
    let p = a.clone();
    const d = dir.clone();
    for (let i = 0; i < steps; i++) {
      d.x += (r() - 0.5) * 0.24; d.z += (r() - 0.5) * 0.24; d.y += level ? 0.13 : 0;
      d.normalize();
      const q = p.clone().addScaledVector(d, len / steps);
      const r0 = rad * (1 - (i / steps) * 0.55), r1 = rad * (1 - ((i + 1) / steps) * 0.55);
      if (level < 3) m.tube(p, q, r0, r1, level === 0 ? 7 : level === 1 ? 4 : 3, level < 2 ? bark : fine);
      const kids = level === 0 ? (i === 0 ? 0 : i === 1 ? 2 : 3) : level === 1 ? 3 : level === 2 && bare ? 3 : 0;
      for (let k = 0; k < kids; k++) {
        const t = r() * Math.PI * 2 + k * 2.1;
        const out = level === 0 ? 1.2 - i * 0.17 : 0.9;
        const nd = v3(Math.cos(t) * out + d.x * 0.6, 0.42 + r() * 0.35 + d.y * 0.25, Math.sin(t) * out + d.z * 0.6).normalize();
        const s = p.clone().lerp(q, 0.3 + r() * 0.7), l = len * (level === 0 ? 0.5 : 0.56) * (0.8 + r() * 0.4);
        if (level < 2) { grow(s, nd, l, r1 * 0.55, level + 1); continue; }
        const e = s.clone().addScaledVector(nd, l);
        m.twig(s, e, 0.0034, r() * 6.3, fine);
        for (let f = 0; f < 3; f++) m.twig(s.clone().lerp(e, 0.3 + f * 0.22), e.clone().add(v3((r() - 0.5) * 0.1, r() * 0.05, (r() - 0.5) * 0.1)), 0.0024, r() * 6.3, fine);
      }
      p = q;
    }
    if (level === 1 || level === 0) ends.push(p);
  };
  grow(v3(0, -0.02, 0), v3(0, 1, 0), 0.62, 0.021, 0);
  if (!bare) ends.forEach((p, i) => m.blob(v3(p.x * 0.95, p.y, p.z * 0.95), 0.15 + r() * 0.06, 0.1 + r() * 0.05, seed * 50 + i, rgb(leaf[Math.floor(r() * 3)])));
  return m.geometry();
}

function conifer(seed: number): THREE.BufferGeometry {
  const r = rng(seed), m = new Model();
  m.tube(v3(0, -0.02, 0), v3(0, 0.3, 0), 0.028, 0.02, 6, rgb("#5c4c40"));
  const green = rgb(["#3f5f43", "#4a6846", "#395a45"][seed % 3]);
  const rows = 9, sides = 14;
  for (let i = 0; i < rows; i++) {
    const t = i / rows;
    const y0 = lerp(0.07, 0.86, Math.pow(t, 0.9)), y1 = Math.min(1, y0 + 0.2 - t * 0.05);
    const reach = lerp(0.27, 0.05, Math.pow(t, 0.95));
    const base = m.pos.length / 3, turn = r() * 6;
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2 + turn, long = k % 2 === 0;
      const q = reach * (long ? 0.95 + r() * 0.25 : 0.66), n = v3(Math.cos(a), 0.62, Math.sin(a)).normalize();
      m.vert(v3(Math.cos(a) * q, y0 - (long ? 0.018 : -0.012) + r() * 0.012, Math.sin(a) * q), n, green, long ? 1.12 : 0.8);
      m.vert(v3(Math.cos(a) * 0.014, y1, Math.sin(a) * 0.014), n, green, 0.62);
      const j = (k + 1) % sides;
      m.idx.push(base + k * 2, base + k * 2 + 1, base + j * 2, base + j * 2, base + k * 2 + 1, base + j * 2 + 1);
    }
  }
  return m.geometry();
}

/** Crowns reach one unit sideways and trees stand one unit tall. Two kinds of fan palm and one feathery queen palm. */
function palm(seed: number): THREE.BufferGeometry {
  const r = rng(seed), m = new Model(), kind = Math.floor((seed - 47) / 3);
  const bark = rgb(["#8d7b66", "#9a948a", "#84715c"][kind]);
  const feather = kind === 1, lean = (r() - 0.5) * 0.12, top = feather ? 0.8 : 0.88;
  for (let i = 0; i < 6; i++) {
    const a = i / 6, b = (i + 1) / 6, w = (t: number) => (feather ? 0.075 : 0.085) * (1 - t * 0.35) + (t < 0.05 ? 0.05 : 0);
    m.tube(v3(lean * a * a, a * top - 0.02, 0), v3(lean * b * b, b * top - (i < 5 ? 0.02 : 0), 0), w(a), w(b), 7, bark);
  }
  const o = v3(lean, top, 0), leaf = rgb(["#5f7a3f", "#55753a", "#6a8246"][kind]), dead = rgb("#9a8258");
  const blade = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, col: V3, k: number) => {
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    if (n.y < 0) n.negate();
    n.y += 0.7; n.normalize();
    const i = m.vert(a, n, col, k * 0.75);
    m.vert(b, n, col, k); m.vert(c, n, col, k);
    m.idx.push(i, i + 1, i + 2);
  };
  if (feather) for (let i = 0; i < 17; i++) { // long arching fronds with hanging leaflets
    const a = i * 2.4 + r() * 0.3, rise = 0.2 - 0.19 * (i / 17) * 1.3, reach = 0.8 + r() * 0.25, dx = Math.cos(a), dz = Math.sin(a);
    const at = (t: number) => v3(o.x + dx * reach * t, o.y + rise * Math.sin(t * 2.2) * 0.95 - 0.17 * t * t * t, o.z + dz * reach * t);
    for (let k = 1; k < 13; k++) {
      const t = k / 13, p = at(t), q = at(t + 0.1), w = 0.24 * Math.sin(Math.min(1, t * 1.25 + 0.15) * Math.PI * 0.86) + 0.03;
      for (const s of [-1, 1]) blade(p, q, v3(p.x - dz * s * w + dx * 0.1, p.y - 0.035 - 0.02 * r(), p.z + dx * s * w + dz * 0.1), leaf, 0.8 + 0.35 * r());
    }
  } else {
    for (let i = 0; i < 34; i++) { // round fans on short stalks, filling a ball
      const a = i * 2.4, up = 1 - (i / 33) * 1.55, side = Math.sqrt(Math.max(0.05, 1 - up * up)), reach = 0.52 + r() * 0.12;
      const d = v3(Math.cos(a) * side, 0, Math.sin(a) * side), c = v3(o.x + d.x * reach, o.y + up * 0.125, o.z + d.z * reach);
      const u = v3(-Math.sin(a), 0, Math.cos(a));
      m.twig(o, c, 0.02, a, leaf);
      for (let k = 0; k < 9; k++) {
        const t = ((k - 4) / 4) * 1.5, e = (q: number) => c.clone().addScaledVector(d, Math.cos(q) * 0.42).addScaledVector(u, Math.sin(q) * 0.4).add(v3(0, up * 0.075 * Math.cos(q) - 0.02 - 0.012 * Math.abs(q), 0));
        blade(c, e(t - 0.13), e(t + 0.13), leaf, 0.75 + 0.4 * r());
      }
    }
    for (let i = 0; i < 16; i++) { // last year's leaves hang against the trunk
      const a = i * 2.4, w = 0.2 + r() * 0.1, y = o.y - 0.17 - r() * 0.05;
      blade(v3(o.x + Math.cos(a) * 0.1, o.y - 0.005, Math.sin(a) * 0.1), v3(o.x + Math.cos(a - 0.4) * w, y, Math.sin(a - 0.4) * w), v3(o.x + Math.cos(a + 0.4) * w, y, Math.sin(a + 0.4) * w), dead, 0.7 + 0.3 * r());
    }
  }
  return m.geometry();
}

function pinon(seed: number): THREE.BufferGeometry {
  const r = rng(seed), m = new Model();
  const bark = rgb(["#6a5848", "#5c4c3e", "#746252"][seed % 3]);
  const green = rgb(["#4a5c3a", "#3f5538", "#556644"][seed % 3]);
  // Many low stems, green from the ground up.
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + r(); m.tube(v3(0, -0.02, 0), v3(Math.cos(a) * 0.09, 0.45 + r() * 0.2, Math.sin(a) * 0.09), 0.022, 0.012, 5, bark); }
  for (let i = 0; i < 7; i++) { const a = i * 2.4 + r(), o = i < 5 ? 0.12 + r() * 0.04 : 0.04; m.blob(v3(Math.cos(a) * o, i < 5 ? 0.3 + r() * 0.16 : 0.56 + (i - 5) * 0.16, Math.sin(a) * o), i < 5 ? 0.15 : 0.13 - (i - 5) * 0.03, i < 5 ? 0.2 : 0.17, seed + i * 3, green); }
  return m.geometry();
}

/** The round evergreen shade tree of warm streets: a short trunk that forks low, under a crown of many overlapping clumps. */
function liveOak(seed: number): THREE.BufferGeometry {
  const r = rng(seed), m = new Model(), v = Math.floor((seed - 73) / 6);
  const bark = rgb(["#7a6b5a", "#857868", "#6f6152"][v]);
  const greens = [["#4f6e3a", "#5b7a42", "#466434"], ["#5f7f45", "#6b8a4c", "#54733d"], ["#4a6640", "#587448", "#415b38"]][v].map((c) => rgb(c));
  const fork = 0.24 + r() * 0.05;
  m.tube(v3(0, -0.02, 0), v3(0.01, fork, 0), 0.06, 0.042, 7, bark);
  for (let k = 0; k < 4; k++) {
    const a = k * 1.6 + r();
    m.tube(v3(0.01, fork - 0.02, 0), v3(Math.cos(a) * 0.42, 0.55 + r() * 0.08, Math.sin(a) * 0.42), 0.032, 0.012, 5, bark);
  }
  m.blob(v3(0, 0.62, 0), 0.6, 0.25, seed, greens[0]);
  for (let k = 0; k < 15; k++) {
    const up = 1 - ((k + 0.5) / 15) * 1.35, side = Math.sqrt(Math.max(0, 1 - up * up)), a = k * 2.4 + r() * 0.5, q = 0.28 + r() * 0.12;
    m.blob(v3(Math.cos(a) * side * 0.64, 0.6 + up * 0.25 + r() * 0.03, Math.sin(a) * side * 0.64), q, q * 0.42, seed + k * 3, greens[k % 3]);
  }
  return m.geometry();
}

/** The pines of the South: a long bare trunk under an open, rounded crown. */
function loblolly(seed: number): THREE.BufferGeometry {
  const r = rng(seed), m = new Model(), bark = rgb("#7a5a46"), greens = ["#4f6b3f", "#5a7646", "#456038"].map((c) => rgb(c));
  m.tube(v3(0, -0.02, 0), v3((r() - 0.5) * 0.08, 0.9, 0), 0.055, 0.02, 7, bark);
  for (let k = 0; k < 12; k++) {
    const t = k / 11, a = k * 2.4 + r(), o = (0.62 - t * 0.5) * (0.75 + r() * 0.35), y = 0.55 + t * 0.36;
    if (k < 7) m.tube(v3(0, y - 0.03, 0), v3(Math.cos(a) * o, y, Math.sin(a) * o), 0.018, 0.008, 4, bark);
    m.blob(v3(Math.cos(a) * o, y, Math.sin(a) * o), 0.34 - t * 0.08, 0.065 + r() * 0.02, seed + k * 3, greens[k % 3]);
  }
  return m.geometry();
}

/** Saguaro: a ribbed column, and with age a few arms that turn up. */
function saguaro(seed: number): THREE.BufferGeometry {
  const r = rng(seed), m = new Model(), c = rgb(["#5f7548", "#68794c", "#586d47"][seed % 3]);
  m.tube(v3(0, -0.02, 0), v3(0, 0.5, 0), 0.04, 0.046, 9, c); m.tube(v3(0, 0.5, 0), v3(0, 0.95, 0), 0.046, 0.036, 9, c); m.tube(v3(0, 0.95, 0), v3(0, 1, 0), 0.036, 0.006, 9, c);
  for (let i = 0; i < seed % 3 + 1; i++) { const a = i * 2.3 + r(), y = 0.36 + r() * 0.2, o = 0.13 + r() * 0.03, x = Math.cos(a) * o, z = Math.sin(a) * o, t = Math.min(0.96, y + 0.2 + r() * 0.2); m.tube(v3(0, y, 0), v3(x, y + 0.045, z), 0.028, 0.03, 7, c); m.tube(v3(x, y + 0.025, z), v3(x, t, z), 0.031, 0.027, 7, c); m.tube(v3(x, t, z), v3(x, t + 0.03, z), 0.027, 0.004, 7, c); }
  return m.geometry();
}
/** Joshua tree: forking arms, each ending in a ball of daggers. */
function joshua(seed: number): THREE.BufferGeometry {
  const r = rng(seed), m = new Model(), bark = rgb("#7d6c57"), leaf = rgb("#6c7a4a"), old = rgb("#9a8a63");
  const grow = (a: THREE.Vector3, d: THREE.Vector3, len: number, w: number, level: number): void => {
    const b = a.clone().addScaledVector(d, len); m.tube(a, b, w, w * 0.8, 6, bark);
    if (level < 3 && (level < 2 || r() < 0.6)) { const n = level === 0 ? 3 : 2, t = r() * 6; for (let i = 0; i < n; i++) { const q = t + (i / n) * 6.28; grow(b, v3(d.x + Math.cos(q) * 0.85, d.y * 0.75 + 0.25, d.z + Math.sin(q) * 0.85).normalize(), len * (0.6 + r() * 0.25), w * 0.76, level + 1); } return; }
    for (let i = 0; i < 26; i++) { const q = i * 2.4, up = 1 - (i / 25) * 1.7, s = Math.sqrt(Math.max(0.05, 1 - up * up)); m.twig(b, v3(b.x + Math.cos(q) * s * 0.1, b.y + up * 0.1, b.z + Math.sin(q) * s * 0.1), 0.011, q, up < -0.35 ? old : leaf); }
  };
  grow(v3(0, -0.02, 0), v3((r() - 0.5) * 0.1, 1, (r() - 0.5) * 0.1).normalize(), 0.38, 0.045, 0);
  return m.geometry();
}

export class Trees {
  readonly group = new THREE.Group();
  private near: THREE.InstancedMesh[] = [];
  private cells = new Map<string, number[]>();
  private centre = { value: new THREE.Vector4(1e9, 0, 1e9, NEAR) };
  private atlas: THREE.WebGLRenderTarget | null = null;
  private season: Season | null = null;
  private mild = false;

  readonly list: Tree[] = [];
  private card: { quad: THREE.BufferGeometry; mat: THREE.Material } | null = null;

  /** Takes in another area's trees. */
  add(list: Tree[]): void {
    list.forEach((t) => {
      const i = this.list.push(t) - 1, k = `${Math.floor(t.x / 32)},${Math.floor(t.z / 32)}`;
      const c = this.cells.get(k);
      if (c) c.push(i);
      else this.cells.set(k, [i]);
    });
    if (this.card) this.plant(list);
    this.centre.value.x = 1e9;
  }

  /** Swaps the whole wood for another. */
  replace(list: Tree[]): void {
    const near = new Set<THREE.Object3D>(this.near);
    for (const o of this.group.children.slice()) if (!near.has(o)) { this.group.remove(o); const g = (o as THREE.Mesh).geometry; for (const k of ["position", "normal", "uv"]) g.deleteAttribute(k); g.index = null; g.dispose(); }
    this.cells.clear(); this.list.length = 0;
    this.add(list);
  }

  /** Builds the models for a season and photographs them for the distant copies. */
  setSeason(season: Season, renderer: THREE.WebGLRenderer, mild = false): void {
    if (season === this.season && mild === this.mild) return;
    this.season = season;
    this.mild = mild;
    this.group.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose?.(); });
    this.group.clear();
    const models = [0, 1, 2].map((v) => broadleaf(12 + v * 7, season, mild)).concat([0, 1, 2].map((v) => conifer(31 + v * 5))).concat([0, 1, 2].map((v) => palm(47 + v * 3))).concat([0, 1, 2].map((v) => pinon(61 + v * 4))).concat([0, 1, 2].map((v) => liveOak(73 + v * 6))).concat([0, 1, 2].map((v) => saguaro(72 + v))).concat([0, 1, 2].map((v) => joshua(81 + v * 5))).concat([0, 1, 2].map((v) => loblolly(95 + v * 7)));
    this.photograph(models, season, renderer);
    const mat = dressed(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), "tree", (s) => {
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime; uniform vec2 uWind;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          #ifdef USE_INSTANCING
          { // Gusts travel over the wood with the wind; the crown leans with them and the twigs flutter.
            vec3 ip=instanceMatrix[3].xyz; float w=length(uWind),k=position.y*position.y; vec2 d=uWind/max(w,.1);
            float gust=.5+.5*sin(uTime*.7-dot(ip.xz,d)*.045+.6*sin(uTime*.31+ip.z*.02));
            float lean=w*w*.00022*(.35+gust)+w*.0011*gust*sin(uTime*(1.5+.2*fract(ip.x*.37))+ip.x*.7+ip.z*.4);
            vec3 to=vec3(d.x,0.,d.y)*mat3(instanceMatrix); transformed.xz+=normalize(to.xz+1e-5)*lean*k;
            transformed.xz+=sin(uTime*(1.3+w*.12)+ip.x*.7+position.yx*(7.+w*.6))*(.003+.0007*w)*(.5+gust)*k; }
          #endif`);
      // Both sides of a leaf or twig are lit alike, so crowns read as one soft mass.
      s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;");
      leafy(s);
    });
    this.near = models.map((g) => {
      const q = new THREE.InstancedMesh(g, mat, MAX);
      q.castShadow = q.receiveShadow = true;
      q.frustumCulled = false;
      q.count = 0;
      this.group.add(q);
      return q;
    });
    this.buildFar();
    this.centre.value.x = 1e9;
  }

  private photograph(models: THREE.BufferGeometry[], season: Season, renderer: THREE.WebGLRenderer): void {
    this.atlas?.dispose();
    const n = models.length;
    const rt = (this.atlas = new THREE.WebGLRenderTarget(ATLAS * n, ATLAS * 2, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4, colorSpace: THREE.SRGBColorSpace }));
    rt.texture.anisotropy = 4;
    const scene = new THREE.Scene();
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    models.forEach((g, i) => {
      const q = new THREE.Mesh(g, mat);
      q.position.x = i * 2;
      scene.add(q);
    });
    const cam = new THREE.OrthographicCamera(-1, n * 2 - 1, 1.02, -0.01, -10, 10);
    const keep = { tone: renderer.toneMapping, clear: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha(), sh: renderer.shadowMap.enabled };
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = false;
    renderer.setClearColor(season === "winter" ? 0x7b6f66 : season === "autumn" ? 0xa8672f : 0x56743a, 0);
    renderer.setRenderTarget(rt);
    renderer.clear();
    // What shows between the needles far away must be green the year round.
    rt.scissorTest = true; rt.scissor.set(ATLAS * VARIANTS, 0, ATLAS * (n - VARIANTS), ATLAS * 2); renderer.setRenderTarget(rt); renderer.setClearColor(0x46603f, 0); renderer.clear(); rt.scissorTest = false; renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    renderer.toneMapping = keep.tone;
    renderer.shadowMap.enabled = keep.sh;
    renderer.setClearColor(keep.clear, keep.a);
    mat.dispose();
  }

  private buildFar(): void {
    const n = VARIANTS * 8;
    const quad = new THREE.BufferGeometry();
    quad.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    quad.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    quad.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    const m = dressed(new THREE.MeshLambertMaterial({ map: this.atlas!.texture, alphaTest: 0.3, alphaToCoverage: true, side: THREE.DoubleSide }), "farTree", (s) => {
      s.uniforms.uCentre = this.centre;
      s.vertexShader = s.vertexShader
        .replace("#include <common>", `#include <common>
          uniform vec4 uCentre; attribute vec3 at; attribute vec4 kind; varying vec2 vQ; varying float vTone;`)
        .replace("#include <uv_vertex>", `vMapUv=vec2((kind.x+uv.x)/${n}.,uv.y); vQ=uv*2.-1.; vTone=kind.y;`)
        .replace("#include <beginnormal_vertex>", `vec2 toCam=normalize(cameraPosition.xz-at.xz); vec3 objectNormal=vec3(toCam.x,0.,toCam.y);`)
        .replace("#include <begin_vertex>", `vec2 sz=kind.zw*step(uCentre.w,distance(at.xz,uCentre.xz));
          float nearCam=distance(cameraPosition, at);
          if(nearCam<min(42.,uCentre.w*.8)) sz=vec2(0.);
          vec3 transformed=vec3(at.x+toCam.y*position.x*sz.x,at.y+position.y*sz.y-.15,at.z-toCam.x*position.x*sz.x);`);
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vQ; varying float vTone;")
        .replace("#include <map_fragment>", `#include <map_fragment>
          { vec2 q=vMapUv*vec2(textureSize(map,0)); float mip=max(0.,.5*log2(max(dot(dFdx(q),dFdx(q)),dot(dFdy(q),dFdy(q)))));
            diffuseColor.a=clamp(diffuseColor.a*(1.+mip*.45),0.,1.); diffuseColor.rgb*=vTone*(.74+.52*vnoise(vQ*vec2(5.,6.)+vTone*90.)); }`)
        .replace("#include <normal_fragment_begin>", `
          vec3 normal; { vec3 f=normalize(vNormal); vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); vec3 sd=normalize(cross(up,f));
          normal=normalize(f*.55+sd*vQ.x*.9+up*(vQ.y*.6+.35)); } vec3 nonPerturbedNormal=normal;`);
    });
    this.card = { quad, mat: m };
    this.plant(this.list);
  }

  /** Flat pictures of trees, which stand in for the models further off. */
  private plant(trees: Tree[]): void {
    const { quad, mat } = this.card!;
    const bins = new Map<string, Tree[]>();
    for (const t of trees) {
      const k = `${Math.floor(t.x / 512)},${Math.floor(t.z / 512)}`;
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k)!.push(t);
    }
    for (const list of bins.values()) {
      const g = new THREE.InstancedBufferGeometry();
      g.index = quad.index;
      for (const k of ["position", "normal", "uv"]) g.setAttribute(k, quad.attributes[k]);
      const at = new Float32Array(list.length * 3), kind = new Float32Array(list.length * 4);
      const box = new THREE.Box3();
      list.forEach((t, i) => {
        at.set([t.x, t.y, t.z], i * 3);
        kind.set([variant(t), tone(t), t.r, t.h], i * 4);
        box.expandByPoint(v3(t.x - t.r, t.y, t.z - t.r)).expandByPoint(v3(t.x + t.r, t.y + t.h, t.z + t.r));
      });
      g.setAttribute("at", new THREE.InstancedBufferAttribute(at, 3));
      g.setAttribute("kind", new THREE.InstancedBufferAttribute(kind, 4));
      g.instanceCount = list.length;
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      this.group.add(new THREE.Mesh(g, mat));
    }
  }

  update(x: number, z: number, force = false): void {
    const c = this.centre.value;
    if (!this.near.length || (!force && Math.hypot(c.x - x, c.z - z) < 9)) return;
    const found: { t: Tree; d: number }[] = [];
    this.around(x, z, NEAR, (t) => { const d = Math.hypot(t.x - x, t.z - z); if (d < NEAR) found.push({ t, d }); });
    found.sort((a, b) => a.d - b.d);
    // In deep woods only the closest few hundred are full models; the billboard cut-off moves in to match.
    const limit = found.length > MAX ? found[MAX].d : NEAR;
    c.set(x, 0, z, limit);
    const n = new Array(this.near.length).fill(0);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = v3(0, 1, 0), col = new THREE.Color();
    for (const { t, d } of found) {
      if (d >= limit) break;
      const v = variant(t);
      m.compose(v3(t.x, t.y, t.z), q.setFromAxisAngle(up, (t.s ?? hash(Math.round(t.x * 10), Math.round(t.z * 10))) * 6.28), v3(t.r, t.h, t.r));
      this.near[v].setMatrixAt(n[v], m);
      this.near[v].setColorAt(n[v]++, col.setScalar(tone(t)));
    }
    this.near.forEach((p, i) => {
      p.count = n[i];
      p.visible = n[i] > 0;
      p.instanceMatrix.needsUpdate = true;
      if (p.instanceColor) p.instanceColor.needsUpdate = true;
    });
  }

  private around(x: number, z: number, r: number, fn: (t: Tree) => void): void {
    for (let i = Math.floor((x - r) / 32); i <= Math.floor((x + r) / 32); i++)
      for (let j = Math.floor((z - r) / 32); j <= Math.floor((z + r) / 32); j++) for (const k of this.cells.get(`${i},${j}`) ?? []) fn(this.list[k]);
  }

  /** Trunks are solid, and so are the skirts of evergreens, whose branches reach the ground. */
  resolve(p: { x: number; z: number }, radius: number): void {
    this.around(p.x, p.z, 6, (t) => {
      const need = radius + ((t.kind ?? (t.ever ? 1 : 0)) === 1 ? Math.min(t.r * 0.5, t.h < 6 ? 1.4 : 0.55) : clamp(t.h * 0.016, 0.1, 0.45));
      const dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz);
      if (d < need && d > 1e-4) { p.x = t.x + (dx / d) * need; p.z = t.z + (dz / d) * need; }
    });
  }
}

const variant = (t: Tree) => {
  const kind = t.kind ?? (t.ever ? 1 : 0);
  return Math.floor((t.s ?? hash(Math.round(t.x * 7), Math.round(t.z * 7), 3)) * VARIANTS) + (kind >= 4 ? VARIANTS * kind : kind === 3 ? VARIANTS * 3 : kind === 2 ? VARIANTS * 2 : kind === 1 || t.ever ? VARIANTS : 0);
};
const tone = (t: Tree) => 0.82 + 0.34 * (t.s != null ? (t.s * 37) % 1 : hash(Math.round(t.x * 5), Math.round(t.z * 5), 8));
