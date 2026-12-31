import * as THREE from "three";
import { clamp, damp } from "../geo";
import { dressed, shared } from "../render/materials";
import type { Ground } from "./walker";

export interface Lane { /** direction of the street, in radians */ dir: number; /** metres to steer right to be in lane */ off: number; name: string; pace?: number }

const WHEEL = 0.36, BASE = 1.42, TRACK = 0.8;
const TOP = 31, FAST = 54; // metres a second: 70 and 120 miles an hour

/** A small stylised car with an easy grip, and a camera that follows behind it. */
export class Car {
  readonly group = new THREE.Group(); /** all but the wheels, on its springs */ private body = new THREE.Group();
  /** knocks for the ears: how hard, and what: a landing, a bump or a wall */ onKnock: (hard: number, what: "land" | "bump" | "wall") => void = () => {};
  /** how rough the ground is, 0 to 1 */ rough = 0; /** off the ground */ air = false; /** moving with the bumps */ sway = true;
  x = 0; y = 0; z = 0;
  heading = 0; speed = 0;
  private steer = 0;
  private up = new THREE.Vector3(0, 1, 0);
  private wheels: THREE.Object3D[] = [];
  private fronts: THREE.Object3D[] = [];
  private lights: THREE.Mesh;
  private tails: THREE.MeshBasicMaterial;
  /** camera: turn around the car, tilt, and the smoothed heading it follows */
  private orbit = 0; private tilt = 0; private idle = 9; private follow = 0; private dist = 6.4; private rise = 0;
  private roll = 0;
  /** springs: height, nose and side, with their speeds */ private sp = [0, 0, 0]; private sv = [0, 0, 0]; private vy = 0; private base = 0; private grade = 0; private flew = 0; private pitching = 0; private jolt = 0; private pivots: THREE.Group[] = []; private lastBump = 0;

