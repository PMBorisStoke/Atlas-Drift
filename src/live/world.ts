import * as THREE from "three";
import { surfaceMaterial } from "../render/materials";
import { finish, Mat, MeshBuilder, type V3 } from "../render/mesh";
import type { Ground } from "../player/walker";
import { Buildings } from "../world/buildings";
import { Fences } from "../world/fences";
import { Solids } from "../world/solids";
import { seasonAt, Trees, type Season } from "../world/trees";
import { bakeTile, nearestRoad, TILE, type HeightFn, type TileBake } from "./bake";
import { inside } from "./geom";
import { fetchDem, sampleDem, type Dem } from "./elevation";
import { inUS, metresPerDeg, toLatLon, toLocal, zoneAt, type Origin } from "./frame";
import { loadOsm, type OsmMap } from "./osm";
import { loadFootprints, mergeFootprints } from "./footprints";
import { sign, signMesh } from "../world/signs";
import { loadLidar, prefetchLidar } from "./ept";
import { LiveTerrain } from "./terrain";

const REACH = matchMedia("(pointer: coarse)").matches ? 650 : 1100;
const NEEDED = 140;
const IRON = finish(Mat.Plain, "#1c2321");
const WOOD = finish(Mat.Wood, "#7a5a3c");

interface Slot { i: number; j: number; state: "none" | "loading" | "ready"; wait?: Promise<void>; bake?: TileBake; lidar?: Promise<void>; height?: HeightFn; box?: [number, number, number, number] }

/** Streams 512 m tiles of any US place from USGS elevation and OpenStreetMap. */
export class LiveWorld implements Ground {
  readonly group = new THREE.Group();
  origin: Origin = { lat: 39.8309, lon: -77.2311, elev: 0 };
  zone = "America/New_York";
  tilesReady = 0;
  lidarTiles = 0;
  survey = "Map and elevation";
  private terrain = new LiveTerrain();
  private buildings = new Buildings(false);
  private trees = new Trees();
  private solids = new Solids();
  private fences = new Fences(this.solids, (x, z) => this.terrain.heightAt(x, z));
  private streets = new THREE.Group();
  private water = new THREE.Group();
  private furniture = new THREE.Group();
  private slots = new Map<string, Slot>();
  private osm: OsmMap | null = null;
  private osmBox = { s: 0, w: 0, n: 0, e: 0 };
  private dem: Dem | null = null;
  private season: Season | null = null;
  private posts: { x: number; z: number; r: number }[] = [];
  private drawn = new Set<string>();
  signs = 0;
  buildingsShown = 0;

  constructor(scene: THREE.Scene, private renderer: THREE.WebGLRenderer) {
    this.group.add(this.terrain.group, this.streets, this.water, this.buildings.group, this.trees.group, this.fences.group, this.furniture);
    this.group.visible = false;
    scene.add(this.group);
  }

  get visible(): boolean { return this.group.visible; }
  set visible(v: boolean) { this.group.visible = v; }

  latLon(x: number, z: number): [number, number] { return toLatLon(x, z, this.origin); }

  /** A street spot near a sight, facing it. Null when the sight is outside the loaded map. */
  standNear(lat: number, lon: number): { x: number; z: number; heading: number } | null {
    if (!this.osm) return null;
    const p = toLocal(lat, lon, this.origin);
    if (Math.hypot(p.x, p.z) > 800) return null;
    const road = nearestRoad(this.osm, p.x, p.z);
    let x = road?.x ?? p.x + 12, z = road?.z ?? p.z + 12;
    for (const b of this.osm.buildings) {
      if (!inside(b.ring, x, z)) continue;
      const alt = nearestRoad(this.osm, x + 10, z) ?? nearestRoad(this.osm, x - 10, z);
      if (alt) { x = alt.x; z = alt.z; }
      break;
    }
    return { x, z, heading: ((Math.atan2(p.x - x, z - p.z) * 180) / Math.PI + 360) % 360 };
  }

