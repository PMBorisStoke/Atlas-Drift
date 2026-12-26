import * as THREE from "three";
import { clamp } from "../geo";
import type { Atmosphere } from "../render/sky";
import type { SkyState } from "../render/sun";
import { shared } from "../render/materials";
import { Mat } from "../render/mesh";
import type { Ground } from "../player/walker";
import type { Place } from "../ui/menu";
import { Buildings, type Part } from "./buildings";
import { Streets } from "./ground";
import { bakeLamps, FarShade } from "./light";
import { loadPack, type Pack } from "./pack";
import { Fences, type FenceLine } from "./fences";
import { Monuments } from "./monuments";
import { Props, type SquareData } from "./props";
import { Rocks } from "./rocks";
import { Solids } from "./solids";
import { Terrain } from "./terrain";
import { seasonAt, Trees, type Season, type Tree } from "./trees";

export const PLACES: Place[] = [
  { id: "square", name: "Lincoln Square", note: "The center of town", x: -18.5, z: 29, heading: 36, pitch: 4 },
  { id: "penn", name: "Pennsylvania State Memorial", note: "The largest monument on the field", x: -391, z: 2587, heading: 86, pitch: 13 },
  { id: "cemetery", name: "Soldiers' National Monument", note: "The cemetery Lincoln dedicated", x: -29.5, z: 1220.5, heading: 125, pitch: 11 },
  { id: "lrt", name: "Little Round Top", note: "The view over the battlefield", x: -473.2, z: 4266.4, heading: 304, pitch: 3 },
];

interface Base { x0: number; z0: number; step: number; scale: number; cols: number; rows: number; tile: number; square: SquareData & { trees: [number, number, number, number, string][] } }
interface Tile { x: number; z: number; i: number; j: number; state: "none" | "loading" | "ready"; wait?: Promise<void> }

/** How far away detail is fetched, in metres from the walker to the tile's edge. */
const REACH = matchMedia("(pointer: coarse)").matches ? 650 : 1100;
const NEEDED = 130;

