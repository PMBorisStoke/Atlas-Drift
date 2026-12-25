import * as THREE from "three";
import type { Quality, TimeLook } from "./data";
import { loadHeightField, sampleHeight, type HeightField } from "./dem";
import { hashId, makeOrigin, pointInPoly, toLocal, type LocalOrigin } from "./geo";
import { loadOsmAround, type OsmBuilding, type OsmWorld } from "./osm";
import {
  asphaltTexture,
  dirtTexture,
  doorTexture,
  grassTexture,
  roofTexture,
  sidewalkTexture,
  wallTexture,
  waterTexture,
  type WallKind,
} from "./textures";

export class World3D {
  readonly group = new THREE.Group();
  origin: LocalOrigin = makeOrigin(-77.2311, 39.8309);
  field: HeightField | null = null;
  osm: OsmWorld | null = null;
  loadedLng = -77.2311;
  loadedLat = 39.8309;
  private wallMats = new Map<string, THREE.MeshStandardMaterial>();
  private roofMats: THREE.MeshStandardMaterial[] = [];
  private lampLights: THREE.PointLight[] = [];
  private water: THREE.Mesh[] = [];
  private night = false;
  private quality: Quality = "high";
  private footprints: Array<Array<{ x: number; z: number }>> = [];

  async load(lng: number, lat: number, quality: Quality, onStatus?: (s: string) => void): Promise<void> {
    this.quality = quality;
    this.loadedLng = lng;
    this.loadedLat = lat;
    this.origin = makeOrigin(lng, lat);
    onStatus?.("Reading real terrain elevation…");
    const field = await loadHeightField(lng, lat, 1100, 15);
    onStatus?.("Building streets and houses from OpenStreetMap…");
    const osm = clipOsm(await loadOsmAround(lng, lat, 980), lng, lat, 980);
    this.field = field;
    this.osm = osm;
    this.rebuild();
  }

  heightAt(lng: number, lat: number): number {
    if (!this.field) return 0;
    return sampleHeight(this.field, lng, lat);
  }

  blocked(lng: number, lat: number): boolean {
    const p = toLocal(this.origin, lng, lat);
    return this.footprints.some((fp) => pointInPoly(p.x, p.z, fp));
  }

  setLook(look: TimeLook): void {
    this.night = look.sunElev < 2 || look.id === "night" || look.id === "twilight";
    for (const [key, mat] of this.wallMats) {
      const night = key.endsWith("-night");
      mat.emissive.set(this.night && night ? 0xffc27a : 0x000000);
      mat.emissiveIntensity = this.night && night ? 0.55 : 0;
    }
    for (const light of this.lampLights) light.intensity = this.night ? 2.4 : 0;
  }

