import * as THREE from "three";
import { buildOsmBuilding, refreshGlass } from "./buildings";
import type { Quality, TimeLook } from "./data";
import { loadHeightField, sampleHeight, type HeightField } from "./dem";
import { hashId, makeOrigin, pointInPoly, toLocal, type LocalOrigin } from "./geo";
import { MeshBuf } from "./meshbuf";
import { loadOsmAround, type OsmWorld } from "./osm";
import { asphaltTexture, brickWalkTexture, concreteWalkTexture, dirtTexture, grassTexture, waterTexture } from "./textures";

export class World3D {
  readonly group = new THREE.Group();
  origin: LocalOrigin = makeOrigin(-77.2311, 39.8309);
  field: HeightField | null = null;
  osm: OsmWorld | null = null;
  loadedLng = -77.2311;
  loadedLat = 39.8309;
  private lampLights: THREE.PointLight[] = [];
  private water: THREE.Mesh[] = [];
  private glass: THREE.Mesh[] = [];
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
    refreshGlass(this.glass, this.night);
    for (const light of this.lampLights) light.intensity = this.night ? 2.8 : 0;
  }

  update(time: number): void {
    for (const mesh of this.water) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat.map) {
        mat.map.offset.x = time * 0.015;
        mat.map.offset.y = time * 0.01;
      }
    }
  }

  private rebuild(): void {
    while (this.group.children.length) this.group.remove(this.group.children[0]);
    this.lampLights = [];
    this.water = [];
    this.glass = [];
    this.footprints = [];
    if (!this.field || !this.osm) return;
    this.group.add(this.buildTerrain());
    this.group.add(this.buildAreas());
    this.group.add(this.buildRoads());
    this.group.add(this.buildLincolnSquare());
    this.group.add(this.buildBuildings());
    this.group.add(this.buildTrees());
    this.group.add(this.buildLamps());
    this.group.add(this.buildWalls());
    this.group.add(this.buildFences());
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
    const grass = new THREE.Color("#7eae58");
    const dirt = new THREE.Color("#9a7d52");
    const rock = new THREE.Color("#b7b0a4");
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
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ map: grassTexture(), vertexColors: true, roughness: 0.94, metalness: 0.0, side: THREE.DoubleSide }),
    );
    mesh.receiveShadow = true;
    return mesh;
  }

  private buildAreas(): THREE.Group {
    const group = new THREE.Group();
    const waterMat = new THREE.MeshStandardMaterial({ map: waterTexture(), color: "#4d8eaa", roughness: 0.16, metalness: 0.18, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    const parkMat = new THREE.MeshStandardMaterial({ map: grassTexture(), color: "#86b45c", roughness: 0.95, side: THREE.DoubleSide });
    const dirtMat = new THREE.MeshStandardMaterial({ map: dirtTexture(), roughness: 0.96, side: THREE.DoubleSide });
    for (const area of this.osm!.areas) {
      if (area.kind === "stream") continue;
      const shapePts = area.pts.map(([lng, lat]) => toLocal(this.origin, lng, lat));
      if (shapePts.length < 3) continue;
      const shape = new THREE.Shape(shapePts.map((p) => new THREE.Vector2(p.x, -p.z)));
      const geo = new THREE.ShapeGeometry(shape);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const lnglat = this.localToLngLat(pos.getX(i), pos.getZ(i));
        pos.setY(i, this.ground(lnglat.lng, lnglat.lat) + (area.kind === "water" || area.kind === "riverbank" ? 0.06 : 0.03));
      }
      geo.computeVertexNormals();
      const water = area.kind === "water" || area.kind === "riverbank";
      const mesh = new THREE.Mesh(geo, water ? waterMat : area.kind === "farmland" ? dirtMat : parkMat);
      mesh.receiveShadow = true;
      group.add(mesh);
      if (water) this.water.push(mesh);
    }
    return group;
  }

  private buildRoads(): THREE.Group {
    const group = new THREE.Group();
    const asphalt = new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.86, metalness: 0.02, side: THREE.DoubleSide });
    const brick = new THREE.MeshStandardMaterial({ map: brickWalkTexture(), roughness: 0.88, side: THREE.DoubleSide });
    const concrete = new THREE.MeshStandardMaterial({ map: concreteWalkTexture(), roughness: 0.9, side: THREE.DoubleSide });
    const curbMat = new THREE.MeshStandardMaterial({ color: "#b7b1a6", roughness: 0.82 });
    const paint = new THREE.MeshStandardMaterial({ color: "#efe6c8", roughness: 0.7 });
    const maxRoads = this.quality === "balanced" ? 380 : 820;
    let drawn = 0;
    for (const road of this.osm!.roads) {
      if (drawn++ > maxRoads) break;
      const width = roadWidth(road.kind);
      if (width <= 0) continue;
      const street = width >= 5.5;
      const ribbon = this.ribbon(road.pts, width, 0.05, 0, true);
      if (ribbon) {
        const mesh = new THREE.Mesh(ribbon, asphalt);
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      if (street) {
        const walkW = 2.15;
        const curbOff = width / 2 + 0.1;
        const walkOff = width / 2 + 0.1 + walkW / 2;
        for (const side of [1, -1]) {
          const curb = this.curb(road.pts, side * curbOff);
          if (curb) group.add(curb);
          const walk = this.ribbon(road.pts, walkW, 0.17, side * walkOff, false);
          if (walk) {
            const mesh = new THREE.Mesh(walk, road.kind === "primary" || road.kind === "secondary" || nearDowntown(road.pts) ? brick : concrete);
            mesh.receiveShadow = true;
            group.add(mesh);
          }
        }
        const line = this.ribbon(road.pts, 0.12, 0.07, 0, false);
        if (line) group.add(new THREE.Mesh(line, paint));
        this.addCrosswalks(group, road.pts, width, paint);
      }
    }
    void curbMat;
    return group;
  }

  private curb(pts: [number, number][], offset: number): THREE.Mesh | null {
    const buf = new MeshBuf();
    const local = pts.map(([lng, lat]) => {
      const p = toLocal(this.origin, lng, lat);
      return { ...p, y: this.ground(lng, lat) };
    });
    for (let i = 0; i < local.length - 1; i++) {
      const a = local[i];
      const b = local[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.4) continue;
      const nx = -dz / len;
      const nz = dx / len;
      const rot = Math.atan2(dx, dz);
      buf.addBox((a.x + b.x) / 2 + nx * offset, (a.y + b.y) / 2 + 0.1, (a.z + b.z) / 2 + nz * offset, len, 0.2, 0.24, rot);
    }
    return buf.mesh(new THREE.MeshStandardMaterial({ color: "#d8d2c6", roughness: 0.72 }));
  }

  private addCrosswalks(group: THREE.Group, pts: [number, number][], width: number, paint: THREE.Material): void {
    if (pts.length < 2) return;
    const ends = [pts[0], pts[pts.length - 1]];
    for (const end of ends) {
      const local = toLocal(this.origin, end[0], end[1]);
      if (Math.hypot(local.x, local.z) > 220 && this.quality === "balanced") continue;
      const next = end === pts[0] ? pts[1] : pts[pts.length - 2];
      const b = toLocal(this.origin, next[0], next[1]);
      const dx = local.x - b.x;
      const dz = local.z - b.z;
      const len = Math.hypot(dx, dz) || 1;
      const rot = Math.atan2(dx, dz);
      const y = this.ground(end[0], end[1]) + 0.075;
      for (let i = -2; i <= 2; i++) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.02, width * 0.82), paint);
        stripe.position.set(local.x + (dx / len) * i * 0.55, y, local.z + (dz / len) * i * 0.55);
        stripe.rotation.y = rot;
        group.add(stripe);
      }
    }
  }

  private ribbon(pts: [number, number][], width: number, lift: number, offset: number, crown: boolean): THREE.BufferGeometry | null {
    if (pts.length < 2) return null;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const local = pts.map(([lng, lat]) => {
      const p = toLocal(this.origin, lng, lat);
      return { ...p, y: this.ground(lng, lat) + lift };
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
      const yEdge = local[i].y;
      const yMid = crown ? local[i].y + 0.04 : local[i].y;
      positions.push(cx + nx * width * 0.5, yEdge, cz + nz * width * 0.5);
      positions.push(cx, yMid, cz);
      positions.push(cx - nx * width * 0.5, yEdge, cz - nz * width * 0.5);
      if (i > 0) dist += Math.hypot(local[i].x - local[i - 1].x, local[i].z - local[i - 1].z);
      uvs.push(0, dist / 6, 0.5, dist / 6, 1, dist / 6);
      if (i < local.length - 1) {
        const a = i * 3;
        indices.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private buildLincolnSquare(): THREE.Group {
    const group = new THREE.Group();
    const center = toLocal(this.origin, -77.2311, 39.8309);
    if (Math.hypot(center.x, center.z) > 900) return group;
    const y = this.ground(-77.2311, 39.8309);
    const brick = new THREE.MeshStandardMaterial({ map: brickWalkTexture(), roughness: 0.86 });
    const island = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, 0.22, 40), brick);
    island.position.set(center.x, y + 0.16, center.z);
    island.receiveShadow = true;
    group.add(island);
    const ring = new THREE.Mesh(new THREE.RingGeometry(11.5, 16.5, 48), brick);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(center.x, y + 0.18, center.z);
    ring.receiveShadow = true;
    group.add(ring);
    const iron = new THREE.MeshStandardMaterial({ color: "#1c1e22", metalness: 0.55, roughness: 0.38 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      group.add(this.ironLamp(center.x + Math.cos(a) * 9.4, y, center.z + Math.sin(a) * 9.4, iron));
      if (i % 2 === 0) group.add(this.bench(center.x + Math.cos(a) * 5.2, y + 0.22, center.z + Math.sin(a) * 5.2, a));
      group.add(this.shadeTree(center.x + Math.cos(a + 0.4) * 6.1, y + 0.2, center.z + Math.sin(a + 0.4) * 6.1, 1.15));
    }
    return group;
  }

  private buildBuildings(): THREE.Group {
    const group = new THREE.Group();
    const limit = this.quality === "balanced" ? 240 : 460;
    const detail = this.quality !== "balanced";
    for (const b of this.osm!.buildings.slice(0, limit)) {
      if (nearLandmark(b.pts)) continue;
      const pts = b.pts.map(([lng, lat]) => {
        const p = toLocal(this.origin, lng, lat);
        return { ...p, y: this.ground(lng, lat) };
      });
      const built = buildOsmBuilding(b, pts, this.night, detail || b.name.length > 0);
      if (!built) continue;
      this.footprints.push(built.footprint);
      this.glass.push(...built.glass);
      group.add(built.group);
    }
    return group;
  }

  private buildTrees(): THREE.Group {
    const group = new THREE.Group();
    const spots: Array<{ lng: number; lat: number }> = this.osm!.trees.map(([lng, lat]) => ({ lng, lat }));
    for (const area of this.osm!.areas) {
      if (!/wood|forest|park|cemetery|grass|scrub/.test(area.kind)) continue;
      const count = this.quality === "balanced" ? 8 : 16;
      for (let i = 0; i < count; i++) {
        const p = area.pts[Math.floor(hashId(area.id + i * 17) * area.pts.length)];
        spots.push({ lng: p[0] + (hashId(area.id + i) - 0.5) * 0.0006, lat: p[1] + (hashId(area.id + i * 3) - 0.5) * 0.0006 });
      }
    }
    const max = this.quality === "ultra" ? 220 : this.quality === "high" ? 150 : 70;
    spots.slice(0, max).forEach((s, i) => {
      if (this.blocked(s.lng, s.lat)) return;
      const local = toLocal(this.origin, s.lng, s.lat);
      group.add(this.shadeTree(local.x, this.ground(s.lng, s.lat), local.z, 0.85 + hashId(i + 4) * 0.5));
    });
    return group;
  }

  private shadeTree(x: number, y: number, z: number, scale: number): THREE.Group {
    const tree = new THREE.Group();
    const trunk = new THREE.MeshStandardMaterial({ color: "#6a4630", roughness: 0.92 });
    const leafA = new THREE.MeshStandardMaterial({ color: "#3f7a3a", roughness: 0.86 });
    const leafB = new THREE.MeshStandardMaterial({ color: "#5b9444", roughness: 0.84 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * scale, 0.2 * scale, 2.2 * scale, 7), trunk);
    stem.position.y = 1.1 * scale;
    tree.add(stem);
    const clusters = [
      [0, 2.7, 0, 1.35],
      [0.95, 3.05, 0.25, 1.05],
      [-0.9, 2.95, -0.2, 1.1],
      [0.2, 3.7, -0.7, 0.95],
      [-0.25, 3.55, 0.8, 0.9],
      [0.55, 3.35, 0.7, 0.8],
      [-0.6, 3.4, -0.65, 0.82],
    ];
    clusters.forEach((c, i) => {
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(c[3] * scale, 1), i % 2 ? leafA : leafB);
      crown.position.set(c[0] * scale, c[1] * scale, c[2] * scale);
      crown.castShadow = this.quality !== "balanced";
      tree.add(crown);
    });
    tree.position.set(x, y, z);
    return tree;
  }

  private ironLamp(x: number, y: number, z: number, iron: THREE.Material): THREE.Group {
    const lamp = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.8, 8), iron);
    pole.position.y = 1.9;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.06), iron);
    arm.position.set(0.28, 3.7, 0);
    const lantern = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.38, 0.28),
      new THREE.MeshStandardMaterial({ color: "#f2d7a2", emissive: "#ffcc77", emissiveIntensity: this.night ? 1.2 : 0.15, roughness: 0.35 }),
    );
    lantern.position.set(0.55, 3.5, 0);
    lamp.add(pole, arm, lantern);
    lamp.position.set(x, y, z);
    if (this.lampLights.length < 10) {
      const light = new THREE.PointLight(0xffc98a, this.night ? 2.8 : 0, 16, 2);
      light.position.set(x, y + 3.5, z);
      this.lampLights.push(light);
      lamp.add(light);
    }
    return lamp;
  }

  private bench(x: number, y: number, z: number, rot: number): THREE.Group {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: "#6b4630", roughness: 0.8 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.42), wood);
    seat.position.y = 0.42;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 0.08), wood);
    back.position.set(0, 0.68, -0.18);
    g.add(seat, back);
    g.position.set(x, y, z);
    g.rotation.y = rot;
    return g;
  }

  private buildLamps(): THREE.Group {
    const group = new THREE.Group();
    const iron = new THREE.MeshStandardMaterial({ color: "#1c1e22", metalness: 0.55, roughness: 0.38 });
    let placed = 0;
    const max = this.quality === "balanced" ? 18 : 36;
    for (const road of this.osm!.roads) {
      if (!/primary|secondary|tertiary|residential/.test(road.kind)) continue;
      for (let i = 0; i < road.pts.length; i += 4) {
        if (placed >= max) return group;
        const [lng, lat] = road.pts[i];
        const local = toLocal(this.origin, lng, lat);
        group.add(this.ironLamp(local.x + 4.1, this.ground(lng, lat), local.z, iron));
        placed++;
      }
    }
    return group;
  }

  private buildWalls(): THREE.Group {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: "#8f877c", roughness: 0.92 });
    for (const wall of this.osm!.walls ?? []) {
      for (let i = 0; i < wall.pts.length - 1; i++) {
        const a = wall.pts[i];
        const b = wall.pts[i + 1];
        const pa = toLocal(this.origin, a[0], a[1]);
        const pb = toLocal(this.origin, b[0], b[1]);
        const len = Math.hypot(pb.x - pa.x, pb.z - pa.z);
        if (len < 0.6) continue;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, 0.95, 0.46), mat);
        mesh.position.set((pa.x + pb.x) / 2, (this.ground(a[0], a[1]) + this.ground(b[0], b[1])) / 2 + 0.48, (pa.z + pb.z) / 2);
        mesh.rotation.y = Math.atan2(pb.x - pa.x, pb.z - pa.z);
        mesh.castShadow = this.quality !== "balanced";
        mesh.receiveShadow = true;
        group.add(mesh);
      }
    }
    return group;
  }

  private buildFences(): THREE.Group {
    const group = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: "#7a5a3a", roughness: 0.88 });
    for (const road of this.osm!.roads) {
      if (!/secondary|tertiary|unclassified/.test(road.kind)) continue;
      const mid = road.pts[Math.floor(road.pts.length / 2)];
      if (!mid || mid[1] > 39.812) continue;
      for (let i = 0; i < road.pts.length - 1; i += 2) {
        const a = road.pts[i];
        const b = road.pts[i + 1];
        const pa = toLocal(this.origin, a[0], a[1]);
        const pb = toLocal(this.origin, b[0], b[1]);
        const len = Math.hypot(pb.x - pa.x, pb.z - pa.z);
        if (len < 1) continue;
        const y = this.ground(a[0], a[1]);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.08), wood);
        rail.position.set((pa.x + pb.x) / 2 + 5.2, y + 0.85, (pa.z + pb.z) / 2);
        rail.rotation.y = Math.atan2(pb.x - pa.x, pb.z - pa.z);
        group.add(rail);
      }
    }
    return group;
  }

  private buildLandmarks(): THREE.Group {
    const group = new THREE.Group();
    const granite = new THREE.MeshStandardMaterial({ color: "#e6e1d6", roughness: 0.62 });
    const stone = new THREE.MeshStandardMaterial({ color: "#cfc8bb", roughness: 0.7 });
    const bronze = new THREE.MeshStandardMaterial({ color: "#6d7a62", metalness: 0.45, roughness: 0.4 });
    const rock = new THREE.MeshStandardMaterial({ color: "#8d8680", roughness: 0.9 });
    const add = (lng: number, lat: number, obj: THREE.Object3D) => {
      const p = toLocal(this.origin, lng, lat);
      if (Math.hypot(p.x, p.z) > 1200) return;
      obj.position.set(p.x, this.ground(lng, lat), p.z);
      group.add(obj);
    };

    const memorial = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(18, 1.4, 18), stone);
    base.position.y = 0.7;
    memorial.add(base);
    for (const [x, z, ry] of [[0, 8.2, 0], [0, -8.2, 0], [8.2, 0, Math.PI / 2], [-8.2, 0, Math.PI / 2]] as const) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.38, 8, 16, Math.PI), granite);
      arch.position.set(x, 4.4, z);
      arch.rotation.y = ry;
      memorial.add(arch);
      const pierL = new THREE.Mesh(new THREE.BoxGeometry(0.7, 5.2, 0.7), granite);
      pierL.position.set(x + (ry ? 0 : -2.3), 2.6, z + (ry ? -2.3 : 0));
      const pierR = pierL.clone();
      pierR.position.set(x + (ry ? 0 : 2.3), 2.6, z + (ry ? 2.3 : 0));
      memorial.add(pierL, pierR);
    }
    const dome = new THREE.Mesh(new THREE.SphereGeometry(4.2, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), granite);
    dome.position.y = 7.2;
    const victory = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.2, 8), bronze);
    victory.position.y = 12.2;
    memorial.add(dome, victory);
    memorial.traverse((o) => {
      o.castShadow = true;
    });
    add(-77.2353, 39.8077, memorial);

    const soldiers = new THREE.Group();
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.2, 2.4, 16), stone);
    pedestal.position.y = 1.2;
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 14.5, 16), granite);
    column.position.y = 9.6;
    soldiers.add(pedestal, column);
    for (let i = 0; i < 4; i++) {
      const fig = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.1, 4, 8), bronze);
      const a = (i / 4) * Math.PI * 2;
      fig.position.set(Math.cos(a) * 2.5, 2.6, Math.sin(a) * 2.5);
      soldiers.add(fig);
    }
    const wall = new THREE.Mesh(new THREE.TorusGeometry(9.5, 0.22, 6, 28), stone);
    wall.rotation.x = Math.PI / 2;
    wall.position.y = 0.35;
    soldiers.add(wall);
    add(-77.2314, 39.8197, soldiers);

    const lrt = toLocal(this.origin, -77.23635, 39.79215);
    if (Math.hypot(lrt.x, lrt.z) < 900) {
      const y = this.ground(-77.23635, 39.79215);
      for (let i = 0; i < 18; i++) {
        const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5 + hashId(i + 40) * 2.2, 0), rock);
        const ang = hashId(i + 2) * Math.PI * 2;
        const dist = 6 + hashId(i + 8) * 16;
        boulder.position.set(lrt.x + Math.cos(ang) * dist, y + 0.8, lrt.z + Math.sin(ang) * dist);
        boulder.rotation.set(hashId(i), hashId(i + 3), hashId(i + 5));
        boulder.castShadow = true;
        group.add(boulder);
      }
    }
    for (let i = 0; i < 8; i++) {
      const breast = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.85, 0.7), rock);
      const lng = -77.2362 + (hashId(i + 11) - 0.5) * 0.0012;
      const lat = 39.7924 + (hashId(i + 19) - 0.5) * 0.0008;
      breast.position.y = 0.42;
      breast.rotation.y = hashId(i + 7) * Math.PI;
      add(lng, lat, breast);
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

