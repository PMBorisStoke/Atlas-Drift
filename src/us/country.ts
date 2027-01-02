import { sandAt } from "./dunes";
import { hash } from "../geo";
import { Flags } from "./flags";
import { RealSigns } from "./realsigns";
import * as THREE from "three";
import type { Ground } from "../player/walker";
import type { Atmosphere } from "../render/sky";
import type { SkyState } from "../render/sun";
import { shared, surfaceMaterial } from "../render/materials";
import { finish, Mat, MeshBuilder } from "../render/mesh";
import { Buildings, setBuildingLook, type Part } from "../world/buildings";
import { Furniture } from "../world/furniture";
import { horizon } from "../world/horizon";
import { bakeLamps } from "../world/light";
import { applyLiveGeyserPlans } from "../world/geysers";
import { Thermal } from "../world/thermal";
import { BOULDER, Brush, type Shrub } from "./brush";
import { bedded } from "./wild";
import { seasonAt, Trees, type Season, type Tree } from "../world/trees";
import { lookOfRegion, mildWinter } from "./region";
import type { Skyline, Towers } from "./far";
import { atlas, countryAt, keepsLeft } from "./lands";
import { closest, laneOf, setHand, type Lane, type Near } from "../world/lanes";
import { KERB, M, N, plane, type Piece, type Roofs, type Sheet } from "./piece";
import * as skin from "./skin";
import { Signals } from "./signals";
import { Glow, type Shine } from "./glow";
import type { Lawn } from "../world/turf";

const inside = (l: ArrayLike<number>, x: number, z: number): boolean => { let c = false; for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) if (l[i + 1] > z !== l[j + 1] > z && x < ((l[j] - l[i]) * (z - l[i + 1])) / (l[j + 1] - l[i + 1]) + l[i]) c = !c; return c; };

const EARTH = 40075016.685578488, Z = 16, COUNT = 2 ** Z;
const PHONE = matchMedia("(pointer: coarse)").matches;
/** Streets are built in full this far out, in metres. */
const REACH = PHONE ? 620 : 950;
/** Roofs are measured this far out. The survey weighs a few megabytes for each piece, so not on a line that the visitor wants to spare. */
const SHARP = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData ? -1 : PHONE ? 110 : 320;

interface Spot { x: number; y: number; key: string; state: "wait" | "ready" | "failed"; until: number; p?: Piece; group?: THREE.Group; ox: number; oz: number; k: number; houses?: Buildings; /** with measured roofs, until all of it is drawn */ next?: Buildings; /** whether the survey has been asked */ asked?: boolean; boards?: THREE.Group; hot?: Thermal; things?: { posts: { x: number; z: number; r: number }[] }; free: (() => void)[]; trees: Tree[] }