  constructor(private world: () => Ground, private lane: (x: number, z: number, heading: number, keep?: string) => Lane | null) {
    const paint = dressed(new THREE.MeshLambertMaterial({ color: "#2f6f8f" }), "car"), dark = dressed(new THREE.MeshLambertMaterial({ color: "#14191b" }), "car"), pane = dressed(new THREE.MeshLambertMaterial({ color: "#1d2c33" }), "car"), metal = dressed(new THREE.MeshLambertMaterial({ color: "#c9ced0" }), "car");
    const add = (g: THREE.BufferGeometry, m: THREE.Material, y = 0) => { const o = new THREE.Mesh(g, m); o.position.y = y; o.castShadow = o.receiveShadow = true; this.body.add(o); return o; };
    // Side views, front to the left at -z, extruded across the width with rounded edges.
    const slab = (pts: [number, number][], half: number, soft: number) => {
      const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), g = new THREE.ExtrudeGeometry(s, { depth: (half - soft) * 2, bevelEnabled: true, bevelThickness: soft, bevelSize: soft * 0.55, bevelSegments: 3, curveSegments: 6 });
      g.translate(0, 0, -(half - soft)); g.rotateY(Math.PI / 2); g.scale(1, 1, -1);
      const i = g.index; if (i) for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, a); } else { const p = g.attributes.position, n = p.count; for (let k = 0; k < n; k += 3) for (const c of [0, 1, 2]) { const a = p.getComponent(k, c); p.setComponent(k, c, p.getComponent(k + 1, c)); p.setComponent(k + 1, c, a); } }
      g.computeVertexNormals();
      return g;
    };
    const arch = (z: number): [number, number][] => Array.from({ length: 7 }, (_, i) => { const a = Math.PI - (i / 6) * Math.PI; return [z + Math.cos(a) * 0.43, 0.34 + Math.sin(a) * 0.4]; });
    add(slab([[-2.1, 0.36], ...arch(-BASE).map(([z, y]): [number, number] => [z, y]), ...arch(BASE), [2.06, 0.38], [2.12, 0.74], [2.0, 0.98], [1.2, 1.02], [-0.72, 1.0], [-1.75, 0.86], [-2.12, 0.7]], 0.9, 0.12), paint);
    add(slab([[-0.86, 0.96], [1.72, 0.98], [1.36, 1.43], [0.1, 1.49], [-0.22, 1.42]], 0.76, 0.12), pane);
    add(slab([[-0.12, 1.42], [1.3, 1.42], [1.12, 1.52], [0.12, 1.53]], 0.7, 0.1), paint);
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => { const o = add(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
    box(1.72, 0.14, 0.1, 0, 0.44, -2.14, dark); box(1.72, 0.14, 0.1, 0, 0.46, 2.14, dark); box(0.9, 0.12, 0.04, 0, 0.68, -2.17, dark);
    box(0.5, 0.13, 0.02, 0, 0.72, 2.19, metal);
    for (const s of [-1, 1]) { box(0.16, 0.11, 0.2, s * 0.98, 1.02, -0.52, paint); box(0.012, 0.42, 0.06, s * 0.785, 1.2, 0.42, paint); }
    const lamp = new THREE.MeshBasicMaterial({ color: "#fff3d6" }); this.tails = new THREE.MeshBasicMaterial({ color: "#7a1512" });
    for (const s of [-1, 1]) { box(0.36, 0.13, 0.06, s * 0.66, 0.72, -2.15, lamp).castShadow = false; box(0.34, 0.13, 0.05, s * 0.68, 0.78, 2.17, this.tails).castShadow = false; }
    const tyre = new THREE.CylinderGeometry(WHEEL, WHEEL, 0.24, 20).rotateZ(Math.PI / 2), hub = new THREE.CylinderGeometry(0.22, 0.22, 0.25, 10).rotateZ(Math.PI / 2), spoke = new THREE.BoxGeometry(0.255, 0.4, 0.07);
    for (const z of [-BASE, BASE]) for (const s of [-1, 1]) {
      const pivot = new THREE.Group(), w = new THREE.Group();
      for (const [g, m] of [[tyre, dark], [hub, metal], [spoke, dark]] as const) { const o = new THREE.Mesh(g, m); o.castShadow = true; w.add(o); }
      pivot.position.set(s * TRACK, WHEEL, z); pivot.add(w); this.group.add(pivot); this.pivots.push(pivot); this.wheels.push(w);
      if (z < 0) this.fronts.push(pivot);
    }
    // Pools of light on the road ahead after dark.
    const g = new THREE.PlaneGeometry(9, 26).rotateX(-Math.PI / 2).translate(0, 0.07, -15.5);
    this.lights = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight: shared.uNight }, vertexShader: "varying vec2 q; void main(){ q=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "varying vec2 q; uniform float uNight; void main(){ float x=(q.x-.5)*2./(.28+.72*q.y); float a=exp(-x*x*2.4)*smoothstep(0.,.12,q.y)*pow(1.-q.y,1.4); gl_FragColor=vec4(vec3(1.,.9,.7)*a*.5*uNight,1.); }", polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
    this.group.add(this.lights, this.body);
    this.group.visible = false;
  }

  place(x: number, z: number, heading: number): void {
    this.x = x; this.z = z; this.heading = this.follow = heading; this.speed = this.steer = this.orbit = this.tilt = 0; this.path = []; this.since = 1; this.sp.fill(0); this.sv.fill(0); this.vy = this.grade = this.flew = this.pitching = 0; this.air = false;
    this.y = this.base = this.world().heightAt(x, z, 1e6);
    this.pose(1);
  }
  shift(dx: number, dz: number): void { for (const q of this.path) { q[0] += dx; q[1] += dz; } this.x += dx; this.z += dz; this.eye.x += dx; this.eye.z += dz; }

  /** usual speed of the street underneath */ private pace = TOP;
  /** the lane ahead, a point every four metres, and the speed its bends allow */ private path: [number, number][] = [];
  private since = 1;
  /** name of the street */ private on = "";
  private bend = 1e9;
  /** Follows the lane with the finger, as a driver's eye does. */
  private read(): void {
    const v = Math.abs(this.speed), path: [number, number][] = [], turn: number[] = []; let x = this.x, z = this.z, h = this.heading;
    for (let i = 0; i < Math.min(16, 5 + v * 0.6); i++) {
      const l = this.lane(x, z, h, this.on);
      if (!l || Math.cos(l.dir - h) < -0.4) break;
      // Ease over to the middle of the lane rather than jump to it.
      const o = clamp(l.off, -1.2 - i * 0.2, 1.2 + i * 0.2); h = l.dir;
      x += Math.sin(h) * 4 + Math.cos(h) * o; z += -Math.cos(h) * 4 + Math.sin(h) * o;
      path.push([x, z]); turn.push(h);
    }
    this.path = path; this.bend = path.length && path.length < Math.floor(Math.min(16, 5 + v * 0.6)) ? Math.sqrt(9 + 24 * path.length) : 1e9; // the street ends ahead
    for (let i = 0; i + 1 < turn.length; i++) { const j = Math.min(turn.length - 1, i + 4), d = Math.abs(Math.atan2(Math.sin(turn[j] - turn[i]), Math.cos(turn[j] - turn[i]))) / 16; if (d > 0.012) this.bend = Math.min(this.bend, Math.sqrt(3.4 / d + 5 * Math.max(0, i - 1) * 4)); }
  }
  step(input: { x: number; y: number; run: boolean; yaw: number; pitch: number }, dt: number, limit = 1e9): void {
    if (!(dt > 0)) return;
    const lane = Math.abs(this.speed) > 1 || !input.y ? this.lane(this.x, this.z, this.heading, this.on) : null;
    if (lane) this.on = lane.name;
    if (lane?.pace) this.pace = damp(this.pace, Math.min(TOP, lane.pace + 2), 1.2, dt);
    const free = Math.abs(input.x) < 0.12;
    if ((this.since += dt) > 0.09) { this.since = 0; if (free && this.speed > 1) this.read(); else { this.path = []; this.bend = 1e9; } }
    if (free) limit = Math.min(limit, this.bend);
    const top = Math.min(input.run ? Math.min(FAST, this.pace * 1.8 + 6) : this.pace, limit), gas = clamp(input.y, -1, 1), v = this.speed;
    // Up is go, down is brake and then reverse. Letting go rolls to a stop.
    let a = 0;
    if (gas > 0.05) a = v < 0 ? 12 : v < top * Math.max(gas, 0.15) ? (input.run ? 10 : 7.5) * (0.35 + 0.65 * gas) * (1 - (v / (top + 6)) ** 2) : -3;
    else if (gas < -0.05) a = v > 0.3 ? 13 * gas : v > -7 ? 5 * gas : 0;
    else a = -Math.sign(v) * Math.min(Math.abs(v) / dt, 2.2 + Math.abs(v) * 0.09);
    if (this.air) a = 0; // nothing to push against
    this.speed = v + a * dt;
    if (this.speed > limit && !this.air) this.speed = damp(this.speed, limit, 3, dt);
    // A light touch near the middle, more toward the edges, and less lock at speed.
    let want = Math.sign(input.x) * Math.abs(input.x) ** 1.5 * (0.6 / (1 + (v / 11) ** 2) + 0.018);
    if (Math.abs(input.x) < 0.12 && v > 3) {
      // With the wheel let go the car keeps to its lane.
      const l = lane, reach = 4.5 + v * 0.55; let to: [number, number] | null = null;
      for (const q of this.path) { const dx = q[0] - this.x, dz = q[1] - this.z; if (dx * Math.sin(this.heading) - dz * Math.cos(this.heading) > 0 && Math.hypot(dx, dz) >= reach) { to = q; break; } }
      if (to) { const dx = to[0] - this.x, dz = to[1] - this.z, a = Math.atan2(dx, -dz) - this.heading; want = clamp(Math.atan((4 * BASE * Math.sin(a)) / Math.hypot(dx, dz)), -0.6, 0.6); }
      else if (l) { const e = Math.atan2(Math.sin(l.dir - this.heading), Math.cos(l.dir - this.heading)), pull = clamp(l.off / (6 + v * 0.7), -0.2, 0.2); if (Math.abs(e) < 2) want = clamp((e + pull) * (2.6 / (2 + v * 0.42)), -0.55, 0.55); }
    }
    this.steer = damp(this.steer, want, 9, dt);
    if (!this.air) this.heading += ((this.speed * Math.tan(this.steer)) / (BASE * 2)) * dt;
    const g = this.world(), s = Math.sin(this.heading), c = Math.cos(this.heading), n = Math.max(1, Math.ceil((Math.abs(this.speed) * dt) / 0.4));
    let hit = 0;
    for (let i = 0; i < n; i++) {
      let x = this.x + (s * this.speed * dt) / n, z = this.z - (c * this.speed * dt) / n;
      for (const o of [1.25, -1.25]) { const p = { x: x + s * o, z: z - c * o }, q = { ...p }; g.resolve(q, 0.95, this.y); const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d > 1e-4) { x += dx; z += dz; hit = Math.max(hit, (Math.abs(dx * s - dz * c) / d)); const turn = (dx * c + dz * s) * (o > 0 ? 1 : -1); this.heading += clamp(turn * 0.12, -0.04, 0.04); } }
      this.x = x; this.z = z;
    }
    if (hit) { if (hit > 0.3 && Math.abs(this.speed) > 3 && this.jolt <= 0) { this.jolt = 0.5; this.onKnock(clamp(Math.abs(this.speed) * hit / 16, 0.15, 1), "wall"); this.sv[1] += Math.sign(this.speed) * Math.min(1.1, Math.abs(this.speed) * 0.1); } this.speed *= 1 - hit * Math.min(1, dt * 22); }
    this.jolt -= dt;
    this.ride(dt, a);
    this.pose(1 - Math.exp(-14 * dt), dt);
    this.wheels.forEach((w) => { w.rotation.x -= (this.speed * dt) / WHEEL; });
    this.fronts.forEach((w) => { w.rotation.y = -this.steer; });
    this.tails.color.set(gas < -0.05 && v > 0.5 ? "#ff3a2c" : shared.uNight.value > 0.3 ? "#c22a20" : "#7a1512");
    this.roll = damp(this.roll, this.air ? this.roll : 0, 6, dt);
    // Looking around: the camera drifts back behind the car a moment after the hand is lifted.
    if (input.yaw || input.pitch) this.idle = 0; else this.idle += dt;
    this.orbit += input.yaw; this.tilt = clamp(this.tilt + input.pitch, -0.9, 0.35);
    if (this.idle > 1.2 && Math.abs(this.speed) > 2) { this.orbit = damp(Math.atan2(Math.sin(this.orbit), Math.cos(this.orbit)), 0, 2.4, dt); this.tilt = damp(this.tilt, 0, 2.4, dt); }
    const d = Math.atan2(Math.sin(this.heading - this.follow), Math.cos(this.heading - this.follow));
    this.follow += d * (1 - Math.exp(-4.2 * dt));
    this.dist = damp(this.dist, 6 + Math.min(3.2, Math.abs(this.speed) * 0.075), 3, dt);
  }

  /** Four springs under a heavy body: it squats, dives, leans, shakes on rough ground, and leaves the ground where a road falls away faster than the car can. */
  private ride(dt: number, a: number): void {
    const g = this.world(), s = Math.sin(this.heading), c = Math.cos(this.heading), at = (f: number) => g.heightAt(this.x + s * f, this.z - c * f, this.y + 0.6), v = this.speed, G = 9.8, dir = Math.sign(v) || 1;
    const here = at(0);
    if (this.air) {
      this.vy -= G * dt; this.y += this.vy * dt; this.flew += dt; this.pitching = damp(this.pitching, Math.atan2(this.vy, Math.max(6, Math.abs(v))) * dir * 0.8, 1.6, dt);
      if (this.y <= here) { const hard = Math.max(0, this.grade * v - this.vy); this.y = this.base = here; this.air = false; this.vy = 0; this.sv[0] -= Math.min(2.6, hard * 0.42); this.sv[1] += clamp(hard * 0.09, 0, 0.5) * (this.pitching > 0 ? -1 : 1); if (this.flew > 0.09) this.onKnock(clamp(hard / 8, 0.15, 1), "land"); this.flew = 0; this.speed *= 1 - Math.min(0.12, hard * 0.012); }
    } else {
      // The slope just driven, over a length that evens out curbs and seams, tells how fast the car rises.
      const back = at(-3.6 * dir), grade = clamp((here - back) / 3.6, -0.6, 0.6), rising = grade * Math.abs(v); this.grade = grade * dir;
      const next = at(Math.max(2.2, Math.abs(v) * 0.16) * dir), ahead = Math.max(2.2, Math.abs(v) * 0.16) / Math.max(1, Math.abs(v)), free = here + rising * ahead - 0.5 * G * ahead * ahead, on = ahead * 2.2, later = here + rising * on - 0.5 * G * on * on - at(on * Math.abs(v) * dir);
      if (Math.abs(v) > 9 && free - next > 0.05 + 0.03 * this.rough && later > 0.16) { this.air = true; this.vy = rising; this.flew = 0; this.y = Math.max(this.y, here); this.pitching = Math.atan(grade) * dir; this.sv[0] += 0.5; }
      const d = here - this.base; this.base = here;
      const bump = clamp(d - grade * Math.abs(v) * dt, -0.2, 0.2); this.sv[0] -= bump * 5; this.sv[1] += bump * 1.2 * dir;
      if (Math.abs(bump) > 0.07 && (this.lastBump += dt) > 0.25) { this.lastBump = 0; this.onKnock(clamp(Math.abs(bump) * Math.abs(v) * 0.35, 0.08, 0.6), "bump"); } else this.lastBump += dt;
      const shake = this.rough * Math.min(1, Math.abs(v) / 7) * dt; for (const [i, q] of [[0, 9], [1, 2.6], [2, 3.4]]) this.sv[i] += (Math.random() - 0.5) * q * shake * 6;
    }
    const goal = [this.air ? 0.07 : 0, this.air ? 0 : clamp(a * 0.0052, -0.062, 0.045), this.air ? 0 : clamp(-this.steer * v * v * 0.0021, -0.085, 0.085)], stiff = [120, 70, 60], soft = [9, 8.5, 8];
    for (let i = 0; i < 3; i++) { this.sv[i] += ((goal[i] - this.sp[i]) * stiff[i] - this.sv[i] * soft[i]) * dt; this.sp[i] = clamp(this.sp[i] + this.sv[i] * dt, i ? -0.13 : -0.15, i ? 0.13 : 0.14); }
    this.body.position.y = this.sp[0]; this.body.rotation.set(this.sp[1], 0, this.sp[2]);
    for (const p of this.pivots) p.position.y = damp(p.position.y, WHEEL - (this.air ? 0.13 : 0), this.air ? 9 : 26, dt);
  }

  /** Sits on the ground at four corners. */
  private pose(k: number, dt = 0): void {
    if (this.air) {
      const s = Math.sin(this.heading), c = Math.cos(this.heading), t = this.pitching, z = new THREE.Vector3(-s * Math.cos(t), -Math.sin(t), c * Math.cos(t)), x = new THREE.Vector3(c, 0, s); this.up.lerp(new THREE.Vector3().crossVectors(z, x).normalize(), Math.min(1, dt * 10)).normalize();
      const Z = z.addScaledVector(this.up, -z.dot(this.up)).normalize(), X = new THREE.Vector3().crossVectors(this.up, Z); this.group.matrix.makeBasis(X, this.up, Z); this.group.quaternion.setFromRotationMatrix(this.group.matrix); this.group.position.set(this.x, this.y, this.z); return;
    }
    const g = this.world(), s = Math.sin(this.heading), c = Math.cos(this.heading), at = (f: number, r: number) => g.heightAt(this.x + s * f + c * r, this.z - c * f + s * r, this.y + 0.6);
    const fl = at(BASE, -TRACK), fr = at(BASE, TRACK), bl = at(-BASE, -TRACK), br = at(-BASE, TRACK), y = (fl + fr + bl + br) / 4;
    this.y += (y - this.y) * (Math.abs(y - this.y) > 3 ? 1 : k);
    const fwd = new THREE.Vector3(s * BASE * 2, (fl + fr - bl - br) / 2, -c * BASE * 2), right = new THREE.Vector3(c * TRACK * 2, (fr + br - fl - bl) / 2, s * TRACK * 2);
    this.up.lerp(right.cross(fwd).normalize(), k).normalize();
    const z = new THREE.Vector3(-s, 0, c).addScaledVector(this.up, s * this.up.x - c * this.up.z).normalize(), x = new THREE.Vector3().crossVectors(this.up, z);
    this.group.matrix.makeBasis(x, this.up, z); this.group.quaternion.setFromRotationMatrix(this.group.matrix);
    this.group.rotateZ(this.roll);
    this.group.position.set(this.x, this.y, this.z);
  }

  readonly eye = new THREE.Vector3();
  apply(camera: THREE.PerspectiveCamera, dt: number, now = false): void {
    const tall = camera.aspect < 1, a = this.follow + this.orbit, back = this.dist * (tall ? 1.25 : 1), pitch = 0.2 - this.tilt * 0.9, g = this.world();
    const cx = this.x - Math.sin(a) * back * Math.cos(pitch), cz = this.z + Math.cos(a) * back * Math.cos(pitch), cy = this.y + 1.35 + back * Math.sin(pitch);
    // Never under a hill, nor through a wall.
    const p = { x: cx, z: cz }; g.resolve(p, 0.35, this.y);
    const need = g.heightAt(p.x, p.z, cy + 1) + 0.7, y = Math.max(cy, need);
    this.rise = now ? y - this.y : damp(this.rise, y - this.y, 7, dt);
    this.eye.set(p.x, this.y + this.rise + (this.sway ? this.sp[0] * 0.35 : 0), p.z);
    camera.position.copy(this.eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(this.x + Math.sin(this.follow) * 1.4, this.y + (tall ? 1.7 : 1.45), this.z - Math.cos(this.follow) * 1.4);
  }
}