  async jump(lat: number, lon: number): Promise<{ x: number; z: number; heading: number }> {
    if (!inUS(lat, lon)) throw new Error("That place is outside the United States.");
    this.clear();
    this.visible = true;
    const m = metresPerDeg(lat);
    const dLat = 2200 / m.lat, dLon = 2200 / m.lon;
    this.dem = await fetchDem(lon - dLon, lat - dLat, lon + dLon, lat + dLat, 96, 96);
    const elev = sampleDem(this.dem, lat, lon);
    this.origin = { lat, lon, elev };
    this.zone = zoneAt(lat, lon);
    const cols = 96, rows = 96, stepX = 4400 / (cols - 1);
    const h = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = -2200 + i * stepX, z = -2200 + j * stepX;
      const [la, lo] = toLatLon(x, z, this.origin);
      h[j * cols + i] = sampleDem(this.dem, la, lo) - elev - 1.6;
    }
    this.terrain.setCoarse(-2200, -2200, stepX, cols, rows, h);
    await this.ensureOsm(0, 0, 560);
    const road = this.osm ? nearestRoad(this.osm, 0, 0) : null;
    let x = road?.x ?? 0, z = road?.z ?? 0;
    if (this.osm) {
      for (const b of this.osm.buildings) {
        if (!inside(b.ring, x, z)) continue;
        const alt = nearestRoad(this.osm, x + 8, z + 8) ?? nearestRoad(this.osm, x - 8, z - 8);
        if (alt) { x = alt.x; z = alt.z; }
        break;
      }
    }
    await this.fetchTile(Math.floor(x / TILE), Math.floor(z / TILE));
    prefetchLidar();
    this.stream(x, z);
    return { x, z, heading: road?.heading ?? 0 };
  }

  private demSize(): number { return matchMedia("(pointer: coarse)").matches ? 257 : TILE + 1; }

  private tileBox(i: number, j: number): [number, number, number, number] {
    const [latA, lonA] = toLatLon(i * TILE - 8, (j + 1) * TILE + 8, this.origin);
    const [latB, lonB] = toLatLon((i + 1) * TILE + 8, j * TILE - 8, this.origin);
    return [Math.min(lonA, lonB), Math.min(latA, latB), Math.max(lonA, lonB), Math.max(latA, latB)];
  }

  private fine: Promise<void> = Promise.resolve();
  private refine(i: number, j: number): Promise<void> {
    const run = this.fine.then(() => this.lift(i, j), () => this.lift(i, j));
    this.fine = run.then(() => undefined, () => undefined);
    return run;
  }

  private async lift(i: number, j: number): Promise<void> {
    const slot = this.slot(i, j);
    if (!slot.box || !this.osm) return;
    const [west, south, east, north] = slot.box;
    const elev = this.origin.elev;
    try {
      const n = this.demSize();
      const dem = await fetchDem(west, south, east, north, n, n);
      if (this.slot(i, j) !== slot) return;
      slot.height = (px, pz) => {
        const [la, lo] = toLatLon(px, pz, this.origin);
        return sampleDem(dem, la, lo) - elev;
      };
      slot.bake = bakeTile(i, j, slot.height, this.osm, null, regionAt(this.origin.lat, this.origin.lon));
      this.redraw();
    } catch { /* the coarse grid already drawn stays in place */ }
  }

  async ready(x: number, z: number): Promise<void> {
    await this.ensureOsm(x, z, 700);
    const need: Promise<void>[] = [];
    const i0 = Math.floor((x - NEEDED) / TILE), i1 = Math.floor((x + NEEDED) / TILE);
    const j0 = Math.floor((z - NEEDED) / TILE), j1 = Math.floor((z + NEEDED) / TILE);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) need.push(this.fetchTile(i, j));
    await Promise.all(need);
  }

  update(x: number, z: number): void {
    this.terrain.update(x, z);
    this.buildings.update(x, z, 1);
    this.trees.update(x, z);
    this.fences.update(x, z);
    this.stream(x, z);
    void this.ensureOsm(x, z, 800).catch(() => {});
  }

  settle(x: number, z: number): void {
    this.terrain.update(x, z);
    for (let i = 0; i < 40; i++) this.buildings.update(x, z, 8);
    this.trees.update(x, z, true);
    this.fences.update(x, z, 20);
  }

  heightAt(x: number, z: number, from: number): number {
    const s = this.streetAt(x, z);
    const y = Number.isNaN(s) ? this.terrain.heightAt(x, z) : s;
    const f = this.solids.heightAt(x, z, from);
    return f > y ? f : y;
  }

  resolve(p: { x: number; z: number }, radius: number, y: number): void {
    this.buildings.resolve(p, radius);
    this.solids.resolve(p, radius, y);
    this.trees.resolve(p, radius);
    for (const q of this.posts) {
      const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz), need = radius + q.r;
      if (d < need && d > 1e-4) { p.x = q.x + (dx / d) * need; p.z = q.z + (dz / d) * need; }
    }
    this.buildings.resolve(p, radius);
  }

  setDate(date: Date): void {
    const s = seasonAt(date);
    if (s === this.season) return;
    this.season = s;
    this.trees.setSeason(s, this.renderer);
  }

  private streetAt(x: number, z: number): number {
    const i = Math.floor(x / TILE), j = Math.floor(z / TILE);
    const t = this.slots.get(`${i},${j}`)?.bake;
    if (!t) return NaN;
    const n = TILE;
    const ix = Math.floor(x - t.x0), jz = Math.floor(z - t.z0);
    if (ix < 0 || jz < 0 || ix >= n || jz >= n) return NaN;
    const k = jz * n + ix, kind = t.kind[k];
    if (kind === 1 || kind === 3) return t.streetY[k];
    if (kind === 2) {
      let s = 0, c = 0;
      for (const [di, dj] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const a = ix + di, b = jz + dj;
        if (a < 0 || b < 0 || a >= n || b >= n) continue;
        const q = b * n + a;
        if (t.kind[q] === 1 || t.kind[q] === 3) { s += t.streetY[q]; c++; }
      }
      return (c ? s / c : this.terrain.heightAt(x, z)) + 0.15;
    }
    return NaN;
  }

  private stream(x: number, z: number): void {
    if (performance.now() < this.pause) return;
    if ([...this.slots.values()].filter((s) => s.state === "loading").length >= 2) return;
    let best: Slot | null = null, near = REACH;
    const i0 = Math.floor((x - REACH) / TILE), i1 = Math.floor((x + REACH) / TILE);
    const j0 = Math.floor((z - REACH) / TILE), j1 = Math.floor((z + REACH) / TILE);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const s = this.slot(i, j);
      if (s.state !== "none") continue;
      const d = Math.hypot(Math.max(0, Math.abs(x - (i + 0.5) * TILE) - TILE / 2), Math.max(0, Math.abs(z - (j + 0.5) * TILE) - TILE / 2));
      if (d < near) { near = d; best = s; }
    }
    if (best) this.fetchTile(best.i, best.j).catch(() => { this.pause = performance.now() + 4000; });
  }
  private pause = 0;

  private slot(i: number, j: number): Slot {
    const k = `${i},${j}`;
    let s = this.slots.get(k);
    if (!s) { s = { i, j, state: "none" }; this.slots.set(k, s); }
    return s;
  }

  private fetchTile(i: number, j: number): Promise<void> {
    const s = this.slot(i, j);
    if (s.wait) return s.wait;
    s.state = "loading";
    s.wait = this.build(i, j).then(() => { s.state = "ready"; this.tilesReady++; }, (e) => { s.state = "none"; s.wait = undefined; throw e; });
    return s.wait;
  }

  private async build(i: number, j: number): Promise<void> {
    const x = (i + 0.5) * TILE, z = (j + 0.5) * TILE;
    await this.ensureOsm(x, z, 420);
    const [west, south, east, north] = this.tileBox(i, j);
    const elev = this.origin.elev;
    if (!this.dem) throw new Error("Elevation missing");
    const height = (px: number, pz: number) => {
      const [la, lo] = toLatLon(px, pz, this.origin);
      return sampleDem(this.dem!, la, lo) - elev;
    };
    if (!this.osm) throw new Error("Map data missing");
    const slot = this.slot(i, j);
    slot.height = height;
    slot.box = [west, south, east, north];
    this.add(bakeTile(i, j, height, this.osm, null, regionAt(this.origin.lat, this.origin.lon)));
    slot.lidar = this.refine(i, j).then(() => this.upgrade(i, j));
  }

  /** Waits until nearby tiles have taken their lidar measurements, or fallen back. */
  async measure(x: number, z: number): Promise<void> {
    const jobs: Promise<void>[] = [];
    const i0 = Math.floor((x - NEEDED) / TILE), i1 = Math.floor((x + NEEDED) / TILE);
    const j0 = Math.floor((z - NEEDED) / TILE), j1 = Math.floor((z + NEEDED) / TILE);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const s = this.slot(i, j);
      if (s.lidar) jobs.push(s.lidar);
    }
    await Promise.all(jobs);
  }

  private async upgrade(i: number, j: number): Promise<void> {
    const slot = this.slot(i, j);
    if (!slot.height || !slot.box || !this.osm) return;
    const [west, south, east, north] = slot.box;
    const lidar = await loadLidar(west, south, east, north, this.origin);
    if (this.slot(i, j) !== slot || !slot.height) return;
    if (!lidar) { if (!this.lidarTiles) this.survey = "Map and elevation fallback"; return; }
    this.lidarTiles++;
    this.survey = `Lidar-measured from ${lidar.project}`;
    slot.bake = bakeTile(i, j, slot.height, this.osm, lidar, regionAt(this.origin.lat, this.origin.lon));
    this.redraw();
  }

  private redraw(): void {
    this.drawn.clear();
    this.signs = 0;
    this.buildingsShown = 0;
    this.buildings = new Buildings(false);
    this.trees = new Trees();
    this.fences = new Fences(this.solids, (x, z) => this.terrain.heightAt(x, z));
    this.streets = new THREE.Group();
    this.water = new THREE.Group();
    this.furniture = new THREE.Group();
    this.posts = [];
    this.group.clear();
    this.group.add(this.terrain.group, this.streets, this.water, this.buildings.group, this.trees.group, this.fences.group, this.furniture);
    if (this.season) this.trees.setSeason(this.season, this.renderer);
    for (const slot of this.slots.values()) if (slot.bake) this.add(slot.bake);
  }

  private add(tile: TileBake): void {
    this.slot(tile.i, tile.j).bake = tile;
    this.terrain.add(tile);
    this.streets.add(tile.streets);
    if (tile.water) this.water.add(tile.water);
    const fresh = tile.buildings.filter((b) => !this.drawn.has(b.id));
    for (const b of fresh) this.drawn.add(b.id);
    this.buildings.addTile(fresh);
    this.buildingsShown = this.drawn.size;
    this.trees.add(tile.trees);
    this.fences.addTile(tile.fences);
    const m = new MeshBuilder();
    for (const [x, z] of tile.lamps) {
      lamp(m, x, this.heightAt(x, z, 1e6), z);
      this.posts.push({ x, z, r: 0.12 });
    }
    for (const [x, z] of tile.benches) bench(m, x, this.heightAt(x, z, 1e6), z);
    const x0 = tile.x0, z0 = tile.z0;
    for (const mark of this.osm?.marks ?? []) {
      if (mark.x < x0 || mark.z < z0 || mark.x >= x0 + TILE || mark.z >= z0 + TILE) continue;
      const y = this.heightAt(mark.x, mark.z, 1e6);
      if (mark.kind === "stop") stopSign(m, mark.x, y, mark.z);
      else if (mark.kind === "signal") signal(m, mark.x, y, mark.z);
      else if (mark.kind === "hydrant") hydrant(m, mark.x, y, mark.z);
      else if (mark.kind === "mailbox") mailbox(m, mark.x, y, mark.z);
    }
    for (const j of tile.junctions) {
      const names = j.names.filter(Boolean).slice(0, 2);
      if (!names.length) continue;
      if (tile.junctions.some((q) => q !== j && Math.hypot(q.x - j.x, q.z - j.z) < 16 && (q.x < j.x || q.z < j.z))) continue;
      const y = this.heightAt(j.x, j.z, 1e6);
      streetSign(m, j.x + 3.2, y, j.z + 3.2, names);
      this.signs++;
      if (j.names.length >= 2 && !this.osm?.marks.some((q) => q.kind === "hydrant" && Math.hypot(q.x - j.x, q.z - j.z) < 18)) hydrant(m, j.x + 4.4, y, j.z - 2.2);
    }
    if (!m.empty) {
      const mesh = new THREE.Mesh(m.geometry(), surfaceMaterial());
      mesh.castShadow = mesh.receiveShadow = true;
      this.furniture.add(mesh);
    }
    const labels = signMesh(m);
    if (labels) this.furniture.add(labels);
  }

  private async ensureOsm(x: number, z: number, pad: number): Promise<void> {
    const [lat, lon] = toLatLon(x, z, this.origin);
    const m = metresPerDeg(lat);
    const dLat = pad / m.lat, dLon = pad / m.lon;
    if (this.osm && lat - dLat >= this.osmBox.s && lat + dLat <= this.osmBox.n && lon - dLon >= this.osmBox.w && lon + dLon <= this.osmBox.e) return;
    const pad2 = pad + 500;
    this.osmBox = { s: lat - pad2 / m.lat, w: lon - pad2 / m.lon, n: lat + pad2 / m.lat, e: lon + pad2 / m.lon };
    this.osm = await loadOsm(this.osmBox.s, this.osmBox.w, this.osmBox.n, this.osmBox.e, this.origin);
    void this.fillFootprints(this.osmBox);
  }

  private async fillFootprints(box: { s: number; w: number; n: number; e: number }): Promise<void> {
    try {
      const extra = await loadFootprints(box.s, box.w, box.n, box.e, this.origin);
      if (this.osmBox !== box || !this.osm) return;
      const merged = mergeFootprints(this.osm, extra);
      if (merged === this.osm) return;
      this.osm = merged;
      this.rebake();
    } catch { /* OSM buildings stay if the open footprint service is down */ }
  }

  private rebake(): void {
    if (!this.osm) return;
    for (const slot of this.slots.values()) {
      if (slot.state !== "ready" || !slot.height) continue;
      slot.bake = bakeTile(slot.i, slot.j, slot.height, this.osm, null, regionAt(this.origin.lat, this.origin.lon));
      if (slot.box) slot.lidar = this.refine(slot.i, slot.j).then(() => this.upgrade(slot.i, slot.j));
    }
    this.redraw();
  }

  private clear(): void {
    this.slots.clear();
    this.tilesReady = 0;
    this.lidarTiles = 0;
    this.survey = "Map and elevation";
    this.osm = null;
    this.posts = [];
    this.drawn.clear();
    this.signs = 0;
    this.buildingsShown = 0;
    this.terrain = new LiveTerrain();
    this.buildings = new Buildings(false);
    this.trees = new Trees();
    this.solids = new Solids();
    this.fences = new Fences(this.solids, (x, z) => this.terrain.heightAt(x, z));
    this.streets = new THREE.Group();
    this.water = new THREE.Group();
    this.furniture = new THREE.Group();
    this.group.clear();
    this.group.add(this.terrain.group, this.streets, this.water, this.buildings.group, this.trees.group, this.fences.group, this.furniture);
    if (this.season) this.trees.setSeason(this.season, this.renderer);
  }
}

