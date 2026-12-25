import * as THREE from "three";
import { hashId } from "./geo";
import { MeshBuf } from "./meshbuf";
import type { OsmBuilding } from "./osm";
import { roofTexture, wallTexture, type WallKind } from "./textures";

export interface BuiltBuilding {
  group: THREE.Group;
  footprint: Array<{ x: number; z: number }>;
  glass: THREE.Mesh[];
}

type LocalPt = { x: number; z: number; y: number };

const wallCache = new Map<string, THREE.MeshStandardMaterial>();
const roofCache = new Map<string, THREE.MeshStandardMaterial>();

export function buildOsmBuilding(
  b: OsmBuilding,
  pts: LocalPt[],
  night: boolean,
  detail: boolean,
): BuiltBuilding | null {
  if (pts.length < 4) return null;
  const ring = close(pts);
  const hero = heroOf(b);
  const height = hero === "hotel" ? 14.2 : hero === "wills" ? 10.4 : buildingHeight(b);
  const kind = hero === "hotel" || hero === "wills" ? "brick" : wallKind(b);
  const commercial = hero === "hotel" || hero === "wills" || isShop(b) || nearSquare(ring);
  const base = Math.min(...ring.map((p) => p.y));
  const group = new THREE.Group();
  const glassMeshes: THREE.Mesh[] = [];

  const walls = new MeshBuf();
  const trim = new MeshBuf();
  const glass = new MeshBuf();
  const dark = new MeshBuf();
  const shutters = new MeshBuf();
  const awnings = new MeshBuf();

  for (let i = 0; i < ring.length - 1; i++) {
    addWall(walls, ring[i], ring[i + 1], base, height);
    addFoundation(trim, ring[i], ring[i + 1], base);
    addCornice(trim, ring[i], ring[i + 1], base + height, hero === "hotel" || hero === "wills");
    if (detail) {
      addFacadeOpenings({
        a: ring[i],
        b: ring[i + 1],
        base,
        height,
        commercial: commercial && i === longestEdge(ring),
        shuttersOn: hero === "wills" || (!commercial && hashId(b.id) > 0.45),
        arched: hero === "hotel",
        trim,
        glass,
        dark,
        shutters,
        awnings,
        seed: b.id + i * 13,
      });
    }
  }

  const wallMesh = walls.mesh(wallMat(kind));
  if (wallMesh) group.add(wallMesh);
  const trimMesh = trim.mesh(trimMat());
  if (trimMesh) group.add(trimMesh);
  const darkMesh = dark.mesh(darkMat());
  if (darkMesh) group.add(darkMesh);
  const glassMesh = glass.mesh(glassMat(night), false, false);
  if (glassMesh) {
    group.add(glassMesh);
    glassMeshes.push(glassMesh);
  }
  const shutterMesh = shutters.mesh(shutterMat());
  if (shutterMesh) group.add(shutterMesh);
  const awningMesh = awnings.mesh(awningMat(b.id));
  if (awningMesh) group.add(awningMesh);

  const roof = makeRoof(ring, base + height, b, hero, commercial);
  if (roof) group.add(roof);
  if (hero !== "hotel" && !commercial) {
    const chimney = makeChimney(ring, base + height);
    if (chimney) group.add(chimney);
  }

  const ao = contactShadow(ring, base);
  if (ao) group.add(ao);

  return { group, footprint: ring.map((p) => ({ x: p.x, z: p.z })), glass: glassMeshes };
}

export function setBuildingNight(night: boolean): void {
  for (const mat of wallCache.values()) {
    void mat;
  }
  glassNight = night;
}

let glassNight = false;

function addWall(buf: MeshBuf, a: LocalPt, b: LocalPt, base: number, height: number): void {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  if (len < 0.4) return;
  const rot = Math.atan2(b.x - a.x, b.z - a.z);
  buf.addBox((a.x + b.x) / 2, base + height / 2, (a.z + b.z) / 2, len, height, 0.28, rot);
}

function addFoundation(buf: MeshBuf, a: LocalPt, b: LocalPt, base: number): void {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  if (len < 0.4) return;
  const rot = Math.atan2(b.x - a.x, b.z - a.z);
  buf.addBox((a.x + b.x) / 2, base + 0.28, (a.z + b.z) / 2, len + 0.08, 0.56, 0.4, rot);
}

function addCornice(buf: MeshBuf, a: LocalPt, b: LocalPt, top: number, fancy: boolean): void {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  if (len < 0.4) return;
  const rot = Math.atan2(b.x - a.x, b.z - a.z);
  buf.addBox((a.x + b.x) / 2, top + 0.12, (a.z + b.z) / 2, len + 0.2, fancy ? 0.38 : 0.22, 0.48, rot);
}

