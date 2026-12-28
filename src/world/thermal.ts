import * as THREE from "three";
import { surfaceMaterial } from "../render/materials";
import { finish, Mat, MeshBuilder } from "../render/mesh";
import type { ThermalSpot } from "./furniture";

const SINTER = finish(Mat.Rock, "#e4dccb");
const SINTER_SHADE = finish(Mat.Rock, "#cfc3ad");
const SINTER_RIM = finish(Mat.Rock, "#f0e6d4");
const VENT = finish(Mat.Plain, "#5d7c82");

/** Pools, geyser cones, steam and eruptions. Eruption phase uses real clock time. */
export class Thermal {
  readonly group = new THREE.Group();
  private jets: { mesh: THREE.Points; spot: ThermalSpot; base: number; puffs: THREE.Sprite[] }[] = [];
  private steam: THREE.Points[] = [];
  private falls: THREE.Mesh[] = [];
  private puffs: THREE.Sprite[] = [];
  readonly spots: ThermalSpot[];

  constructor(spots: ThermalSpot[], height: (x: number, z: number) => number) {
    this.spots = spots;
    const m = new MeshBuilder();
    for (const spot of spots) {
      if (spot.kind === "waterfall") {
        this.addFall(spot, height);
        continue;
      }
      if (spot.kind === "geyser") this.addGeyser(spot, height);
      else this.addSpring(spot, height);
    }
    if (!m.empty) {
      const mesh = new THREE.Mesh(m.geometry(), surfaceMaterial());
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    for (const s of this.steam) this.group.add(s);
  }

  update(now = Date.now()): void {
    for (const jet of this.jets) {
      const on = erupting(jet.spot, now);
      jet.mesh.visible = on;
      if (!on) continue;
      const h = Math.max(12, jet.spot.height ?? jet.spot.h ?? 18);
      const t = now / 1000;
      const pos = jet.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const u = (i / pos.count + t * 0.42) % 1;
        const core = i % 3 !== 0;
        const spread = core ? 0.28 + u * 0.7 : 0.7 + u * u * (2.4 + h * 0.05);
        const a = i * 2.399 + t * 0.7;
        pos.setXYZ(i, Math.cos(a) * spread, u * h * (core ? 0.92 : 1), Math.sin(a) * spread);
      }
      pos.needsUpdate = true;
      jet.mesh.position.y = jet.base;
      const mat = jet.mesh.material as THREE.PointsMaterial;
      mat.size = Math.max(4.6, h * 0.13);
      mat.opacity = 0.7;
      jet.puffs.forEach((puff, i) => {
        puff.visible = true;
        const u = ((t * 0.18 + i * 0.13) % 1);
        const steam = i >= 3;
        puff.position.y = jet.base + (steam ? 4 : 1.2) + u * h * (steam ? 0.98 : 0.72);
        puff.position.x = jet.spot.x + Math.sin(t * 0.8 + i) * (steam ? 0.6 + u * 2.8 : 0.25 + u * 0.6);
        puff.position.z = jet.spot.z + Math.cos(t * 0.65 + i * 1.2) * (steam ? 0.5 + u * 2.4 : 0.2 + u * 0.5);
        const s = steam ? 7.2 + u * (8 + h * 0.12) : 3.4 + u * 2.2;
        puff.scale.set(s * (steam ? 1.3 : 0.85), s * (steam ? 1.5 : 2.1), 1);
        (puff.material as THREE.SpriteMaterial).opacity = steam ? 0.34 + 0.24 * (1 - u) : 0.72 + 0.16 * (1 - u);
        (puff.material as THREE.SpriteMaterial).color.set(steam ? "#f4fbfd" : "#e7f6fb");
      });
    }
    for (const jet of this.jets) if (!jet.mesh.visible) for (const puff of jet.puffs) puff.visible = false;
    const t = now / 1000;
    for (const p of this.steam) {
      const rise = ((t * 0.22 + p.position.x * 0.01) % 1);
      p.position.y = (p.userData.baseY ?? p.position.y) + rise * (p.userData.lift ?? 1.4);
      const mat = p.material as THREE.PointsMaterial;
      mat.opacity = 0.7 + 0.12 * Math.sin(t * 0.7 + p.position.x);
      mat.size = (p.userData.size ?? 1.6) * (0.92 + 0.18 * Math.sin(t + p.position.z));
    }
    for (const fall of this.falls) {
      const map = (fall.material as THREE.MeshBasicMaterial).map;
      if (map) map.offset.y = -(t * 0.55) % 1;
    }
    for (const puff of this.puffs) {
      const base = puff.userData.baseY ?? puff.position.y;
      const lift = puff.userData.lift ?? 1.6;
      const rise = (t * 0.18 + (puff.userData.phase ?? 0)) % 1;
      puff.position.y = base + rise * lift;
      const s = (puff.userData.scale ?? 4) * (0.86 + rise * 0.4);
      puff.scale.set(s, s * 1.2, 1);
      (puff.material as THREE.SpriteMaterial).opacity = (puff.userData.opacity ?? 0.5) * (1 - rise * 0.55);
    }
  }