function regionAt(lat: number, lon: number): string {
  if (lat > 31 && lat < 37.2 && lon > -109.2 && lon < -103) return "southwest";
  if (lat > 41.6 && lat < 42.1 && lon > -87.75 && lon < -87.5) return "chicago";
  if (lat > 41.85 && lat < 41.93 && lon > -87.85 && lon < -87.75) return "oakpark";
  if (lat > 37.7 && lat < 37.84 && lon > -122.53 && lon < -122.35) return "bay";
  return "";
}

function lamp(m: MeshBuilder, x: number, y: number, z: number): void {
  m.lathe([x, y, z], [[0.11, 0], [0.11, 0.12], [0.055, 0.28], [0.045, 3.3], [0.1, 3.42], [0.07, 3.7], [0, 3.9]], IRON, 8);
}

function streetSign(m: MeshBuilder, x: number, y: number, z: number, names: string[]): void {
  m.lathe([x, y, z], [[0.04, 0], [0.04, 2.5], [0, 2.55]], IRON, 6);
  const blade = (text: string, alongX: boolean, lift: number) => {
    const r: [number, number, number] = alongX ? [1, 0, 0] : [0, 0, 1];
    const w = Math.min(3.2, 0.7 + text.length * 0.16);
    sign(m, [text], [x, y + lift, z], r, w, 0.42, "#1f6b3a", "#f4f1e6");
    sign(m, [text], [x, y + lift, z], [-r[0], 0, -r[2]], w, 0.42, "#1f6b3a", "#f4f1e6");
  };
  blade(names[0], true, 2.55);
  if (names[1]) blade(names[1], false, 2.12);
}


