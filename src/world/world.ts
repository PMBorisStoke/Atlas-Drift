import * as THREE from "three";
import { clamp } from "../geo";
import type { Atmosphere } from "../render/sky";
import type { SkyState } from "../render/sun";
import { Mat } from "../render/mesh";
import type { Ground } from "../player/walker";
import type { Place } from "../ui/menu";
import { Buildings, type Part } from "./buildings";
import { Streets } from "./ground";
import { bakeLamps, FarShade } from "./light";
import { loadPack, type Pack } from "./pack";
import { Props, type SquareData } from "./props";
import { Terrain } from "./terrain";
import { seasonAt, Trees, type Season, type Tree } from "./trees";

export const PLACES: Place[] = [
  { id: "square", name: "Lincoln Square", note: "The centre of town", x: 14.5, z: 29.6, heading: 325, pitch: 3 },
  { id: "penn", name: "Pennsylvania State Memorial", note: "The largest monument on the field", x: -330, z: 2590, heading: 300, pitch: 8 },
  { id: "cemetery", name: "Soldiers' National Monument", note: "The cemetery Lincoln dedicated", x: -14, z: 1262, heading: 330, pitch: 8 },
  { id: "lrt", name: "Little Round Top", note: "The view over the battlefield", x: -447, z: 4290, heading: 285, pitch: -2 },
];

export class World implements Ground {
  terrain!: Terrain;
  streets!: Streets;
  buildings!: Buildings;
  trees!: Trees;
  props!: Props;
  private shade!: FarShade;
  private nature!: Pack;
  private season: Season | null = null;
  private dir = new THREE.Vector3(0, 1, 0);
  private here = { x: 0, z: 0 };

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer) {}

  async load(base: string, progress: (f: number) => void): Promise<void> {
    let done = 0;
    const step = <T,>(p: Promise<T>) => p.then((v) => { progress(++done / 6); return v; });
    const json = <T,>(f: string) => fetch(`${base}data/${f}`).then((r) => r.json() as Promise<T>);
    const [t, g, n, b, sq] = await Promise.all([
      step(loadPack(`${base}data/terrain.bin`)), step(loadPack(`${base}data/ground.bin`)), step(loadPack(`${base}data/nature.bin`)),
      step(json<Part[]>("buildings.json")), step(json<SquareData & { trees: [number, number, number, number, string][] }>("square.json")),
    ]);
    this.terrain = new Terrain(t as never);
    this.streets = new Streets(g as never);
    this.nature = n as Pack;
    this.buildings = new Buildings(b);
    const a = n.arrays;
    const trees: Tree[] = Array.from(a.x, (x, i) => ({ x: x / 10, z: a.z[i] / 5, y: 0, h: a.h[i] / 5, r: a.r[i] / 20, ever: a.k[i] === 1 }));
    for (const [x, z, h, r, kind] of sq.trees) trees.push({ x, z, y: 0, h, r, ever: kind === "ever" });
    for (const q of trees) q.y = this.heightAt(q.x, q.z, 1e6) - 0.05;
    this.trees = new Trees(trees);
    this.props = new Props(sq, (x, z) => this.heightAt(x, z, 1e6));
    bakeLamps(sq.lamps.map(([x, z]) => ({ x, z, power: 1 })));
    this.terrain.build({ cover: this.streets.cover, tint: this.ground("summer") });
    this.scene.add(this.terrain.group, this.streets.group, this.buildings.group, this.trees.group, this.props.group);
    progress(1);
  }

  /** Real ground colour from the aerial photo, taken in early spring, greened up for summer. */
  private ground(season: Season): Terrain["tint"] {
    const { cr, cg, cb, w } = this.nature.arrays;
    const [, cols] = this.nature.shapes.cr;
    const { x0, z0, step } = this.terrain.meta;
    const lin = Float32Array.from({ length: 65 }, (_, i) => Math.pow((i * 4) / 255, 2.2));
    const green = season === "summer" ? 0.8 : season === "autumn" ? 0.55 : 0.3;
    return (x, z, out) => {
      const k = clamp(Math.round((z - z0) / step / 2), 0, cr.length / cols - 1) * cols + clamp(Math.round((x - x0) / step / 2), 0, cols - 1);
      const wood = w[k] / 15;
      const r = lin[cr[k]] * 0.42, g = lin[cg[k]] * 0.42, b = lin[cb[k]] * 0.42;
      if (wood > 0.5) { out[0] = 0.11 + r * 0.25; out[1] = 0.082 + g * 0.25; out[2] = 0.05 + b * 0.2; out[3] = Mat.Leaves; return; }
      const l = (r + g + b) / 3;
      const m = 0.35 + (l / 0.13) * 0.65;
      out[0] = r + (0.085 * m - r) * green;
      out[1] = g + (0.135 * m - g) * green;
      out[2] = b + (0.034 * m - b) * green;
      out[3] = Mat.Grass;
    };
  }

  heightAt(x: number, z: number, from: number): number {
    const s = this.streets.heightAt(x, z, from);
    return Number.isNaN(s) ? this.terrain.heightAt(x, z) : s;
  }

  resolve(p: { x: number; z: number }, radius: number): void {
    this.buildings.resolve(p, radius);
    this.trees.resolve(p, radius);
    for (const q of this.props.posts) {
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
    this.trees.update(x, z, true);
    this.shade?.update(x, z, this.dir);
  }

  update(x: number, z: number): void {
    this.here = { x, z };
    if (this.terrain.update(x, z, 1)) this.buildings.update(x, z, 1);
    this.trees.update(x, z);
    this.shade?.update(x, z, this.dir);
  }

  setSky(_s: SkyState, a: Atmosphere, dir: THREE.Vector3): void {
    this.dir.copy(dir);
    this.props.setNight(a.night);
    this.shade?.update(this.here.x, this.here.z, dir);
  }
}