export class World implements Ground {
  terrain!: Terrain;
  streets = new Streets();
  buildings = new Buildings();
  trees!: Trees;
  props!: Props;
  private solids = new Solids();
  private rocks = new Rocks(this.solids);
  private fences = new Fences(this.solids, (x, z) => this.terrain.heightAt(x, z));
  private monuments = new Monuments(this.solids, (x, z) => this.heightAt(x, z, 1e6));
  private shade: FarShade | null = null;
  private tiles: Tile[] = [];
  private colour!: { cols: number; rows: number; r: Uint8Array; g: Uint8Array; b: Uint8Array; w: Uint8Array };
  private season: Season | null = null;
  private dir = new THREE.Vector3(0, 1, 0);
  private here = { x: 0, z: 0 };
  private data = "";

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer) {}

  /** Fetches the coarse world and everything around the starting point. */
  async load(base: string, x: number, z: number, progress: (f: number) => void): Promise<void> {
    this.data = `${base}data/`;
    let done = 0;
    const count = <T,>(p: Promise<T>, share: number) => p.then((v) => { progress((done += share)); return v; });
    const [b, t] = await Promise.all([count(loadPack<Base>(`${this.data}base.bin`), 0.3), count(loadPack(`${this.data}trees.bin`), 0.2)]);
    const m = b.meta;
    this.terrain = new Terrain(b);
    this.spreadColour(b);
    for (let j = 0; j * m.tile < (m.rows - 1) * m.step; j++)
      for (let i = 0; i * m.tile < (m.cols - 1) * m.step; i++) this.tiles.push({ i, j, x: m.x0 + (i + 0.5) * m.tile, z: m.z0 + (j + 0.5) * m.tile, state: "none" });
    await this.ready(x, z);
    progress(0.9);
    const v = t.arrays.v, n = v.length / 6;
    const trees: Tree[] = Array.from({ length: n }, (_, i) => ({ x: v[i] / 5, z: v[n + i] / 5, y: v[2 * n + i] / 10 - 0.08, h: v[3 * n + i] / 5, r: v[4 * n + i] / 10, ever: v[5 * n + i] === 1 }));
    const sq = m.square;
    const inTown = this.tiles.filter((q) => Math.abs(q.x) < 600 && Math.abs(q.z) < 600);
    for (const [tx, tz, h, r, kind] of sq.trees) trees.push({ x: tx, z: tz, y: this.terrain.heightAt(tx, tz) + 0.08, h, r, ever: kind === "ever" });
    this.trees = new Trees(trees);
    bakeLamps(sq.lamps.map(([lx, lz]) => ({ x: lx, z: lz, power: 1 })));
    this.scene.add(this.terrain.group, this.streets.group, this.buildings.group, this.trees.group, this.rocks.group, this.fences.group, this.monuments.group);
    // Street furniture stands on the finished pavement, so it waits for the town tiles.
    void Promise.all(inTown.map((q) => q.wait ?? new Promise<void>((ok) => this.later.push({ q, ok })))).then(() => {
      this.props = new Props(sq, (px, pz) => this.heightAt(px, pz, 1e6));
      this.props.setNight(shared.uNight.value);
      this.scene.add(this.props.group);
    });
    progress(1);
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
    t.wait = loadPack<{ ground: never[]; buildings: Part[]; fences?: FenceLine[] }>(`${this.data}t/${t.i}_${t.j}.bin`).then((p) => {
      this.terrain.addTile(t.i, t.j, p as unknown as Pack);
      this.addColour(t, p as unknown as Pack);
      this.streets.addTile(p);
      this.fences.addTile(p.meta.fences);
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

  /** Ground colour from the aerial photo: 16 m everywhere at first, 8 m where tiles have arrived. */
  private spreadColour(b: Pack<Base>): void {
    const [rows, cols] = b.shapes.r;
    const R = rows * 2, C = cols * 2;
    const up = (s: ArrayLike<number>) => { const o = new Uint8Array(R * C); for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) o[j * C + i] = s[(j >> 1) * cols + (i >> 1)]; return o; };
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
      for (const [o, f] of [[k, (1 - p) * (1 - q)], [k + 1, p * (1 - q)], [k + cols, (1 - p) * q], [k + cols + 1, p * q]]) { s[0] += lin[cr[o]] * f; s[1] += lin[cg[o]] * f; s[2] += lin[cb[o]] * f; s[3] += (w[o] / 7) * f; }
      const [r, g, b, wood] = s;
      if (wood > 0.5) { out[0] = 0.15 + r * 0.25; out[1] = 0.112 + g * 0.25; out[2] = 0.072 + b * 0.2; out[3] = Mat.Leaves; return; }
      const m = 0.4 + ((r + g + b) / 3 / 0.15) * 0.6;
      out[0] = r + (0.125 * m - r) * green;
      out[1] = g + (0.175 * m - g) * green;
      out[2] = b + (0.055 * m - b) * green;
      out[3] = Mat.Grass;
    };
  }

  heightAt(x: number, z: number, from: number): number {
    const s = this.streets.heightAt(x, z, from), y = Number.isNaN(s) ? this.terrain.heightAt(x, z) : s;
    const f = this.solids.heightAt(x, z, from);
    return f > y ? f : y;
  }

  resolve(p: { x: number; z: number }, radius: number, y: number): void {
    this.buildings.resolve(p, radius);
    this.solids.resolve(p, radius, y);
    this.trees.resolve(p, radius);
    for (const q of this.props?.posts ?? []) {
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
    this.trees.setSeason(s, this.renderer);
    this.terrain.setTint(this.ground(s));
    this.shade = new FarShade(this.terrain, this.buildings, this.trees.list, s === "winter" ? 0.45 : 0.85);
  }

  /** Builds everything around a point before the player sees it. */
  settle(x: number, z: number): void {
    this.here = { x, z };
    this.terrain.update(x, z, 1e9);
    this.buildings.update(x, z, 1e9);
    this.monuments.update(x, z, this.has, true);
    this.fences.update(x, z, 1e9);
    this.streets.update(x, z);
    this.trees.update(x, z, true);
    this.shade?.update(x, z, this.dir);
  }

  update(x: number, z: number): void {
    this.here = { x, z };
    if (this.terrain.update(x, z, 1)) this.buildings.update(x, z, 1);
    this.stream(x, z);
    this.streets.update(x, z);
    this.monuments.update(x, z, this.has);
    this.fences.update(x, z);
    this.trees.update(x, z);
    this.shade?.update(x, z, this.dir);
  }

  setSky(_s: SkyState, a: Atmosphere, dir: THREE.Vector3): void {
    this.dir.copy(dir);
    this.props?.setNight(a.night);
    this.shade?.update(this.here.x, this.here.z, dir);
  }
}