function addFacadeOpenings(opts: {
  a: LocalPt;
  b: LocalPt;
  base: number;
  height: number;
  commercial: boolean;
  shuttersOn: boolean;
  arched: boolean;
  trim: MeshBuf;
  glass: MeshBuf;
  dark: MeshBuf;
  shutters: MeshBuf;
  awnings: MeshBuf;
  seed: number;
}): void {
  const { a, b, base, height } = opts;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz);
  if (len < 2.4) return;
  const tx = dx / len;
  const tz = dz / len;
  const nx = tz;
  const nz = -tx;
  const rot = Math.atan2(dx, dz);
  const floors = Math.max(1, Math.round(height / 3.15));
  const cols = Math.max(1, Math.floor((len - 1.1) / 2.15));

  if (opts.commercial) {
    const shopW = Math.min(2.4, len * 0.28);
    placeOpening(opts, a, tx, tz, nx, nz, rot, len * 0.5, base + 1.45, shopW, 2.3, true);
    opts.awnings.addBox(
      a.x + tx * len * 0.5 + nx * 0.55,
      base + 2.85,
      a.z + tz * len * 0.5 + nz * 0.55,
      Math.min(len * 0.72, 4.6),
      0.08,
      1.05,
      rot,
    );
    opts.trim.addBox(
      a.x + tx * len * 0.5 + nx * 0.18,
      base + 3.15,
      a.z + tz * len * 0.5 + nz * 0.18,
      Math.min(len * 0.7, 4.2),
      0.42,
      0.08,
      rot,
    );
  }

  for (let floor = opts.commercial ? 1 : 0; floor < floors; floor++) {
    const y = base + 1.15 + floor * 3.05;
    if (y + 1.1 > base + height - 0.35) continue;
    for (let c = 0; c < cols; c++) {
      const along = ((c + 1) / (cols + 1)) * len;
      const h = opts.arched && floor === 0 ? 2.15 : 1.55;
      placeOpening(opts, a, tx, tz, nx, nz, rot, along, y + (opts.commercial ? 0.35 : 0.2), 0.92, h, false);
    }
  }
}

function placeOpening(
  opts: {
    trim: MeshBuf;
    glass: MeshBuf;
    dark: MeshBuf;
    shutters: MeshBuf;
    shuttersOn: boolean;
  },
  a: LocalPt,
  tx: number,
  tz: number,
  nx: number,
  nz: number,
  rot: number,
  along: number,
  y: number,
  w: number,
  h: number,
  storefront: boolean,
): void {
  const x = a.x + tx * along;
  const z = a.z + tz * along;
  opts.dark.addBox(x - nx * 0.04, y, z - nz * 0.04, w, h, 0.22, rot);
  opts.glass.addBox(x + nx * 0.02, y, z + nz * 0.02, w - 0.16, h - 0.16, 0.05, rot);
  opts.trim.addBox(x + nx * 0.18, y - h / 2 - 0.06, z + nz * 0.18, w + 0.22, 0.1, 0.2, rot);
  opts.trim.addBox(x + nx * 0.18, y + h / 2 + 0.07, z + nz * 0.18, w + 0.24, 0.12, 0.18, rot);
  opts.trim.addBox(x + nx * 0.12, y, z + nz * 0.12, 0.05, h - 0.08, 0.05, rot);
  if (!storefront) {
    opts.trim.addBox(x + nx * 0.12, y, z + nz * 0.12, w - 0.1, 0.04, 0.05, rot);
  }
  if (opts.shuttersOn && !storefront) {
    opts.shutters.addBox(x + tx * (w / 2 + 0.16) + nx * 0.14, y, z + tz * (w / 2 + 0.16) + nz * 0.14, 0.22, h, 0.05, rot);
    opts.shutters.addBox(x - tx * (w / 2 + 0.16) + nx * 0.14, y, z - tz * (w / 2 + 0.16) + nz * 0.14, 0.22, h, 0.05, rot);
  }
}

function makeRoof(ring: LocalPt[], top: number, b: OsmBuilding, hero: string, commercial: boolean): THREE.Object3D | null {
  const pts = ring.slice(0, -1);
  if (pts.length < 3) return null;
  if (hero === "hotel" || (commercial && hero !== "wills" && hashId(b.id) > 0.35)) {
    const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, -p.z)));
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, top + 0.08);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, roofMat("slate"));
    mesh.castShadow = true;
    const parapet = new MeshBuf();
    for (let i = 0; i < ring.length - 1; i++) {
      const a = ring[i];
      const c = ring[i + 1];
      const len = Math.hypot(c.x - a.x, c.z - a.z);
      parapet.addBox((a.x + c.x) / 2, top + 0.38, (a.z + c.z) / 2, len, 0.55, 0.22, Math.atan2(c.x - a.x, c.z - a.z));
    }
    const group = new THREE.Group();
    group.add(mesh);
    const p = parapet.mesh(wallMat("brick"));
    if (p) group.add(p);
    return group;
  }

  let cx = 0;
  let cz = 0;
  for (const p of pts) {
    cx += p.x;
    cz += p.z;
  }
  cx /= pts.length;
  cz /= pts.length;
  const peak = top + Math.min(3.6, 2.1 + hashId(b.id) * 0.8);
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const c = pts[(i + 1) % pts.length];
    const ox = (a.x - cx) * 0.08;
    const oz = (a.z - cz) * 0.08;
    const v = i * 3;
    positions.push(a.x + ox, top, a.z + oz, c.x + (c.x - cx) * 0.08, top, c.z + (c.z - cz) * 0.08, cx, peak, cz);
    indices.push(v, v + 1, v + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, roofMat(hashId(b.id) > 0.5 ? "slate" : "shingle"));
  mesh.castShadow = true;
  return mesh;
}