const mercX = (lon: number) => (lon + 180) / 360;
const mercY = (lat: number) => { const s = Math.sin((lat * Math.PI) / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };

/** Any place in the country, loaded around the visitor as they go. There is no edge: the origin moves along. */
export class Country implements Ground {
  readonly scene = new THREE.Group();
  readonly trees = new Trees();
  readonly brush = new Brush();
  readonly spots = new Map<string, Spot>();
  /** origin, as fractions of the world map, and metres per unit of it */
  mx = 0; my = 0; span = EARTH;
  /** Called when the origin moves: everything placed in world metres shifts by this much. */
  onShift: (dx: number, dz: number) => void = () => {};
  /** pieces that arrived since the start */ built = 0;
  private workers = [0, 1].map(() => new Worker(new URL("./piece.worker.ts", import.meta.url), { type: "module" }));
  private calls = new Map<number, { ok: (v: never) => void; no: (e: Error) => void }>();
  private id = 0;
  private busy = 0;
  private measuring = false;
  private signals = new Signals();
  private glow = new Glow();
  private sky: THREE.Object3D | null = null;
  private skyAt = { x: 1e9, z: 1e9, busy: false };
  private farTowers = new Map<string, THREE.Group | null>();
  /** streets that are up, as last seen */ private upNow = "";
  private season: Season | null = null;
  private woodsDirty = false;
  private woodsAt = 0;
  private flags = new Flags(); private real = new RealSigns();
  private lampsAt = { x: 1e9, z: 1e9, n: 0, s: 0 };
  /** how much of a town surrounds the visitor, 0 to 1: its lights brighten the night sky */ lights = 0;
  lat = 0; lon = 0;

  constructor(private parent: THREE.Scene, private renderer: THREE.WebGLRenderer) {
    for (const w of this.workers) w.onmessage = (e) => { const { id, got, error } = e.data, c = this.calls.get(id); this.calls.delete(id); if (!c) return; if (error) c.no(new Error(error)); else c.ok(got as never); };
    this.scene.add(this.trees.group, this.brush.group, this.signals.group, this.flags.group, this.real.group, this.glow.group);
    parent.add(this.scene);
  }

  private primed = false;
  /** Graphics cards take a second to get ready for each kind of surface. They do so while the map comes in, on a small sample of everything. */
  private prime(): void {
    if (this.primed) return;
    this.primed = true;
    const g = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1), p: Part = { id: "0", p: [0, 0, 0, 900, 900, 900, 900, 0], f: [1, -9999, 0, 0, -9999, 0, 0, -9999, 0, 0, -9999, 0], y: 0, g: 0, a: 0, e: 6, r: 6, t: "flat" } as Part;
    // Kept for good: a surface that nothing uses any more would have to be made ready again at the next place.
    for (const m of [skin.soil(new Uint8Array(4), new Uint8Array(4), 1).mat, skin.road, skin.deck, skin.paint, (this.block ??= surfaceMaterial())]) { const o = new THREE.Mesh(box, m); o.receiveShadow = true; g.add(o); }
    const b = new Buildings(); b.addTile([p]); b.update(0, 0, 1e9);
    g.add(b.group, new Furniture({ marks: [{ kind: "stop", x: 0, z: 0, heading: 0 }], junctions: [{ x: 0, z: 0, names: ["A", "B"], blades: [{ name: "A", dir: [1, 0] }, { name: "B", dir: [0, 1] }] }], lamps: [[0, 0]], shops: [{ x: 0, z: 0, name: "A", heading: 0, mount: "wall", y: 3 }] }, () => 0).group);
    this.renderer.compile(g, new THREE.PerspectiveCamera(), this.parent);
    this.renderer.compile(this.scene, new THREE.PerspectiveCamera(), this.parent);
  }

  private ask<T>(job: string, a: number, b: number): Promise<T> {
    return new Promise<T>((ok, no) => { this.calls.set(++this.id, { ok: ok as never, no }); this.workers[job === "far" ? 1 : job === "piece" || job === "roofs" || job === "scout" ? ((a >> 2) + (b >> 2)) & 1 : (a + b) & 1].postMessage({ id: this.id, job, a, b }); });
  }

  // --- Where things are --------------------------------------------------------------------------------------------
  private anchor(lat: number, lon: number): void {
    this.mx = mercX(lon); this.my = mercY(lat); this.lat = lat; this.lon = lon;
    this.span = EARTH * Math.cos((lat * Math.PI) / 180);
    setHand(keepsLeft(countryAt(lat, lon)));
    setBuildingLook(false, lookOfRegion(lat, lon), lat, lon);
  }
  latLon(x: number, z: number): [number, number] {
    const u = this.mx + x / this.span, v = this.my + z / this.span;
    return [(Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * 180) / Math.PI, u * 360 - 180];
  }
  local(lat: number, lon: number): { x: number; z: number } { return { x: (mercX(lon) - this.mx) * this.span, z: (mercY(lat) - this.my) * this.span }; }
  private seat(s: Spot): void {
    s.ox = (s.x / COUNT - this.mx) * this.span; s.oz = (s.y / COUNT - this.my) * this.span; s.k = this.span / COUNT / (s.p?.size ?? 1);
    if (s.group) { s.group.position.set(s.ox, 0, s.oz); s.group.scale.set(s.k, 1, s.k); }
  }
  private at(x: number, z: number): Spot | undefined {
    const s = this.spots.get(`${Math.floor((this.mx + x / this.span) * COUNT)}/${Math.floor((this.my + z / this.span) * COUNT)}`);
    return s?.state === "ready" ? s : undefined;
  }
  /** Moves the origin to the visitor, so that numbers stay small however far they drive. */
  private rebase(x: number, z: number): void {
    const [lat, lon] = this.latLon(x, z), mx = this.mx, my = this.my, old = this.span;
    this.anchor(lat, lon);
    for (const s of this.spots.values()) { this.seat(s); if (s.p) s.trees = this.wood(s); }
    const move = (o: THREE.Object3D) => { o.position.x -= x; o.position.z -= z; };
    if (this.sky) move(this.sky);
    this.skyAt.x -= x; this.skyAt.z -= z;
    for (const t of this.farTowers.values()) if (t) move(t);
    this.lampsAt.x = 1e9;
    void mx; void my; void old;
    this.plant(true);
    this.placeSignals();
    this.onShift(-x, -z);
  }

  // --- Loading ----------------------------------------------------------------------------------------------------
  async load(lat: number, lon: number, progress: (f: number, what: string) => void): Promise<void> {
    await atlas();
    this.clear();
    this.anchor(lat, lon);
    progress(0.05, "Finding the streets");
    setTimeout(() => this.prime());
    const u = Math.floor(this.mx * COUNT), v = Math.floor(this.my * COUNT), fx = this.mx * COUNT - u, fz = this.my * COUNT - v;
    if (SHARP > 0 && countryAt(lat, lon) === "US") this.ask("scout", u, v).catch(() => {});
    await this.fetch(u, v);
    // The mountains behind weigh as much as the streets in front, so they wait their turn.
    void this.view(0, 0);
    const here = this.spots.get(`${u}/${v}`);
    if (here?.p && SHARP > 0) { this.measuring = true; void this.measure(here).finally(() => { this.measuring = false; }); }
    progress(0.8, "Building the streets");
    // The squares beside it come first only where one arrives close to them; the others follow while one looks around. One from another sheet of the map takes as long again as the first.
    const w = this.span / COUNT, near = this.street(0, 0, 400), reach = near ? Math.max(70, Math.hypot(near.x, near.z) + 50) : 1e9;
    await Promise.all([[fx < 0.5 ? -1 : 1, 0, Math.min(fx, 1 - fx)], [0, fz < 0.5 ? -1 : 1, Math.min(fz, 1 - fz)], [fx < 0.5 ? -1 : 1, fz < 0.5 ? -1 : 1, Math.hypot(Math.min(fx, 1 - fx), Math.min(fz, 1 - fz))]].filter(([a, b, d]) => d * w < ((u + a) >> 2 === u >> 2 && (v + b) >> 2 === v >> 2 || !near ? reach : 30)).map(([a, b]) => this.fetch(u + a, v + b).catch(() => {})));
    this.plant(true);
  }
  clear(): void {
    for (const s of this.spots.values()) this.drop(s);
    this.spots.clear();
    for (const t of this.farTowers.values()) if (t) this.fell(t);
    this.farTowers.clear();
    if (this.sky) this.scene.remove(this.sky);
    this.sky = null; this.skyAt = { x: 1e9, z: 1e9, busy: false };
  }
  private async fetch(x: number, y: number): Promise<void> {
    const key = `${x}/${y}`;
    let s = this.spots.get(key);
    if (s && (s.state !== "failed" || performance.now() < s.until)) return;
    s = { x, y, key, state: "wait", until: 0, ox: 0, oz: 0, k: 1, free: [], trees: [] };
    this.spots.set(key, s);
    this.busy++;
    try {
      const p = await this.ask<Piece>("piece", x, y);
      if (this.spots.get(key) !== s) return;
      s.p = p;
      this.raise(s);
      s.state = "ready";
      this.built++;
      this.woodsDirty = true;
    } catch (e) { console.warn("piece", key, e); s.state = "failed"; s.until = performance.now() + 9000; throw e; } finally { this.busy--; }
  }
  private raise(s: Spot): void {
    const p = s.p!, g = new THREE.Group();
    this.seat(s);
    const mesh = (q: Sheet | null, m: THREE.Material, order = 0) => {
      if (!q || !q.idx.length) return;
      const b = sheet(q);
      const o = new THREE.Mesh(b, m);
      o.receiveShadow = true; o.renderOrder = order; o.castShadow = m === skin.deck;
      s.free.push(() => b.dispose());
      g.add(o);
    };
    const ground = skin.soil(p.cover, p.tint, p.size, bedded(this.lat, this.lon), p.near, sandAt(this.lat, this.lon).from);
    s.free.push(ground.free);
    mesh(p.soil, ground.mat); mesh(p.road, skin.road); mesh(p.deck, skin.deck); mesh(p.art, skin.deck); mesh(p.stones, skin.deck); mesh(p.paint, skin.paint, 1);
    for (const [k, q] of p.cuts) mesh(q, skin.relief(k), 1);
    s.houses = new Buildings();
    s.houses.addTile(p.parts);
    s.free.push(() => { s.houses!.free(); s.next?.free(); s.next = undefined; });
    g.add(s.houses.group);
    const deg = (a: number) => (a * 180) / Math.PI;
    // Lamps on a bridge stand as high as its deck.
    const high = new Map<string, number>(); for (let i = 0; i < p.lamps.length; i += 3) if (p.lamps[i + 1] > this.floor(p, p.lamps[i], p.lamps[i + 2]) + 1) high.set(`${p.lamps[i]},${p.lamps[i + 2]}`, p.lamps[i + 1]);
    const f = new Furniture({
      marks: Array.from({ length: p.stops.length / 4 }, (_, i) => ({ kind: "stop", x: p.stops[i * 4], z: p.stops[i * 4 + 2], heading: deg(p.stops[i * 4 + 3]) })),
      junctions: p.signs.map((q) => ({ x: q.x, z: q.z, names: [q.name, q.other], blades: [{ name: q.name, dir: [Math.cos(q.a), Math.sin(q.a)] as [number, number] }, { name: q.other, dir: [-Math.sin(q.a), Math.cos(q.a)] as [number, number] }] })),
      lamps: Array.from({ length: p.lamps.length / 3 }, (_, i) => [p.lamps[i * 3], p.lamps[i * 3 + 2]] as [number, number]),
      shops: [], guides: p.guides,
    }, (x, z) => high.get(`${x},${z}`) ?? this.floor(p, x, z));
    this.signs(s, g);
    s.free.push(() => s.boards?.traverse((o) => (o as THREE.Mesh).geometry?.dispose()));
    s.things = f;
    g.add(f.group);
    s.free.push(() => f.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose()));
    if (p.vents.length) {
      // Geysers without a name are mostly small vents that seldom play.
      const vents = p.vents.map((v) => ({ kind: v.kind === "geyser" && v.name ? "geyser" as const : "hot_spring" as const, x: v.x, z: v.z, h: 0, r: v.r || 1.4, name: v.name }));
      void applyLiveGeyserPlans(vents).then(() => {
        if (!s.group) return;
        const hot = s.hot = new Thermal(vents, (x, z) => this.floor(p, x, z));
        g.add(hot.group); s.free.push(() => { s.hot = undefined; });
      });
    }
    s.trees = this.wood(s);
    s.group = g;
    this.seat(s);
    this.scene.add(g);
    this.placeSignals();
  }
  private drop(s: Spot): void { if (s.group) this.scene.remove(s.group); for (const f of s.free) f(); s.free = []; s.group = undefined; }

  private wood(s: Spot): Tree[] {
    const t = s.p!.trees, out: Tree[] = [];
    for (let i = 0; i < t.length; i += 6) if (t[i + 5] < 10) out.push({ x: s.ox + t[i] * s.k, y: t[i + 1], z: s.oz + t[i + 2] * s.k, h: t[i + 3], r: t[i + 4], ever: t[i + 5] === 1, kind: t[i + 5], s: Math.abs(Math.sin(t[i] * 12.9898 + t[i + 2] * 78.233) * 43758.5453) % 1 });
    return out;
  }
  private low(s: Spot): Shrub[] {
    const t = s.p!.trees, out: Shrub[] = [];
    for (let i = 0; i < t.length; i += 6) if (t[i + 5] >= 10) { const k = Math.floor(t[i + 5]); out.push({ x: s.ox + t[i] * s.k, y: t[i + 1], z: s.oz + t[i + 2] * s.k, h: t[i + 3], r: t[i + 4], kind: k, rgb: k === BOULDER ? Math.round((t[i + 5] - k) * 262144) : 0 }); }
    return out;
  }
  private plant(now = false): void {
    if (!now && (!this.woodsDirty || performance.now() - this.woodsAt < 700)) return;
    this.woodsDirty = false; this.woodsAt = performance.now();
    this.trees.replace([...this.spots.values()].flatMap((s) => (s.state === "ready" || s.p ? s.trees : [])));
    this.brush.replace([...this.spots.values()].flatMap((s) => (s.p ? this.low(s) : [])));
  }
  private placeSignals(): void {
    const all: number[] = [];
    for (const s of this.spots.values()) if (s.p) for (let i = 0; i < s.p.signals.length; i += 6) { const q = s.p.signals; all.push(s.ox + q[i] * s.k, q[i + 1], s.oz + q[i + 2] * s.k, q[i + 3], q[i + 4], q[i + 5]); }
    this.signals.set(all);
  }

  /** The skyline and the towers beyond the built streets. */
  private async view(x: number, z: number): Promise<void> {
    if (this.skyAt.busy || Math.hypot(this.skyAt.x - x, this.skyAt.z - z) < 900) return;
    this.skyAt.busy = true;
    const [lat, lon] = this.latLon(x, z), mx = this.mx, my = this.my;
    try {
      const s = await this.ask<Skyline>("far", lat, lon), n = s.h.length, c = [0, 1, 2].map((k) => Uint8Array.from({ length: n }, (_, i) => Math.max(0, (s.rgb[i * 3 + k] - 12) / 4)));
      const m = horizon({ meta: { r: [...s.r], turn: s.turn }, arrays: { h: s.h.map((v) => v * 5), r: c[0], g: c[1], b: c[2] } } as never, bedded(lat, lon));
      const at = this.local(lat, lon);
      m.position.set(at.x, 0, at.z);
      if (this.sky) { this.scene.remove(this.sky); (this.sky as THREE.Mesh).geometry.dispose(); }
      this.scene.add((this.sky = m));
      this.skyAt = { x: at.x, z: at.z, busy: false };
      void mx; void my;
    } catch (e) { console.warn("skyline", e); this.skyAt.busy = false; this.skyAt.x = x; this.skyAt.z = z - 800; }
  }
  private async tall(x: number, z: number): Promise<void> {
    const n = COUNT / 4, u = Math.floor((this.mx + x / this.span) * n), v = Math.floor((this.my + z / this.span) * n);
    for (const [k, t] of this.farTowers) { const [a, b] = k.split("/").map(Number); if (Math.max(Math.abs(a - u), Math.abs(b - v)) > 2) { if (t) this.fell(t); this.farTowers.delete(k); } }
    if (PHONE && Math.abs(this.busy) > 0) return;
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const key = `${u + a}/${v + b}`;
      if (this.farTowers.has(key)) continue;
      this.farTowers.set(key, null);
      try {
        const t = await this.ask<Towers>("towers", u + a, v + b);
        if (this.farTowers.get(key) !== null) return;
        if (!t.h.length && !t.art) return;
        const k = this.span / n / t.size, m = new MeshBuilder(), ends: number[] = [];
        let since = performance.now();
        for (let i = 0; i < t.h.length; i++) {
          if (performance.now() - since > 5) { await new Promise((r) => setTimeout(r)); since = performance.now(); if (this.farTowers.get(key) !== null) return; }
          if (i) ends.push(m.idx.length);
          const r = t.ring.subarray(t.at[i], t.at[i + 1]), y0 = t.y0[i] - 3, y1 = t.y0[i] + t.h[i] - 1.5, hex = `#${[0, 1, 2].map((c) => Math.round(t.col[i * 3 + c] * 0.7 + 50).toString(16).padStart(2, "0")).join("")}`, f = finish(i % 3 ? Mat.Punched : Mat.Curtain, hex), top = finish(Mat.Plain, hex);
          let turn = 0; for (let j = 0; j < r.length; j += 2) turn += r[j] * r[(j + 3) % r.length] - r[(j + 2) % r.length] * r[j + 1];
          for (let j = 0; j < r.length; j += 2) {
            const e = (j + 2) % r.length, A: [number, number] = turn > 0 ? [r[e], r[e + 1]] : [r[j], r[j + 1]], B: [number, number] = turn > 0 ? [r[j], r[j + 1]] : [r[e], r[e + 1]], w = Math.hypot(A[0] - B[0], A[1] - B[1]);
            if (w < 1) continue;
            const o = m.uv.length; m.quad([A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], y1, B[1]], [A[0], y1, A[1]], f);
            for (let q = o; q < m.uv.length; q += 2) { m.uv[q] = (m.uv[q] / w) * Math.max(1, Math.round(w / 2.6)); m.uv[q + 1] /= 3.6; }
          }
          const pts = Array.from({ length: r.length / 2 }, (_, j) => new THREE.Vector2(r[j * 2], r[j * 2 + 1])), base = m.pos.length / 3;
          for (const q of pts) m.vert([q.x, y1, q.y], [0, 1, 0], q.x, q.y, top);
          for (const [a1, b1, c1] of THREE.ShapeUtils.triangulateShape(pts, [])) { const P = pts[a1], Q = pts[b1], R = pts[c1]; if ((Q.x - P.x) * (R.y - P.y) - (R.x - P.x) * (Q.y - P.y) < 0) m.idx.push(base + a1, base + b1, base + c1); else m.idx.push(base + a1, base + c1, base + b1); }
        }
        ends.push(m.idx.length);
        const g = new THREE.Group(), add = (geo: THREE.BufferGeometry, mat: THREE.Material, ends: ArrayLike<number>, cells: Uint8Array) => { const o = new THREE.Mesh(geo, mat); o.userData = { all: geo.index!.array.slice(), ends, cells, u: (u + a) * 4, v: (v + b) * 4 }; g.add(o); };
        if (t.h.length) add(m.geometry(), (this.block ??= surfaceMaterial()), ends, t.cell);
        if (t.art) add(sheet(t.art), skin.deck, t.ends, t.homes);
        g.position.set(((u + a) / n - this.mx) * this.span, 0, ((v + b) / n - this.my) * this.span);
        g.scale.set(k, 1, k);
        this.farTowers.set(key, g);
        this.scene.add(g);
        this.upNow = "";
      } catch { this.farTowers.delete(key); }
      return;
    }
  }
  /** Shop signs on walls. */
  private signs(s: Spot, g: THREE.Group): void {
    const p = s.p!;
    if (s.boards) { g.remove(s.boards); s.boards.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); s.boards = undefined; }
    if (!p.shops.length) return;
    g.add(s.boards = new Furniture({ marks: [], junctions: [], lamps: [], shops: p.shops.map((q) => ({ x: q.x, z: q.z, name: q.name, heading: q.dir, mount: "wall" as const, y: this.floor(p, q.x, q.z) + (q.up ?? 3.4) })) }, (x, z) => this.floor(p, x, z)).group);
  }
  /** Fetches the measured roofs of a piece and puts them up in place of the guessed ones, all at once. */
  private async measure(s: Spot): Promise<void> {
    s.asked = true;
    const got = await this.ask<Roofs | null>("roofs", s.x, s.y).catch(() => null);
    if (!got || !s.group || this.spots.get(s.key) !== s) return;
    s.next = new Buildings();
    s.next.addTile(got.parts);
    s.next.group.visible = false;
    s.group.add(s.next.group);
    s.p!.parts = got.parts; s.p!.shops = got.shops;
    if (!s.houses!.begun) this.renew(s);
  }
  private renew(s: Spot): void {
    s.group!.remove(s.houses!.group); s.houses!.free();
    s.houses = s.next!; s.next = undefined;
    s.houses.group.visible = true;
    this.signs(s, s.group!);
  }
  private block: THREE.Material | null = null;
  private fell(g: THREE.Group): void { this.scene.remove(g); for (const o of g.children) (o as THREE.Mesh).geometry.dispose(); }
  /** A distant shape goes once the building itself is up, and never before. */
  private swap(): void {
    const up = new Set<string>(); for (const [k, s] of this.spots) if (s.houses?.up) up.add(k);
    const now = [...up].join(" ");
    if (now === this.upNow) return;
    this.upNow = now;
    for (const g of this.farTowers.values()) for (const o of g?.children ?? []) {
      const { all, ends, cells, u, v } = o.userData as { all: Uint32Array; ends: ArrayLike<number>; cells: Uint8Array; u: number; v: number }, geo = (o as THREE.Mesh).geometry, idx = geo.index!, out = idx.array as Uint32Array;
      let n = 0;
      for (let i = 0; i < ends.length; i++) if (!up.has(`${u + (cells[i] % 4)}/${v + (cells[i] >> 2)}`)) { const p = all.subarray(i ? ends[i - 1] : 0, ends[i]); out.set(p, n); n += p.length; }
      geo.setDrawRange(0, n); idx.needsUpdate = true;
    }
  }

  /** Resolves once the ground around a point is in. */
  async ready(x: number, z: number): Promise<void> { const u = Math.floor((this.mx + x / this.span) * COUNT), v = Math.floor((this.my + z / this.span) * COUNT); await this.fetch(u, v); }
  /** Whether there is ground to stand on. */
  solid(x: number, z: number): boolean { return !!this.at(x, z); }
  /** What a foot or a wheel meets at a point. */
  under(x: number, z: number, y: number): "stone" | "asphalt" | "grass" | "gravel" | "wood" | "water" | "sand" {
    const s = this.at(x, z), p = s?.p; if (!s || !p) return "grass";
    const px = (x - s.ox) / s.k, pz = (z - s.oz) / s.k, u = Math.max(0, Math.min(M - 1, Math.floor((px / p.size) * M))), v = Math.max(0, Math.min(M - 1, Math.floor((pz / p.size) * M)));
    if (y > this.floor(p, px, pz) + 0.12) return p.decks.some((d) => d.wood && d.y.some((h, i) => Math.abs(h - y) < 0.6 && Math.hypot(d.p[i * 3] - px, d.p[i * 3 + 1] - pz) < 14)) ? "wood" : p.decks.some((d) => d.y.some((h, i) => Math.abs(h - y) < 0.8 && Math.hypot(d.p[i * 3] - px, d.p[i * 3 + 1] - pz) < 25)) ? "asphalt" : "stone";
    if (p.edge[v * (M + 1) + u] < 0) return "asphalt";
    const n = Math.sqrt(p.cover.length / 4), a = Math.max(0, Math.min(n - 1, Math.floor((px / p.size) * n))), b = Math.max(0, Math.min(n - 1, Math.floor((pz / p.size) * n))), o = (b * n + a) * 4;
    const way = this.onPath(p, px, pz); if (way) return way === 2 ? "stone" : "gravel";
    if (p.cover[o + 3] > 120) return "water"; if (p.cover[o] > 120) return "asphalt"; if (p.cover[o + 1] > 120) return "stone"; if (p.cover[o + 2] > 120) return this.sand(x, z) ? "sand" : "gravel";
    const w = p.edge[v * (M + 1) + u]; return w >= 0 && w < 3.4 && p.kerb[v * (M + 1) + u] ? "stone" : "grass"; // the sidewalk along a curb
  }
  /** How the ground walks here. */
  going(x: number, z: number, y: number): "way" | "sand" | "open" { const u = this.under(x, z, y); return u === "sand" ? "sand" : u === "grass" || u === "gravel" && !this.onWay(x, z) ? "open" : "way"; }
  private onWay(x: number, z: number): boolean { const s = this.at(x, z), p = s?.p; return !!s && !!p && this.onPath(p, (x - s.ox) / s.k, (z - s.oz) / s.k) > 0; }
  /** What could be heard here: how much water, how many trees and how much street lie around. */
  around(x: number, z: number): { water: number; trees: number; street: number } {
    let water = 0, street = 0, all = 0, trees = 0;
    for (const r of [6, 16, 30, 50, 80]) for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + r, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, s = this.at(X, Z);
      if (!s?.p) continue;
      const w = 1 / (1 + r / 14), n = Math.sqrt(s.p.cover.length / 4), u = Math.floor(((X - s.ox) / s.k / s.p.size) * n), v = Math.floor(((Z - s.oz) / s.k / s.p.size) * n), o = (Math.max(0, Math.min(n - 1, v)) * n + Math.max(0, Math.min(n - 1, u))) * 4;
      all += w; if (s.p.cover[o + 3] > 120) water += w; if (s.p.cover[o] > 120) street += w;
    }
    for (const s of this.spots.values()) if (s.p) for (const t of s.trees) if (Math.hypot(t.x - x, t.z - z) < 45) trees++;
    return { water: Math.min(1, (water / (all || 1)) * 2.2), trees: Math.min(1, trees / 22), street: Math.min(1, (street / (all || 1)) * 3) };
  }
  /** How much of what is close still has to come. */
  waiting(): number { return this.busy; }

  update(x: number, z: number, ahead: { x: number; z: number } = { x: 0, z: 0 }): void {
    if (Math.hypot(x, z) > 3000) { this.rebase(x, z); return; }
    // Fetch what lies ahead first, then what is around, nearest first.
    const cx = x + ahead.x, cz = z + ahead.z, w = this.span / COUNT, u0 = Math.floor((this.mx + (Math.min(x, cx) - REACH) / this.span) * COUNT), u1 = Math.floor((this.mx + (Math.max(x, cx) + REACH) / this.span) * COUNT), v0 = Math.floor((this.my + (Math.min(z, cz) - REACH) / this.span) * COUNT), v1 = Math.floor((this.my + (Math.max(z, cz) + REACH) / this.span) * COUNT);
    const gap = (u: number, v: number, px: number, pz: number) => { const ox = (u / COUNT - this.mx) * this.span, oz = (v / COUNT - this.my) * this.span; return Math.hypot(Math.max(ox - px, 0, px - ox - w), Math.max(oz - pz, 0, pz - oz - w)); };
    if (this.busy < 3) {
      let best: [number, number] | null = null, near = REACH;
      for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
        const s = this.spots.get(`${u}/${v}`);
        if (s && !(s.state === "failed" && performance.now() > s.until)) continue;
        const here = gap(u, v, x, z), d = here < 60 ? here - 1000 : Math.min(gap(u, v, cx, cz), here + 120);
        if (d < near) { near = d; best = [u, v]; }
      }
      if (best) this.fetch(best[0], best[1]).catch(() => {});
      else if (this.busy === 0) { void this.view(x, z); void this.tall(x, z); }
    }
    for (const [k, s] of this.spots) if (s.state !== "wait" && Math.min(gap(s.x, s.y, x, z), gap(s.x, s.y, cx, cz)) > REACH + 260) { this.drop(s); this.spots.delete(k); this.woodsDirty = true; }
    let budget = 1;
    const order = [...this.spots.values()].filter((s) => s.houses).sort((a, b) => gap(a.x, a.y, x, z) - gap(b.x, b.y, x, z));
    if (!this.measuring) { const s = order.find((s) => !s.asked && gap(s.x, s.y, x, z) < SHARP); if (s && Math.hypot(ahead.x, ahead.z) < 60) { this.measuring = true; void this.measure(s).finally(() => { this.measuring = false; }); } }
    for (const s of order) if (s.next) { if (budget && s.next.update((x - s.ox) / s.k, (z - s.oz) / s.k, budget)) budget = 0; if (s.next.up) this.renew(s); }
    for (const s of order) { const px = (x - s.ox) / s.k, pz = (z - s.oz) / s.k; if (s.houses!.update(px, pz, budget)) budget = 0; }
    this.plant();
    this.trees.update(x, z); this.brush.update(x, z);
    this.signals.update(x, z);
    this.flags.update(x, z, (a, b) => this.local(a, b), (a, b) => this.level(a, b), shared.uNight.value);
    this.real.update(x, z, ...this.latLon(x, z), (a, b) => this.local(a, b), (a, b) => this.level(a, b), (a, b) => this.going(a, b, -1e6) === "way");
    this.lamps(x, z);
    this.swap();
  }
  /** Builds everything around a point before it is seen. */
  settle(x: number, z: number): void {
    for (const s of this.spots.values()) s.hot?.update();
    for (const s of this.spots.values()) if (s.next) { s.next.update((x - s.ox) / s.k, (z - s.oz) / s.k, 1e9); if (s.next.up) this.renew(s); }
    for (const s of this.spots.values()) s.houses?.update((x - s.ox) / s.k, (z - s.oz) / s.k, 1e9);
    this.plant(true);
    this.trees.update(x, z, true); this.brush.update(x, z, true);
    this.lamps(x, z);
  }

  private lamps(x: number, z: number): void {
    this.glow.update(this.signals.cycle);
    if (shared.uNight.value < 0.01 && shared.uWet.value < 0.01) return;
    if (Math.hypot(x - this.lampsAt.x, z - this.lampsAt.z) < 120 && this.lampsAt.n === this.built && this.lampsAt.s === this.signals.built) return;
    this.lampsAt = { x, z, n: this.built, s: this.signals.built };
    const list: { x: number; z: number; power: number; reach?: number }[] = [], shine: Shine[] = [...this.signals.shine];
    let houses = 0;
    for (const s of this.spots.values()) if (s.p) {
      const { lamps, signals, shops, parts } = s.p;
      if (Math.hypot(s.ox - x, s.oz - z) < 900) houses += parts.length;
      for (let i = 0; i < lamps.length; i += 3) {
        const at = { x: s.ox + lamps[i] * s.k, z: s.oz + lamps[i + 2] * s.k }, y = Math.max(lamps[i + 1], this.floor(s.p, lamps[i], lamps[i + 2]));
        list.push({ x: at.x - x, z: at.z - z, power: 1.15 });
        shine.push({ ...at, y: y + 3.6, ground: y, rgb: [1, 0.72, 0.4], size: 3.2 });
      }
      for (let i = 0; i < signals.length; i += 6) list.push({ x: s.ox + signals[i] * s.k - x, z: s.oz + signals[i + 2] * s.k - z, power: 1.6 });
      // Shop windows light the pavement before them.
      for (const q of shops) { const a = ((q.dir ?? 0) * Math.PI) / 180; list.push({ x: s.ox + q.x * s.k + Math.sin(a) * 1.6 - x, z: s.oz + q.z * s.k - Math.cos(a) * 1.6 - z, power: 0.5, reach: 11 }); }
    }
    this.lights = Math.min(1, houses / 900);
    this.glow.set(shine.filter((l) => Math.hypot(l.x - x, l.z - z) < 460));
    bakeLamps(list.filter((l) => Math.abs(l.x) < 330 && Math.abs(l.z) < 330));
    shared.uLampRect.value.x += x; shared.uLampRect.value.y += z;
  }

  setDate(date: Date): void {
    const s = seasonAt(this.lat < 0 ? new Date(date.getTime() + 182.5 * 864e5) : date); // the south has its summer in January
    if (s === this.season) return;
    this.season = s;
    this.trees.setSeason(s, this.renderer, mildWinter(this.lat, this.lon));
  }
  setSky(_s: SkyState, a: Atmosphere): void { shared.uShadeOn.value = 0; void a; }

  // --- Standing on it ---------------------------------------------------------------------------------------------
  private floor(p: Piece, x: number, z: number): number {
    if (p.pool) { const n = Math.sqrt(p.cover.length / 4), o = (Math.max(0, Math.min(n - 1, Math.floor((z / p.size) * n))) * n + Math.max(0, Math.min(n - 1, Math.floor((x / p.size) * n)))) * 4; if (p.cover[o] > 120 && p.cover[o + 3] > 120) return p.pool[Math.max(0, Math.min(N, Math.round((z / p.size) * N))) * (N + 1) + Math.max(0, Math.min(N, Math.round((x / p.size) * N)))]; }
    const y = plane((i, j) => p.h[Math.max(0, Math.min(N, j)) * (N + 1) + Math.max(0, Math.min(N, i))], (x / p.size) * N, (z / p.size) * N);
    const u = Math.max(0, Math.min(M - 0.001, (x / p.size) * M)), v = Math.max(0, Math.min(M - 0.001, (z / p.size) * M)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * (M + 1) + i;
    const f = (p.edge[k] * (1 - a) + p.edge[k + 1] * a) * (1 - b) + (p.edge[k + M + 1] * (1 - a) + p.edge[k + M + 2] * a) * b;
    return f > 0 && p.kerb[k] ? y + KERB * Math.max(0, Math.min(1, (12 - f) / 5)) : y;
  }
  /** The height underfoot for something that is not the visitor, or null where nothing is built yet. */
  level(x: number, z: number, from = 1e6): number | null { if (!this.at(x, z)) return null; const keep = this.last, y = this.heightAt(x, z, from); this.last = keep; return y; }
  /** The grass at a point: short in towns and along streets, longer in open country. */
  private trodden = new WeakMap<Piece, Map<number, number[]>>();
  /** Whether a footpath runs over a point of a square: 1 unpaved, 2 paved. */
  private onPath(p: Piece, x: number, z: number): 0 | 1 | 2 {
    let g = this.trodden.get(p);
    if (!g) { this.trodden.set(p, g = new Map()); for (const l of p.trod) for (let i = 3; i < l.length; i += 2) { const h = Math.abs(l[0]) + 0.15, seg = [l[i - 2], l[i - 1], l[i], l[i + 1], l[0]]; for (let a = Math.floor((Math.min(seg[0], seg[2]) - h) / 8); a <= (Math.max(seg[0], seg[2]) + h) / 8; a++) for (let b = Math.floor((Math.min(seg[1], seg[3]) - h) / 8); b <= (Math.max(seg[1], seg[3]) + h) / 8; b++) { const k = a * 4096 + b, q = g.get(k); if (q) q.push(...seg); else g.set(k, seg.slice()); } } }
    const q = g.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8)); if (!q) return 0;
    let on: 0 | 1 = 0;
    for (let i = 0; i < q.length; i += 5) { const dx = q[i + 2] - q[i], dz = q[i + 3] - q[i + 1], t = Math.max(0, Math.min(1, ((x - q[i]) * dx + (z - q[i + 1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - q[i] - dx * t, z - q[i + 1] - dz * t) < Math.abs(q[i + 4]) + 0.15) { if (q[i + 4] < 0) return 2; on = 1; } }
    return on;
  }
  sand(x: number, z: number): [number, number, number] | null { // the colour of open sand at a place, or null where there is none
    const s = this.at(x, z), p = s?.p; if (!s || !p) return null;
    const n = Math.sqrt(p.tint.length / 4), o = (Math.max(0, Math.min(n - 1, Math.round(((z - s.oz) / s.k / p.size) * (n - 2) + 0.5))) * n + Math.max(0, Math.min(n - 1, Math.round(((x - s.ox) / s.k / p.size) * (n - 2) + 0.5)))) * 4;
    return p.tint[o + 3] > 128 ? [(p.tint[o] / 255) ** 2.2, (p.tint[o + 1] / 255) ** 2.2, (p.tint[o + 2] / 255) ** 2.2] : null;
  }
  lawn(x: number, z: number): Lawn | null | undefined {
    const s = this.at(x, z), p = s?.p; if (!s || !p) return undefined;
    if (this.under(x, z, -1e6) !== "grass") return null;
    const px = (x - s.ox) / s.k, pz = (z - s.oz) / s.k; const g = Math.sqrt(p.cover.length / 4), cu = (px / p.size) * g - 0.5, cv = (pz / p.size) * g - 0.5;
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const o = (Math.max(0, Math.min(g - 1, Math.floor(cv) + j)) * g + Math.max(0, Math.min(g - 1, Math.floor(cu) + i))) * 4; if (Math.max(p.cover[o], p.cover[o + 1], p.cover[o + 2], p.cover[o + 3]) > 24) return null; } // narrow paths too
    if (s.houses?.over(px, pz) || this.onPath(p, px, pz)) return null;
    const y = this.floor(p, px, pz), dx = (this.floor(p, px + 0.4, pz) - y) / 0.4, dz = (this.floor(p, px, pz + 0.4) - y) / 0.4; if (Math.abs(dx) + Math.abs(dz) > 1.1) return null;
    const e = p.edge[Math.min(M, Math.floor((pz / p.size) * M)) * (M + 1) + Math.min(M, Math.floor((px / p.size) * M))]; if (e >= 0 && e < 0.5) return null;
    const n = Math.sqrt(p.tint.length / 4), u = Math.min(n - 1.001, (px / p.size) * (n - 2) + 0.5), v = Math.min(n - 1.001, (pz / p.size) * (n - 2) + 0.5), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    const c = [0, 1, 2].map((k) => { const t = (i: number, j: number) => p.tint[(j * n + i) * 4 + k]; return ((((t(i, j) * (1 - a) + t(i + 1, j) * a) * (1 - b) + (t(i, j + 1) * (1 - a) + t(i + 1, j + 1) * a) * b) / 255) ** 2.2) * 1.12 * [1.2, 1.34, 0.84][k]; });
    const lush = (c[1] / 1.34) / Math.max(1e-4, c[0] / 1.2); if (c[2] / 0.84 > (c[1] / 1.34) * 0.88 || lush < 0.84 + 0.2 * hash(Math.round(x * 9), Math.round(z * 9), 8)) return null; // paving, sand, gravel and bare earth
    const l = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) * 0.14, wild = Math.sin(x * 0.11 + z * 0.05) + Math.sin(z * 0.13 - x * 0.04);
    return { y, dx, dz, r: c[0] * 0.86 + l, g: c[1] * 0.86 + l, b: c[2] * 0.86 + l, tall: p.parts.length > 40 || (e >= 0 && e < 9) ? 0.12 : 0.24 + 0.07 * wild };
  }
  /** Open paving away from cars and walls. */
  paved(x: number, z: number): boolean {
    const s = this.at(x, z), p = s?.p; if (!s || !p) return false;
    const px = (x - s.ox) / s.k, pz = (z - s.oz) / s.k, u = Math.max(0, Math.min(M, Math.round((px / p.size) * M))), v = Math.max(0, Math.min(M, Math.round((pz / p.size) * M)));
    return p.edge[v * (M + 1) + u] > 0.6 && this.under(x, z, -1e6) === "stone" && !s.houses?.over(px, pz);
  }
  /** Whether many buildings stand around. */
  town(x: number, z: number): boolean { return (this.at(x, z)?.p?.parts.length ?? 0) > 40; }
  heightAt(x: number, z: number, from: number): number {
    const s = this.at(x, z);
    if (!s) return this.last;
    const p = s.p!, px = (x - s.ox) / s.k, pz = (z - s.oz) / s.k;
    let y = this.floor(p, px, pz);
    for (const d of p.decks) for (let i = 1; i < d.y.length; i++) {
      const ax = d.p[i * 3 - 3], az = d.p[i * 3 - 2], dx = d.p[i * 3] - ax, dz = d.p[i * 3 + 1] - az, l2 = dx * dx + dz * dz || 1, t = ((px - ax) * dx + (pz - az) * dz) / l2;
      if (t < -0.15 || t > 1.15) continue;
      const q = Math.max(0, Math.min(1, t));
      if (Math.hypot(px - ax - dx * q, pz - az - dz * q) > d.p[i * 3 + 2]) continue;
      const h = d.y[i - 1] + (d.y[i] - d.y[i - 1]) * q;
      if (h > y && h < from + 1.4) y = h;
    }
    // Terraces and grand stairs reach across the edges of a square.
    for (const o of this.spots.values()) if (o.p?.levels.length) { const u = (x - o.ox) / o.k, v = (z - o.oz) / o.k; for (const l of o.p.levels) { const h = l.a + l.b * u + l.c * v; if (h > y && h < from + 1.4 && inside(l.ring, u, v)) y = h; } }
    return (this.last = y);
  }
  private last = 0;
  resolve(p: { x: number; z: number }, radius: number): void {
    for (const s of this.spots.values()) if (s.houses && p.x > s.ox - 130 && p.z > s.oz - 130 && p.x < s.ox + s.p!.size + 130 && p.z < s.oz + s.p!.size + 130) {
      const q = { x: (p.x - s.ox) / s.k, z: (p.z - s.oz) / s.k };
      s.houses.resolve(q, radius, this.last);
      const w = s.p!.bars;
      for (let i = 0; i < w.length; i += 6) {
        const dx = w[i + 2] - w[i], dz = w[i + 3] - w[i + 1], t = Math.max(0, Math.min(1, ((q.x - w[i]) * dx + (q.z - w[i + 1]) * dz) / (dx * dx + dz * dz || 1))), ex = q.x - w[i] - dx * t, ez = q.z - w[i + 1] - dz * t, d = Math.hypot(ex, ez), need = radius + Math.abs(w[i + 4]);
        // A railing, marked by a minus sign, stops only those who stand behind it, not those who pass below.
        if (d < need && d > 1e-4 && w[i + 5] > this.last + 0.5 && (w[i + 4] >= 0 || w[i + 5] < this.last + 2.8)) { q.x += (ex / d) * (need - d); q.z += (ez / d) * (need - d); }
      }
      for (const o of s.things?.posts ?? []) { const dx = q.x - o.x, dz = q.z - o.z, d = Math.hypot(dx, dz), need = radius + o.r; if (d < need && d > 1e-4) { q.x = o.x + (dx / d) * need; q.z = o.z + (dz / d) * need; } }
      p.x = s.ox + q.x * s.k; p.z = s.oz + q.z * s.k;
    }
    for (const o of this.real.posts) { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), need = radius + o.r; if (d < need && d > 1e-4) { p.x = o.x + (dx / d) * need; p.z = o.z + (dz / d) * need; } }
    this.trees.resolve(p, radius);
  }

  /** The closest street to a point: where on it, which way it runs, and its name. */
  street(x: number, z: number, reach = 200, named = false): Near | null {
    let best: Near | null = null;
    for (const s of this.spots.values()) if (s.p) {
      const px = (x - s.ox) / s.k, pz = (z - s.oz) / s.k;
      if (px < -reach || pz < -reach || px > s.p.size + reach || pz > s.p.size + reach) continue;
      const own = closest(s.p.streets, px, pz, reach, named, best);
      if (own && own !== best) best = { ...own, x: s.ox + own.x * s.k, z: s.oz + own.z * s.k };
    }
    return best;
  }
  /** Whether one can stand at a point with a view: dry ground, under open sky and not among branches. */
  open(x: number, z: number): boolean {
    const s = this.at(x, z); if (!s || s.houses?.over((x - s.ox) / s.k, (z - s.oz) / s.k) || this.under(x, z, this.heightAt(x, z, 1e6)) === "water") return false;
    return !s.trees.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 1.5);
  }
  /** The top of what stands at a point, and whether a building hides it from someone at `ax`, `az`. */
  mark(x: number, z: number, ax: number, az: number): { y: number; foot: number; clear: boolean } {
    const over = (a: number, b: number) => { const s = this.at(a, b); return s?.houses?.over((a - s.ox) / s.k, (b - s.oz) / s.k); };
    const keep = this.last, goal = over(x, z), ground = this.heightAt(x, z, 1e6), d = Math.hypot(ax - x, az - z); this.last = keep;
    let clear = true; for (let t = 3; t < d - 4 && clear; t += 2.5) { const o = over(ax + ((x - ax) * t) / d, az + ((z - az) * t) / d); if (o && o !== goal) clear = !!goal && d - t < 30 && goal.part.r > o.part.r + 3; else if (o) break; }
    return { y: goal ? Math.max(goal.part.r, ground + 3) : ground + 5, foot: ground, clear };
  }
  /** Where a visitor on foot would stand to look at a place: on a path, with nothing in between, far enough back to take it in. */
  vantage(x: number, z: number): { x: number; z: number; pitch: number } | null {
    const over = (a: number, b: number) => { const s = this.at(a, b); return s?.houses?.over((a - s.ox) / s.k, (b - s.oz) / s.k); };
    const goal = over(x, z), wide = goal ? Math.sqrt(goal.area) / 2 : 0, high = goal ? goal.part.r - goal.part.y : 0, ideal = goal ? wide + Math.max(12, Math.min(45, high * 1.4)) : 16;
    /** Whether a wall higher than the eye stands between. */
    const walled = (ax: number, az: number) => [...this.spots.values()].some((s) => { const w = s.p?.bars; if (!w) return false; const px = (ax - s.ox) / s.k, pz = (az - s.oz) / s.k, dx = (x - ax) / s.k, dz = (z - az) / s.k; for (let i = 0; i < w.length; i += 6) { const ex = w[i + 2] - w[i], ez = w[i + 3] - w[i + 1], det = dx * ez - dz * ex; if (Math.abs(det) < 1e-9) continue; const t = ((w[i] - px) * ez - (w[i + 1] - pz) * ex) / det, u = ((w[i] - px) * dz - (w[i + 1] - pz) * dx) / det; if (t > 0 && t < 0.97 && u > 0 && u < 1 && w[i + 5] > this.floor(s.p!, px, pz) + 1.7) return true; } return false; });
    let best: { x: number; z: number; pitch: number } | null = null, score = 90;
    for (const s of this.spots.values()) if (s.p) for (const l of s.p.walks) for (let i = 2; i < l.length; i += 2) {
      const ax = s.ox + l[i - 2] * s.k, az = s.oz + l[i - 1] * s.k, bx = s.ox + l[i] * s.k, bz = s.oz + l[i + 1] * s.k, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 4));
      if (Math.min(Math.hypot(ax - x, az - z), Math.hypot(bx - x, bz - z)) > 220) continue;
      for (let k = 0; k <= n; k++) {
        const px = ax + ((bx - ax) * k) / n, pz = az + ((bz - az) * k) / n, d = Math.hypot(x - px, z - pz);
        let mark = Math.abs(d - ideal) * 0.6;
        if (d < 4 || mark >= score || over(px, pz)) continue;
        for (let t = 2; t < d; t += 2) { const o = over(px + ((x - px) * t) / d, pz + ((z - pz) * t) / d); if (!o) continue; mark += (o !== goal ? (d - t) * 1.5 + 8 : 0) + Math.max(0, 12 - t) * 3; break; }
        if (mark < score && !walled(px, pz)) { score = mark; best = { x: px, z: pz, pitch: Math.max(2, Math.min(16, (Math.atan2(high * 0.5 - 1.6, Math.max(6, d - wide)) * 180) / Math.PI)) }; }
      }
    }
    return best;
  }
  /** Whether a point is on a carriageway. */
  onRoad(x: number, z: number): boolean {
    const s = this.at(x, z);
    if (!s?.p) return false;
    const u = Math.round(((x - s.ox) / s.k / s.p.size) * M), v = Math.round(((z - s.oz) / s.k / s.p.size) * M);
    return s.p.edge[Math.max(0, Math.min(M, v)) * (M + 1) + Math.max(0, Math.min(M, u))] < 0.4;
  }
  lane(x: number, z: number, _heading: number, wish = _heading, keep = ""): Lane | null {
    let best: ReturnType<typeof laneOf> | undefined;
    for (const s of this.spots.values()) if (s.p) {
      const px = (x - s.ox) / s.k, pz = (z - s.oz) / s.k;
      if (px >= 0 && pz >= 0 && px <= s.p.size && pz <= s.p.size) best = laneOf(s.p.streets, px, pz, wish, keep, best);
    }
    return best?.lane ?? null;
  }
  dispose(): void { this.clear(); for (const w of this.workers) w.terminate(); this.parent.remove(this.scene); }
}

/** Distant towers step back wherever the streets around the visitor are drawn in full. */
function sheet(q: Sheet): THREE.BufferGeometry {
  const b = new THREE.BufferGeometry();
  b.setAttribute("position", new THREE.BufferAttribute(q.pos, 3));
  b.setAttribute("normal", new THREE.BufferAttribute(q.nor, 3, true));
  b.setAttribute("a", new THREE.BufferAttribute(q.a, 4));
  b.setIndex(new THREE.BufferAttribute(q.idx, 1));
  return b;
}
