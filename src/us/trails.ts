import * as THREE from "three";
import { EARTH, ground } from "./data";
import type { Sight } from "./sights";
import type { Country } from "./country";
import { signed } from "./signlist";
import type { Hike } from "./outdoors";

type P = [number, number];

/** Wooden boards at the trailheads: the trail's name and how long it is. */
export class Boards {
  readonly group = new THREE.Group();
  private list: { h: Hike; mesh: THREE.Group; set: boolean }[] = [];
  constructor(hikes: Hike[]) {
    const wood = new THREE.MeshLambertMaterial({ color: "#5d4330" }), post = new THREE.CylinderGeometry(0.07, 0.08, 1.9, 6).translate(0, 0.75, 0), plank = new THREE.BoxGeometry(1.5, 0.62, 0.07);
    for (const h of hikes) {
      const c = document.createElement("canvas"); c.width = 384; c.height = 152;
      const g = c.getContext("2d")!; g.fillStyle = "#4d3626"; g.fillRect(0, 0, 384, 152); g.strokeStyle = "#ead9b0"; g.lineWidth = 3; g.strokeRect(9, 9, 366, 134); g.fillStyle = "#f3e6c4"; g.textAlign = "center";
      const words = h.name.split(" "), rows = [""]; g.font = "600 34px Figtree, sans-serif";
      for (const w of words) { const t = `${rows[rows.length - 1]} ${w}`.trim(); if (g.measureText(t).width > 344 && rows[rows.length - 1] && rows.length < 2) rows.push(w); else rows[rows.length - 1] = t; }
      rows.forEach((r, i) => g.fillText(r, 192, rows.length === 1 ? 70 : 52 + i * 38, 348)); g.font = "500 25px Figtree, sans-serif"; g.fillText(h.board, 192, 126);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const face = new THREE.MeshLambertMaterial({ map: t }), m = new THREE.Group(), b = new THREE.Mesh(plank, [wood, wood, wood, wood, face, face]); b.position.y = 1.42; m.add(b);
      for (const x of [-0.6, 0.6]) { const p = new THREE.Mesh(post, wood); p.position.x = x; p.position.z = -0.08; m.add(p); }
      m.traverse((o) => { o.castShadow = true; }); m.visible = false; this.group.add(m); this.list.push({ h, mesh: m, set: false });
    }
  }
  /** Stands each board beside the first steps of its trail once the ground there is drawn. */
  update(land: Country, x: number, z: number): void {
    const taken: { x: number; z: number }[] = [];
    for (const s of this.list) {
      const p = land.local(s.h.lat, s.h.lon), d = Math.hypot(p.x - x, p.z - z);
      s.mesh.visible = d < 500 && !signed(s.h.lat, s.h.lon, 60) && land.solid(p.x, p.z);
      if (!s.mesh.visible) continue;
      const w = s.h.way, q = land.local(...w[Math.min(w.length - 1, 2)]), l = Math.hypot(q.x - p.x, q.z - p.z) || 1, ux = (q.x - p.x) / l, uz = (q.z - p.z) / l;
      let k = 0; while (taken.some((t) => Math.hypot(t.x - (p.x + uz * (1.9 + k)), t.z - (p.z - ux * (1.9 + k))) < 1.7)) k += 1.8;
      const px = p.x + uz * (1.9 + k) + ux * 6, pz = p.z - ux * (1.9 + k) + uz * 6; taken.push({ x: px - ux * 6, z: pz - uz * 6 });
      s.mesh.position.set(px, land.heightAt(px, pz, 1e6), pz); s.mesh.rotation.y = Math.atan2(-ux, -uz);
    }
  }
  dispose(): void { this.group.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; for (const q of Array.isArray(m.material) ? m.material : [m.material]) { (q as THREE.MeshLambertMaterial).map?.dispose(); q.dispose(); } }); this.group.removeFromParent(); }
}
/** The trail underfoot, if any: its name. */
export function under(hikes: Hike[], lat: number, lon: number): Hike | null {
  let best: Hike | null = null, near = 9;
  const c = 111320 * Math.cos((lat * Math.PI) / 180);
  for (const h of hikes) for (let i = 1; i < h.way.length; i++) {
    const ax = (h.way[i - 1][1] - lon) * c, az = (h.way[i - 1][0] - lat) * 111320, bx = (h.way[i][1] - lon) * c - ax, bz = (h.way[i][0] - lat) * 111320 - az, t = Math.max(0, Math.min(1, -(ax * bx + az * bz) / (bx * bx + bz * bz || 1))), d = Math.hypot(ax + bx * t, az + bz * t);
    if (d < near) { near = d; best = h; }
  }
  return best;
}