  /** Screenshot helper: start every timed geyser now without changing the stored prediction. */
  eruptNow(now = Date.now()): void {
    const named = this.jets.filter((jet) => /old faithful/i.test(jet.spot.name || ""));
    for (const jet of named.length ? named : this.jets) jet.spot.next = now;
    this.update(now);
  }

  private addGeyser(spot: ThermalSpot, height: (x: number, z: number) => number): void {
    const named = geyserCone(spot.name);
    const mound = new THREE.Mesh(sinterMound(spot.x, spot.z, named.r, named.h, height), new THREE.MeshLambertMaterial({ color: "#f7f3ea", vertexColors: true }));
    mound.castShadow = mound.receiveShadow = true;
    this.group.add(mound);
    const ventY = height(spot.x, spot.z) + named.h * 0.72;
    const vent = new THREE.Mesh(new THREE.CircleGeometry(Math.max(0.35, named.r * 0.07), 16), new THREE.MeshLambertMaterial({ color: "#4f7278" }));
    vent.rotation.x = -Math.PI / 2;
    vent.position.set(spot.x, ventY - named.h * 0.18, spot.z);
    this.group.add(vent);
    this.steam.push(mist(spot.x, ventY + 0.6, spot.z, 22, 2.8, 2.8, 4.4));
    const seeds: [number, number, number, number][] = [
      [-0.8, 0.8, 4.6, 0.0], [0.9, 1.6, 5.2, 0.16], [-0.3, 2.6, 5.6, 0.32],
      [0.6, 3.6, 5.0, 0.48], [-0.7, 4.6, 5.8, 0.64], [0.2, 5.8, 4.8, 0.8],
      [-0.4, 7.0, 5.4, 0.22], [0.7, 8.2, 4.6, 0.58],
    ];
    for (const [dx, dy, sc, phase] of seeds) {
      const puff = puffSprite(spot.x + dx, ventY + dy, spot.z + dx * 0.4, sc, 0.55);
      puff.userData.baseY = ventY + dy;
      puff.userData.lift = 2.8;
      puff.userData.scale = sc;
      puff.userData.opacity = 0.72;
      puff.userData.phase = phase;
      this.puffs.push(puff);
      this.group.add(puff);
    }
    const jet = plume();
    jet.position.set(spot.x, ventY, spot.z);
    jet.visible = false;
    this.group.add(jet);
    const column: THREE.Sprite[] = [];
    for (let i = 0; i < 8; i++) {
      const puff = puffSprite(spot.x, ventY + 2, spot.z, 4, 0.4);
      puff.visible = false;
      this.group.add(puff);
      column.push(puff);
    }
    this.jets.push({ mesh: jet, spot, base: ventY, puffs: column });
  }

