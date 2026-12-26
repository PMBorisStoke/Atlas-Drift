import * as THREE from "three";
import { clamp, damp } from "../geo";
import { STEP } from "../world/solids";

export interface Ground {
  /** Height of the surface under a point; `from` is the walker's current height so bridges and steps resolve. */
  heightAt(x: number, z: number, from: number): number;
  /** Pushes a circle out of walls. */
  resolve(p: { x: number; z: number }, radius: number, y: number): void;
}

export const EYE = 1.68;
const WALK = 2.6;
const RUN = 6.8;
const RADIUS = 0.32;

export class Walker {
  x = 0;
  y = 0;
  z = 0;
  /** Compass heading in radians: 0 north, π/2 east. */
  heading = 0;
  pitch = 0;
  speed = 0;
  travelled = 0;
  private vx = 0;
  private vz = 0;
  private bob = 0;
  private yaw = 0;
  private tilt = 0;

  constructor(private world: Ground) {}

  place(x: number, z: number, headingDeg: number, pitchDeg = 0): void {
    const p = { x, z };
    this.world.resolve(p, RADIUS, this.world.heightAt(x, z, 1e6));
    this.x = p.x;
    this.z = p.z;
    this.heading = (headingDeg * Math.PI) / 180;
    this.pitch = (pitchDeg * Math.PI) / 180;
    this.vx = this.vz = this.speed = this.yaw = this.tilt = 0;
    this.y = this.world.heightAt(p.x, p.z, 1e6);
  }

  step(input: { x: number; y: number; run: boolean; yaw: number; pitch: number }, dt: number): void {
    // Look input is spread over a few frames, which hides uneven touch events.
    this.yaw += input.yaw;
    this.tilt += input.pitch;
    const take = 1 - Math.exp(-32 * dt);
    this.heading += this.yaw * take;
    this.pitch = clamp(this.pitch + this.tilt * take, -1.35, 1.35);
    this.yaw *= 1 - take;
    this.tilt *= 1 - take;

    const m = Math.hypot(input.x, input.y);
    const k = m > 1 ? 1 / m : 1;
    const top = input.run ? RUN : WALK;
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    const wx = (s * input.y + c * input.x) * k * top;
    const wz = (-c * input.y + s * input.x) * k * top;
    const rate = m > 0.02 ? 9 : 13;
    this.vx = damp(this.vx, wx, rate, dt);
    this.vz = damp(this.vz, wz, rate, dt);

    const dist = Math.hypot(this.vx, this.vz) * dt;
    const n = Math.max(1, Math.ceil(dist / (RADIUS * 0.6)));
    const from = { x: this.x, z: this.z };
    for (let i = 0; i < n; i++) {
      const p = { x: this.x + (this.vx * dt) / n, z: this.z + (this.vz * dt) / n };
      this.world.resolve(p, RADIUS, this.y);
      const h = this.world.heightAt(p.x, p.z, this.y + STEP);
      if (h - this.y > STEP) break; // too tall to step up
      this.x = p.x;
      this.z = p.z;
      this.y = h > this.y ? damp(this.y, h, 16, dt / n) : damp(this.y, h, 12, dt / n);
      if (h - this.y > 0.35) this.y = h - 0.35;
    }
    const moved = Math.hypot(this.x - from.x, this.z - from.z);
    this.speed = damp(this.speed, moved / Math.max(dt, 1e-4), 10, dt);
    this.travelled += moved;
    this.bob = damp(this.bob, Math.min(1, this.speed / WALK), 8, dt);
  }

  apply(camera: THREE.PerspectiveCamera): void {
    const phase = this.travelled * 4.2;
    const up = Math.sin(phase * 2) * 0.016 * this.bob;
    const side = Math.sin(phase) * 0.011 * this.bob;
    const c = Math.cos(this.heading);
    const s = Math.sin(this.heading);
    camera.position.set(this.x + c * side, this.y + EYE + up, this.z + s * side);
    camera.rotation.set(this.pitch, -this.heading, 0, "YXZ");
  }
}