/** Waterfalls beyond the streets and paths that are drawn in detail: white threads down the far cliffs. */
export class Falls {
  readonly mesh: THREE.Mesh;
  private at: { lat: number; lon: number }[]; private runs: [number, number, number][][] = []; private from = [1e9, 1e9]; private busy = false;
  constructor(views: Sight[]) {
    this.at = views.filter((v) => v.note === "Waterfall").slice(0, 14);
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ color: "#e9eef0", emissive: "#7d878c", side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  async update(land: Country, x: number, z: number): Promise<void> {
    if (!this.at.length || this.busy) return;
    const [lat, lon] = land.latLon(x, z), c = Math.cos((lat * Math.PI) / 180), n = 2 ** 13;
    if (Math.hypot(lat - this.from[0], (lon - this.from[1]) * c) * 111320 < 120) return;
    this.busy = true; this.from = [lat, lon];
    try {
      const tiles = new Map<string, Float32Array>(), load = async (a: number, b: number) => { const k = `${a}/${b}`; if (!tiles.has(k)) tiles.set(k, await ground(13, a, b)); };
      const uv = (la: number, lo: number): P => [((lo + 180) / 360) * n, ((1 - Math.asinh(Math.tan((la * Math.PI) / 180)) / Math.PI) / 2) * n], cell = (EARTH * c) / n / 256;
      const height = ([u, v]: P) => { const g = tiles.get(`${Math.floor(u)}/${Math.floor(v)}`); return g ? g[Math.min(255, Math.floor((v % 1) * 256)) * 256 + Math.min(255, Math.floor((u % 1) * 256))] : NaN; };
      const me = uv(lat, lon), pts = this.at.map((q) => uv(q.lat, q.lon)), need = new Set<string>();
      for (const p of pts) for (let i = 0; i <= 40; i++) need.add(`${Math.floor(me[0] + ((p[0] - me[0]) * i) / 40)}/${Math.floor(me[1] + ((p[1] - me[1]) * i) / 40)}`);
      await Promise.all([...need].slice(0, 30).map((k) => { const [a, b] = k.split("/").map(Number); return load(a, b).catch(() => {}); }));
      // Down the steepest way from the point, and up it.
      if (!this.runs.length) this.runs = pts.map((p) => { const go = (dir: number) => { const out: [number, number, number][] = []; let q = p, h = height(q), flat = 0; for (let k = 0; k < 40 && flat < 2; k++) { let best = q, bh = h; for (let a = 0; a < 16; a++) { const t: P = [q[0] + (Math.cos(a * 0.3927) * 1.5) / 256, q[1] + (Math.sin(a * 0.3927) * 1.5) / 256], e = height(t); if ((e - bh) * dir > 0) { bh = e; best = t; } } if (best === q) break; flat = Math.abs(bh - h) < cell * 0.75 ? flat + 1 : 0; q = best; h = bh; if (!flat) out.push([q[0], q[1], h]); } return out; }; return [...go(1).reverse(), [p[0], p[1], height(p)] as [number, number, number], ...go(-1)]; });
      const pos: number[] = [], idx: number[] = [], eye = height(me) + 2;
      for (const run of this.runs) {
        if (run.length < 3) continue;
        const mid = run[run.length >> 1], L = run.map(([u, v, h]) => { const p = land.local((Math.atan(Math.sinh(Math.PI * (1 - (2 * v) / n))) * 180) / Math.PI, (u / n) * 360 - 180); return [p.x, h, p.z]; }), m = L[run.length >> 1], d = Math.hypot(m[0] - x, m[2] - z);
        if (d > 6000 || land.solid(m[0], m[2])) continue;
        let hidden = false; for (let i = 2; i < 37 && !hidden; i++) { const t = i / 40, h = height([me[0] + (mid[0] - me[0]) * t, me[1] + (mid[1] - me[1]) * t]); if (h > eye + (Math.max(...run.map((r) => r[2])) - eye) * t + 6) hidden = true; }
        if (hidden) continue;
        const px = -(m[2] - z) / d, pz = (m[0] - x) / d, o = pos.length / 3;
        L.forEach(([a, h, b], i) => { const w = 3.2 + (i / L.length) * 4, s = 12; for (const k of [-w, w]) pos.push(a + px * k - ((m[0] - x) / d) * s, h + 3, b + pz * k - ((m[2] - z) / d) * s); if (i) idx.push(o + i * 2 - 2, o + i * 2 - 1, o + i * 2, o + i * 2, o + i * 2 - 1, o + i * 2 + 1); });
      }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx);
      this.mesh.geometry.dispose(); this.mesh.geometry = g; this.mesh.position.set(0, 0, 0); this.mesh.visible = idx.length > 0;
    } finally { this.busy = false; }
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.removeFromParent(); }
}