  update(time: number): void {
    for (const mesh of this.water) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat.map) {
        mat.map.offset.x = time * 0.02;
        mat.map.offset.y = time * 0.015;
      }
    }
  }

  private rebuild(): void {
    while (this.group.children.length) {
      const child = this.group.children[0];
      this.group.remove(child);
    }
    this.lampLights = [];
    this.water = [];
    this.footprints = [];
    this.wallMats.clear();
    if (!this.field || !this.osm) return;
    this.group.add(this.buildTerrain());
    this.group.add(this.buildAreas());
    this.group.add(this.buildRoads());
    this.group.add(this.buildBuildings());
    this.group.add(this.buildTrees());
    this.group.add(this.buildLamps());
    this.group.add(this.buildWalls());
    this.group.add(this.buildLandmarks());
  }

  private ground(lng: number, lat: number): number {
    return this.heightAt(lng, lat);
  }

  private buildTerrain(): THREE.Mesh {
    const field = this.field!;
    const geo = new THREE.PlaneGeometry(1, 1, field.cols - 1, field.rows - 1);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const grass = new THREE.Color("#8fbf62");
    const dirt = new THREE.Color("#9a7d52");
    const rock = new THREE.Color("#b0a89a");
    for (let i = 0; i < pos.count; i++) {
      const col = i % field.cols;
      const row = Math.floor(i / field.cols);
      const lng = field.west + (field.east - field.west) * (col / (field.cols - 1));
      const lat = field.north + (field.south - field.north) * (row / (field.rows - 1));
      const local = toLocal(this.origin, lng, lat);
      const h = field.data[row * field.cols + col];
      pos.setXYZ(i, local.x, h, local.z);
      const hL = field.data[row * field.cols + Math.max(0, col - 1)];
      const hR = field.data[row * field.cols + Math.min(field.cols - 1, col + 1)];
      const slope = Math.abs(hR - hL) + Math.abs(field.data[Math.min(field.rows - 1, row + 1) * field.cols + col] - h);
      const c = slope > 7 ? rock : slope > 3.2 ? dirt : grass;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      map: grassTexture(),
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
      side: THREE.DoubleSide,
      emissive: 0x243818,
      emissiveIntensity: 0.18,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = false;
    return mesh;
  }

  private buildAreas(): THREE.Group {
    const group = new THREE.Group();
    const waterMat = new THREE.MeshStandardMaterial({
      map: waterTexture(),
      color: "#3d8eaa",
      roughness: 0.18,
      metalness: 0.22,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    const parkMat = new THREE.MeshStandardMaterial({ map: grassTexture(), color: "#8fbf62", roughness: 0.95, side: THREE.DoubleSide });
    const dirtMat = new THREE.MeshStandardMaterial({ map: dirtTexture(), roughness: 0.96, side: THREE.DoubleSide });
    for (const area of this.osm!.areas) {
      if (area.kind === "stream") continue;
      const shapePts = area.pts.map(([lng, lat]) => toLocal(this.origin, lng, lat));
      if (shapePts.length < 3) continue;
      const shape = new THREE.Shape(shapePts.map((p) => new THREE.Vector2(p.x, -p.z)));
      const geo = new THREE.ShapeGeometry(shape);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      let avg = 0;
      for (let i = 0; i < pos.count; i++) {
        const lnglat = this.localToLngLat(pos.getX(i), pos.getZ(i));
        const h = this.ground(lnglat.lng, lnglat.lat) + (area.kind === "water" || area.kind === "riverbank" ? 0.08 : 0.04);
        pos.setY(i, h);
        avg += h;
      }
      geo.computeVertexNormals();
      const water = area.kind === "water" || area.kind === "riverbank" || area.kind === "stream";
      const mesh = new THREE.Mesh(geo, water ? waterMat : area.kind === "farmland" ? dirtMat : parkMat);
      mesh.receiveShadow = true;
      group.add(mesh);
      if (water) this.water.push(mesh);
    }
    return group;
  }

  private buildRoads(): THREE.Group {
    const group = new THREE.Group();
    const asphalt = new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.78, metalness: 0.04, side: THREE.DoubleSide });
    const walk = new THREE.MeshStandardMaterial({ map: sidewalkTexture(), roughness: 0.9, side: THREE.DoubleSide });
    const maxRoads = this.quality === "balanced" ? 420 : 900;
    let drawn = 0;
    for (const road of this.osm!.roads) {
      if (drawn++ > maxRoads) break;
      const width = roadWidth(road.kind);
      if (width <= 0) continue;
      const ribbon = this.ribbon(road.pts, width, 0.07);
      if (ribbon) {
        const mesh = new THREE.Mesh(ribbon, asphalt);
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      if (width >= 6 && road.kind !== "service") {
        const left = this.ribbon(road.pts, 1.5, 0.09, width / 2 + 0.85);
        const right = this.ribbon(road.pts, 1.5, 0.09, -(width / 2 + 0.85));
        if (left) group.add(new THREE.Mesh(left, walk));
        if (right) group.add(new THREE.Mesh(right, walk));
      }
    }
    return group;
  }

  private ribbon(pts: [number, number][], width: number, lift: number, offset = 0): THREE.BufferGeometry | null {
    if (pts.length < 2) return null;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const local = pts.map(([lng, lat]) => {
      const p = toLocal(this.origin, lng, lat);
      return { ...p, y: this.ground(lng, lat) + lift, lng, lat };
    });
    let dist = 0;
    for (let i = 0; i < local.length; i++) {
      const prev = local[Math.max(0, i - 1)];
      const next = local[Math.min(local.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      const cx = local[i].x + nx * offset;
      const cz = local[i].z + nz * offset;
      positions.push(cx + nx * width * 0.5, local[i].y, cz + nz * width * 0.5);
      positions.push(cx - nx * width * 0.5, local[i].y, cz - nz * width * 0.5);
      if (i > 0) dist += Math.hypot(local[i].x - local[i - 1].x, local[i].z - local[i - 1].z);
      uvs.push(0, dist / 8, 1, dist / 8);
      if (i < local.length - 1) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private buildBuildings(): THREE.Group {
    const group = new THREE.Group();
    const doorMat = new THREE.MeshStandardMaterial({ map: doorTexture(), roughness: 0.7 });
    const limit = this.quality === "balanced" ? 280 : 520;
    this.osm!.buildings.slice(0, limit).forEach((b) => {
      const mesh = this.makeBuilding(b, doorMat);
      if (mesh) group.add(mesh);
    });
    return group;
  }

  private makeBuilding(b: OsmBuilding, doorMat: THREE.Material): THREE.Group | null {
    const pts = closeRing(b.pts).map(([lng, lat]) => {
      const p = toLocal(this.origin, lng, lat);
      return { ...p, lng, lat, y: this.ground(lng, lat) };
    });
    if (pts.length < 4) return null;
    this.footprints.push(pts.map((p) => ({ x: p.x, z: p.z })));
    const height = buildingHeight(b);
    const kind = wallKind(b);
    const wall = this.wallMaterial(kind);
    const group = new THREE.Group();
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let v = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const c = pts[i + 1];
      const len = Math.hypot(c.x - a.x, c.z - a.z);
      positions.push(a.x, a.y, a.z, c.x, c.y, c.z, c.x, c.y + height, c.z, a.x, a.y + height, a.z);
      uvs.push(0, 0, len / 4, 0, len / 4, height / 4, 0, height / 4);
      indices.push(v, v + 1, v + 2, v, v + 2, v + 3);
      v += 4;
    }
    const walls = new THREE.BufferGeometry();
    walls.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    walls.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    walls.setIndex(indices);
    walls.computeVertexNormals();
    const wallMesh = new THREE.Mesh(walls, wall);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    group.add(wallMesh);

    const roof = this.makeRoof(pts, height, b);
    if (roof) group.add(roof);

    const doorAt = pts[0];
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 2.15), doorMat);
    const next = pts[1];
    const ang = Math.atan2(next.x - doorAt.x, next.z - doorAt.z);
    door.position.set((doorAt.x + next.x) / 2, doorAt.y + 1.1, (doorAt.z + next.z) / 2);
    door.rotation.y = ang;
    group.add(door);
    return group;
  }

  private makeRoof(pts: Array<{ x: number; y: number; z: number }>, height: number, b: OsmBuilding): THREE.Mesh | null {
    const ring = pts.slice(0, -1);
    if (ring.length < 3) return null;
    const commercial = /retail|commercial|industrial|warehouse|church|cathedral|civic|hospital|school/.test(b.kind);
    const base = Math.min(...ring.map((p) => p.y)) + height;
    if (commercial || hashId(b.id) > 0.72) {
      const shape = new THREE.Shape(ring.map((p) => new THREE.Vector2(p.x, -p.z)));
      const geo = new THREE.ShapeGeometry(shape);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setY(i, base + 0.12);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, this.roofMaterial(b.id));
      mesh.castShadow = true;
      return mesh;
    }
    let cx = 0;
    let cz = 0;
    for (const p of ring) {
      cx += p.x;
      cz += p.z;
    }
    cx /= ring.length;
    cz /= ring.length;
    const peak = base + Math.min(4.2, 1.8 + height * 0.18);
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const c = ring[(i + 1) % ring.length];
      const v = i * 3;
      positions.push(a.x, base, a.z, c.x, base, c.z, cx, peak, cz);
      uvs.push(0, 0, 1, 0, 0.5, 1);
      indices.push(v, v + 1, v + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.roofMaterial(b.id));
    mesh.castShadow = true;
    return mesh;
  }

  private wallMaterial(kind: WallKind): THREE.MeshStandardMaterial {
    const key = `${kind}-${this.night ? "night" : "day"}`;
    let mat = this.wallMats.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        map: wallTexture(kind, this.night),
        roughness: 0.74,
        metalness: 0.02,
        emissive: this.night ? 0xffc27a : 0x000000,
        emissiveIntensity: this.night ? 0.35 : 0,
      });
      this.wallMats.set(key, mat);
    }
    return mat;
  }

  private roofMaterial(id: number): THREE.MeshStandardMaterial {
    if (!this.roofMats.length) {
      this.roofMats = [
        new THREE.MeshStandardMaterial({ map: roofTexture("shingle"), roughness: 0.86 }),
        new THREE.MeshStandardMaterial({ map: roofTexture("slate"), roughness: 0.8 }),
      ];
    }
    return this.roofMats[hashId(id) > 0.5 ? 1 : 0];
  }

  private buildTrees(): THREE.Group {
    const group = new THREE.Group();
    const trunk = new THREE.MeshStandardMaterial({ color: "#5a3b24", roughness: 0.95 });
    const leaf = new THREE.MeshStandardMaterial({ color: "#2f6a32", roughness: 0.88 });
    const pine = new THREE.MeshStandardMaterial({ color: "#1f4d2c", roughness: 0.9 });
    const spots: Array<{ lng: number; lat: number; pine: boolean }> = this.osm!.trees.map(([lng, lat]) => ({ lng, lat, pine: false }));
    for (const area of this.osm!.areas) {
      if (!/wood|forest|park|cemetery|grass|scrub/.test(area.kind)) continue;
      const count = this.quality === "balanced" ? 10 : 22;
      for (let i = 0; i < count; i++) {
        const p = area.pts[Math.floor(hashId(area.id + i * 17) * area.pts.length)];
        spots.push({ lng: p[0] + (hashId(area.id + i) - 0.5) * 0.0007, lat: p[1] + (hashId(area.id + i * 3) - 0.5) * 0.0007, pine: hashId(area.id + i) > 0.62 });
      }
    }
    const yardCount = this.quality === "balanced" ? 40 : 90;
    for (let i = 0; i < Math.min(yardCount, this.osm!.buildings.length); i++) {
      const b = this.osm!.buildings[i];
      const p = b.pts[0];
      spots.push({ lng: p[0] + 0.00012, lat: p[1] + 0.0001, pine: hashId(b.id) > 0.7 });
    }
    const max = this.quality === "ultra" ? 260 : this.quality === "high" ? 180 : 90;
    spots.slice(0, max).forEach((s, i) => {
      const local = toLocal(this.origin, s.lng, s.lat);
      if (this.blocked(s.lng, s.lat)) return;
      const y = this.ground(s.lng, s.lat);
      const tree = new THREE.Group();
      const h = 3.4 + hashId(i + 9) * 3.2;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, h * 0.45, 6), trunk);
      stem.position.y = h * 0.22;
      tree.add(stem);
      if (s.pine) {
        const crown = new THREE.Mesh(new THREE.ConeGeometry(1.3, h * 0.8, 7), pine);
        crown.position.y = h * 0.62;
        tree.add(crown);
      } else {
        const crown = new THREE.Mesh(new THREE.SphereGeometry(1.35 + hashId(i) * 0.5, 8, 6), leaf);
        crown.position.y = h * 0.7;
        crown.scale.y = 0.85;
        tree.add(crown);
      }
      tree.position.set(local.x, y, local.z);
      tree.traverse((o) => {
        o.castShadow = this.quality !== "balanced";
      });
      group.add(tree);
    });
    return group;
  }

  private buildLamps(): THREE.Group {
    const group = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: "#2a2d32", metalness: 0.4, roughness: 0.45 });
    const bulbMat = new THREE.MeshStandardMaterial({ color: "#ffe6b0", emissive: "#ffcc77", emissiveIntensity: 0.8 });
    let placed = 0;
    const max = this.quality === "balanced" ? 24 : 48;
    for (const road of this.osm!.roads) {
      if (!/primary|secondary|tertiary|residential/.test(road.kind)) continue;
      for (let i = 0; i < road.pts.length; i += 3) {
        if (placed >= max) return group;
        const [lng, lat] = road.pts[i];
        const local = toLocal(this.origin, lng, lat);
        const y = this.ground(lng, lat);
        const lamp = new THREE.Group();
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.4, 6), poleMat);
        pole.position.y = 2.2;
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), bulbMat);
        bulb.position.y = 4.35;
        lamp.add(pole, bulb);
        lamp.position.set(local.x + 3.2, y, local.z);
        group.add(lamp);
        if (placed < 8) {
          const light = new THREE.PointLight(0xffc98a, 0, 18, 2);
          light.position.set(local.x + 3.2, y + 4.2, local.z);
          this.lampLights.push(light);
          group.add(light);
        }
        placed++;
      }
    }
    return group;
  }

  private buildWalls(): THREE.Group {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: "#8d8680", roughness: 0.9 });
    for (const wall of this.osm!.walls ?? []) {
      if (wall.pts.length < 2) continue;
      for (let i = 0; i < wall.pts.length - 1; i++) {
        const a = wall.pts[i];
        const b = wall.pts[i + 1];
        const pa = toLocal(this.origin, a[0], a[1]);
        const pb = toLocal(this.origin, b[0], b[1]);
        const len = Math.hypot(pb.x - pa.x, pb.z - pa.z);
        if (len < 0.6) continue;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, 1.05, 0.42), mat);
        const y = (this.ground(a[0], a[1]) + this.ground(b[0], b[1])) / 2 + 0.52;
        mesh.position.set((pa.x + pb.x) / 2, y, (pa.z + pb.z) / 2);
        mesh.rotation.y = Math.atan2(pb.x - pa.x, pb.z - pa.z);
        mesh.castShadow = this.quality !== "balanced";
        mesh.receiveShadow = true;
        group.add(mesh);
      }
    }
    return group;
  }

  private buildLandmarks(): THREE.Group {
    const group = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: "#b7b1a6", roughness: 0.78 });
    const granite = new THREE.MeshStandardMaterial({ color: "#8d8680", roughness: 0.84 });
    const add = (lng: number, lat: number, mesh: THREE.Object3D) => {
      const p = toLocal(this.origin, lng, lat);
      mesh.position.set(p.x, this.ground(lng, lat), p.z);
      group.add(mesh);
    };
    const square = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 8.2, 0.35, 8), stone);
    square.position.y = 0.18;
    add(-77.2311, 39.8309, square);

    const memorial = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(16, 1.2, 10), stone);
    base.position.y = 0.6;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(4.2, 12, 4.2), stone);
    shaft.position.y = 7.2;
    memorial.add(base, shaft);
    add(-77.2353, 39.8077, memorial);

    const soldiers = new THREE.Group();
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 2.2, 16), stone);
    drum.position.y = 1.1;
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 11, 12), stone);
    column.position.y = 7.6;
    soldiers.add(drum, column);
    add(-77.2314, 39.8197, soldiers);

    for (let i = 0; i < 14; i++) {
      const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1 + hashId(i + 40) * 1.6, 0), granite);
      const lng = -77.2365 + (hashId(i + 2) - 0.5) * 0.0014;
      const lat = 39.7918 + (hashId(i + 8) - 0.5) * 0.0012;
      boulder.position.y = 0.7;
      add(lng, lat, boulder);
    }
    return group;
  }

  private localToLngLat(x: number, z: number): { lng: number; lat: number } {
    return {
      lng: this.origin.lng + x / this.origin.metersPerDegLng,
      lat: this.origin.lat - z / 111320,
    };
  }
}