  private addSpring(spot: ThermalSpot, height: (x: number, z: number) => number): void {
    const radius = Math.max(3.2, Math.min(70, spot.r ?? 5.5));
    const prismatic = /prismatic/i.test(spot.name || "");
    let y = height(spot.x, spot.z);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      y = Math.min(y, height(spot.x + Math.cos(a) * radius * 0.7, spot.z + Math.sin(a) * radius * 0.7));
    }
    const apronW = Math.max(4.2, Math.min(16, radius * 0.22));
    const apron = new THREE.Mesh(new THREE.RingGeometry(radius * 0.96, radius + apronW, 64), new THREE.MeshLambertMaterial({ color: "#f3ecdc", side: THREE.DoubleSide }));
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(spot.x, y + 0.05, spot.z);
    apron.receiveShadow = true;
    this.group.add(apron);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(radius, 72), springMaterial(prismatic, spot.name));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(spot.x, y + 0.12, spot.z);
    this.group.add(pool);
    const rim = new THREE.Mesh(new THREE.RingGeometry(radius * 0.985, radius * 1.02, 72), new THREE.MeshLambertMaterial({ color: prismatic ? "#d97838" : "#c9b48a", side: THREE.DoubleSide }));
    rim.rotation.x = -Math.PI / 2;
    rim.position.set(spot.x, y + 0.14, spot.z);
    this.group.add(rim);
    this.steam.push(mist(spot.x, y + 0.4, spot.z, prismatic ? 22 : 10, Math.min(14, radius * 0.42), prismatic ? 3.4 : 1.8, 2.2));
  }

  private addFall(spot: ThermalSpot, height: (x: number, z: number) => number): void {
    const top = spot.top ?? [spot.x, spot.z];
    const base = spot.base ?? [spot.x, spot.z];
    const yTopGround = height(top[0], top[1]);
    const yBaseGround = height(base[0], base[1]);
    const terrainDrop = Math.max(0, yTopGround - yBaseGround);
    const tagged = spot.h || 0;
    const drop = Math.max(8, Math.min(220, terrainDrop > 8 ? terrainDrop : (tagged > 8 ? tagged : 12)));
    const yTop = yTopGround + 0.6;
    const yBase = Math.min(yBaseGround, yTop - Math.min(drop, Math.max(8, terrainDrop))) + 0.4;
    const dx = base[0] - top[0], dz = base[1] - top[1];
    const len = Math.hypot(dx, dz);
    const along: [number, number] = len > 1 ? [dx / len, dz / len] : downhill(top[0], top[1], height);
    const side: [number, number] = [-along[1], along[0]];
    const named = (spot.name || "").toLowerCase();
    const width = named.includes("yellowstone") ? 11 : named.includes("yosemite") ? 15 : Math.min(22, Math.max(6, 6 + drop * 0.03));
    // Stand the sheet just downstream of the lip, far enough that the cliff is behind the water.
    let ox = top[0], oz = top[1], shift = 1.6;
    for (let k = 0; k < 20; k++) {
      const x = top[0] + along[0] * shift, z = top[1] + along[1] * shift;
      let buried = 0;
      for (let i = 1; i <= 10; i++) {
        const y = yTop - (yTop - yBase) * (i / 11);
        if (height(x, z) > y + 0.6) buried++;
      }
      const footX = x + along[0] * 3, footZ = z + along[1] * 3;
      if (height(footX, footZ) > yBase + 2.5) buried++;
      ox = x; oz = z;
      if (buried === 0) break;
      shift += 1.4;
    }
    const steps = Math.max(14, Math.min(40, Math.round(drop / 3.2)));
    const cols = 9;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const grid: number[][] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const flare = 0.86 + t * 0.28;
      const row: number[] = [];
      for (let s = 0; s <= cols; s++) {
        const u = s / cols - 0.5;
        const wobble = Math.sin(t * 9 + s * 1.7) * width * 0.025;
        const x = ox + along[0] * t * 2.2 + side[0] * (u * width * flare + wobble);
        const z = oz + along[1] * t * 2.2 + side[1] * (u * width * flare + wobble);
        const y = yTop - (yTop - yBase) * t;
        pos.push(x, y, z);
        uv.push(s / cols, t * Math.max(2, drop / 8));
        row.push(pos.length / 3 - 1);
      }
      grid.push(row);
    }
    for (let i = 0; i < steps; i++) for (let s = 0; s < cols; s++) {
      const a = grid[i][s], b = grid[i][s + 1], c = grid[i + 1][s], d = grid[i + 1][s + 1];
      idx.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, fallMaterial());
    mesh.renderOrder = 2;
    mesh.castShadow = false;
    this.group.add(mesh);
    this.falls.push(mesh);
    const footX = ox + along[0] * 2.4, footZ = oz + along[1] * 2.4;
    const footY = Math.min(yBase, height(footX, footZ)) + 1.1;
    this.steam.push(mist(footX, footY, footZ, 42, Math.max(8, width * 0.7), 6.2, 5.2));
    const foam = new THREE.Mesh(new THREE.CircleGeometry(Math.max(4.5, width * 0.42), 18), new THREE.MeshLambertMaterial({ color: "#e7f4f6", transparent: true, opacity: 0.72 }));
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(footX, footY - 0.4, footZ);
    this.group.add(foam);
    for (const [dx, dy, sc] of [[0, 1.6, width * 0.42], [side[0] * 2.2, 2.6, width * 0.3], [-side[0] * 1.8, 2.1, width * 0.28]] as const) {
      const puff = puffSprite(footX + dx, footY + dy, footZ + (dx === 0 ? 0 : side[1] * 2), Math.max(4.5, sc), 0.4);
      puff.userData.baseY = footY + dy * 0.4;
      puff.userData.lift = 2.2;
      puff.userData.scale = Math.max(4.5, sc);
      puff.userData.opacity = 0.4;
      puff.userData.phase = dy * 0.1;
      this.puffs.push(puff);
      this.group.add(puff);
    }
  }
}

