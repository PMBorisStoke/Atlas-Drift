import * as THREE from "three";
import { clamp, damp } from "../geo";
import { STEP } from "../world/solids";

export interface Ground {
  /** Height of the surface under a point; `from` is the walker's current height so bridges and steps resolve. */
  heightAt(x: number, z: number, from: number): number;
  /** Pushes a circle out of walls. */
  resolve(p: { x: number; z: number }, radius: number, y: number): void;
  /** How the ground walks: a made way, open sand, or anything else. */
  going?(x: number, z: number, y: number): "way" | "sand" | "open";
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
  /** whether the view sways with each step */ sway = true;
  /** called as each foot comes down: how hard, 0 to 1, and which foot */ onStep: (hard: number, side: number) => void = () => {};
  private phase = 0; private dip = 0; private sink = 0; private lean = 0; private feet = 0;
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
    this.vx = this.vz = this.speed = this.yaw = this.tilt = this.bob = this.dip = this.sink = this.lean = 0;
    this.rest = this.y = this.world.heightAt(p.x, p.z, 1e6);
  }
  /** The height one was set down at, until the first step: what loads later, such as a terrace, still lifts one onto it. */
  private rest: number | null = null;

  step(input: { x: number; y: number; run: boolean; yaw: number; pitch: number }, dt: number): void {
    if (!(dt > 0)) return;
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
    const idle = this.rest === this.y && m < 0.02;
    if (idle) { const p = { x: this.x, z: this.z }; this.world.resolve(p, RADIUS, this.y); this.x = p.x; this.z = p.z; this.y = this.world.heightAt(p.x, p.z, 1e6); }
    const top = input.run ? RUN : WALK;
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    let wx = (s * input.y + c * input.x) * k * top, wz = (-c * input.y + s * input.x) * k * top;
    // Steep open ground is a little slower, and so is sand. Paths, streets and stairs are walked at full speed.
    const want = Math.hypot(wx, wz);
    if (want > 0.1) { const ux = wx / want, uz = wz / want, rise = clamp((this.world.heightAt(this.x + ux * 0.9, this.z + uz * 0.9, this.y + STEP) - this.y) / 0.9, -1, 1), on = this.world.going?.(this.x, this.z, this.y) ?? "way", hold = on === "way" ? 1 : (on === "sand" ? 0.93 : 1) / (1 + (on === "sand" ? 0.35 : 0.8) * Math.max(0, (rise > 0 ? rise : -rise * 0.4) - 0.08)); wx *= hold; wz *= hold; }
    // A body takes a moment to get going, and a shorter one to stop.
    const rate = m > 0.02 ? 5.5 : 8;
    this.vx = damp(this.vx, wx, rate, dt);
    this.vz = damp(this.vz, wz, rate, dt);

    const dist = Math.hypot(this.vx, this.vz) * dt;
    const n = Math.max(1, Math.ceil(dist / (RADIUS * 0.6)));
    const from = { x: this.x, z: this.z }, was = this.y;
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
    this.rest = idle ? this.y : null;
    const moved = Math.hypot(this.x - from.x, this.z - from.z);
    this.speed = damp(this.speed, moved / Math.max(dt, 1e-4), 10, dt);
    this.travelled += moved;
    const pace = Math.min(1, this.speed / WALK), haste = clamp((this.speed - WALK) / (RUN - WALK), 0, 1);
    this.bob = damp(this.bob, pace, 8, dt);
    // Steps grow longer with speed: about 0.75 m at a walk, 1.4 m at a run.
    this.phase += (moved * Math.PI) / (0.75 + 0.65 * haste);
    const f = Math.floor(this.phase / Math.PI);
    if (f !== this.feet) { this.feet = f; if (pace > 0.12 && moved > 0) this.onStep(0.35 + 0.3 * pace + 0.35 * haste, f % 2 ? 1 : -1); }
    // The knees give a little on landing from a step down.
    const drop = Math.max(0, was - this.y) / Math.max(dt, 1e-3); this.sink += ((drop > 1.2 ? -Math.min(0.5, (drop - 1.2) * 0.12) : 0) - this.dip * 90 - this.sink * 14) * dt; this.dip = clamp(this.dip + this.sink * dt, -0.1, 0.05);
    this.lean = damp(this.lean, clamp((this.vx * c + this.vz * s) / RUN, -1, 1), 5, dt);
  }

  apply(camera: THREE.PerspectiveCamera): void {
    const haste = clamp((this.speed - WALK) / (RUN - WALK), 0, 1), k = this.sway ? this.bob : 0;
    const up = -(Math.abs(Math.cos(this.phase)) ** 1.4) * (0.032 + 0.03 * haste) * k + 0.016 * k + (this.sway ? this.dip : 0);
    const side = Math.sin(this.phase) * (0.016 + 0.01 * haste) * k;
    const c = Math.cos(this.heading);
    const s = Math.sin(this.heading);
    camera.position.set(this.x + c * side, this.y + EYE + up, this.z + s * side);
    camera.rotation.set(this.pitch, -this.heading, this.sway ? -Math.sin(this.phase) * 0.0022 * k - this.lean * 0.012 : 0, "YXZ");
  }
}
