import * as THREE from "three";
import type { Ground } from "../player/walker";

export interface Goal { lat: number; lon: number; name: string; note?: string }
type Frame = { local(lat: number, lon: number): { x: number; z: number }; latLon(x: number, z: number): [number, number] };

const miles = (m: number) => (m < 160 ? `${Math.max(10, Math.round((m * 3.281) / 10) * 10)} ft` : m < 16000 ? `${(m / 1609.34).toFixed(1)} mi` : `${Math.round(m / 1609.34).toLocaleString("en-US")} mi`);

/** A place to head for: a beam of light over it, arrows along the streets that lead there, and a small label. */
export class Nav {
  readonly group = new THREE.Group();
  goal: Goal | null = null;
  onArrive: (g: Goal) => void = () => {};
  private beam: THREE.Mesh;
  private trail: THREE.InstancedMesh;
  private label: HTMLElement;
  private arrow: HTMLElement;
  private text: HTMLElement;
  /** the way there as latitude and longitude, the metres still to go from each point, and how far along we are */
  private way: [number, number][] = [];
  private left: number[] = [];
  private i = 0;
  private asked = 0;
  private lost = 0;
  private drawn = { x: 1e9, z: 1e9, i: -1, n: 0 };
  private leg = false;
  /** where the streets come closest to the place */ private door: [number, number] | null = null;
  /** until when the way for walkers is not asked for, because the service did not answer */ private static lame = 0;

