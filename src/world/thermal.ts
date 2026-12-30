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
        const u = (i / pos.count + t * 0.34) % 1;
        const core = i % 4 !== 0;
        const sway = Math.sin(t * 0.55 + u * 4.4) * (2.4 + u * 6.8) + Math.sin(t * 1.15 + i * 0.7) * u * 3.4;
        const spread = core
          ? 2.4 + u * 7.8 + Math.sin(u * 9 + i) * 1.8
          : 4.6 + u * u * (14 + h * 0.2);
        const a = i * 2.399 + t * 0.42;
        pos.setXYZ(i, Math.cos(a) * spread + sway, u * h * (core ? 0.7 + (i % 7) * 0.02 : 1), Math.sin(a) * spread * 0.92 + sway * 0.65);
      }
      pos.needsUpdate = true;
      jet.mesh.position.y = jet.base;
      const mat = jet.mesh.material as THREE.PointsMaterial;
      mat.size = Math.max(7.4, h * 0.2);
      mat.opacity = 0.11;
      jet.puffs.forEach((puff, i) => {
        puff.visible = true;
        const u = ((t * 0.16 + i * 0.13) % 1);
        const steam = i >= 3;
        puff.position.y = jet.base + (steam ? 3.2 : 1.1) + u * h * (steam ? 0.96 : 0.68);
        puff.position.x = jet.spot.x + Math.sin(t * 0.7 + i) * (steam ? 1.4 + u * 4.2 : 0.7 + u * 1.6);
        puff.position.z = jet.spot.z + Math.cos(t * 0.58 + i * 1.2) * (steam ? 1.2 + u * 3.6 : 0.55 + u * 1.3);
        const s = steam ? 7.2 + u * (9 + h * 0.1) : 4.4 + u * 3.6;
        puff.scale.set(s * (steam ? 1.85 : 1.45), s * (steam ? 1.7 : 1.55), 1);
        (puff.material as THREE.SpriteMaterial).opacity = steam ? 0.14 + 0.1 * (1 - u) : 0.16 + 0.08 * (1 - u);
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
      if (map) map.offset.y = -((t * 0.22) % 0.08);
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
    const mound = new THREE.Mesh(sinterMound(spot.x, spot.z, named.r, named.h, height), new THREE.MeshLambertMaterial({ color: "#c9beab", vertexColors: true }));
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
    const radius = Math.max(1.2, Math.min(70, spot.r ?? 5.5));
    const prismatic = /prismatic/i.test(spot.name || "");
    const apronW = Math.max(1.4, Math.min(12, radius * 0.35));
    const apron = new THREE.Mesh(drapedRing(spot.x, spot.z, radius * 0.985, radius + apronW, height, 0.02, true), new THREE.MeshLambertMaterial({ color: "#cdc2ae", vertexColors: true, side: THREE.DoubleSide }));
    apron.receiveShadow = false;
    apron.castShadow = false;
    this.group.add(apron);
    const pool = new THREE.Mesh(drapedDisc(spot.x, spot.z, radius * 0.998, height, 0.11), springMaterial(prismatic, spot.name));
    pool.castShadow = false;
    pool.receiveShadow = false;
    this.group.add(pool);
    this.steam.push(mist(spot.x, height(spot.x, spot.z) + 0.4, spot.z, prismatic ? 22 : 10, Math.min(14, radius * 0.42), prismatic ? 3.4 : 1.8, 2.2));
  }

  private addFall(spot: ThermalSpot, height: (x: number, z: number) => number): void {
    let top = spot.top ?? [spot.x, spot.z];
    let base = spot.base ?? [spot.x, spot.z];
    if (height(base[0], base[1]) > height(top[0], top[1]) + 1.5) {
      const swap = top; top = base; base = swap;
    }
    const lip = cliffLip(top, base, height);
    const yLip = height(lip[0], lip[1]);
    const dx0 = base[0] - lip[0], dz0 = base[1] - lip[1];
    const len0 = Math.hypot(dx0, dz0);
    const along0: [number, number] = len0 > 1 ? [dx0 / len0, dz0 / len0] : downhill(lip[0], lip[1], height);
    const pool = plungePool(lip, along0, Math.max(8, Math.min(len0 || 12, 36)), height);
    const yBaseGround = height(pool[0], pool[1]);
    const terrainDrop = Math.max(0, yLip - yBaseGround);
    const tagged = Math.max(spot.h || 0, spot.height || 0);
    const drop = terrainDrop > 8
      ? Math.min(480, Math.max(terrainDrop, Math.min(tagged > 8 ? tagged : terrainDrop, terrainDrop + 6)))
      : Math.max(8, Math.min(480, tagged > 8 ? tagged : 12));
    // Crest sits just under the brink. Nothing is allowed above the lip into the sky.
    const yTop = yLip - 0.45;
    const dx = pool[0] - lip[0], dz = pool[1] - lip[1];
    const len = Math.hypot(dx, dz);
    const along: [number, number] = len > 1 ? [dx / len, dz / len] : along0;
    const side: [number, number] = [-along[1], along[0]];
    const named = (spot.name || "").toLowerCase();
    const width = named.includes("yellowstone") ? 22 : named.includes("yosemite") ? 16 : Math.min(18, Math.max(6, 6 + drop * 0.024));
    const yFoot = Math.min(yTop - 6, Math.max(yBaseGround + 1.1, yTop - Math.max(8, drop)));
    const steps = Math.max(24, Math.min(96, Math.round((yTop - yFoot) / 2.1)));
    const cols = 17;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const grid: number[][] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const yWant = yTop - (yTop - yFoot) * Math.pow(t, 1.02);
      const crest = t < 0.28 ? 0.42 + (t / 0.28) * 0.58 : 1;
      const flare = 0.78 + t * 0.38 + Math.sin(t * 6.4) * 0.05;
      const half = width * 0.5 * crest * flare;
      const push = faceClear(lip, along, side, half, yWant, height);
      const ox = lip[0] + along[0] * push;
      const oz = lip[1] + along[1] * push;
      const row: number[] = [];
      for (let s = 0; s <= cols; s++) {
        const u = s / cols - 0.5;
        const edge = Math.abs(u) * 2;
        const round = 1 - Math.pow(edge, 1.35) * (t < 0.34 ? 0.72 : 0.28);
        const wobble = Math.sin(t * 8.2 + s * 1.1) * width * 0.07 + Math.sin(t * 3.1 + s * 0.65) * width * 0.04;
        const lipDrop = t < 0.22 ? (0.12 + edge * edge * 0.7) * (1 - t / 0.22) : 0;
        const strand = Math.sin(s * 1.7 + t * 5.1) * width * 0.03 * t;
        const y = Math.min(yLip - 0.35, yWant - lipDrop);
        let x = ox + side[0] * (u * width * flare * crest * round + wobble * (0.3 + t) + strand);
        let z = oz + side[1] * (u * width * flare * crest * round + wobble * (0.3 + t) + strand);
        for (let k = 0; k < 48 && height(x, z) > y + 0.18; k++) {
          x += along[0] * 0.3;
          z += along[1] * 0.3;
        }
        pos.push(x, y, z);
        uv.push(s / cols, t);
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
    const last = grid[grid.length - 1];
    const mid = last[Math.floor(last.length / 2)];
    const footX = pos[mid * 3] + along[0] * 1.1, footZ = pos[mid * 3 + 2] + along[1] * 1.1;
    const footY = Math.min(yFoot + 1.6, height(footX, footZ) + 1.2);
    this.steam.push(mist(footX, footY + 0.4, footZ, 120, Math.max(12, width * 1.25), 8.4, 5.4));
    for (const [dx, dy, sc] of [[0, 0.4, width * 0.62], [side[0] * 2.2, 0.9, width * 0.42], [-side[0] * 2.0, 0.8, width * 0.4], [along[0] * 1.2, 1.4, width * 0.36], [0, 2.1, width * 0.44]] as const) {
      const puff = puffSprite(footX + dx, footY + dy, footZ + (dx === 0 ? 0 : side[1] * 1.6), Math.max(6.4, sc), 0.26);
      puff.userData.baseY = footY + dy * 0.15;
      puff.userData.lift = 2.8;
      puff.userData.scale = Math.max(5.6, sc);
      puff.userData.opacity = 0.24;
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

function plungePool(lip: [number, number], along: [number, number], span: number, height: (x: number, z: number) => number): [number, number] {
  let best: [number, number] = [lip[0] + along[0] * Math.max(6, span), lip[1] + along[1] * Math.max(6, span)];
  let yBest = height(best[0], best[1]);
  let seenDrop = false;
  for (let d = 3; d <= Math.max(18, span + 28); d += 1.1) {
    const x = lip[0] + along[0] * d, z = lip[1] + along[1] * d;
    const y = height(x, z);
    if (y < yBest - 0.4) { best = [x, z]; yBest = y; seenDrop = true; }
    else if (seenDrop && d > 8 && y > yBest + 1.4) break;
  }
  return best;
}

/** Keep the sheet just in front of the rock, without chasing a long slope out into the canyon. */
function faceClear(
  lip: [number, number], along: [number, number], side: [number, number], half: number,
  yWant: number, height: (x: number, z: number) => number,
): number {
  let push = 0.7;
  for (let k = 0; k < 90; k++) {
    let clear = true;
    for (const u of [-1, -0.4, 0, 0.4, 1]) {
      const sx = lip[0] + along[0] * push + side[0] * u * half;
      const sz = lip[1] + along[1] * push + side[1] * u * half;
      if (height(sx, sz) > yWant + 0.28) clear = false;
    }
    if (clear) return push + 0.18;
    push += 0.34;
  }
  return Math.min(32, push);
}

function cliffLip(top: [number, number], base: [number, number], height: (x: number, z: number) => number): [number, number] {
  const dx = base[0] - top[0], dz = base[1] - top[1], len = Math.hypot(dx, dz) || 1;
  const ux = dx / len, uz = dz / len;
  const samples: { d: number; y: number }[] = [];
  for (let d = -28; d <= 36; d += 0.7) {
    samples.push({ d, y: height(top[0] + ux * d, top[1] + uz * d) });
  }
  let plateau = -1e9;
  for (const s of samples) if (s.d <= 6) plateau = Math.max(plateau, s.y);
  // Brink is the last shelf point before the ground falls away. Stay on the high side of the drop.
  let lipD = 0;
  let found = false;
  for (let i = 0; i < samples.length - 2; i++) {
    const s = samples[i];
    const ahead = samples[Math.min(samples.length - 1, i + 4)];
    if (s.y >= plateau - 2.4 && ahead.y < s.y - 3.2) {
      lipD = s.d;
      found = true;
    } else if (found && s.y < plateau - 3.5) break;
  }
  if (!found) {
    let bestDrop = 0;
    for (let i = 0; i < samples.length - 3; i++) {
      const drop = samples[i].y - samples[i + 3].y;
      if (samples[i].y >= plateau - 4 && drop > bestDrop) { bestDrop = drop; lipD = samples[i].d; }
    }
  }
  return [top[0] + ux * lipD, top[1] + uz * lipD];
}

function drapedDisc(x: number, z: number, radius: number, height: (x: number, z: number) => number, lift: number): THREE.BufferGeometry {
  const rings = 10, segs = 48;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const push = (px: number, py: number, pz: number, u: number, v: number) => { pos.push(px, py, pz); uv.push(u, v); return pos.length / 3 - 1; };
  const grid: number[][] = [];
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    const row: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const wobble = 1 + 0.012 * Math.sin(a * 5 + radius) + 0.008 * Math.sin(a * 9);
      const r = radius * t * wobble;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      row.push(push(px, height(px, pz) + lift, pz, 0.5 + Math.cos(a) * t * 0.5, 0.5 + Math.sin(a) * t * 0.5));
    }
    grid.push(row);
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) {
    const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i], d = grid[j + 1][i + 1];
    idx.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function drapedRing(x: number, z: number, inner: number, outer: number, height: (x: number, z: number) => number, lift: number, fade: boolean): THREE.BufferGeometry {
  const rings = 8, segs = 64;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const push = (px: number, py: number, pz: number, t: number) => {
    pos.push(px, py, pz);
    const shade = fade ? 0.9 + 0.1 * (1 - t) : 1;
    col.push(shade, shade * 0.98, shade * 0.92);
    return pos.length / 3 - 1;
  };
  const grid: number[][] = [];
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    const row: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const wobble = 1 + 0.006 * Math.sin(a * 4 + inner) + 0.004 * Math.sin(a * 7);
      const r = (inner + (outer - inner) * t) * wobble;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      const fadeLift = lift * (1 - t) * (1 - t);
      row.push(push(px, height(px, pz) + fadeLift, pz, t));
    }
    grid.push(row);
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) {
    const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i], d = grid[j + 1][i + 1];
    idx.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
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
    idx.push(a, b, c, b, d, c);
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
  const n = 260;
  const pos = new Float32Array(n * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({
    color: "#f7fcfd", size: 9.2, map: puffMap(), transparent: true, opacity: 0.26,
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
    g.addColorStop(0, "rgba(214,234,238,0)");
    g.addColorStop(0.14, "rgba(226,242,246,0.28)");
    g.addColorStop(0.32, "rgba(236,246,248,0.72)");
    g.addColorStop(0.5, "rgba(248,252,253,0.92)");
    g.addColorStop(0.68, "rgba(236,246,248,0.72)");
    g.addColorStop(0.86, "rgba(226,242,246,0.28)");
    g.addColorStop(1, "rgba(214,234,238,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 128);
    const fade = ctx.createLinearGradient(0, 0, 0, 128);
    fade.addColorStop(0, "rgba(255,255,255,0)");
    fade.addColorStop(0.05, "rgba(255,255,255,0.04)");
    fade.addColorStop(0.14, "rgba(255,255,255,0.22)");
    fade.addColorStop(0.26, "rgba(255,255,255,0.58)");
    fade.addColorStop(0.4, "rgba(255,255,255,0.82)");
    fade.addColorStop(0.76, "rgba(255,255,255,0.74)");
    fade.addColorStop(0.9, "rgba(255,255,255,0.22)");
    fade.addColorStop(1, "rgba(255,255,255,0)");
    ctx.globalCompositeOperation = "destination-in";
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 64, 128);
    ctx.globalCompositeOperation = "source-over";
    for (let i = 0; i < 18; i++) {
      const x = 8 + (i * 11) % 48;
      const grd = ctx.createLinearGradient(x, 8, x, 120);
      grd.addColorStop(0, "rgba(255,255,255,0)");
      grd.addColorStop(0.2, `rgba(255,255,255,${0.16 + (i % 3) * 0.06})`);
      grd.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grd;
      ctx.fillRect(x, 8, 1.4, 112);
    }
    fallMap = new THREE.CanvasTexture(c);
    fallMap.wrapS = THREE.ClampToEdgeWrapping;
    fallMap.wrapT = THREE.ClampToEdgeWrapping;
  }
  const map = fallMap.clone();
  map.needsUpdate = true;
  map.flipY = false;
  return new THREE.MeshBasicMaterial({
    map, color: "#ffffff", transparent: true, opacity: 0.96, side: THREE.DoubleSide, depthWrite: false, alphaTest: 0.01,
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