function standY(spot: ThermalSpot, height: (x: number, z: number) => number): number {
  const r = spot.kind === "geyser" ? 6 : Math.max(4, (spot.r ?? 5) * 0.92);
  let y = height(spot.x, spot.z);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    y = Math.max(y, height(spot.x + Math.cos(a) * r, spot.z + Math.sin(a) * r));
  }
  return y + 0.15;
}

function geyserCone(name?: string): { r: number; h: number } {
  const n = (name || "").toLowerCase();
  // Old Faithful's sinter cone is about 3.7 m high and roughly 20 m across.
  if (n.includes("old faithful")) return { r: 9.4, h: 3.4 };
  if (n.includes("castle")) return { r: 5.4, h: 3.8 };
  if (n.includes("grand")) return { r: 5.2, h: 2.6 };
  if (n.includes("riverside")) return { r: 3.6, h: 2.0 };
  if (n.includes("lone star")) return { r: 4.0, h: 2.2 };
  if (n.includes("beehive")) return { r: 2.4, h: 3.4 };
  if (n.includes("white dome") || n.includes("grotto")) return { r: 3.2, h: 2.4 };
  return { r: 2.8, h: 1.2 };
}

function downhill(x: number, z: number, height: (x: number, z: number) => number): [number, number] {
  let best: [number, number] = [0, 1], drop = -1e9;
  const y0 = height(x, z);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const d = y0 - height(x + Math.cos(a) * 16, z + Math.sin(a) * 16);
    if (d > drop) { drop = d; best = [Math.cos(a), Math.sin(a)]; }
  }
  return best;
}