  constructor(hud: HTMLElement, private frame: () => Frame, private ground: () => Ground & { solid?(x: number, z: number): boolean }) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0);
    this.beam = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: "varying float h; varying vec3 n,v; void main(){ h=uv.y; n=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.); v=normalize(p.xyz); gl_Position=projectionMatrix*p; gl_Position.z=min(gl_Position.z,gl_Position.w*.9999); }", fragmentShader: "varying float h; varying vec3 n,v; void main(){ float e=abs(dot(n,v)); gl_FragColor=vec4(1.,.76,.32,pow(1.-h,1.6)*(.12+.5*e*e)); }" }));
    this.beam.frustumCulled = false; this.beam.visible = false; this.beam.renderOrder = 3;
    const s = new THREE.Shape([[-0.62, -0.55], [0, 0.35], [0.62, -0.55], [0.62, 0.0], [0, 0.9], [-0.62, 0.0]].map(([x, y]) => new THREE.Vector2(x, y)));
    this.trail = new THREE.InstancedMesh(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffc452", transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -12 }), 90);
    this.trail.frustumCulled = false; this.trail.count = 0; this.trail.renderOrder = 2;
    this.group.add(this.beam, this.trail);
    this.label = document.createElement("div");
    this.label.className = "goal"; this.label.hidden = true;
    this.label.innerHTML = `<i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 17-7-4-7 4z"/></svg></i><span></span><button type="button" aria-label="Stop guiding">×</button>`;
    this.arrow = this.label.querySelector("i")!; this.text = this.label.querySelector("span")!;
    this.label.querySelector("button")!.addEventListener("click", () => this.set(null));
    hud.append(this.label);
  }

  set(goal: Goal | null): void {
    this.goal = goal; this.known = false; this.door = null;
    this.way = []; this.left = []; this.i = 0; this.asked = 0; this.lost = 0; this.trail.count = 0; this.drawn.i = -1;
    this.label.hidden = this.beam.visible = !goal; this.beam.visible = !!goal;
  }

  /** Follows a way that is known already, such as a trail, to its end. */
  follow(goal: Goal, way: [number, number][]): void {
    this.set(goal);
    const left = new Array<number>(way.length); left[way.length - 1] = 0;
    for (let i = way.length - 2; i >= 0; i--) left[i] = left[i + 1] + this.gap(way[i], way[i + 1]);
    this.way = way; this.left = left; this.known = true; this.asked = performance.now();
  }
  private known = false;

  /** Asks an open routing service for the way; without an answer the arrow simply points straight there. */
  private async route(x: number, z: number, driving: boolean): Promise<void> {
    const g = this.goal!, [lat, lon] = this.frame().latLon(x, z), c = Math.cos((lat * Math.PI) / 180), far = Math.hypot((g.lat - lat) * 111320, (g.lon - lon) * 111320 * c);
    this.asked = performance.now();
    const ask = async (a: [number, number], b: [number, number], full: boolean) => {
      // On foot one may go against the traffic and through parks.
      const r = await fetch(`${driving || Nav.lame > performance.now() ? "https://router.project-osrm.org/route/v1/driving" : "https://routing.openstreetmap.de/routed-foot/route/v1/foot"}/${a[1].toFixed(5)},${a[0].toFixed(5)};${b[1].toFixed(5)},${b[0].toFixed(5)}?overview=${full ? "full" : "simplified"}&geometries=geojson`, { signal: AbortSignal.timeout(15000) });
      const j = await r.json() as { code: string; routes?: { distance: number; geometry: { coordinates: [number, number][] } }[] };
      if (j.code !== "Ok" || !j.routes?.[0]) throw new Error(j.code);
      return { pts: j.routes[0].geometry.coordinates.map(([o, a2]) => [a2, o] as [number, number]), len: j.routes[0].distance };
    };
    try {
      const near = far < 150000;
      if (far > 40000) driving = true;
      const all = await ask([lat, lon], [g.lat, g.lon], near).catch((e) => { if (driving) throw e; Nav.lame = performance.now() + 600000; return ask([lat, lon], [g.lat, g.lon], near); });
      let pts = all.pts, rest = 0;
      if (!near) {
        // Across the country: the next stretch in detail, the rest as a distance only.
        let k = 1, s = 0; while (k < pts.length - 1 && (s += this.gap(pts[k - 1], pts[k])) < 60000) k++;
        const first = await ask([lat, lon], pts[k], true);
        rest = Math.max(0, all.len - first.len); pts = first.pts;
      }
      if (this.goal !== g) return;
      // Many sights are marked in the middle of a building or a garden: the street in front of them will do.
      const end = pts[pts.length - 1]; this.door = near && this.gap(end, [g.lat, g.lon]) < 140 ? end : null;
      if (near) pts.push([g.lat, g.lon]);
      this.leg = !near;
      const left = new Array<number>(pts.length); left[pts.length - 1] = rest;
      for (let i = pts.length - 2; i >= 0; i--) left[i] = left[i + 1] + this.gap(pts[i], pts[i + 1]);
      this.way = pts; this.left = left; this.i = 0; this.lost = 0; this.drawn.i = -1;
    } catch { /* offline or no road leads there */ }
  }
  private gap(a: [number, number], b: [number, number]): number { return Math.hypot((a[0] - b[0]) * 111320, (a[1] - b[1]) * 111320 * Math.cos((a[0] * Math.PI) / 180)); }

  /** Which way the route leaves the next crossing, and how far off a real turn is, for a driver whose hands are off the wheel. */
  ahead(x: number, z: number, look: number): { dir: number; turn: number } | null {
    if (this.way.length < 2 || this.lost) return null;
    const f = this.frame(), p = this.way.slice(this.i, this.i + 60).map((q) => f.local(...q));
    if (p.length < 2) return null;
    // The stretch the point is on: it may lie some way ahead of the visitor.
    let at = 1, near = 1e9;
    for (let k = 1, far = 0; k < p.length && far < 140; k++) { const dx = p[k].x - p[k - 1].x, dz = p[k].z - p[k - 1].z, l = Math.hypot(dx, dz) || 1, t = Math.max(0, Math.min(1, ((x - p[k - 1].x) * dx + (z - p[k - 1].z) * dz) / (l * l))), d = Math.hypot(x - p[k - 1].x - dx * t, z - p[k - 1].z - dz * t); if (d < near - 0.5) { near = d; at = k; } far += l; }
    p.splice(0, at - 1);
    const dirAt = (s: number): number | null => { // direction of the way so many metres on
      let dx = p[1].x - p[0].x, dz = p[1].z - p[0].z, l = Math.hypot(dx, dz) || 1;
      s += Math.max(0, Math.min(l, ((x - p[0].x) * dx + (z - p[0].z) * dz) / l));
      for (let k = 1; k < p.length; k++) { dx = p[k].x - p[k - 1].x; dz = p[k].z - p[k - 1].z; l = Math.hypot(dx, dz); if (s <= l && l > 0.5) return Math.atan2(dx, -dz); s -= l; }
      return null;
    };
    const here = dirAt(0), dir = dirAt(look);
    if (here === null || dir === null) return null;
    let turn = 1e9;
    for (let s = 0; s < 110; s += 6) { const a = dirAt(s), b = dirAt(s + 14); if (a === null || b === null) break; if (Math.cos(b - a) < 0.75) { turn = s + 7; break; } }
    return { dir, turn };
  }

  update(x: number, z: number, y: number, heading: number, driving: boolean, camera: THREE.Camera): void {
    const g = this.goal;
    if (!g) return;
    const f = this.frame(), at = f.local(g.lat, g.lon), straight = Math.hypot(at.x - x, at.z - z), now = performance.now();
    const gate = this.door && f.local(...this.door);
    if (straight < (driving ? 28 : 16) || gate && Math.hypot(gate.x - x, gate.z - z) < (driving ? 20 : 11)) { this.set(null); this.onArrive(g); return; }
    if (!this.known && (!this.asked || (this.way.length && this.lost > 4000 && now - this.asked > 8000) || (!this.way.length && now - this.asked > 30000) || (this.leg && this.i > this.way.length * 0.7 && now - this.asked > 8000))) void this.route(x, z, driving);
    // How far along the way we are.
    let off = 1e9, along = straight;
    if (this.way.length > 1) {
      let best = this.i;
      for (let k = Math.max(0, this.i - 4); k < Math.min(this.way.length - 1, this.i + 40); k++) {
        const a = f.local(...this.way[k]), b = f.local(...this.way[k + 1]), dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
        if (d < off - 0.5) { off = d; best = k; along = this.left[k + 1] + Math.hypot(b.x - a.x - dx * t, b.z - a.z - dz * t); }
      }
      this.i = best;
      this.lost = off > 70 ? this.lost + 16 : 0;
    }
    const scale = Math.max(1.6, straight * 0.004), h = this.ground();
    this.beam.position.set(at.x, straight < 700 ? h.heightAt(at.x, at.z, 1e6) - 2 : y - 40, at.z);
    if (straight > 5200) { const k = 5200 / straight; this.beam.position.x = x + (at.x - x) * k; this.beam.position.z = z + (at.z - z) * k; }
    this.beam.scale.set(Math.min(scale, 21), Math.max(60, Math.min(straight, 5200) * 0.22), Math.min(scale, 21));
    this.draw(x, z, y, driving);
    // The arrow on the label points along the way, or straight at the place.
    let tx = at.x, tz = at.z;
    if (this.way.length > 1 && off < 70) { let s = 0, k = this.i; const need = driving ? 60 : 22; let p = f.local(...this.way[k]); while (k < this.way.length - 1 && s < need) { const q = f.local(...this.way[++k]); s = Math.hypot(q.x - x, q.z - z); p = q; } tx = p.x; tz = p.z; }
    const e = new THREE.Euler().setFromQuaternion(camera.quaternion, "YXZ"), turn = Math.atan2(tx - x, -(tz - z)) + e.y;
    void heading;
    this.arrow.style.transform = `rotate(${turn}rad)`;
    const t = `${g.name} · ${miles(along)}`;
    if (this.text.textContent !== t) this.text.textContent = t;
  }

  /** Chevrons on the road for the next few hundred metres. */
  private draw(x: number, z: number, y: number, driving: boolean): void {
    const gap = driving ? 9 : 5, moved = Math.hypot(this.drawn.x - x, this.drawn.z - z);
    if (this.way.length < 2) { this.trail.count = 0; return; }
    if (this.drawn.i === this.i && moved < 4 && performance.now() - this.drawn.n < 700) return;
    this.drawn = { x, z, i: this.i, n: performance.now() };
    const f = this.frame(), g = this.ground(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), size = driving ? 1.5 : 0.8;
    let n = 0, s = 0, last = y, skip = driving ? 7 : 2.5;
    for (let k = this.i; k < this.way.length - 1 && n < 90; k++) {
      const a = f.local(...this.way[k]), b = f.local(...this.way[k + 1]), l = Math.hypot(b.x - a.x, b.z - a.z);
      if (l < 0.01) continue;
      const dir = Math.atan2(b.x - a.x, -(b.z - a.z));
      if (k === this.i) { const t = Math.max(0, ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / l) + skip; s = t + (((l - t) + this.left[k + 1]) % gap); }
      for (; s < l && n < 90; s += gap) {
        const px = a.x + ((b.x - a.x) * s) / l + Math.cos(dir) * (driving ? 1.9 : 0), pz = a.z + ((b.z - a.z) * s) / l + Math.sin(dir) * (driving ? 1.9 : 0);
        if (g.solid && !g.solid(px, pz)) { n = Math.max(n, 0); k = this.way.length; break; }
        last = g.heightAt(px, pz, last + 1.5);
        m.compose(new THREE.Vector3(px, last + 0.06, pz), q.setFromAxisAngle(up, -dir), new THREE.Vector3(size, 1, size));
        this.trail.setMatrixAt(n++, m);
      }
      s -= l;
    }
    this.trail.count = n; this.trail.instanceMatrix.needsUpdate = true;
  }
}
