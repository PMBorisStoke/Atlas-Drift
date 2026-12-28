import * as THREE from "three";
import { surfaceMaterial } from "../render/materials";
import { finish, Mat, MeshBuilder } from "../render/mesh";
import type { ThermalSpot } from "./furniture";

const STONE = finish(Mat.Rock, "#c4b49a");
const POOL = finish(Mat.Plain, "#3f8f86");
const RIM = finish(Mat.Plain, "#d08a3a");
const WATER = finish(Mat.Plain, "#d7eef2");

/** Pools, geyser cones, steam and eruptions. Eruption phase uses real clock time. */
export class Thermal {
  readonly group = new THREE.Group();
  private jets: { mesh: THREE.Mesh; spot: ThermalSpot; base: number }[] = [];
  private steam: THREE.Points[] = [];

  constructor(spots: ThermalSpot[], height: (x: number, z: number) => number) {
    const m = new MeshBuilder();
    for (const spot of spots) {
      const y = height(spot.x, spot.z);
      if (spot.kind === "waterfall") {
        const drop = Math.max(4, Math.min(460, spot.h));
        m.box([spot.x, y - drop / 2, spot.z], [1, 0, 0], [0, 0, 1], Math.min(18, 4 + drop * 0.08), drop, 0.45, WATER);
        this.steam.push(mist(spot.x, y - drop + 1.2, spot.z, 18, 2.4));
        continue;
      }
      const radius = spot.r ?? (spot.kind === "geyser" ? 2.4 : 4.2);
      const cone = spot.kind === "geyser" ? 1.35 : 0.28;
      m.lathe([spot.x, y, spot.z], [[radius, 0], [radius * 0.78, cone * 0.7], [radius * 0.42, cone]], spot.kind === "geyser" ? STONE : RIM, 16);
      m.lathe([spot.x, y + cone * 0.55, spot.z], [[radius * 0.34, 0], [radius * 0.34, 0.05]], POOL, 16);
      this.steam.push(mist(spot.x, y + cone + 0.4, spot.z, spot.kind === "geyser" ? 14 : 18, spot.kind === "geyser" ? 2.2 : 3.2));
      if (spot.kind === "geyser") {
        const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.7, 1, 8), surfaceMaterial());
        jet.position.set(spot.x, y, spot.z);
        jet.visible = false;
        this.group.add(jet);
        this.jets.push({ mesh: jet, spot, base: y });
      }
    }
    const mesh = new THREE.Mesh(m.geometry(), surfaceMaterial());
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
    for (const s of this.steam) this.group.add(s);
  }

  update(now = Date.now()): void {
    for (const jet of this.jets) {
      const on = erupting(jet.spot, now);
      jet.mesh.visible = on;
      if (!on) continue;
      const h = Math.max(4, jet.spot.height ?? jet.spot.h ?? 12);
      jet.mesh.scale.set(1, h, 1);
      jet.mesh.position.y = jet.base + h / 2;
    }
    const t = now / 1000;
    for (const p of this.steam) {
      p.position.y = Math.sin(t * 0.7 + p.position.x) * 0.15;
      const mat = p.material as THREE.PointsMaterial;
      mat.opacity = 0.28 + 0.08 * Math.sin(t);
    }
  }
}

function erupting(spot: ThermalSpot, now: number): boolean {
  if (!spot.next || !spot.duration) return false;
  const start = spot.next;
  const dur = spot.duration * 1000;
  if (now >= start && now <= start + dur) return true;
  if (spot.interval) {
    const cycle = spot.interval * 1000;
    const phase = ((now - start) % cycle + cycle) % cycle;
    return phase <= dur;
  }
  return false;
}

function mist(x: number, y: number, z: number, n: number, spread: number): THREE.Points {
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = x + (Math.random() - 0.5) * spread;
    pos[i * 3 + 1] = y + Math.random() * spread;
    pos[i * 3 + 2] = z + (Math.random() - 0.5) * spread;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: "#e7f2f4", size: 0.55, transparent: true, opacity: 0.32, depthWrite: false }));
  pts.position.set(0, 0, 0);
  return pts;
}