function nearLandmark(pts: [number, number][]): boolean {
  const marks = [
    [-77.2353, 39.8077],
    [-77.2314, 39.8197],
  ];
  return pts.some(([lng, lat]) => marks.some(([x, y]) => Math.hypot((lng - x) * 85000, (lat - y) * 111320) < 32));
}

function nearDowntown(pts: [number, number][]): boolean {
  return pts.some(([lng, lat]) => Math.hypot((lng + 77.2311) * 85000, (lat - 39.8309) * 111320) < 180);
}

function clipOsm(osm: OsmWorld, lng: number, lat: number, radiusM: number): OsmWorld {
  const near = (pts: [number, number][]) => pts.some(([x, y]) => Math.hypot((x - lng) * 85000, (y - lat) * 111320) < radiusM);
  return {
    buildings: osm.buildings.filter((b) => near(b.pts)),
    roads: osm.roads.filter((r) => near(r.pts)),
    areas: osm.areas.filter((a) => near(a.pts)),
    trees: osm.trees.filter(([x, y]) => Math.hypot((x - lng) * 85000, (y - lat) * 111320) < radiusM),
    walls: (osm.walls ?? []).filter((w) => near(w.pts)),
  };
}

function roadWidth(kind: string): number {
  if (/motorway|trunk/.test(kind)) return 11;
  if (/primary/.test(kind)) return 9.2;
  if (/secondary/.test(kind)) return 8.2;
  if (/tertiary/.test(kind)) return 7.4;
  if (/residential|unclassified|living/.test(kind)) return 6.6;
  if (/service/.test(kind)) return 4.2;
  if (/footway|path|steps|pedestrian/.test(kind)) return 1.8;
  return 5.4;
}
