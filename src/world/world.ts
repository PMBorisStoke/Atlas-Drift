import { closest, laneOf, type Lane, type Near, type Way } from "./lanes";
import * as THREE from "three";
import { clamp } from "../geo";
import type { Lawn } from "./turf";
import type { Atmosphere } from "../render/sky";
import type { SkyState } from "../render/sun";
import { shared } from "../render/materials";
import { Mat } from "../render/mesh";
import type { Ground } from "../player/walker";
import { Buildings, type Part } from "./buildings";
import { Streets } from "./ground";
import { bakeLamps, FarShade } from "./light";
import { loadPack, type Pack } from "./pack";
import { Fences, type FenceLine } from "./fences";
import { Markers, type Marker } from "./markers";
import { Monuments } from "./monuments";
import { Furniture, type FurnitureData } from "./furniture";
import { Stairs } from "./stairs";
import { horizon } from "./horizon";
import { Props, type SquareData } from "./props";
import { Rocks } from "./rocks";
import { Solids } from "./solids";
import { Terrain } from "./terrain";
import { seasonAt, Trees, type Season, type Tree } from "./trees";
import { mildWinter } from "../us/region";

interface Base { x0: number; z0: number; step: number; scale: number; cols: number; rows: number; tile: number; coarse: number; geo: [number[], number[]]; woods: [number, number][]; square: SquareData & { trees: [number, number, number, number, string][]; furniture?: FurnitureData }; kind?: string }
interface Tile { x: number; z: number; i: number; j: number; state: "none" | "loading" | "ready"; wait?: Promise<void> }

/** How far away detail is fetched, in metres from the walker to the tile's edge. */
const REACH = matchMedia("(pointer: coarse)").matches ? 650 : 1100;
const NEEDED = 130;
/** Trees come in squares of this size. */
const WOOD = 1024;

export class World implements Ground {
  terrain!: Terrain;
  streets = new Streets();
  buildings = new Buildings();
  trees = new Trees();
  props!: Props;
  furniture: Furniture | null = null;
  stairs: Stairs | null = null;
  gettysburg = true;
  private solids = new Solids();
  private rocks = new Rocks(this.solids);
  private fences = new Fences(this.solids, (x, z) => this.terrain.heightAt(x, z));
  private markers = new Markers(this.solids, (x, z) => this.heightAt(x, z, 1e6));
  private monuments: Monuments | null = null;
  private shade: FarShade | null = null;
  private tiles: Tile[] = [];
  private colour!: { cols: number; rows: number; r: Uint8Array; g: Uint8Array; b: Uint8Array; w: Uint8Array };
  private season: Season | null = null;
  private dir = new THREE.Vector3(0, 1, 0);
  private here = { x: 0, z: 0 };
  private data = "";
  memory: { tiles: Record<string, Pack>; woods: Record<string, Pack> } | null = null;

