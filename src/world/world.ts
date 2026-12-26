import * as THREE from "three";
import type { Atmosphere } from "../render/sky";
import type { SkyState } from "../render/sun";
import type { Ground } from "../player/walker";
import type { Place } from "../ui/menu";
import { loadPack } from "./pack";
import { Terrain } from "./terrain";
import { Streets } from "./ground";

export const PLACES: Place[] = [
  { id: "square", name: "Lincoln Square", note: "The centre of town", x: 14, z: 24, heading: 330, pitch: 3 },
];

export class World implements Ground {
  terrain!: Terrain;
  streets!: Streets;
  constructor(private scene: THREE.Scene, private phone: boolean) {}

  async load(base: string, progress: (f: number) => void): Promise<void> {
    const [t, g] = await Promise.all([loadPack(`${base}data/terrain.bin`), loadPack(`${base}data/ground.bin`)]);
    this.terrain = new Terrain(t as never);
    this.streets = new Streets(g as never);
    this.terrain.build({ cover: this.streets.cover });
    this.scene.add(this.terrain.group, this.streets.group);
    progress(1);
  }
  heightAt(x: number, z: number, from: number): number {
    const s = this.streets.heightAt(x, z, from);
    return Number.isNaN(s) ? this.terrain.heightAt(x, z) : s;
  }
  resolve(_p: { x: number; z: number }, _r: number, _y: number): void {}
  settle(x: number, z: number): void { this.terrain.update(x, z, 1e9); }
  update(x: number, z: number, _t: number, _c: THREE.Camera): void { this.terrain.update(x, z, 2); }
  setSky(_s: SkyState, _a: Atmosphere, _d: THREE.Vector3): void {}
}