function closeRing(pts: [number, number][]): [number, number][] {
  if (!pts.length) return pts;
  const a = pts[0];
  const b = pts[pts.length - 1];
  return a[0] === b[0] && a[1] === b[1] ? pts : [...pts, a];
}

function buildingHeight(b: OsmBuilding): number {
  if (b.height > 2) return Math.min(48, b.height);
  if (b.levels > 0) return Math.min(48, b.levels * 3.15);
  if (/apartments|hotel|commercial|retail/.test(b.kind)) return 11;
  if (/church|cathedral/.test(b.kind)) return 14;
  return 7.2;
}

function wallKind(b: OsmBuilding): WallKind {
  const m = `${b.material} ${b.kind}`.toLowerCase();
  if (/brick/.test(m)) return "brick";
  if (/stone|granite|limestone/.test(m)) return "stone";
  if (/stucco|plaster|concrete/.test(m)) return "stucco";
  if (/wood|clapboard|timber/.test(m)) return "clapboard";
  const h = hashId(b.id);
  if (h < 0.52) return "brick";
  if (h < 0.8) return "clapboard";
  if (h < 0.93) return "stone";
  return "stucco";
}

function clipOsm(osm: OsmWorld, lng: number, lat: number, radiusM: number): OsmWorld {
  const near = (pts: [number, number][]) =>
    pts.some(([x, y]) => Math.hypot((x - lng) * 85000, (y - lat) * 111320) < radiusM);
  return {
    buildings: osm.buildings.filter((b) => near(b.pts)),
    roads: osm.roads.filter((r) => near(r.pts)),
    areas: osm.areas.filter((a) => near(a.pts)),
    trees: osm.trees.filter(([x, y]) => Math.hypot((x - lng) * 85000, (y - lat) * 111320) < radiusM),
    walls: (osm.walls ?? []).filter((w) => near(w.pts)),
  };
}

function roadWidth(kind: string): number {
  if (/motorway|trunk/.test(kind)) return 12;
  if (/primary/.test(kind)) return 10;
  if (/secondary/.test(kind)) return 8.5;
  if (/tertiary/.test(kind)) return 7.4;
  if (/residential|unclassified|living/.test(kind)) return 6.4;
  if (/service/.test(kind)) return 4.2;
  if (/footway|path|steps|pedestrian/.test(kind)) return 1.8;
  return 5.2;
}