function makeChimney(ring: LocalPt[], top: number): THREE.Mesh | null {
  const p = ring[0];
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.5, 0.55), wallMat("brick"));
  mesh.position.set(p.x * 0.7 + ring[1].x * 0.3, top + 0.9, p.z * 0.7 + ring[1].z * 0.3);
  mesh.castShadow = true;
  return mesh;
}

function contactShadow(ring: LocalPt[], base: number): THREE.Mesh | null {
  const pts = ring.slice(0, -1);
  if (pts.length < 3) return null;
  let cx = 0;
  let cz = 0;
  for (const p of pts) {
    cx += p.x;
    cz += p.z;
  }
  cx /= pts.length;
  cz /= pts.length;
  const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(cx + (p.x - cx) * 1.08, -(cz + (p.z - cz) * 1.08))));
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ color: 0x1a140e, transparent: true, opacity: 0.22, depthWrite: false }),
  );
  mesh.position.y = base + 0.03;
  return mesh;
}

function wallMat(kind: WallKind): THREE.MeshStandardMaterial {
  let mat = wallCache.get(kind);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ map: wallTexture(kind), roughness: 0.78, metalness: 0.02 });
    wallCache.set(kind, mat);
  }
  return mat;
}

function roofMat(kind: "shingle" | "slate"): THREE.MeshStandardMaterial {
  let mat = roofCache.get(kind);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ map: roofTexture(kind), roughness: 0.84, metalness: 0.04 });
    roofCache.set(kind, mat);
  }
  return mat;
}

function trimMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: "#f3eee4", roughness: 0.62, metalness: 0.02 });
}

function darkMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: "#2a241e", roughness: 0.9 });
}

function glassMat(night: boolean): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: night ? "#f0c27a" : "#3d5c6e",
    roughness: 0.12,
    metalness: 0.35,
    emissive: night ? 0xffc27a : 0x1a2830,
    emissiveIntensity: night ? 0.85 : 0.08,
  });
}

function shutterMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: "#2c3330", roughness: 0.7 });
}

function awningMat(id: number): THREE.MeshStandardMaterial {
  const colors = ["#8d2f2a", "#2f4d3a", "#3a4a6a", "#8a6232"];
  return new THREE.MeshStandardMaterial({ color: colors[Math.floor(hashId(id) * colors.length)], roughness: 0.78 });
}

function close(pts: LocalPt[]): LocalPt[] {
  const a = pts[0];
  const b = pts[pts.length - 1];
  return a.x === b.x && a.z === b.z ? pts : [...pts, a];
}

function longestEdge(ring: LocalPt[]): number {
  let best = 0;
  let bestLen = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const len = Math.hypot(ring[i + 1].x - ring[i].x, ring[i + 1].z - ring[i].z);
    if (len > bestLen) {
      bestLen = len;
      best = i;
    }
  }
  return best;
}

function heroOf(b: OsmBuilding): "hotel" | "wills" | "" {
  const n = b.name.toLowerCase();
  if (n.includes("gettysburg hotel") || n.includes("one lincoln")) return "hotel";
  if (n.includes("wills")) return "wills";
  return "";
}

function isShop(b: OsmBuilding): boolean {
  return /retail|commercial|hotel|yes/.test(b.kind) && b.name.length > 0;
}

function nearSquare(ring: LocalPt[]): boolean {
  const p = ring[0];
  return Math.hypot(p.x, p.z) < 140;
}

function buildingHeight(b: OsmBuilding): number {
  if (b.height > 2) return Math.min(22, b.height);
  if (b.levels > 0) return Math.min(22, b.levels * 3.15);
  if (/hotel|apartments/.test(b.kind)) return 12.4;
  if (/church/.test(b.kind)) return 13;
  return 7.4 + hashId(b.id) * 3.2;
}

function wallKind(b: OsmBuilding): WallKind {
  const m = `${b.material} ${b.kind} ${b.name}`.toLowerCase();
  if (/brick/.test(m)) return "brick";
  if (/stone/.test(m)) return "stone";
  if (/wood|clapboard/.test(m)) return "clapboard";
  const h = hashId(b.id);
  if (h < 0.42) return "brick";
  if (h < 0.62) return "painted";
  if (h < 0.84) return "clapboard";
  return "stone";
}

export function refreshGlass(meshes: THREE.Mesh[], night: boolean): void {
  glassNight = night;
  for (const mesh of meshes) {
    const mat = mesh.material as THREE.MeshStandardMaterial;
    mat.color.set(night ? "#f0c27a" : "#8fb4c8");
    mat.emissive.set(night ? 0xffc27a : 0x1a2830);
    mat.emissiveIntensity = night ? 0.85 : 0.08;
  }
}

void glassNight;