  private ways: Way[] = [];
  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer) {}
  /** The closest street, and the lane to keep to on it. */
  street(x: number, z: number, reach = 200, named = false): Near | null { return closest(this.ways, x, z, reach, named); }
  lane(x: number, z: number, heading: number, wish = heading, keep = ""): Lane | null { return laneOf(this.ways, x, z, wish, keep).lane; }


  /** Fetches the coarse world and everything around the starting point. */
  async load(base: string, x: number, z: number, progress: (f: number) => void, data = "data/", gettysburg = true, memory?: { base: Pack; tiles: Record<string, Pack>; woods: Record<string, Pack> }): Promise<void> {
    this.gettysburg = gettysburg;
    this.data = `${base}${data}`;
    this.memory = memory ? { tiles: memory.tiles, woods: memory.woods } : null;
    if (gettysburg) this.monuments = new Monuments(this.solids, (px, pz) => this.heightAt(px, pz, 1e6));
    const lanes = fetch(`${this.data}lanes.json`).then((r) => r.json()).then((l: [string, number, number, number, number, number[]][]) => { this.ways = l.map(([name, half, rank, oneway, mph, line]) => ({ name, half, rank, oneway: !!oneway, pace: mph * 0.447, line: line.map((v) => v / 10) })); }, () => {});    let done = 0;
    const count = <T,>(p: Promise<T>, share: number) => p.then((v) => { progress((done += share)); return v; });
    const b = await count(memory ? Promise.resolve(memory.base as unknown as Pack<Base>) : loadPack<Base>(`${this.data}base.bin`), 0.4);
    const m = b.meta;
    this.geo = m.geo;
    this.terrain = new Terrain(b);
    this.terrain.roadDuck = gettysburg ? 0 : 0.48;
    this.spreadColour(b);
    for (let j = 0; j * m.tile < (m.rows - 1) * m.step; j++)
      for (let i = 0; i * m.tile < (m.cols - 1) * m.step; i++) this.tiles.push({ i, j, x: m.x0 + (i + 0.5) * m.tile, z: m.z0 + (j + 0.5) * m.tile, state: "none" });
    const woods = m.woods.map(([a, c]) => ({ a, c, d: Math.hypot(Math.max(0, m.x0 + a * WOOD - x, x - m.x0 - (a + 1) * WOOD), Math.max(0, m.z0 + c * WOOD - z, z - m.z0 - (c + 1) * WOOD)) })).sort((p, q) => p.d - q.d);
    const near = woods.filter((w) => w.d < 260);
    const [, ...first] = await Promise.all([this.ready(x, z), ...near.map((w) => this.wood(w.a, w.c))]);
    await lanes;
    progress(0.9);
    const sq = m.square;
    const inTown = gettysburg ? this.tiles.filter((q) => Math.abs(q.x) < 600 && Math.abs(q.z) < 600) : this.tiles;
    if (gettysburg) first.push(sq.trees.map(([tx, tz, h, r, kind]) => ({ x: tx, z: tz, y: this.terrain.heightAt(tx, tz) + 0.08, h, r, ever: kind === "ever", kind: kind === "ever" ? 1 : 0 })));
    first.forEach((list) => this.trees.add(list));
    bakeLamps((sq.lamps ?? []).map(([lx, lz]) => ({ x: lx, z: lz, power: 1 })));
    this.scene.add(this.terrain.group, this.streets.group, this.buildings.group, this.trees.group, this.rocks.group, this.fences.group);
    if (gettysburg) this.scene.add(this.markers.group, this.monuments!.group);
    else if (!memory) void loadPack<{ r: number[]; turn: number }>(`${this.data}horizon.bin`).then((h) => this.scene.add(horizon(h)), () => {});
    // Street furniture stands on the finished pavement, so it waits for the town tiles.
    void Promise.all(inTown.map((q) => q.wait ?? new Promise<void>((ok) => this.later.push({ q, ok })))).then(async () => {
      if (gettysburg) {
        this.props = new Props(sq, (px, pz) => this.heightAt(px, pz, 1e6));
        this.props.setNight(shared.uNight.value);
        this.scene.add(this.props.group);
      } else {
        this.furniture = new Furniture(sq.furniture ?? { lamps: sq.lamps }, (px, pz) => this.heightAt(px, pz, 1e6));
        this.scene.add(this.furniture.group);
        if (sq.furniture?.steps?.length) {
          this.stairs = new Stairs(sq.furniture.steps, (px, pz) => this.terrain.heightAt(px, pz));
          this.scene.add(this.stairs.group);
        }
      }
    });
    progress(1);
    void this.fillWoods(woods.slice(near.length));
  }

  /** Swap in a fully detailed live pack after the first walkable frame. */
  async upgradeLive(base: string, x: number, z: number, memory: { base: Pack; tiles: Record<string, Pack>; woods: Record<string, Pack> }): Promise<void> {
    const drop = (g?: THREE.Object3D | null) => { if (g) this.scene.remove(g); };
    drop(this.terrain?.group);
    drop(this.streets.group);
    drop(this.buildings.group);
    drop(this.trees.group);
    drop(this.rocks.group);
    drop(this.fences.group);
    drop(this.furniture?.group);
    drop(this.stairs?.group);
    this.streets = new Streets();
    this.buildings = new Buildings();
    this.trees = new Trees();
    this.solids = new Solids();
    this.rocks = new Rocks(this.solids);
    this.fences = new Fences(this.solids, (px, pz) => this.terrain.heightAt(px, pz));
    this.markers = new Markers(this.solids, (px, pz) => this.heightAt(px, pz, 1e6));
    this.furniture = null;
    this.stairs = null;
    this.tiles = [];
    this.later = [];
    this.shade = null;
    this.season = null;
    await this.load(base, x, z, () => {}, "data/", false, memory);
  }

  private async wood(a: number, c: number): Promise<Tree[]> {
    const pack = this.memory?.woods[`${a}_${c}`] ?? await loadPack(`${this.data}w/${a}_${c}.bin`);
    const v = pack.arrays.v, n = v.length / 6;
    return Array.from({ length: n }, (_, i) => ({ x: v[i] / 5, z: v[n + i] / 5, y: v[2 * n + i] / 10 - 0.08, h: v[3 * n + i] / 5, r: v[4 * n + i] / 10, ever: v[5 * n + i] === 1, kind: v[5 * n + i] }));
  }

  /** Brings in the more distant trees one area at a time once the visitor is walking. */
  private async fillWoods(rest: { a: number; c: number }[]): Promise<void> {
    for (const w of rest) for (let tries = 0; tries < 5; tries++) {
      try {
        const list = await this.wood(w.a, w.c);
        this.trees.add(list);
        this.shade?.addTrees(list);
        break;
      } catch { await new Promise((ok) => setTimeout(ok, 4000)); }
    }
  }

  private geo: [number[], number[]] = [[], []];
  /** Latitude and longitude of a point in the world. */
  latLon(x: number, z: number): [number, number] {
    const u = x / 1000, v = z / 1000;
    return this.geo.map((c) => c[0] + c[1] * u + c[2] * v + c[3] * u * u + c[4] * u * v + c[5] * v * v) as [number, number];
  }

  /** Nearest street within `reach` metres, or the same point if the tap is already walkable ground. */
  snapWalk(x: number, z: number, reach = 48): { x: number; z: number } {
    const open = (px: number, pz: number) => !Number.isNaN(this.streets.heightAt(px, pz, 1e6)) && !this.buildings.solids.some((s) => {
      const xs = s.ring.map((p) => p[0]), zs = s.ring.map((p) => p[1]);
      if (px < Math.min(...xs) - 0.4 || px > Math.max(...xs) + 0.4 || pz < Math.min(...zs) - 0.4 || pz > Math.max(...zs) + 0.4) return false;
      let c = false;
      for (let i = 0, j = s.ring.length - 1; i < s.ring.length; j = i++) {
        const [ax, az] = s.ring[i], [bx, bz] = s.ring[j];
        if (az > pz !== bz > pz && px < ((bx - ax) * (pz - az)) / (bz - az) + ax) c = !c;
      }
      return c;
    });
    if (open(x, z)) return { x, z };
    let best = { x, z }, near = reach;
    for (let r = 2; r <= reach; r += 2)
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (open(px, pz) && r < near) { near = r; best = { x: px, z: pz }; }
      }
    return best;
  }

  /** Whether the detailed ground at a point has arrived. */
  private has = (x: number, z: number) => this.tiles.some((t) => t.state === "ready" && this.gap(t, x, z) === 0);

  private later: { q: Tile; ok: () => void }[] = [];

  /** Resolves once the ground, streets and buildings around a point are in. */
  async ready(x: number, z: number): Promise<void> {
    await Promise.all(this.tiles.filter((t) => this.gap(t, x, z) < NEEDED).map((t) => this.fetchTile(t)));
  }

  private gap(t: Tile, x: number, z: number): number {
    const h = this.terrain.meta.tile / 2;
    return Math.hypot(Math.max(0, Math.abs(x - t.x) - h), Math.max(0, Math.abs(z - t.z) - h));
  }

  private fetchTile(t: Tile): Promise<void> {
    if (t.wait) return t.wait;
    t.state = "loading";
    const pending = this.memory?.tiles[`${t.i}_${t.j}`]
      ? Promise.resolve(this.memory.tiles[`${t.i}_${t.j}`] as Pack<{ ground: never[]; buildings: Part[]; fences?: FenceLine[]; markers?: Marker[] }>)
      : loadPack<{ ground: never[]; buildings: Part[]; fences?: FenceLine[]; markers?: Marker[] }>(`${this.data}t/${t.i}_${t.j}.bin`);
    t.wait = pending.then((p) => {
      this.terrain.addTile(t.i, t.j, p as unknown as Pack);
      this.addColour(t, p as unknown as Pack);
      this.streets.addTile(p);
      this.fences.addTile(p.meta.fences);
      this.markers.addTile(p.meta.markers);
      this.rocks.addTile(p as unknown as Pack, t.x, t.z);
      const solids = this.buildings.addTile(p.meta.buildings);
      this.shade?.addTile(t.i, t.j, solids);
      t.state = "ready";
      for (const w of this.later.filter((q) => q.q === t)) w.ok();
    }, (e) => { t.state = "none"; t.wait = undefined; throw e; });
    return t.wait;
  }

  /** Fetches the next nearest missing tile, a couple at a time so walking stays smooth. */
  private stream(x: number, z: number): void {
    if (performance.now() < this.pause || this.tiles.filter((t) => t.state === "loading").length >= 2) return;
    let best: Tile | null = null, near = REACH;
    for (const t of this.tiles) if (t.state === "none") { const d = this.gap(t, x, z); if (d < near) { near = d; best = t; } }
    if (best) this.fetchTile(best).catch(() => { this.pause = performance.now() + 4000; }); // offline for a moment: try again shortly
  }
  private pause = 0;

  /** Ground colour from the aerial photo: 32 m everywhere at first, 8 m where tiles have arrived. */
  private spreadColour(b: Pack<Base>): void {
    const [rows, cols] = b.shapes.r;
    const R = Math.ceil((b.meta.rows - 1) / 4) + 1, C = Math.ceil((b.meta.cols - 1) / 4) + 1;
    const up = (s: ArrayLike<number>) => {
      const o = new Uint8Array(R * C);
      for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) {
        const v = Math.min(rows - 1.001, j / 4), u = Math.min(cols - 1.001, i / 4), k = Math.floor(v) * cols + Math.floor(u), p = u % 1, q = v % 1;
        o[j * C + i] = (s[k] * (1 - p) + s[k + 1] * p) * (1 - q) + (s[k + cols] * (1 - p) + s[k + cols + 1] * p) * q;
      }
      return o;
    };
    const a = b.arrays;
    this.colour = { cols: C, rows: R, r: up(a.r), g: up(a.g), b: up(a.b), w: up(a.w) };
  }

  private addColour(t: Tile, p: Pack): void {
    const n = this.terrain.meta.tile / this.terrain.meta.step / 4;
    const [rows, cols] = p.shapes.r;
    for (const k of ["r", "g", "b", "w"] as const) for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) this.colour[k][(t.j * n + j) * this.colour.cols + t.i * n + i] = p.arrays[k][j * cols + i];
  }

  /** The photo was taken in early spring; it is greened up for summer. */
  private ground(season: Season): Terrain["tint"] {
    const { cols, rows, r: cr, g: cg, b: cb, w } = this.colour;
    const { x0, z0, step } = this.terrain.meta;
    const lin = Float32Array.from({ length: 65 }, (_, i) => Math.pow((i * 4) / 255, 2.2) * 0.5);
    const green = season === "summer" ? 0.8 : season === "autumn" ? 0.55 : 0.34;
    const s = [0, 0, 0, 0];
    return (x, z, out) => {
      const u = clamp((x - x0) / step / 4, 0, cols - 1.01), v = clamp((z - z0) / step / 4, 0, rows - 1.01);
      const i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j, k = j * cols + i;
      s[0] = s[1] = s[2] = s[3] = 0;
      for (const [o, f] of [[k, (1 - p) * (1 - q)], [k + 1, p * (1 - q)], [k + cols, (1 - p) * q], [k + cols + 1, p * q]]) { s[0] += lin[Math.min(64, cr[o])] * f; s[1] += lin[Math.min(64, cg[o])] * f; s[2] += lin[Math.min(64, cb[o])] * f; s[3] += (w[o] / 7) * f; }
      const [r, g, b, wood] = s;
      if (!this.gettysburg) {
        out[0] = r; out[1] = g; out[2] = b;
        out[3] = wood > 0.7 ? Mat.Leaves : wood > 0.35 || r > g * 1.12 ? Mat.Gravel : Mat.Grass;
        if (season === "winter" && wood < 0.35 && g > r * 0.9) { out[0] *= 0.92; out[1] *= 0.88; out[2] *= 0.9; }
        return;
      }
      if (wood > 0.5) { out[0] = 0.15 + r * 0.25; out[1] = 0.112 + g * 0.25; out[2] = 0.072 + b * 0.2; out[3] = Mat.Leaves; return; }
      const m = 0.4 + ((r + g + b) / 3 / 0.15) * 0.6;
      out[0] = r + (0.125 * m - r) * green;
      out[1] = g + (0.175 * m - g) * green;
      out[2] = b + (0.055 * m - b) * green;
      out[3] = Mat.Grass;
    };
  }

  /** The top of what stands at a point, and whether a building hides it from someone at `ax`, `az`. */
  mark(x: number, z: number, ax: number, az: number): { y: number; foot: number; clear: boolean } {
    const goal = this.buildings.over(x, z), ground = this.heightAt(x, z, 1e6), d = Math.hypot(ax - x, az - z);
    let clear = true; for (let t = 3; t < d - 4 && clear; t += 2.5) { const o = this.buildings.over(ax + ((x - ax) * t) / d, az + ((z - az) * t) / d); if (o === goal && o) break; if (o) clear = false; }
    return { y: goal ? goal.part.r : ground + 5, foot: ground, clear };
  }
  /** The grass at a point: mown around the town, longer on the battlefield. */
  lawn(x: number, z: number): Lawn | null {
    if (this.under(x, z) !== "grass" || this.buildings.over(x, z)) return null;
    const t = this.terrain, y = t.heightAt(x, z); if (this.solids.heightAt(x, z, y + 1) > y + 0.05) return null;
    const c = [0, 0, 0, 0]; t.tint(x, z, c); if (c[3] !== Mat.Grass) return null;
    return { y, dx: (t.heightAt(x + 0.4, z) - y) / 0.4, dz: (t.heightAt(x, z + 0.4) - y) / 0.4, r: c[0], g: c[1], b: c[2], tall: Math.hypot(x, z) < 520 ? 0.12 : 0.26 + 0.06 * (Math.sin(x * 0.11 + z * 0.05) + Math.sin(z * 0.13 - x * 0.04)) };
  }
  /** What a foot or a wheel meets at a point. */
  under(x: number, z: number): "stone" | "asphalt" | "grass" { return Number.isNaN(this.streets.heightAt(x, z, 1e6)) ? "grass" : this.streets.heightAt(x, z, 1e6) > this.terrain.heightAt(x, z) + 0.11 ? "stone" : "asphalt"; }

  heightAt(x: number, z: number, from: number): number {
    const s = this.streets.heightAt(x, z, from), y = Number.isNaN(s) ? this.terrain.heightAt(x, z) : s;
    const f = this.solids.heightAt(x, z, from);
    return f > y ? f : y;
  }

  resolve(p: { x: number; z: number }, radius: number, y: number): void {
    this.buildings.resolve(p, radius);
    this.solids.resolve(p, radius, y);
    this.trees.resolve(p, radius);
    for (const q of this.props?.posts ?? this.furniture?.posts ?? []) {
      const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz), need = radius + q.r;
      if (d < need && d > 1e-4) { p.x = q.x + (dx / d) * need; p.z = q.z + (dz / d) * need; }
    }
    this.buildings.resolve(p, radius);
    const m = this.terrain.meta;
    p.x = clamp(p.x, m.x0 + 20, m.x0 + (this.terrain.cols - 1) * m.step - 30);
    p.z = clamp(p.z, m.z0 + 20, m.z0 + (this.terrain.rows - 1) * m.step - 60);
  }

  setDate(date: Date): void {
    const s = seasonAt(date);
    if (s === this.season) return;
    this.season = s;
    const [lat, lon] = this.latLon(0, 0);
    this.trees.setSeason(s, this.renderer, !this.gettysburg && mildWinter(lat, lon));
    this.terrain.setTint(this.ground(s));
    this.shade = new FarShade(this.terrain, this.buildings, this.trees.list, s === "winter" ? 0.45 : 0.85);
  }

  /** Builds everything around a point before the player sees it. */
  settle(x: number, z: number): void {
    this.here = { x, z };
    this.terrain.update(x, z, 1e9);
    this.buildings.update(x, z, 1e9);
    this.monuments?.update(x, z, this.has, true);
    this.fences.update(x, z, 1e9);
    if (this.gettysburg) this.markers.update(x, z, 1e9);
    this.streets.update(x, z);
    this.trees.update(x, z, true);
    this.shade?.update(x, z, this.dir);
  }

  update(x: number, z: number): void {
    this.here = { x, z };
    if (this.terrain.update(x, z, 1)) this.buildings.update(x, z, 1);
    this.stream(x, z);
    this.streets.update(x, z);
    this.monuments?.update(x, z, this.has);
    this.fences.update(x, z);
    if (this.gettysburg) this.markers.update(x, z);
    this.trees.update(x, z);
    this.shade?.update(x, z, this.dir);
  }

  setSky(_s: SkyState, a: Atmosphere, dir: THREE.Vector3): void {
    this.dir.copy(dir);
    this.props?.setNight(a.night);
    this.furniture?.setNight(a.night);
    this.shade?.update(this.here.x, this.here.z, dir);
  }
}