/** Low irregular sinter cone whose skirt follows the ground, with a shallow vent. */
function sinterMound(x: number, z: number, radius: number, rise: number, height: (x: number, z: number) => number): THREE.BufferGeometry {
  const rings = 10, segs = 22;
  const pos: number[] = [];
  const idx: number[] = [];
  const push = (px: number, py: number, pz: number) => { pos.push(px, py, pz); return pos.length / 3 - 1; };
  const grid: number[][] = [];
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    const row: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const wobble = 1 + 0.14 * Math.sin(a * 3 + radius) + 0.08 * Math.sin(a * 7 + 0.8) + 0.05 * Math.sin(a * 11);
      const r = radius * t * wobble;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      const cone = Math.pow(Math.max(0, 1 - t), 1.55);
      const terrace = Math.sin(t * 22 + a * 2 + radius) * rise * 0.07 * (1 - t);
      const crater = t < 0.16 ? ((0.16 - t) / 0.16) * rise * 0.38 : 0;
      const lip = t > 0.1 && t < 0.22 ? rise * 0.12 : 0;
      const py = height(px, pz) + 0.04 + rise * cone + terrace + lip - crater;
      row.push(push(px, py, pz));
    }
    grid.push(row);
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) {
    const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i], d = grid[j + 1][i + 1];
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  const col: number[] = [];
  for (let i = 0; i < pos.length; i += 3) {
    const dx = pos[i] - x, dz = pos[i + 2] - z;
    const t = Math.min(1, Math.hypot(dx, dz) / Math.max(1, radius));
    const shade = 0.92 + 0.08 * Math.sin(pos[i] * 0.9 + pos[i + 2] * 0.6);
    const wet = t < 0.2 ? 0.86 : 1;
    col.push(0.98 * shade * wet, 0.96 * shade * wet, 0.9 * shade * wet);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function plume(): THREE.Points {
  const n = 420;
  const pos = new Float32Array(n * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({
    color: "#f7fcfd", size: 6.2, map: puffMap(), transparent: true, opacity: 0.62,
    depthWrite: false, sizeAttenuation: true,
  }));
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

let puff: THREE.Texture | null = null;
function puffMap(): THREE.Texture {
  if (puff) return puff;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, "rgba(255,255,255,0.95)");
  g.addColorStop(0.38, "rgba(236,246,248,0.5)");
  g.addColorStop(1, "rgba(236,246,248,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  puff = new THREE.CanvasTexture(c);
  return puff;
}

function mist(x: number, y: number, z: number, n: number, spread: number, size: number, lift: number): THREE.Points {
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = x + (Math.random() - 0.5) * spread;
    pos[i * 3 + 1] = y + Math.random() * spread * 0.4;
    pos[i * 3 + 2] = z + (Math.random() - 0.5) * spread;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({
    color: "#f7fcfd", size, map: puffMap(), transparent: true, opacity: 0.62,
    depthWrite: false, sizeAttenuation: true,
  }));
  pts.userData.baseY = y;
  pts.userData.lift = lift;
  pts.userData.size = size;
  return pts;
}

const springMaps = new Map<string, THREE.Texture>();
function springMaterial(prismatic: boolean, name?: string): THREE.MeshLambertMaterial {
  const key = prismatic ? "prismatic" : /opal|turquoise|emerald/i.test(name || "") ? "blue" : "spring";
  let map = springMaps.get(key);
  if (!map) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d")!;
    const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
    if (prismatic) {
      g.addColorStop(0, "#083e6c");
      g.addColorStop(0.18, "#0d6a9a");
      g.addColorStop(0.34, "#1aa3b0");
      g.addColorStop(0.48, "#3ec4a4");
      g.addColorStop(0.6, "#d6d24a");
      g.addColorStop(0.72, "#e39a32");
      g.addColorStop(0.86, "#d2652c");
      g.addColorStop(1, "#b84a28");
    } else if (key === "blue") {
      g.addColorStop(0, "#0c4f78");
      g.addColorStop(0.45, "#1d8eaa");
      g.addColorStop(0.75, "#3aada8");
      g.addColorStop(1, "#c9b56a");
    } else {
      g.addColorStop(0, "#14648c");
      g.addColorStop(0.38, "#2a96a8");
      g.addColorStop(0.64, "#d2b15a");
      g.addColorStop(0.84, "#c9843a");
      g.addColorStop(1, "#b56a32");
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    map = new THREE.CanvasTexture(c);
    springMaps.set(key, map);
  }
  return new THREE.MeshLambertMaterial({ map });
}

function sinterMaterial(): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color: "#ffffff", vertexColors: true, emissive: "#d9d0be", emissiveIntensity: 0.18 });
}

let fallMap: THREE.Texture | null = null;
function fallMaterial(): THREE.MeshBasicMaterial {
  if (!fallMap) {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, 64, 128);
    const g = ctx.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, "rgba(210,232,238,0)");
    g.addColorStop(0.1, "rgba(226,242,246,0.72)");
    g.addColorStop(0.5, "rgba(248,252,253,0.96)");
    g.addColorStop(0.9, "rgba(226,242,246,0.72)");
    g.addColorStop(1, "rgba(210,232,238,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 22; i++) {
      const x = 5 + (i * 13) % 54;
      ctx.fillStyle = `rgba(255,255,255,${0.28 + (i % 3) * 0.12})`;
      ctx.fillRect(x, (i * 17) % 40, 1.8, 88);
    }
    fallMap = new THREE.CanvasTexture(c);
    fallMap.wrapS = fallMap.wrapT = THREE.RepeatWrapping;
  }
  const map = fallMap.clone();
  map.needsUpdate = true;
  return new THREE.MeshBasicMaterial({
    map, color: "#f4fcfd", transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false,
  });
}

function puffSprite(x: number, y: number, z: number, scale: number, opacity: number): THREE.Sprite {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: puffMap(), color: "#f7fcfd", transparent: true, opacity, depthWrite: false,
  }));
  sprite.position.set(x, y, z);
  sprite.scale.set(scale, scale * 1.15, 1);
  return sprite;
}
