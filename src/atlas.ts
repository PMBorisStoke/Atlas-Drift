import type * as THREE from "three";
import type { Ground } from "./player/walker";
import { LiveWorld } from "./live/world";
import { World } from "./world/world";
import { ORIGIN, toLocal } from "./geo";

/** Gettysburg stays the baked survey world; anywhere else in the US streams 512 m tiles. */
export class Atlas implements Ground {
  readonly gettysburg: World;
  readonly live: LiveWorld;
  mode: "gettysburg" | "live" = "gettysburg";
  zone = "America/New_York";

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.gettysburg = new World(scene, renderer);
    this.live = new LiveWorld(scene, renderer);
  }

  get tilesReady(): number { return this.mode === "live" ? this.live.tilesReady : 1; }
  get buildingsShown(): number { return this.mode === "live" ? this.live.buildingsShown : 1; }
  get signs(): number { return this.mode === "live" ? this.live.signs : 0; }
  get survey(): string { return this.mode === "live" ? this.live.survey : "Gettysburg survey lidar"; }
  measure(x: number, z: number): Promise<void> { return this.mode === "live" ? this.live.measure(x, z) : Promise.resolve(); }
  standNear(lat: number, lon: number): { x: number; z: number; heading: number } | null {
    return this.mode === "live" ? this.live.standNear(lat, lon) : null;
  }

  latLon(x: number, z: number): [number, number] {
    return this.mode === "live" ? this.live.latLon(x, z) : this.gettysburg.latLon(x, z);
  }

  heightAt(x: number, z: number, from: number): number {
    return this.mode === "live" ? this.live.heightAt(x, z, from) : this.gettysburg.heightAt(x, z, from);
  }

  resolve(p: { x: number; z: number }, radius: number, y: number): void {
    if (this.mode === "live") this.live.resolve(p, radius, y);
    else this.gettysburg.resolve(p, radius, y);
  }

  async ready(x: number, z: number): Promise<void> {
    if (this.mode === "live") await this.live.ready(x, z);
    else await this.gettysburg.ready(x, z);
  }

  settle(x: number, z: number): void {
    if (this.mode === "live") this.live.settle(x, z);
    else this.gettysburg.settle(x, z);
  }

  update(x: number, z: number): void {
    if (this.mode === "live") this.live.update(x, z);
    else this.gettysburg.update(x, z);
  }

  setDate(date: Date): void {
    this.gettysburg.setDate(date);
    this.live.setDate(date);
  }

  setSky(s: Parameters<World["setSky"]>[0], a: Parameters<World["setSky"]>[1], dir: THREE.Vector3): void {
    this.gettysburg.setSky(s, a, dir);
  }

  inGettysburg(lat: number, lon: number): boolean {
    const p = toLocal(lat, lon);
    return Math.abs(p.x) < 2600 && p.z > -2500 && p.z < 5400 && Math.hypot(lat - ORIGIN.lat, lon - ORIGIN.lon) < 0.08;
  }

  async goGettysburg(x: number, z: number): Promise<void> {
    this.mode = "gettysburg";
    this.zone = "America/New_York";
    this.live.visible = false;
    this.gettysburg.setVisible(true);
    await this.gettysburg.ready(x, z);
  }

  async goLive(lat: number, lon: number): Promise<{ x: number; z: number; heading: number }> {
    if (this.inGettysburg(lat, lon)) {
      const p = toLocal(lat, lon);
      await this.goGettysburg(p.x, p.z);
      return { x: p.x, z: p.z, heading: 0 };
    }
    this.mode = "live";
    this.gettysburg.setVisible(false);
    const at = await this.live.jump(lat, lon);
    this.zone = this.live.zone;
    return at;
  }
}
