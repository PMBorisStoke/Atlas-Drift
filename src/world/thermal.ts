import * as THREE from "three";
import { surfaceMaterial } from "../render/materials";
import { finish, Mat, MeshBuilder } from "../render/mesh";
import type { ThermalSpot } from "./furniture";

const STONE = finish(Mat.Rock, "#c4b49a");
const POOL = finish(Mat.Plain, "#2f7f8c");
const RIM = finish(Mat.Plain, "#d08a3a");
const WATER = finish(Mat.Plain, "#e7f6f8");
const FOAM = finish(Mat.Plain, "#f4fbfc");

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
        this.addFall(m, spot, height);
        continue;
      }
      const radius = spot.r ?? (spot.kind === "geyser" ? 2.4 : 4.2);
      const cone = spot.kind === "geyser" ? 1.35 : 0.22;
      const rim = spot.kind === "geyser" ? STONE : RIM;
      m.lathe([spot.x, y, spot.z], [[radius, 0], [radius * 0.92, cone * 0.45], [radius * (spot.kind === "geyser" ? 0.42 : 0.86), cone]], rim, 16);
      m.lathe([spot.x, y + cone * 0.35, spot.z], [[radius * 0.78, 0], [radius * 0.78, 0.05]], POOL, 16);
      this.steam.push(mist(spot.x, y + cone + 0.4, spot.z, spot.kind === "geyser" ? 14 : 22, spot.kind === "geyser" ? 2.2 : Math.min(8, radius * 0.35)));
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

  private addFall(m: MeshBuilder, spot: ThermalSpot, height: (x: number, z: number) => number): void {
    const top = spot.top ?? [spot.x, spot.z];
    const base = spot.base ?? [spot.x, spot.z];
    const yTop = height(top[0], top[1]);
    const yBase = height(base[0], base[1]);
    const terrainDrop = Math.max(0, yTop - yBase);
    const tagged = spot.h || 0;
    const drop = Math.max(4, Math.min(460, terrainDrop > 6 ? terrainDrop : (tagged || 8)));
    const dx = base[0] - top[0], dz = base[1] - top[1];
    const len = Math.hypot(dx, dz);
    const along: [number, number] = len > 1 ? [dx / len, dz / len] : [0, 1];
    const side: [number, number] = [-along[1], along[0]];
    const width = Math.min(32, 6 + drop * 0.05);
    const steps = Math.max(6, Math.min(28, Math.round(Math.max(len, drop) / 8)));
    const path: [number, number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = top[0] + dx * t + along[0] * 3.4;
      const z = top[1] + dz * t + along[1] * 3.4;
      const ground = height(x, z);
      const y = terrainDrop > 6 ? ground + 0.4 : yTop - drop * t;
      path.push([x, y, z]);
    }
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1];
      const hw = width / 2;
      const a0: [number, number, number] = [a[0] - side[0] * hw, a[1], a[2] - side[1] * hw];
      const a1: [number, number, number] = [a[0] + side[0] * hw, a[1], a[2] + side[1] * hw];
      const b0: [number, number, number] = [b[0] - side[0] * hw, b[1], b[2] - side[1] * hw];
      const b1: [number, number, number] = [b[0] + side[0] * hw, b[1], b[2] + side[1] * hw];
      const finish = i % 3 === 1 ? FOAM : WATER;
      m.quad(a0, a1, b1, b0, finish);
      m.quad(a1, a0, b0, b1, finish);
    }
    const lip = path[0], foot = path[path.length - 1];
    this.steam.push(mist(foot[0], foot[1] + 1.4, foot[2], 22, 5.2));
    this.steam.push(mist(lip[0], lip[1] + 0.6, lip[2], 8, 2.2));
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
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: "#e7f2f4", size: 0.7, transparent: true, opacity: 0.34, depthWrite: false }));
  pts.position.set(0, 0, 0);
  return pts;
}