function stopSign(m: MeshBuilder, x: number, y: number, z: number): void {
  m.lathe([x, y, z], [[0.035, 0], [0.035, 2.1], [0, 2.15]], IRON, 6);
  sign(m, ["STOP"], [x, y + 2.35, z], [1, 0, 0], 0.7, 0.7, "#b42318", "#ffffff");
}

function signal(m: MeshBuilder, x: number, y: number, z: number): void {
  m.lathe([x, y, z], [[0.06, 0], [0.05, 3.4], [0, 3.5]], IRON, 6);
  m.box([x, y + 3.7, z], [1, 0, 0], [0, 0, 1], 0.28, 0.8, 0.22, finish(Mat.Plain, "#1a1d1c"));
  m.box([x, y + 3.95, z + 0.12], [1, 0, 0], [0, 0, 1], 0.12, 0.12, 0.04, finish(Mat.Plain, "#c4332a"));
  m.box([x, y + 3.7, z + 0.12], [1, 0, 0], [0, 0, 1], 0.12, 0.12, 0.04, finish(Mat.Plain, "#d2a12a"));
  m.box([x, y + 3.45, z + 0.12], [1, 0, 0], [0, 0, 1], 0.12, 0.12, 0.04, finish(Mat.Plain, "#2f8a45"));
}

function hydrant(m: MeshBuilder, x: number, y: number, z: number): void {
  m.lathe([x, y, z], [[0.16, 0], [0.16, 0.12], [0.11, 0.18], [0.11, 0.62], [0.16, 0.7], [0.08, 0.82], [0, 0.9]], finish(Mat.Plain, "#b4332a"), 8);
}

function mailbox(m: MeshBuilder, x: number, y: number, z: number): void {
  m.box([x, y, z], [1, 0, 0], [0, 0, 1], 0.08, 1.05, 0.08, IRON);
  m.box([x, y + 1.05, z], [1, 0, 0], [0, 0, 1], 0.46, 0.28, 0.28, finish(Mat.Plain, "#2c4d78"));
}

function bench(m: MeshBuilder, x: number, y: number, z: number): void {
  const r: V3 = [1, 0, 0], d: V3 = [0, 0, 1];
  m.box([x, y + 0.42, z], r, d, 1.6, 0.04, 0.4, WOOD);
  m.box([x, y, z + 0.16], r, d, 0.06, 0.42, 0.06, IRON);
  m.box([x, y, z - 0.16], r, d, 0.06, 0.42, 0.06, IRON);
}
