import * as THREE from "three";
import type { Pack } from "../world/pack";
import type { Part } from "../world/buildings";
import type { FurnitureData } from "../world/furniture";
import { fetchOsm } from "./overpass";
import { fetchElevation } from "./elevation";
import { applyOvertureHeights, fetchOvertureHeights } from "./heights";
import { geyserKey, loadGeyserPlans, typicalOf } from "./geysers";
import { fetchCanopyHeight, type CanopyHeightMap } from "./canopyh";
import { parseOsm, DRIVE, type LiveParsed, type LiveRoad } from "./osm";
import { fetchFootprints, mergeFootprints } from "./footprints";
import { liveKey, readCache, writeCache } from "./cache";
import { coverAt, fetchCover, type CoverKind, type CoverMaps } from "./cover";
import { applyRoofColours, fetchAerial, sampleGround } from "./imagery";
import { applyFacadeCues, fetchFacadeCues } from "./facade";
import { lookOfRegion, regionOf, type RegionStyle } from "./region";
import { colourHex, inferMissing, surroundings } from "./attrs";
import type { FenceLine } from "../world/fences";
import {
  bufferLine, carriagewayHit, centroid, clipOffsetRibbon, closestOnLine, densify, lineLength, offsetPolyline, orient, pointInRing,
  primaryAxis, rgb8, signedArea, type XY,
} from "./geom";

export type Stage = (label: string, frac: number) => void;

export interface BuiltWorld {
  lat: number; lon: number; base: number; look: "adobe" | "clapboard" | "brick" | "mixed";
  tz: string; name: string; region: string;
  basePack: Pack<BaseMeta>;
  tiles: Record<string, Pack<TileMeta>>;
  woods: Record<string, Pack>;
  furniture: FurnitureData;
  start: { x: number; z: number; heading: number };
}

interface BaseMeta {
  x0: number; z0: number; step: number; scale: number; cols: number; rows: number; tile: number; coarse: number;
  geo: [number[], number[]]; woods: [number, number][];
  square: { lamps: [number, number][]; trees: []; flagpole: [number, number]; furniture: FurnitureData };
  kind: string; lat: number; lon: number; base: number;
}
interface TileMeta { ground: [string, number, number, number, number, number, number][]; buildings: Part[]; fences: FenceLine[]; markers: [] }

const TILE = 512, STEP = 2, HALF = 512;
const ROAD_Z = 0.08, WALK_Z = 0.22, PAINT_Z = 0.13;
const COL = {
  road: rgb8("#7b7b79"), lot: rgb8("#5e5e5c"), walk: rgb8("#a9a59b"), curb: rgb8("#b4b0a6"),
  grass: rgb8("#5f7f3a"), white: rgb8("#dcdcd6"), yellow: rgb8("#d6a93a"), blue: rgb8("#3a6ea5"),
  dirt: rgb8("#8d7352"), gravel: rgb8("#a08f74"), board: rgb8("#8a6a45"), water: rgb8("#2f6f86"),
};
const LAYER = { asphalt: 8, concrete: 6, grass: 11, plain: 16, gravel: 14, wood: 13 };

export async function buildLive(lat: number, lon: number, stage: Stage): Promise<BuiltWorld> {
  const key = liveKey(lat, lon);
  stage("Checking saved tiles", 0.04);
  const hit = await readCache(key);
  if (hit?.built) {
    stage("Loaded from this device", 1);
    return revive(hit.built as BuiltWorld);
  }

  const dLat = HALF / 110540, dLon = HALF / (111320 * Math.cos((lat * Math.PI) / 180));
  const west = lon - dLon, east = lon + dLon, south = lat - dLat, north = lat + dLat;
  stage("Fetching map data", 0.08);
  const osm = await fetchOsm(south, west, north, east, (msg) => stage(msg, 0.16));
  stage("Reading streets and buildings", 0.26);
  const parsed = parseOsm(osm, lat, lon);

  const x0 = -HALF, z0 = -HALF, x1 = HALF, z1 = HALF;
  stage("Fetching elevation, footprints and land cover", 0.32);
  const [elev, footprints, coverMaps, aerial, facades, overture, canopyH] = await Promise.all([
    fetchElevation(lat, lon, x0, z0, x1, z1, STEP, (x, z) => {
      const northing = -z, easting = x;
      return [lat + northing / 110540, lon + easting / (111320 * Math.cos((lat * Math.PI) / 180))];
    }, (d, t) => stage(`Fetching elevation (${d}/${t})`, 0.32 + 0.1 * (d / t))),
    fetchFootprints(south, west, north, east, (msg) => stage(msg, 0.38)),
    fetchCover(west, south, east, north).catch(() => ({ land: null, canopy: null, landSrc: null, canopySrc: null })),
    fetchAerial(west, south, east, north).catch(() => null),
    fetchFacadeCues(lat, lon).catch(() => ({ cues: [], src: [] })),
    withTimeout(fetchOvertureHeights(west, south, east, north), 22000, []).then((hits) => {
      if (hits.length) stage(`Reading building heights (${hits.length})`, 0.44);
      return hits;
    }),
    withTimeout(fetchCanopyHeight(west, south, east, north), 16000, null).then((map) => {
      if (map) stage("Reading canopy height", 0.46);
      return map;
    }),
  ]);
  const added = mergeFootprints(parsed, footprints, lat, lon);
  if (added) stage(`Placing ${parsed.buildings.length} buildings`, 0.48);
  const heightened = applyOvertureHeights(parsed, overture, lat, lon);
  if (heightened) stage(`Applying measured building heights (${heightened})`, 0.5);
  if (aerial) applyRoofColours(parsed.buildings, aerial.img, lat, lon);
  applyFacadeCues(parsed.buildings, facades.cues, lat, lon);
  applyRegionalDefaults(parsed, lat, lon);

  attachFrontageWalks(parsed);
  stage("Building terrain and roads", 0.54);
  const roads = rasterRoads(parsed, elev, x0, z0);
  gradeRoads(parsed, elev, x0, z0);
  stage("Painting parking lots", 0.64);
  const lots = rasterLots(parsed, elev, x0, z0, roads.drive);
  stage("Building buildings", 0.72);
  const parts = fitBuildings(parsed, elev, x0, z0, roads, lat, lon);
  stage("Placing signs, lamps and trees", 0.82);
  const furniture = await placeFurniture(parsed, roads, elev, x0, z0);
  const trees = placeTrees(parsed, elev, x0, z0, roads, parts, coverMaps, lat, lon, canopyH);
  const fences = packFences(parsed);
  stage("Finalizing scene", 0.92);
  const built = packWorld(lat, lon, elev, parsed, roads, lots, parts, furniture, trees, fences, coverMaps, aerial?.img ?? null);
  await writeCache(key, built);
  stage("Ready", 1);
  return built;
}

function withTimeout<T>(job: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((ok) => {
    const t = setTimeout(() => ok(fallback), ms);
    job.then((v) => { clearTimeout(t); ok(v); }, () => { clearTimeout(t); ok(fallback); });
  });
}

function revive(b: BuiltWorld): BuiltWorld {
  const conv = (p: Pack<unknown>): Pack => {
    const arrays: Pack["arrays"] = {};
    for (const [k, v] of Object.entries(p.arrays)) {
      const src = v as unknown as ArrayBuffer | ArrayBufferView | number[];
      if (ArrayBuffer.isView(src)) arrays[k] = src as Pack["arrays"][string];
      else if (Array.isArray(src)) arrays[k] = typedLike(k, src);
      else arrays[k] = typedLike(k, Array.from(new Uint8Array(src as ArrayBuffer)));
    }
    return { ...p, arrays } as Pack;
  };
  return {
    ...b,
    basePack: conv(b.basePack as Pack<unknown>) as unknown as Pack<BaseMeta>,
    tiles: Object.fromEntries(Object.entries(b.tiles).map(([k, v]) => [k, conv(v as Pack<unknown>) as unknown as Pack<TileMeta>])),
    woods: Object.fromEntries(Object.entries(b.woods).map(([k, v]) => [k, conv(v as Pack<unknown>)])),
  };
}

function typedLike(name: string, src: number[]): Pack["arrays"][string] {
  if (name === "h") return Int32Array.from(src);
  if (name === "p") return Int16Array.from(src);
  if (name === "i") return Uint32Array.from(src);
  if (name === "cover" || name === "a" || name === "r" || name === "g" || name === "b" || name === "w") return Uint8Array.from(src);
  if (name === "v") return Int16Array.from(src);
  return Float32Array.from(src);
}

interface RoadField {
  drive: Uint8Array; walk: Uint8Array; cols: number; rows: number; x0: number; z0: number;
  segs: { road: LiveRoad; a: XY; b: XY }[];
}

function rasterRoads(parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number): RoadField {
  const cols = elev.cols, rows = elev.rows;
  const drive = new Uint8Array(cols * rows), walk = new Uint8Array(cols * rows);
  const segs: RoadField["segs"] = [];
  const paint = (mask: Uint8Array, x: number, z: number, r: number) => {
    const i0 = Math.max(0, Math.floor((x - r - x0) / STEP)), i1 = Math.min(cols - 1, Math.ceil((x + r - x0) / STEP));
    const j0 = Math.max(0, Math.floor((z - r - z0) / STEP)), j1 = Math.min(rows - 1, Math.ceil((z + r - z0) / STEP));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = x0 + i * STEP, pz = z0 + j * STEP;
      if ((px - x) ** 2 + (pz - z) ** 2 <= r * r) mask[j * cols + i] = 1;
    }
  };
  for (const r of parsed.roads) {
    if (r.bridge || r.layer !== 0) continue;
    const driveable = DRIVE.has(r.kind) || r.kind === "pedestrian";
    const path = (r.kind === "footway" || r.kind === "path" || r.kind === "cycleway" || r.kind === "steps") && r.footway !== "crossing";
    if (!driveable && !path) continue;
    for (let i = 0; i < r.line.length - 1; i++) {
      segs.push({ road: r, a: r.line[i], b: r.line[i + 1] });
      const steps = Math.max(1, Math.ceil(Math.hypot(r.line[i + 1][0] - r.line[i][0], r.line[i + 1][1] - r.line[i][1]) / 1.2));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const x = r.line[i][0] + (r.line[i + 1][0] - r.line[i][0]) * t;
        const z = r.line[i][1] + (r.line[i + 1][1] - r.line[i][1]) * t;
        if (driveable) {
          paint(drive, x, z, r.width / 2);
          if (r.walkLeft && r.sidewalkLeft > 0.4) paint(walk, x, z, r.width / 2 + r.sidewalkLeft);
          if (r.walkRight && r.sidewalkRight > 0.4) paint(walk, x, z, r.width / 2 + r.sidewalkRight);
        } else paint(walk, x, z, r.width / 2);
      }
    }
    if (driveable) for (const p of [r.line[0], r.line[r.line.length - 1]]) paint(drive, p[0], p[1], r.width / 2 + 0.6);
  }
  for (let i = 0; i < walk.length; i++) if (drive[i]) walk[i] = 0;
  return { drive, walk, cols, rows, x0, z0, segs };
}

function onMask(mask: Uint8Array, cols: number, rows: number, x0: number, z0: number, x: number, z: number): boolean {
  const i = Math.round((x - x0) / STEP), j = Math.round((z - z0) / STEP);
  if (i < 0 || j < 0 || i >= cols || j >= rows) return false;
  return mask[j * cols + i] === 1;
}

function heightAt(elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, x: number, z: number): number {
  const fx = (x - x0) / STEP, fz = (z - z0) / STEP;
  const i = Math.max(0, Math.min(elev.cols - 2, Math.floor(fx))), j = Math.max(0, Math.min(elev.rows - 2, Math.floor(fz)));
  const u = fx - i, v = fz - j;
  const a = elev.h[j * elev.cols + i], b = elev.h[j * elev.cols + i + 1], c = elev.h[(j + 1) * elev.cols + i], d = elev.h[(j + 1) * elev.cols + i + 1];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}

class Sheet {
  v: number[] = []; t: number[] = []; f: number[] = [];
  tri(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, col: [number, number, number], layer: number): void {
    const n = this.v.length / 3;
    this.v.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    this.t.push(n, n + 1, n + 2);
    for (let k = 0; k < 3; k++) this.f.push(col[0], col[1], col[2], 255, layer);
  }
}

function rasterLots(parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, drive: Uint8Array): { lots: Sheet; paint: Sheet; mask: Uint8Array } {
  const lots = new Sheet(), paint = new Sheet();
  const mask = new Uint8Array(elev.cols * elev.rows);
  const bld = parsed.buildings.map((b) => b.ring);
  for (const ring of parsed.lots) {
    fillPoly(lots, ring, elev, x0, z0, ROAD_Z - 0.005, COL.lot, LAYER.asphalt, (x, z) => !onMask(drive, elev.cols, elev.rows, x0, z0, x, z) && !bld.some((r) => pointInRing(x, z, r)));
    const [bx0, bz0, bx1, bz1] = boundsOf(ring);
    for (let j = Math.max(0, Math.floor((bz0 - z0) / STEP)); j <= Math.min(elev.rows - 1, Math.ceil((bz1 - z0) / STEP)); j++)
      for (let i = Math.max(0, Math.floor((bx0 - x0) / STEP)); i <= Math.min(elev.cols - 1, Math.ceil((bx1 - x0) / STEP)); i++)
        if (pointInRing(x0 + i * STEP, z0 + j * STEP, ring)) mask[j * elev.cols + i] = 1;
    paintStalls(paint, ring, parsed, elev, x0, z0, drive, bld);
  }
  return { lots, paint, mask };
}

function paintStalls(paint: Sheet, ring: XY[], parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, drive: Uint8Array, bld: XY[][]): void {
  const aisles = parsed.roads.filter((r) => r.service === "parking_aisle");
  let axis = primaryAxis(ring);
  if (aisles.length) {
    const c = centroid(ring);
    const near = aisles.map((r) => ({ r, d: closestOnLine(c[0], c[1], r.line).d })).sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 18) axis = Math.atan2(near.r.line[near.r.line.length - 1][1] - near.r.line[0][1], near.r.line[near.r.line.length - 1][0] - near.r.line[0][0]);
  }
  const ca = Math.cos(axis), sa = Math.sin(axis);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, z] of ring) {
    const u = x * ca + z * sa, v = -x * sa + z * ca;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  const stallW = 2.7, stallD = 5.2, aisle = 6.2;
  let v = v0 + 0.5, row = 0, ada = 2;
  const inside = (x: number, z: number) => pointInRing(x, z, ring) && !onMask(drive, elev.cols, elev.rows, x0, z0, x, z) && !bld.some((r) => pointInRing(x, z, r));
  while (v + stallD < v1 - 0.4) {
    for (let u = u0 + 0.5; u + stallW < u1 - 0.4; u += stallW) {
      const a = local(u, v, ca, sa), b = local(u, v + stallD, ca, sa);
      if (inside(a[0], a[1]) && inside(b[0], b[1])) {
        stripe(paint, a, b, 0.06, elev, x0, z0, ada && row === 0 ? COL.blue : COL.white);
        if (ada && row === 0) ada--;
      }
    }
    const e0 = local(u0 + 0.5, v + stallD, ca, sa), e1 = local(u1 - 0.5, v + stallD, ca, sa);
    stripe(paint, e0, e1, 0.05, elev, x0, z0, COL.yellow);
    v += stallD + (row % 2 === 0 ? 0.35 : aisle);
    row++;
  }
}

function local(u: number, v: number, ca: number, sa: number): XY {
  return [u * ca - v * sa, u * sa + v * ca];
}

function stripe(sheet: Sheet, a: XY, b: XY, half: number, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, col: [number, number, number]): void {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
  const nx = (-dz / L) * half, nz = (dx / L) * half;
  const y = (p: XY) => heightAt(elev, x0, z0, p[0], p[1]) + PAINT_Z;
  const p0: XY = [a[0] + nx, a[1] + nz], p1: XY = [b[0] + nx, b[1] + nz], p2: XY = [b[0] - nx, b[1] - nz], p3: XY = [a[0] - nx, a[1] - nz];
  sheet.tri(p0[0], y(p0), p0[1], p1[0], y(p1), p1[1], p2[0], y(p2), p2[1], col, LAYER.plain);
  sheet.tri(p0[0], y(p0), p0[1], p2[0], y(p2), p2[1], p3[0], y(p3), p3[1], col, LAYER.plain);
}

function fillPoly(sheet: Sheet, ring: XY[], elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, lift: number, col: [number, number, number], layer: number, keep: (x: number, z: number) => boolean): void {
  const tris = THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(p[0], p[1])), []);
  const emit = (a: XY, b: XY, c: XY) => {
    const mx = (a[0] + b[0] + c[0]) / 3, mz = (a[1] + b[1] + c[1]) / 3;
    if (!keep(mx, mz)) return;
    const span = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]), Math.hypot(b[0] - c[0], b[1] - c[1]), Math.hypot(c[0] - a[0], c[1] - a[1]));
    if (span > 6) {
      const ab: XY = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const bc: XY = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
      const ca: XY = [(c[0] + a[0]) / 2, (c[1] + a[1]) / 2];
      emit(a, ab, ca); emit(ab, b, bc); emit(ca, bc, c); emit(ab, bc, ca);
      return;
    }
    sheet.tri(a[0], heightAt(elev, x0, z0, a[0], a[1]) + lift, a[1], b[0], heightAt(elev, x0, z0, b[0], b[1]) + lift, b[1], c[0], heightAt(elev, x0, z0, c[0], c[1]) + lift, c[1], col, layer);
  };
  for (const t of tris) emit(ring[t[0]], ring[t[1]], ring[t[2]]);
}

function boundsOf(ring: XY[]): [number, number, number, number] {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of ring) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  return [x0, z0, x1, z1];
}

function applyRegionalDefaults(parsed: LiveParsed, lat: number, lon: number): void {
  const region = regionOf(lat, lon);
  parsed.buildings.forEach((b, i) => {
    const area = ringArea(b.ring);
    const near = surroundings(parsed.buildings, i);
    inferMissing(b, area, near, region.wallMats[Math.abs(hashId(b.id)) % region.wallMats.length], region.roofShape);
    if (!b.colour) b.colour = `#${region.wallCols[Math.abs(hashId(b.id + "w")) % region.wallCols.length]}`;
    if (!b.roofColour) {
      const mat = (b.roofMaterial || "").toLowerCase();
      b.roofColour = mat.includes("tile") || mat.includes("clay") ? "#a3533a" : mat.includes("metal") ? "#8a8d8c" : `#${region.roofCols[Math.abs(hashId(b.id + "r")) % region.roofCols.length]}`;
    } else if ((b.colour && similarHex(b.roofColour, b.colour)) || greenishHex(b.roofColour)) b.roofColour = `#${region.roofCols[Math.abs(hashId(b.id + "r")) % region.roofCols.length]}`;
  });
}

function hashId(s: string): number {
  let n = 0;
  for (const c of s) n = (n * 31 + c.charCodeAt(0)) | 0;
  return n;
}

function similarHex(a: string, b: string): boolean {
  const pa = hex(a), pb = hex(b);
  if (!pa || !pb) return false;
  const d = [0, 2, 4].map((i) => parseInt(pa.slice(i, i + 2), 16) - parseInt(pb.slice(i, i + 2), 16));
  return d[0] * d[0] + d[1] * d[1] + d[2] * d[2] < 38 * 38;
}

function greenishHex(c: string): boolean {
  const p = hex(c);
  if (!p) return false;
  const r = parseInt(p.slice(0, 2), 16), g = parseInt(p.slice(2, 4), 16), b = parseInt(p.slice(4, 6), 16);
  return g > r + 8 && g > b + 4;
}

function fitBuildings(parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, roads: RoadField, lat: number, lon: number): Part[] {
  const out: Part[] = [];
  const region = regionOf(lat, lon);
  for (const b of parsed.buildings) {
    const ring = orient(b.ring, true);
    if (ring.length < 3 || Math.abs(signedArea(ring)) < 12) continue;
    const c = centroid(ring);
    if (Math.abs(c[0]) > HALF - 8 || Math.abs(c[1]) > HALF - 8) continue;
    let base = Infinity;
    for (const [x, z] of ring) base = Math.min(base, heightAt(elev, x0, z0, x, z));
    const area = ringArea(ring);
    const roofExtra = (b.roofLevels || 0) * 1.6;
    const rawH = b.h || ((b.n || 0) * 3.1 + roofExtra) || typicalHeight(b.cls, area, region);
    const minH = b.minH && b.minH > 0.4 ? b.minH : 0;
    const h = minH && rawH > minH + 1.4 ? rawH : rawH + minH;
    const town = wantsFlatRoof(b.cls, area, h, b.n, !!b.shop || !!b.office);
    const shape = (b.roofShape || "").toLowerCase();
    const taggedPitch = ["gable", "gabled", "hip", "hipped", "pyramidal", "half_hipped", "gambrel", "mansard"].includes(shape);
    const houseCls = ["house", "detached", "residential", "bungalow", "semidetached_house", "terrace"].includes(b.cls) || ((b.cls === "yes" || !b.cls) && area < 460 && h < 10.5 && (b.n ?? 0) < 3);
    const houseLike = (houseCls && area < 520 && h < 10.5) || (!town && area < 420 && h < 9.6);
    const pitched = (taggedPitch || (houseLike && shape !== "flat" && shape !== "skillion" && (!shape || shape === region.roofShape || region.roofShape !== "flat"))) && shape !== "flat" && shape !== "skillion";
    const hip = pitched && (shape.startsWith("hip") || shape === "pyramidal" || shape === "half_hipped" || (!taggedPitch && region.roofShape === "hip" && !(region.id === "socal" && Math.abs(hashId(b.id)) % 5 === 0)));
    const shortSpan = shortSpanOf(ring);
    const riseCap = b.roofHeight && b.roofHeight > 0.6 ? b.roofHeight : Math.max(houseLike ? 2.2 : 1.5, Math.min(houseLike ? 3.4 : 3.4, shortSpan * (houseLike ? 0.36 : 0.22)));
    const wallH = pitched ? Math.max(minH + 2.6, houseLike ? h - riseCap : h * 0.78) : h;
    const e = base + wallH;
    const r = base + (pitched ? Math.max(wallH + 0.8, h) : h);
    const f: number[] = [];
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
      const dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz) || 1;
      const nx = dz / L, nz = -dx / L;
      let front = 0;
      for (let d = 2; d <= 26; d += 2) {
        const x = mx + nx * d, z = mz + nz * d;
        if (onMask(roads.drive, roads.cols, roads.rows, roads.x0, roads.z0, x, z)) { front = 1; break; }
        if (parsed.lots.some((lot) => pointInRing(x, z, lot))) { front = 1; break; }
      }
      const ground = heightAt(elev, x0, z0, mx + nx * 0.5, mz + nz * 0.5);
      f.push(front, Math.min(0, base - 1), ground);
    }
    const part: Part = {
      id: b.id, p: ring.flatMap(([x, z]) => [Math.round(x * 100), Math.round(z * 100)]),
      y: round2(base), t: pitched ? (hip ? "hip" : "gable") : "flat",
      a: primaryAxis(ring), e: round2(e), r: round2(r), g: round2(Math.min(base + 0.2, e - 2.1)), f,
      c: b.cls, name: b.name, brand: b.brand, amenity: b.amenity, shop: b.shop || b.amenity || b.storefront ? 1 : 0,
      mat: b.material, wc: hex(b.colour), rc: hex(b.roofColour), n: b.n ?? undefined, office: b.office, cuisine: b.cuisine,
      rm: b.roofMaterial, win: b.win, sf: b.storefront ? 1 : 0, mh: minH || undefined,
    };
    if (minH) part.g = round2(base + minH);
    if (b.holes.length) part.h = b.holes.map((hole) => orient(hole, false).flatMap(([x, z]) => [Math.round(x * 100), Math.round(z * 100)]));
    out.push(part);
  }
  return out;
}

function ringArea(ring: XY[]): number {
  return Math.abs(signedArea(ring));
}

function typicalHeight(cls: string, area: number, region: RegionStyle): number {
  if (cls === "apartments" || cls === "office" || cls === "hotel") return region.id === "chicago" ? 12.4 : 9.6;
  if (cls === "commercial" || cls === "retail") return 7.2;
  if (cls === "industrial" || cls === "warehouse") return 8.4;
  if (cls === "shed" || cls === "garage" || cls === "garages") return 3.4;
  if (cls === "church") return 11;
  if (area < 70) return region.roofShape === "flat" ? 3.4 : 4.2;
  if (region.id === "socal" || region.id === "desert" || region.id === "florida") return area > 210 ? 6.4 : area > 145 ? 5.5 : 4.7;
  if (region.id === "chicago") return 8.8;
  return 6.4;
}

function wantsFlatRoof(cls: string, area: number, h: number, n: number | null, shop: boolean): boolean {
  if (["commercial", "retail", "apartments", "industrial", "warehouse", "school", "church", "roof", "office", "hotel"].includes(cls) || shop) return true;
  if (["shed", "garage", "garages"].includes(cls)) return false;
  if (["house", "detached", "residential", "bungalow", "semidetached_house", "terrace"].includes(cls) && area < 520 && h < 10.5) return false;
  if ((cls === "yes" || cls === "" || !cls) && area < 460 && h < 10.5 && (n ?? 0) < 3) return false;
  if ((n ?? 0) >= 3 || h >= 8.4 || area >= 280) return true;
  return false;
}

function shortSpanOf(ring: XY[]): number {
  const [x0, z0, x1, z1] = boundsOf(ring);
  return Math.max(4, Math.min(x1 - x0, z1 - z0));
}
const round2 = (v: number) => Math.round(v * 100) / 100;
function hex(c?: string): string | undefined {
  return colourHex(c);
}

async function placeFurniture(parsed: LiveParsed, roads: RoadField, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number): Promise<FurnitureData> {
  const driveRoads = parsed.roads.filter((r) => DRIVE.has(r.kind) && lineLength(r.line) > 4);
  const clear = (x: number, z: number) => !onMask(roads.drive, roads.cols, roads.rows, roads.x0, roads.z0, x, z)
    && driveRoads.every((r) => closestOnLine(x, z, r.line).d >= r.width / 2 + 0.18);
  const place = (x: number, z: number, face = false): { x: number; z: number; heading: number } | null => {
    if (!driveRoads.length) return { x, z, heading: 0 };
    let best = driveRoads[0], hit = closestOnLine(x, z, best.line);
    for (const r of driveRoads) {
      const h = closestOnLine(x, z, r.line);
      if (h.d < hit.d) { best = r; hit = h; }
    }
    const nx = -hit.tz, nz = hit.tx;
    const half = best.width / 2, sw = best.sidewalk || 1.8;
    const dist = Math.min(Math.max(half + 0.9, half + 0.35), half + Math.max(sw, 1.6) - 0.3);
    const sideDot = (x - hit.x) * nx + (z - hit.z) * nz;
    const side = sideDot > 0.35 ? 1 : -1;
    const heading = face ? headingOf(-hit.tx, -hit.tz) : headingOf(hit.tx, hit.tz);
    for (const extra of [0, 0.4, 0.8, 1.3, 1.9, 2.6, 3.4]) {
      for (const s of [side, -side]) {
        const px = hit.x + nx * s * (dist + extra), pz = hit.z + nz * s * (dist + extra);
        if (clear(px, pz)) return { x: round2(px), z: round2(pz), heading };
      }
    }
    return null;
  };

  const junctions: NonNullable<FurnitureData["junctions"]> = [];
  const seen = new Set<string>();
  for (const r of driveRoads) {
    for (const end of [r.line[0], r.line[r.line.length - 1]]) {
      const hits = driveRoads.filter((o) => closestOnLine(end[0], end[1], o.line).d < 1.2);
      const names = [...new Set(hits.map((h) => h.name).filter(Boolean))];
      if (hits.length < 2 || !names.length) continue;
      const key = `${end[0].toFixed(1)},${end[1].toFixed(1)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const placed = place(end[0], end[1]);
      if (!placed) continue;
      junctions.push({
        ...placed, names: names.slice(0, 2),
        blades: hits.filter((h) => h.name).slice(0, 2).map((h) => {
          const d = closestOnLine(end[0], end[1], h.line);
          return { name: h.name, dir: [d.tx, d.tz] as [number, number] };
        }),
      });
    }
  }
  const marks = parsed.marks.flatMap((m) => {
    if (m.kind === "crossing") return [m];
    const p = place(m.x, m.z, m.kind === "stop" || m.kind === "signal" || m.kind === "yield" || m.kind === "speed");
    return p ? [{ ...m, ...p }] : [];
  });
  for (const road of parsed.roads) {
    if (!road.maxspeed || road.line.length < 2) continue;
    const mid = road.line[Math.floor(road.line.length / 2)];
    const p = place(mid[0], mid[1], true);
    if (!p) continue;
    if (marks.some((m) => m.kind === "speed" && Math.hypot(m.x - p.x, m.z - p.z) < 28)) continue;
    marks.push({ kind: "speed", text: road.maxspeed.replace(/[^\d.]/g, "") || road.maxspeed, ...p });
  }
  for (const road of parsed.roads) {
    if (!road.ref || !["motorway", "trunk", "primary"].includes(road.kind) || road.line.length < 2) continue;
    const mid = road.line[Math.min(road.line.length - 1, Math.max(1, Math.floor(road.line.length * 0.2)))];
    const p = place(mid[0], mid[1], true);
    if (!p) continue;
    if (marks.some((m) => m.kind === "route" && m.text === road.ref && Math.hypot(m.x - p.x, m.z - p.z) < 80)) continue;
    marks.push({ kind: "route", text: road.ref, ...p });
  }
  const shops = parsed.shops.flatMap((s) => {
    if (parsed.buildings.some((b) => (b.name || b.brand) === s.name && Math.hypot(centroid(b.ring)[0] - s.x, centroid(b.ring)[1] - s.z) < 18)) return [];
    const p = place(s.x, s.z);
    return p ? [{ x: p.x, z: p.z, name: s.name, heading: p.heading }] : [];
  });
  const landmarks = parsed.landmarks.map((lm) => ({ ...lm }));
  const geyserNames = parsed.springs.filter((s) => s.kind === "geyser").map((s) => s.name || "");
  const plans = geyserNames.length ? await loadGeyserPlans(geyserNames) : new Map();
  const thermal: NonNullable<FurnitureData["thermal"]> = [];
  for (const s of parsed.springs) {
    const plan = s.kind === "geyser" ? plans.get(geyserKey(s.name)) ?? { ...typicalOf(s.name), next: null, source: "typical" } : null;
    thermal.push({
      kind: s.kind, x: s.x, z: s.z, h: plan?.height ?? (s.kind === "geyser" ? 8 : 1.2), r: s.r, name: s.name,
      interval: plan && "interval" in plan ? plan.interval : null,
      duration: plan && "duration" in plan ? plan.duration : null,
      height: plan && "height" in plan ? plan.height : null,
      next: plan && "next" in plan ? plan.next : null,
      source: plan && "source" in plan ? plan.source : undefined,
    });
  }
  for (const f of parsed.falls) {
    const drop = f.h ?? fallDrop(parsed, elev, x0, z0, f.x, f.z);
    const ends = fallEnds(parsed, elev, x0, z0, f.x, f.z);
    thermal.push({ kind: "waterfall", x: f.x, z: f.z, h: drop, name: f.name, height: drop, top: ends.top, base: ends.base });
  }
  const lamps = parsed.lamps.flatMap(([x, z]) => { const p = place(x, z); return p ? [[p.x, p.z] as [number, number]] : []; })
    .filter(([x, z]) => junctions.every((j) => Math.hypot(j.x - x, j.z - z) > 2.2));
  if (lamps.length < 3) for (const j of junctions) {
    const p = place(j.x + 3.2, j.z + 1.4);
    if (p && junctions.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 2.2)) lamps.push([p.x, p.z]);
  }
  const benches = parsed.benches.flatMap(([x, z]) => { const p = place(x, z); return p ? [[p.x, p.z] as [number, number]] : []; });
  const drive: number[][][] = [];
  // Compact carriageway rings from buffered roads, used by validation and debugging.
  for (const r of driveRoads) for (const ring of bufferLine(r.line, r.width / 2)) drive.push(ring.map(([x, z]) => [round2(x), round2(z)]));
  const walk: number[][][] = [];
  for (const r of parsed.roads) {
    if ((DRIVE.has(r.kind) || r.kind === "pedestrian") && r.walkLeft) {
      for (const ring of bufferLine(r.line, r.width / 2 + r.sidewalkLeft / 2)) walk.push(ring.map(([x, z]) => [round2(x), round2(z)]));
    }
  }
  return { junctions, marks, lamps, benches, drive, walk, landmarks, shops, thermal };
}

function fallEnds(parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, x: number, z: number): { top: [number, number]; base: [number, number] } {
  const pts: { p: [number, number]; y: number }[] = [{ p: [x, z], y: heightAt(elev, x0, z0, x, z) }];
  const water = parsed.waters
    .map((w) => ({ w, hit: closestOnLine(x, z, w.line) }))
    .filter((row) => row.hit.d < 30)
    .sort((a, b) => a.hit.d - b.hit.d)[0];
  if (water) {
    for (const p of densify(water.w.line, 3)) {
      if (Math.hypot(p[0] - x, p[1] - z) > 90) continue;
      pts.push({ p: [p[0], p[1]], y: heightAt(elev, x0, z0, p[0], p[1]) });
    }
    const near = pts.filter((q) => Math.hypot(q.p[0] - x, q.p[1] - z) <= 90);
    let top: [number, number] | null = null, base: [number, number] | null = null, best = 0;
    for (const a of near) for (const b of near) {
      const span = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]);
      if (span < 5 || span > 46) continue;
      const drop = a.y - b.y;
      const score = drop - span * 0.35;
      if (drop > 10 && score > best) { best = score; top = a.p; base = b.p; }
    }
    if (top && base) return { top, base };
  }
  for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2;
    for (const d of [8, 16, 28, 44, 64]) {
      const px = x + Math.cos(ang) * d, pz = z + Math.sin(ang) * d;
      pts.push({ p: [px, pz], y: heightAt(elev, x0, z0, px, pz) });
    }
  }
  let top: [number, number] = [x, z], base: [number, number] = [x, z], best = 0;
  for (const a of pts) for (const b of pts) {
    const span = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]);
    if (span < 4 || span > 78) continue;
    const drop = a.y - b.y;
    const score = drop / Math.max(8, span);
    if (drop > 8 && score > best) { best = score; top = a.p; base = b.p; }
  }
  if (best === 0) {
    let hi = pts[0], lo = pts[0];
    for (const q of pts) { if (q.y > hi.y) hi = q; if (q.y < lo.y) lo = q; }
    top = hi.p; base = lo.p;
  }
  return { top, base };
}

function fallDrop(parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, x: number, z: number): number {
  let best = 8;
  for (const w of parsed.waters) {
    const hit = closestOnLine(x, z, w.line);
    if (hit.d > 18) continue;
    const y0 = heightAt(elev, x0, z0, x, z);
    let lo = y0, hi = y0;
    for (const p of w.line) {
      if (Math.hypot(p[0] - x, p[1] - z) > 40) continue;
      const y = heightAt(elev, x0, z0, p[0], p[1]);
      lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
    best = Math.max(best, hi - lo);
  }
  return Math.max(4, Math.min(460, best));
}

function headingOf(dx: number, dz: number): number {
  return Math.round((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
}

function placeTrees(
  parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number,
  roads: RoadField, parts: Part[], maps: CoverMaps, lat: number, lon: number,
  canopyH: CanopyHeightMap | null = null,
): { x: number; z: number; y: number; h: number; r: number; kind: number }[] {
  const region = regionOf(lat, lon);
  const trees: { x: number; z: number; y: number; h: number; r: number; kind: number }[] = [];
  const paths = parsed.roads.filter((r) => r.kind === "path" || r.kind === "footway" || r.kind === "cycleway" || r.kind === "bridleway" || r.kind === "steps" || r.boardwalk);
  const blocked = (x: number, z: number) => onMask(roads.drive, roads.cols, roads.rows, roads.x0, roads.z0, x, z)
    || onMask(roads.walk, roads.cols, roads.rows, roads.x0, roads.z0, x, z)
    || parts.some((p) => pointInRing(x, z, ringOf(p)))
    || paths.some((r) => closestOnLine(x, z, r.line).d < r.width / 2 + 2.4)
    || parsed.landmarks.some((lm) => Math.hypot(lm.x - x, lm.z - z) < (lm.kind === "fountain" ? 11 : lm.kind === "statue" || lm.kind === "sculpture" || lm.kind === "monument" || lm.kind === "memorial" ? 4.2 : 2.4))
    || parsed.springs.some((s) => Math.hypot(s.x - x, s.z - z) < (s.kind === "geyser" ? 8 : (s.r ?? 4) + 2));
  const ll = (x: number, z: number): [number, number] => [lat - z / 110540, lon + x / (111320 * Math.cos((lat * Math.PI) / 180))];
  const measured = (x: number, z: number): number | null => {
    if (!canopyH) return null;
    const [la, lo] = ll(x, z);
    const h = canopyH.sample(la, lo);
    return h != null && h >= 2.5 ? h : null;
  };
  const push = (x: number, z: number, h: number, kind: number, measuredH = false) => {
    const cap = measuredH ? Math.max(region.treeH[1] + 4, 28) : region.treeH[1] + 2;
    let ht = Math.max(3.2, Math.min(cap, h));
    const warm = region.id === "socal" || region.id === "desert" || region.id === "florida" || region.id === "texas" || region.id === "southeast";
    const nearTown = parts.some((p) => {
      const c = centroid(ringOf(p));
      return Math.hypot(c[0] - x, c[1] - z) < 90;
    });
    if (kind === 1 && region.id !== "mountain" && region.id !== "southwest" && nearTown) kind = warm ? 4 : 0;
    if (nearTown && ht > 12) ht = 12;
    const rad = kind === 2 ? Math.max(1.6, Math.min(2.6, ht * 0.2)) : kind === 4 ? Math.max(2.2, Math.min(ht * 0.3, 3.4)) : Math.max(1.4, Math.min(2.8, ht * 0.22));
    trees.push({ x, z, y: heightAt(elev, x0, z0, x, z), h: ht, r: rad, kind });
  };
  for (const t of parsed.trees) {
    if (blocked(t.x, t.z)) continue;
    const ch = measured(t.x, t.z);
    push(t.x, t.z, t.h || ch || 8, speciesKind(t.species, t.leaf, region, t.x, t.z), !t.h && ch != null);
  }
  const taken = (x: number, z: number) => trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 36);
  if (maps.canopy || canopyH) {
    const cells: [number, number][] = [];
    for (let x = -HALF + 8; x < HALF - 8; x += 10) for (let z = -HALF + 8; z < HALF - 8; z += 10) cells.push([x, z]);
    cells.sort((a, b) => (a[0] * a[0] + a[1] * a[1]) - (b[0] * b[0] + b[1] * b[1]));
    for (const [x, z] of cells) {
      const [la, lo] = ll(x, z);
      const canopy = maps.canopy ? coverAt(maps, la, lo).canopy : 0;
      const ch = measured(x, z);
      if ((ch == null && canopy < 7) || blocked(x, z) || taken(x, z)) continue;
      const jitter = ((Math.round(x * 3) * 13 + Math.round(z * 5) * 7) % 10) / 10;
      if (ch == null && jitter * 100 > canopy + 22) continue;
      if (ch != null && ch < 3 && jitter > 0.35) continue;
      const h = ch ?? (region.treeH[0] + (region.treeH[1] - region.treeH[0]) * Math.min(1, canopy / 80));
      push(x + jitter * 2 - 1, z + jitter * 1.4 - 0.7, h, speciesKind(undefined, undefined, region, x, z), ch != null);
      if (trees.length > 1700) break;
    }
    // Street and parkway trees sit just off the carriageway where canopy supports them.
    for (const road of parsed.roads) {
      if (!DRIVE.has(road.kind) || road.bridge || road.layer !== 0 || road.service === "driveway") continue;
      const pts = densify(road.line, 14);
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], q = pts[Math.min(pts.length - 1, i + 1)];
        const dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz) || 1;
        const nx = -dz / L, nz = dx / L;
        for (const side of [-1, 1]) {
          const x = p[0] + nx * side * (road.width / 2 + 1.7), z = p[1] + nz * side * (road.width / 2 + 1.7);
          if (blocked(x, z) || taken(x, z)) continue;
          const [la, lo] = ll(x, z);
          const ch = measured(x, z);
          if (ch == null && (!maps.canopy || coverAt(maps, la, lo).canopy < 5)) continue;
          push(x, z, ch ?? (region.treeH[0] + 1.4), speciesKind(undefined, undefined, region, x, z, true), ch != null);
        }
      }
      if (trees.length > 1800) break;
    }
  } else {
    for (const park of parsed.parks) {
      const [a, b, c, d] = boundsOf(park);
      for (let x = a + 4; x < c; x += 11) for (let z = b + 4; z < d; z += 11) {
        if (!pointInRing(x, z, park) || blocked(x, z) || taken(x, z)) continue;
        push(x, z, 7 + ((x * 13 + z * 7) % 5), speciesKind(undefined, undefined, region, x, z));
      }
    }
  }
  // Yard trees beside houses when canopy or nearby trees support them.
  if (maps.canopy || canopyH) {
    for (const p of parts) {
      if (!["house", "detached", "residential", "bungalow", "yes", ""].includes(p.c ?? "yes") && (p.c ?? "yes") !== "yes") continue;
      if (ringArea(ringOf(p)) > 480) continue;
      const ring = ringOf(p);
      const c = centroid(ring);
      let roadHit: ReturnType<typeof closestOnLine> | null = null;
      for (const road of parsed.roads) {
        if (!DRIVE.has(road.kind)) continue;
        const hit = closestOnLine(c[0], c[1], road.line);
        if (!roadHit || hit.d < roadHit.d) roadHit = hit;
      }
      const spots: XY[] = [];
      if (roadHit && roadHit.d < 36) {
        const dx = c[0] - roadHit.x, dz = c[1] - roadHit.z, L = Math.hypot(dx, dz) || 1;
        spots.push([c[0] - (dx / L) * 7.2, c[1] - (dz / L) * 7.2]);
        spots.push([c[0] - (dx / L) * 7.2 - (dz / L) * 5.5, c[1] - (dz / L) * 7.2 + (dx / L) * 5.5]);
      }
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + (Math.abs(hashId(p.id)) % 7) * 0.2;
        spots.push([c[0] + Math.cos(a) * 8.4, c[1] + Math.sin(a) * 8.4]);
      }
      for (const [x, z] of spots) {
        if (blocked(x, z) || taken(x, z) || pointInRing(x, z, ring)) continue;
        const [la, lo] = ll(x, z);
        const ch = measured(x, z);
        if (ch == null && (!maps.canopy || coverAt(maps, la, lo).canopy < 5)) continue;
        push(x, z, ch ?? (region.treeH[0] + 0.8), speciesKind(undefined, undefined, region, x, z), ch != null);
        break;
      }
      if (trees.length > 2000) break;
    }
  }
  return trees.filter((t) => !blocked(t.x, t.z) && Math.abs(t.x) < HALF - 4 && Math.abs(t.z) < HALF - 4);
}

function speciesKind(species: string | undefined, leaf: string | undefined, region: RegionStyle, x: number, z: number, street = false): number {
  const s = `${species ?? ""} ${leaf ?? ""}`.toLowerCase();
  const warm = region.id === "socal" || region.id === "desert" || region.id === "florida" || region.id === "texas" || region.id === "southeast";
  if (/palm|washingtonia|phoenix|syagrus/.test(s)) return region.palm > 0 || region.id === "socal" || region.id === "florida" || region.id === "desert" ? 2 : 0;
  if (/juniper|piñon|pinon|pinyon/.test(s)) return 3;
  if (/live oak|liveoak|quercus virginiana|magnolia|ficus|eucalyptus|olive|camphor|pepper|holly|laurel/.test(s)) return warm ? 4 : 0;
  if (/needle|pine|fir|spruce|cedar|cypress/.test(s) || leaf === "needleleaved") return region.id === "southwest" ? 3 : 1;
  if (leaf === "broadleaved" || /oak|maple|elm|ash|crape|crepe|liquidambar/.test(s)) return warm && /oak/.test(s) ? 4 : 0;
  const u = Math.abs(Math.sin(x * 12.9898 + z * 78.233)) % 1;
  const palmShare = street ? Math.min(0.34, region.palm * 1.5) : region.palm * 0.55;
  if (region.palm > 0 && u < palmShare) return 2;
  if (region.id === "southwest") return u < 0.72 ? 3 : 0;
  // Street trees in towns are broadleaf. Conifers stay in forests and mountain towns.
  if (street && region.id !== "mountain") return warm ? 4 : 0;
  if (warm) return u < palmShare + 0.55 ? 4 : 0;
  if (u < palmShare + region.evergreen) return 1;
  return 0;
}

function packFences(parsed: LiveParsed): FenceLine[] {
  const out: FenceLine[] = [];
  for (const f of parsed.fences) {
    if (f.line.length < 2) continue;
    const nums = f.line.flatMap(([x, z]) => [Math.round(x * 10), Math.round(z * 10)]);
    out.push([f.kind, ...nums]);
  }
  return out;
}

function ringOf(p: Part): XY[] {
  const r: XY[] = [];
  for (let i = 0; i < p.p.length; i += 2) r.push([p.p[i] / 100, p.p[i + 1] / 100]);
  return r;
}

function packWorld(
  lat: number, lon: number,
  elev: { h: Float32Array; cols: number; rows: number; base: number },
  parsed: LiveParsed, roads: RoadField,
  lots: { lots: Sheet; paint: Sheet; mask: Uint8Array },
  parts: Part[], furniture: FurnitureData,
  trees: { x: number; z: number; y: number; h: number; r: number; kind: number }[],
  fences: FenceLine[],
  maps: CoverMaps,
  aerial: import("./raster").Raster | null,
): BuiltWorld {
  const x0 = -HALF, z0 = -HALF;
  const ground = new Sheet();
  emitRibbons(ground, parsed, elev, x0, z0, parts);
  // lots already triangulated
  const cover = new Uint8Array(elev.cols * elev.rows);
  for (let j = 0; j < elev.rows; j++) for (let i = 0; i < elev.cols; i++) {
    let hit = 0;
    for (let dj = -1; dj <= 1 && !hit; dj++) for (let di = -1; di <= 1 && !hit; di++) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= elev.cols || jj >= elev.rows) continue;
      const k = jj * elev.cols + ii;
      if (roads.drive[k] || roads.walk[k] || lots.mask[k]) hit = 1;
    }
    const k0 = j * elev.cols + i;
    let punch = roads.drive[k0] || roads.walk[k0] ? 1 : 0;
    // Driveways and streets need a one-cell margin so coarse ground cannot climb through the pavement.
    // Paths stay on their own cells; a wider punch left a gray ducked edge beside the trail.
    if (!punch && roads.drive[k0] === 0) {
      for (let dj = -1; dj <= 1 && !punch; dj++) for (let di = -1; di <= 1 && !punch; di++) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= elev.cols || jj >= elev.rows) continue;
        const k = jj * elev.cols + ii;
        if (roads.drive[k]) punch = 1;
      }
    }
    cover[k0] = punch ? 1 : hit ? 2 : 0;
  }
  const colour = colourGrid(lat, lon, elev, x0, z0, parsed, maps, aerial);

  const tiles: Record<string, Pack<TileMeta>> = {};
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
    const tx0 = x0 + i * TILE, tz0 = z0 + j * TILE;
    const hh = sliceGrid(elev.h, elev.cols, i * (TILE / STEP), j * (TILE / STEP), TILE / STEP + 1, TILE / STEP + 1, 50);
    const cv = sliceGridU8(cover, elev.cols, i * (TILE / STEP), j * (TILE / STEP), TILE / STEP + 1, TILE / STEP + 1);
    const col = sliceColour(colour, i, j, TILE / STEP / 4 + 1);
    const rows: TileMeta["ground"] = [];
    const arrays: Record<string, Int16Array | Uint8Array | Uint32Array | Int32Array> = { h: hh, cover: cv, ...col };
    let v0 = 0, i0 = 0;
    const ps: Int16Array[] = [], as: Uint8Array[] = [], ix: Uint32Array[] = [];
    for (let cj = 0; cj < TILE / 128; cj++) for (let ci = 0; ci < TILE / 128; ci++) {
      const cx0 = tx0 + ci * 128, cz0 = tz0 + cj * 128;
      for (const [name, a, b] of [["ground", ground, lots.lots], ["paint", lots.paint, new Sheet()]] as const) {
        const sheet = chunkSheet(a, b, cx0, cz0, 128);
        if (!sheet.idx.length) continue;
        rows.push([name, sheet.ox, sheet.oz, v0, sheet.pos.length / 3, i0, sheet.idx.length]);
        ps.push(sheet.pos); as.push(sheet.attr); ix.push(sheet.idx.map((v) => v + v0));
        v0 += sheet.pos.length / 3; i0 += sheet.idx.length;
      }
    }
    if (ps.length) {
      arrays.p = planar16(concatI16(ps), 3);
      arrays.a = planar8(concatU8(as), 5);
      arrays.i = concatU32(ix);
    }
    const buildings = parts.filter((p) => {
      const c = centroid(ringOf(p));
      return c[0] >= tx0 && c[0] < tx0 + TILE && c[1] >= tz0 && c[1] < tz0 + TILE;
    });
    const tileFences = fences.filter((f) => {
      const xs = f.slice(1).filter((_, k) => k % 2 === 0).map((v) => Number(v) / 10);
      const zs = f.slice(1).filter((_, k) => k % 2 === 1).map((v) => Number(v) / 10);
      const cx = xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
      const cz = zs.reduce((a, b) => a + b, 0) / Math.max(1, zs.length);
      return cx >= tx0 && cx < tx0 + TILE && cz >= tz0 && cz < tz0 + TILE;
    });
    tiles[`${i}_${j}`] = packOf({ ground: rows, buildings, fences: tileFences, markers: [] }, arrays, {
      h: [TILE / STEP + 1, TILE / STEP + 1], cover: [TILE / STEP + 1, TILE / STEP + 1],
      r: [TILE / STEP / 4 + 1, TILE / STEP / 4 + 1], g: [TILE / STEP / 4 + 1, TILE / STEP / 4 + 1],
      b: [TILE / STEP / 4 + 1, TILE / STEP / 4 + 1], w: [TILE / STEP / 4 + 1, TILE / STEP / 4 + 1],
      ...(arrays.p ? { p: [3, arrays.p.length / 3], a: [5, arrays.a.length / 5], i: [1, arrays.i.length] } : {}),
    });
  }

  const coarseH = downsample(elev.h, elev.cols, elev.rows, 8, 10);
  const coarseC = downsampleColour(colour, Math.ceil(elev.cols / 4));
  const look = lookOf(lat, lon);
  const start = pickStart(parsed);
  const furnitureLamps = (furniture.lamps ?? []).map((p) => Array.isArray(p) ? p : [p.x, p.z] as [number, number]);
  const woods: Record<string, Pack> = {};
  const woodKey = "0_0";
  const tv = new Int16Array(trees.length * 6);
  trees.forEach((t, i) => {
    tv[i] = Math.round(t.x * 5); tv[trees.length + i] = Math.round(t.z * 5); tv[2 * trees.length + i] = Math.round(t.y * 10);
    tv[3 * trees.length + i] = Math.round(t.h * 5); tv[4 * trees.length + i] = Math.round(t.r * 10); tv[5 * trees.length + i] = t.kind;
  });
  woods[woodKey] = packOf({}, { v: tv }, { v: [6, trees.length] });

  const geo = geoPoly(lat, lon, x0, z0, HALF, HALF);
  const basePack = packOf({
    x0, z0, step: STEP, scale: 0.02, cols: elev.cols, rows: elev.rows, tile: TILE, coarse: 0.1,
    geo, woods: [[0, 0]], kind: "live", lat, lon, base: elev.base,
    square: { lamps: furnitureLamps.slice(0, 80), trees: [], flagpole: [0, 0], furniture },
  }, { h: coarseH, ...coarseC }, {
    h: [Math.ceil(elev.rows / 8), Math.ceil(elev.cols / 8)],
    r: [Math.ceil(elev.rows / 4), Math.ceil(elev.cols / 4)],
    g: [Math.ceil(elev.rows / 4), Math.ceil(elev.cols / 4)],
    b: [Math.ceil(elev.rows / 4), Math.ceil(elev.cols / 4)],
    w: [Math.ceil(elev.rows / 4), Math.ceil(elev.cols / 4)],
  }) as Pack<BaseMeta>;

  return {
    lat, lon, base: elev.base, look, tz: tzOf(lon), name: "Live drop-in", region: `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`,
    basePack, tiles, woods, furniture, start,
  };
}

function driveRoadsOf(parsed: LiveParsed): LiveRoad[] {
  return parsed.roads.filter((r) => (DRIVE.has(r.kind) || r.kind === "pedestrian") && !r.bridge && r.layer === 0);
}

const SUBURB = new Set(["residential", "unclassified", "living_street", "tertiary", "secondary", "primary"]);

/** Suburban streets with houses get sidewalks and curbs. Rural roads without frontage stay bare. */
function attachFrontageWalks(parsed: LiveParsed): void {
  for (const r of parsed.roads) {
    if (!SUBURB.has(r.kind) || r.bridge || r.service === "driveway") continue;
    if (r.walkLeft && r.walkRight) continue;
    let hits = 0;
    for (const b of parsed.buildings) {
      const c = centroid(b.ring);
      if (closestOnLine(c[0], c[1], r.line).d < 22) hits++;
      if (hits >= 2) break;
    }
    if (hits < 2) continue;
    const sw = Math.min(2.2, r.sidewalk || 1.8);
    if (!r.walkLeft) { r.walkLeft = true; r.sidewalkLeft = sw; }
    if (!r.walkRight) { r.walkRight = true; r.sidewalkRight = sw; }
    r.walk = true;
    r.sidewalk = sw;
  }
}

/** Level each street across its width and follow a smoothed grade along its length. */
function gradeRoads(parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number): void {
  const cols = elev.cols, rows = elev.rows;
  const hsum = new Float32Array(cols * rows), wsum = new Float32Array(cols * rows);
  for (const r of parsed.roads) {
    if (r.bridge || r.layer !== 0 || r.line.length < 2) continue;
    const drive = DRIVE.has(r.kind) || r.kind === "pedestrian";
    const path = r.kind === "footway" || r.kind === "path" || r.kind === "cycleway";
    if (!drive && !path) continue;
    const pts = densify(r.line, 3);
    const ys = pts.map((p) => heightAt(elev, x0, z0, p[0], p[1]));
    const smooth = ys.map((_, i) => {
      let s = 0, n = 0;
      for (let k = Math.max(0, i - 2); k <= Math.min(ys.length - 1, i + 2); k++) { s += ys[k]; n++; }
      return s / n;
    });
    const rad = r.width / 2 + Math.max(r.sidewalkLeft, r.sidewalkRight, drive ? 1.8 : 0.4) + 1.2;
    for (let p = 0; p < pts.length; p++) {
      const [x, z] = pts[p], y = smooth[p];
      const i0 = Math.max(0, Math.floor((x - rad - x0) / STEP)), i1 = Math.min(cols - 1, Math.ceil((x + rad - x0) / STEP));
      const j0 = Math.max(0, Math.floor((z - rad - z0) / STEP)), j1 = Math.min(rows - 1, Math.ceil((z + rad - z0) / STEP));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(x0 + i * STEP - x, z0 + j * STEP - z);
        if (d > rad) continue;
        const w = 1 - d / rad;
        const k = j * cols + i;
        hsum[k] += y * w;
        wsum[k] += w;
      }
    }
  }
  for (let k = 0; k < elev.h.length; k++) {
    if (wsum[k] < 0.08) continue;
    const target = hsum[k] / wsum[k];
    const fade = Math.min(1, wsum[k] / 1.4);
    elev.h[k] = elev.h[k] * (1 - fade) + target * fade;
  }
}

function emitRibbons(sheet: Sheet, parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, parts: Part[] = []): void {
  const drives = driveRoadsOf(parsed);
  const blocked = (x: number, z: number) => carriagewayHit(x, z, drives, 0.04);
  const inBuilding = (x: number, z: number) => parts.some((p) => pointInRing(x, z, ringOf(p))) || parsed.buildings.some((b) => pointInRing(x, z, b.ring));
  const corners: { inner: XY; outer: XY }[] = [];
  const generated: XY[][] = [];
  for (const r of parsed.roads) {
    if ((DRIVE.has(r.kind) || r.kind === "pedestrian") && !r.bridge && r.layer === 0) {
      const driveway = r.service === "driveway" || r.service === "parking_aisle";
      emitStrip(sheet, r.line, -r.width / 2, r.width / 2, elev, x0, z0, ROAD_Z, driveway ? COL.lot : COL.road, LAYER.asphalt, inBuilding);
      if (!driveway && r.markings) emitLaneMarks(sheet, r, elev, x0, z0);
      if (r.walkLeft && r.sidewalkLeft > 0.4) {
        emitClippedSidewalk(sheet, r.line, r.width / 2, r.width / 2 + r.sidewalkLeft, blocked, elev, x0, z0, corners, generated);
        if (r.kerb !== false) emitCurb(sheet, r.line, r.width / 2, blocked, elev, x0, z0);
      } else if (!driveway && r.kerb !== false && SUBURB.has(r.kind)) emitCurb(sheet, r.line, r.width / 2, blocked, elev, x0, z0);
      if (r.walkRight && r.sidewalkRight > 0.4) {
        emitClippedSidewalk(sheet, r.line, -(r.width / 2), -(r.width / 2 + r.sidewalkRight), blocked, elev, x0, z0, corners, generated);
        if (r.kerb !== false) emitCurb(sheet, r.line, -r.width / 2, blocked, elev, x0, z0);
      } else if (!driveway && r.kerb !== false && SUBURB.has(r.kind)) emitCurb(sheet, r.line, -r.width / 2, blocked, elev, x0, z0);
      if (r.separate) fillSeparateWalk(sheet, r, parsed, blocked, elev, x0, z0, corners, generated);
    }
  }
  emitDriveways(sheet, parsed, parts, elev, x0, z0);
  emitYards(sheet, parts, parsed, elev, x0, z0, blocked);
  const drawnCross: XY[] = [];
  for (const r of parsed.roads) {
    if (r.footway === "crossing") {
      const mid = r.line[Math.floor(r.line.length / 2)];
      if (lineLength(r.line) < 22 && drawnCross.every((p) => Math.hypot(p[0] - mid[0], p[1] - mid[1]) > 11)) {
        emitCrosswalk(sheet, r, drives, elev, x0, z0);
        drawnCross.push(mid);
      }
      continue;
    }
    if (!(r.kind === "footway" || r.kind === "path" || r.kind === "cycleway" || r.kind === "steps")) continue;
    const mappedSidewalk = r.footway === "sidewalk" || (r.kind === "footway" && !r.name);
    if (mappedSidewalk && generated.some((line) => r.line.some((p) => closestOnLine(p[0], p[1], line).d < 1.6))) continue;
    const trail = trailPaint(r);
    const half = Math.max(0.85, r.width / 2 + 0.28);
    for (const run of clipOffsetRibbon(r.line, -half, half, blocked, 0.45)) {
      emitRibbonRun(sheet, run.inner, run.outer, elev, x0, z0, ROAD_Z + 0.01, trail.col, trail.layer, blocked);
    }
  }
  emitCornerJoins(sheet, corners, blocked, elev, x0, z0);
  for (const w of parsed.waters) {
    const half = w.kind === "stream" ? Math.max(1.7, w.width / 2) : Math.max(1.2, w.width / 2);
    emitStrip(sheet, w.line, -half, half, elev, x0, z0, 0.03, w.kind === "stream" ? rgb8("#2a6274") : COL.water, LAYER.plain, undefined, true);
  }
}

function trailPaint(r: LiveRoad): { col: [number, number, number]; layer: number } {
  const s = (r.surface || "").toLowerCase();
  if (r.boardwalk || s === "wood" || s === "boardwalk") return { col: COL.board, layer: LAYER.wood };
  if (["asphalt", "concrete", "paved", "paving_stones", "sett"].includes(s)) return { col: COL.walk, layer: LAYER.concrete };
  if (["gravel", "fine_gravel", "compacted", "pebblestone", "rock"].includes(s)) return { col: COL.gravel, layer: LAYER.gravel };
  if (r.kind === "path" || ["dirt", "earth", "ground", "mud", "grass", "sand"].includes(s)) return { col: COL.dirt, layer: LAYER.gravel };
  if (r.kind === "footway" && r.footway !== "sidewalk") return { col: COL.dirt, layer: LAYER.gravel };
  return { col: COL.dirt, layer: LAYER.gravel };
}

function emitClippedSidewalk(
  sheet: Sheet, line: XY[], dInner: number, dOuter: number, blocked: (x: number, z: number) => boolean,
  elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number,
  corners: { inner: XY; outer: XY }[], generated: XY[][],
): void {
  for (const run of clipOffsetRibbon(line, dInner, dOuter, blocked, 0.5)) {
    emitRibbonRun(sheet, run.inner, run.outer, elev, x0, z0, WALK_Z, COL.walk, LAYER.concrete, blocked);
    const mid = run.inner.map((p, i) => [(p[0] + run.outer[i][0]) / 2, (p[1] + run.outer[i][1]) / 2] as XY);
    generated.push(mid);
    corners.push(
      { inner: run.inner[0], outer: run.outer[0] },
      { inner: run.inner[run.inner.length - 1], outer: run.outer[run.outer.length - 1] },
    );
  }
}

function emitRibbonRun(
  sheet: Sheet, inner: XY[], outer: XY[], elev: { h: Float32Array; cols: number; rows: number },
  x0: number, z0: number, lift: number, col: [number, number, number], layer: number,
  blocked: (x: number, z: number) => boolean,
): void {
  const y = (p: XY) => heightAt(elev, x0, z0, p[0], p[1]) + lift;
  for (let i = 0; i < inner.length - 1; i++) {
    const p0 = inner[i], p1 = outer[i], p2 = inner[i + 1], p3 = outer[i + 1];
    const mx = (p0[0] + p1[0] + p2[0] + p3[0]) / 4, mz = (p0[1] + p1[1] + p2[1] + p3[1]) / 4;
    if (blocked(mx, mz)) continue;
    upTri(sheet, p0, y(p0), p1, y(p1), p2, y(p2), col, layer);
    upTri(sheet, p1, y(p1), p3, y(p3), p2, y(p2), col, layer);
  }
}

function emitCornerJoins(
  sheet: Sheet, ends: { inner: XY; outer: XY }[], blocked: (x: number, z: number) => boolean,
  elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number,
  col: [number, number, number] = COL.walk, layer = LAYER.concrete,
): void {
  const used = new Set<number>();
  const mid = (e: { inner: XY; outer: XY }): XY => [(e.inner[0] + e.outer[0]) / 2, (e.inner[1] + e.outer[1]) / 2];
  for (let i = 0; i < ends.length; i++) {
    if (used.has(i)) continue;
    let best = -1, bestD = 8.2;
    const a = mid(ends[i]);
    for (let j = i + 1; j < ends.length; j++) {
      if (used.has(j)) continue;
      const b = mid(ends[j]);
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (d < 0.45 || d > bestD) continue;
      if (!cornerClear(ends[i], ends[j], blocked)) continue;
      best = j; bestD = d;
    }
    if (best < 0) continue;
    used.add(i); used.add(best);
    emitCornerPatch(sheet, ends[i], ends[best], blocked, elev, x0, z0, col, layer);
  }
}

function cornerClear(a: { inner: XY; outer: XY }, b: { inner: XY; outer: XY }, blocked: (x: number, z: number) => boolean): boolean {
  const samples: XY[] = [
    a.inner, a.outer, b.inner, b.outer,
    [(a.inner[0] + b.inner[0]) / 2, (a.inner[1] + b.inner[1]) / 2],
    [(a.outer[0] + b.outer[0]) / 2, (a.outer[1] + b.outer[1]) / 2],
    [(a.inner[0] + a.outer[0] + b.inner[0] + b.outer[0]) / 4, (a.inner[1] + a.outer[1] + b.inner[1] + b.outer[1]) / 4],
  ];
  return samples.every((p) => !blocked(p[0], p[1]));
}

function emitCornerPatch(
  sheet: Sheet, a: { inner: XY; outer: XY }, b: { inner: XY; outer: XY }, blocked: (x: number, z: number) => boolean,
  elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number,
  col: [number, number, number] = COL.walk, layer = LAYER.concrete,
): void {
  // Join the nearer edges so the patch follows the corner instead of spanning the roadway.
  const pairs: [XY, XY][] = [[a.inner, b.inner], [a.inner, b.outer], [a.outer, b.inner], [a.outer, b.outer]];
  pairs.sort((p, q) => Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) - Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]));
  const nearA = pairs[0][0], nearB = pairs[0][1];
  const farA = nearA === a.inner ? a.outer : a.inner;
  const farB = nearB === b.inner ? b.outer : b.inner;
  if (!cornerClear({ inner: nearA, outer: farA }, { inner: nearB, outer: farB }, blocked)) return;
  const y = (p: XY) => heightAt(elev, x0, z0, p[0], p[1]) + WALK_Z;
  // Fillet the corner with a short arc so the join is not a jagged pair of triangles.
  const midNear: XY = [(nearA[0] + nearB[0]) / 2, (nearA[1] + nearB[1]) / 2];
  const midFar: XY = [(farA[0] + farB[0]) / 2, (farA[1] + farB[1]) / 2];
  if (blocked(midNear[0], midNear[1]) || blocked(midFar[0], midFar[1])) return;
  upTri(sheet, farA, y(farA), nearA, y(nearA), midFar, y(midFar), col, layer);
  upTri(sheet, nearA, y(nearA), midNear, y(midNear), midFar, y(midFar), col, layer);
  upTri(sheet, midFar, y(midFar), midNear, y(midNear), farB, y(farB), col, layer);
  upTri(sheet, midNear, y(midNear), nearB, y(nearB), farB, y(farB), col, layer);
}

function emitLaneMarks(sheet: Sheet, road: LiveRoad, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number): void {
  if (road.line.length < 2 || lineLength(road.line) < 12) return;
  const col = road.oneway ? COL.white : COL.yellow;
  const pts = densify(road.line, 1.6);
  for (let i = 0; i < pts.length - 1; i += 2) {
    emitStrip(sheet, [pts[i], pts[i + 1]], -0.06, 0.06, elev, x0, z0, PAINT_Z, col, LAYER.plain);
  }
}

function emitCurb(
  sheet: Sheet, line: XY[], distOff: number, blocked: (x: number, z: number) => boolean,
  elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number,
): void {
  const sign = distOff < 0 ? -1 : 1;
  const inner = distOff - sign * 0.02;
  const outer = distOff + sign * 0.22;
  for (const run of clipOffsetRibbon(line, Math.min(inner, outer), Math.max(inner, outer), () => false, 0.6)) {
    const yRoad = (p: XY) => heightAt(elev, x0, z0, p[0], p[1]) + ROAD_Z;
    const yWalk = (p: XY) => heightAt(elev, x0, z0, p[0], p[1]) + WALK_Z + 0.02;
    for (let i = 0; i < run.inner.length - 1; i++) {
      const a = run.inner[i], b = run.outer[i], c = run.inner[i + 1], d = run.outer[i + 1];
      const mx = (a[0] + b[0] + c[0] + d[0]) / 4, mz = (a[1] + b[1] + c[1] + d[1]) / 4;
      if (blocked(mx, mz)) continue;
      upTri(sheet, a, yWalk(a), b, yWalk(b), c, yWalk(c), COL.curb, LAYER.concrete);
      upTri(sheet, b, yWalk(b), d, yWalk(d), c, yWalk(c), COL.curb, LAYER.concrete);
      // Vertical face so the curb reads as a step from the carriageway.
      const faceA = sign > 0 ? a : b, faceB = sign > 0 ? c : d;
      sheet.tri(faceA[0], yRoad(faceA), faceA[1], faceB[0], yRoad(faceB), faceB[1], faceB[0], yWalk(faceB), faceB[1], COL.curb, LAYER.concrete);
      sheet.tri(faceA[0], yRoad(faceA), faceA[1], faceB[0], yWalk(faceB), faceB[1], faceA[0], yWalk(faceA), faceA[1], COL.curb, LAYER.concrete);
    }
  }
}

function emitCrosswalk(sheet: Sheet, crossing: LiveRoad, drives: LiveRoad[], elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number): void {
  if (!drives.length || crossing.line.length < 2) return;
  const a0 = crossing.line[0], a1 = crossing.line[crossing.line.length - 1];
  const cdx = a1[0] - a0[0], cdz = a1[1] - a0[1], cL = Math.hypot(cdx, cdz) || 1;
  const ctx = cdx / cL, ctz = cdz / cL;
  const mid = crossing.line[Math.floor(crossing.line.length / 2)];
  let best: { road: LiveRoad; hit: ReturnType<typeof closestOnLine>; score: number; align: number } | null = null;
  for (const r of drives) {
    const hit = closestOnLine(mid[0], mid[1], r.line);
    if (hit.d > r.width / 2 + 2.4) continue;
    const align = Math.abs(hit.tx * ctx + hit.tz * ctz);
    const score = hit.d + align * 10;
    if (!best || score < best.score) best = { road: r, hit, score, align };
  }
  if (!best || best.align > 0.62) return;
  const { road: near, hit } = best;
  if (near.kind === "service" || near.kind === "pedestrian" || near.width < 5) return;
  // Keep the zebra on the approach, clear of the crossing street, so intersection paint does not pile up.
  let cx0 = hit.x, cz0 = hit.z, tx = hit.tx, tz = hit.tz;
  const others = drives.filter((r) => r !== near);
  const insideJunction = (x: number, z: number) => others.some((r) => closestOnLine(x, z, r.line).d < r.width / 2 + 0.6);
  if (insideJunction(cx0, cz0)) {
    let placed = false;
    for (const dir of [1, -1]) {
      for (let step = 2; step <= 16; step += 1) {
        const x = hit.x + hit.tx * dir * step, z = hit.z + hit.tz * dir * step;
        const on = closestOnLine(x, z, near.line);
        if (on.d > 1.2) break;
        if (!insideJunction(on.x, on.z)) {
          cx0 = on.x; cz0 = on.z; tx = on.tx; tz = on.tz;
          placed = true;
          break;
        }
      }
      if (placed) break;
    }
    if (!placed) return;
  }
  const nx = -tz, nz = tx;
  // Zebra bars run with traffic and are spaced across the carriageway.
  const halfDepth = 1.55;
  const usable = Math.max(3.2, near.width - 0.8);
  const bars = Math.max(4, Math.min(9, Math.round(usable / 0.85)));
  const gap = usable / bars;
  for (let i = 0; i < bars; i++) {
    const off = (i - (bars - 1) / 2) * gap;
    const cx = cx0 + nx * off, cz = cz0 + nz * off;
    const a: XY = [cx - tx * halfDepth, cz - tz * halfDepth];
    const b: XY = [cx + tx * halfDepth, cz + tz * halfDepth];
    emitStrip(sheet, [a, b], -0.18, 0.18, elev, x0, z0, PAINT_Z, COL.white, LAYER.plain);
  }
}

function emitStrip(sheet: Sheet, line: XY[], d0: number, d1: number, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, lift: number, col: [number, number, number], layer: number, skip?: (x: number, z: number) => boolean, drape = false): void {
  if (line.length < 2) return;
  const pts = densify(line, 1.4);
  const a = offsetPolyline(pts, d0), b = offsetPolyline(pts, d1);
  // Both edges share the centre-line height so the carriageway stays level across its width.
  // Streams follow the ground, otherwise a hillside channel reads as a bright floating scratch.
  const y = (i: number) => heightAt(elev, x0, z0, pts[i][0], pts[i][1]) + lift;
  const yd = (p: XY) => heightAt(elev, x0, z0, p[0], p[1]) + lift;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = a[i], p1 = b[i], p2 = a[i + 1], p3 = b[i + 1];
    const mx = (p0[0] + p1[0] + p2[0] + p3[0]) / 4, mz = (p0[1] + p1[1] + p2[1] + p3[1]) / 4;
    if (skip?.(mx, mz)) continue;
    const y0 = drape ? yd(p0) : y(i), y1 = drape ? yd(p1) : y(i), y2 = drape ? yd(p2) : y(i + 1), y3 = drape ? yd(p3) : y(i + 1);
    upTri(sheet, p0, y0, p1, y1, p2, y2, col, layer);
    upTri(sheet, p1, y1, p3, y3, p2, y2, col, layer);
  }
}

function fillSeparateWalk(
  sheet: Sheet, road: LiveRoad, parsed: LiveParsed, blocked: (x: number, z: number) => boolean,
  elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number,
  corners: { inner: XY; outer: XY }[], generated: XY[][],
): void {
  const mapped = parsed.roads.filter((r) => r.kind === "footway" && (r.footway === "sidewalk" || (!r.name && r.footway !== "crossing")));
  if (!mapped.length) return;
  const pts = densify(road.line, 6);
  for (const side of [1, -1]) {
    if (side > 0 && road.walkLeft) continue;
    if (side < 0 && road.walkRight) continue;
    let near = 0, far = 0, n = 0;
    for (const p of pts) {
      let best = 99;
      for (const m of mapped) best = Math.min(best, closestOnLine(p[0], p[1], m.line).d);
      if (best < road.width / 2 + 7.5 && best > road.width / 2 + 0.3) { near += road.width / 2; far += best; n++; }
    }
    if (n < 2) continue;
    const outer = Math.min(road.width / 2 + 5.2, Math.max(road.width / 2 + 1.8, far / n));
    emitClippedSidewalk(sheet, road.line, side * road.width / 2, side * outer, blocked, elev, x0, z0, corners, generated);
    if (road.kerb) emitCurb(sheet, road.line, side * road.width / 2, blocked, elev, x0, z0);
  }
}

function yardColour(x: number, z: number): [number, number, number] {
  const u = Math.abs(Math.sin(x * 0.37 + z * 0.19));
  if (u > 0.72) return COL.gravel;
  if (u > 0.46) return COL.dirt;
  if (u > 0.28) return rgb8("#6d7a45");
  return COL.grass;
}

function emitYards(sheet: Sheet, parts: Part[], parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, blocked: (x: number, z: number) => boolean): void {
  const drives = driveRoadsOf(parsed).filter((r) => r.service !== "driveway" && r.kind !== "pedestrian");
  for (const part of parts) {
    const ring = ringOf(part);
    const area = ringArea(ring);
    if (area > 900 || area < 36) continue;
    const c = centroid(ring);
    let hit = { x: c[0], z: c[1] + 8, d: 99, tx: 1, tz: 0 };
    for (const r of drives) {
      const h = closestOnLine(c[0], c[1], r.line);
      if (h.d < hit.d) hit = h;
    }
    const dx = c[0] - hit.x, dz = c[1] - hit.z, L = Math.hypot(dx, dz) || 1;
    const ux = dx / L, uz = dz / L;
    const spots: XY[] = [
      [c[0] - ux * 6.2, c[1] - uz * 6.2],
      [c[0] - ux * 5.4 - uz * 4.2, c[1] - uz * 5.4 + ux * 4.2],
      [c[0] + ux * 5.6, c[1] + uz * 5.6],
      [c[0] - uz * 6.4, c[1] + ux * 6.4],
    ];
    for (const [x, z] of spots) {
      if (blocked(x, z) || pointInRing(x, z, ring)) continue;
      const y = heightAt(elev, x0, z0, x, z) + 0.5;
      const s = 2.8;
      const col = yardColour(x, z);
      upTri(sheet, [x - s, z - s], y, [x + s, z - s], y, [x + s, z + s], y, col, LAYER.grass);
      upTri(sheet, [x - s, z - s], y, [x + s, z + s], y, [x - s, z + s], y, col, LAYER.grass);
    }
  }
}

function emitDriveways(sheet: Sheet, parsed: LiveParsed, parts: Part[], elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number): void {
  const drives = driveRoadsOf(parsed).filter((r) => r.service !== "driveway" && r.kind !== "pedestrian");
  if (!drives.length) return;
  for (const part of parts) {
    const cls = part.c ?? "yes";
    const ring = ringOf(part);
    const area = ringArea(ring);
    if (area > 900 || area < 36) continue;
    if (!["house", "detached", "residential", "bungalow", "semidetached_house", "terrace", "yes", ""].includes(cls)) continue;
    const c = centroid(ring);
    // Use the wall that faces a street, so the drive leaves the garage side rather than a closer back road.
    let best: LiveRoad | null = null, hit = { x: 0, z: 0, d: 99, tx: 1, tz: 0 }, edge: XY = c, faceD = 99;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
      for (const r of drives) {
        const h = closestOnLine(mx, mz, r.line);
        if (h.d < faceD) { faceD = h.d; best = r; hit = h; edge = [mx, mz]; }
      }
    }
    if (!best || faceD < 1.2 || faceD > 42) continue;
    const dx = edge[0] - hit.x, dz = edge[1] - hit.z, L = Math.hypot(dx, dz) || 1;
    const ux = dx / L, uz = dz / L;
    // Shift toward the garage bay along the front wall.
    edge = [edge[0] - uz * 1.6, edge[1] + ux * 1.6];
    const curb: XY = [hit.x + ux * (best.width / 2 - 0.15), hit.z + uz * (best.width / 2 - 0.15)];
    if (Math.hypot(edge[0] - curb[0], edge[1] - curb[1]) < 1.2) continue;
    const y0 = heightAt(elev, x0, z0, curb[0], curb[1]) + 0.58;
    const y1 = heightAt(elev, x0, z0, edge[0], edge[1]) + 0.58;
    const px = -uz * 1.85, pz = ux * 1.85;
    const a: XY = [curb[0] - px, curb[1] - pz], b: XY = [curb[0] + px, curb[1] + pz];
    const d: XY = [edge[0] + px, edge[1] + pz], e: XY = [edge[0] - px, edge[1] - pz];
    upTri(sheet, a, y0, b, y0, d, y1, rgb8("#b7b0a2"), LAYER.concrete);
    upTri(sheet, a, y0, d, y1, e, y1, rgb8("#b7b0a2"), LAYER.concrete);
  }
}

function upTri(sheet: Sheet, a: XY, ay: number, b: XY, by: number, c: XY, cy: number, col: [number, number, number], layer: number): void {
  const ny = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
  if (ny >= 0) sheet.tri(a[0], ay, a[1], b[0], by, b[1], c[0], cy, c[1], col, layer);
  else sheet.tri(a[0], ay, a[1], c[0], cy, c[1], b[0], by, b[1], col, layer);
}

function chunkSheet(a: Sheet, b: Sheet, tx0: number, tz0: number, tile: number): { ox: number; oz: number; pos: Int16Array; attr: Uint8Array; idx: Uint32Array } {
  const ox = tx0 + tile / 2, oz = tz0 + tile / 2;
  const pos: number[] = [], attr: number[] = [], idx: number[] = [];
  const take = (s: Sheet) => {
    for (let t = 0; t < s.t.length; t += 3) {
      const ids = [s.t[t], s.t[t + 1], s.t[t + 2]];
      const cx = ids.reduce((n, i) => n + s.v[i * 3], 0) / 3;
      const cz = ids.reduce((n, i) => n + s.v[i * 3 + 2], 0) / 3;
      if (cx < tx0 || cz < tz0 || cx >= tx0 + tile || cz >= tz0 + tile) continue;
      const base = pos.length / 3;
      for (const i of ids) {
        pos.push(Math.round((s.v[i * 3] - ox) * 100), Math.round(s.v[i * 3 + 1] * 100), Math.round((s.v[i * 3 + 2] - oz) * 100));
        attr.push(s.f[i * 5], s.f[i * 5 + 1], s.f[i * 5 + 2], s.f[i * 5 + 3], s.f[i * 5 + 4]);
      }
      idx.push(base, base + 1, base + 2);
    }
  };
  take(a); take(b);
  return { ox, oz, pos: Int16Array.from(pos), attr: Uint8Array.from(attr), idx: Uint32Array.from(idx) };
}

function sliceGrid(h: Float32Array, cols: number, i0: number, j0: number, w: number, ht: number, scale: number): Int32Array {
  const out = new Int32Array(w * ht);
  for (let j = 0; j < ht; j++) for (let i = 0; i < w; i++) out[j * w + i] = Math.round(h[(j0 + j) * cols + (i0 + i)] * scale);
  return out;
}
function sliceGridU8(h: Uint8Array, cols: number, i0: number, j0: number, w: number, ht: number): Uint8Array {
  const out = new Uint8Array(w * ht);
  for (let j = 0; j < ht; j++) for (let i = 0; i < w; i++) out[j * w + i] = h[(j0 + j) * cols + (i0 + i)];
  return out;
}
function downsample(h: Float32Array, cols: number, rows: number, step: number, scale: number): Int32Array {
  const C = Math.ceil(cols / step), R = Math.ceil(rows / step);
  const out = new Int32Array(C * R);
  for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) out[j * C + i] = Math.round(h[Math.min(rows - 1, j * step) * cols + Math.min(cols - 1, i * step)] * scale);
  return out;
}
function colourGrid(
  lat: number, lon: number, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number,
  parsed: LiveParsed, maps: CoverMaps, aerial: import("./raster").Raster | null,
): { r: Uint8Array; g: Uint8Array; b: Uint8Array; w: Uint8Array; n: number } {
  const n = Math.ceil(elev.cols / 4);
  const r = new Uint8Array(n * n), g = new Uint8Array(n * n), b = new Uint8Array(n * n), w = new Uint8Array(n * n);
  const dLon = 1 / (111320 * Math.cos((lat * Math.PI) / 180));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = x0 + i * STEP * 4, z = z0 + j * STEP * 4;
    const la = lat - z / 110540, lo = lon + x * dLon;
    const osm = osmCoverAt(parsed, x, z);
    const sample = coverAt(maps, la, lo, osm);
    let rgb = sample.rgb;
    const yard = parsed.buildings.some((b) => {
      const c = centroid(b.ring);
      return Math.hypot(c[0] - x, c[1] - z) < 28;
    });
    if (aerial) {
      const photo = sampleGround(aerial, la, lo);
      if (photo && !asphaltSample(photo)) {
        const lum = photo[0] * 0.3 + photo[1] * 0.59 + photo[2] * 0.11;
        const lawn = photo[1] > photo[0] + 6 && photo[1] > photo[2] + 2;
        const dirt = photo[0] > photo[1] + 4 && photo[0] > photo[2] && lum > 70 && lum < 170;
        const gravel = Math.abs(photo[0] - photo[1]) < 18 && Math.abs(photo[1] - photo[2]) < 18 && lum > 90 && lum < 175;
        if (lawn || dirt || gravel || lum > 96) {
          const pull = yard ? 0.62 : 0.34;
          rgb = [
            Math.round(photo[0] * pull + sample.rgb[0] * (1 - pull)),
            Math.round(photo[1] * pull + sample.rgb[1] * (1 - pull)),
            Math.round(photo[2] * pull + sample.rgb[2] * (1 - pull)),
          ];
        }
      }
    }
    const slope = slopeAt(elev, x0, z0, x, z);
    const spring = parsed.springs.find((s) => Math.hypot(s.x - x, s.z - z) < (s.kind === "geyser" ? 86 : (s.r ?? 6) + 48));
    let sinter = false;
    if (spring) {
      const d = Math.hypot(spring.x - x, spring.z - z);
      const pool = spring.kind === "geyser" ? 11 : (spring.r ?? 6);
      if (d > pool * 0.92 || sample.kind !== "water") {
        const grit = ((Math.sin(x * 0.21 + z * 0.17) + 1) * 5) | 0;
        rgb = [252 - grit, 248 - grit, 236 - grit];
        sinter = true;
      }
    } else if (slope > 0.12 && sample.kind !== "water") {
      rgb = cliffColour(lat, lon);
      sinter = true;
    }
    if (yard && sample.kind !== "water" && sample.kind !== "forest") {
      const u = Math.abs(Math.sin(x * 0.37 + z * 0.19));
      if (u > 0.68) rgb = [176, 154, 112];
      else if (u > 0.48) rgb = [148, 120, 78];
      else if (u > 0.32) rgb = [118, 124, 72];
      else rgb = [Math.round(rgb[0] * 0.45 + 86 * 0.55), Math.round(rgb[1] * 0.45 + 112 * 0.55), Math.round(rgb[2] * 0.45 + 58 * 0.55)];
    }
    const k = j * n + i;
    r[k] = Math.round(rgb[0] * 0.25); g[k] = Math.round(rgb[1] * 0.25); b[k] = Math.round(rgb[2] * 0.25);
    w[k] = sinter ? 3 : sample.kind === "forest" || sample.canopy >= 50 ? 6 : sample.kind === "shrub" || sample.kind === "barren" ? 2 : sample.kind === "water" ? 5 : 0;
  }
  return { r, g, b, w, n };
}

function slopeAt(elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, x: number, z: number): number {
  const hx = heightAt(elev, x0, z0, x + 4, z) - heightAt(elev, x0, z0, x - 4, z);
  const hz = heightAt(elev, x0, z0, x, z + 4) - heightAt(elev, x0, z0, x, z - 4);
  return Math.hypot(hx, hz) / 8;
}

function cliffColour(lat: number, lon: number): [number, number, number] {
  if (lat > 37.4 && lat < 38.1 && lon < -119.3 && lon > -119.8) return [188, 190, 192];
  if (lat > 44.6 && lat < 44.8 && lon < -110.3 && lon > -110.6) return [236, 196, 64];
  if (lat > 44.3 && lat < 44.9 && lon < -110.2 && lon > -111.1) return [196, 184, 150];
  if (lat > 37.2 && lat < 37.6 && lon < -112.9 && lon > -113.4) return [176, 118, 82];
  return [148, 140, 128];
}

function asphaltSample(rgb: [number, number, number]): boolean {
  const lum = rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11;
  return lum < 118 && Math.abs(rgb[0] - rgb[1]) < 16 && Math.abs(rgb[1] - rgb[2]) < 16;
}

function osmCoverAt(parsed: LiveParsed, x: number, z: number): CoverKind | null {
  for (const c of parsed.cover) if (pointInRing(x, z, c.ring)) return c.kind;
  return null;
}

function sliceColour(src: { r: Uint8Array; g: Uint8Array; b: Uint8Array; w: Uint8Array; n: number }, ti: number, tj: number, side: number) {
  const r = new Uint8Array(side * side), g = new Uint8Array(side * side), b = new Uint8Array(side * side), w = new Uint8Array(side * side);
  const i0 = ti * (TILE / STEP / 4), j0 = tj * (TILE / STEP / 4);
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
    const si = Math.min(src.n - 1, i0 + i), sj = Math.min(src.n - 1, j0 + j);
    const s = sj * src.n + si, d = j * side + i;
    r[d] = src.r[s]; g[d] = src.g[s]; b[d] = src.b[s]; w[d] = src.w[s];
  }
  return { r, g, b, w };
}

function downsampleColour(src: { r: Uint8Array; g: Uint8Array; b: Uint8Array; w: Uint8Array; n: number }, n: number) {
  if (n === src.n) return { r: src.r, g: src.g, b: src.b, w: src.w };
  const r = new Uint8Array(n * n), g = new Uint8Array(n * n), b = new Uint8Array(n * n), w = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const si = Math.min(src.n - 1, Math.round(i * (src.n - 1) / Math.max(1, n - 1)));
    const sj = Math.min(src.n - 1, Math.round(j * (src.n - 1) / Math.max(1, n - 1)));
    const s = sj * src.n + si, d = j * n + i;
    r[d] = src.r[s]; g[d] = src.g[s]; b[d] = src.b[s]; w[d] = src.w[s];
  }
  return { r, g, b, w };
}
function concatI16(parts: Int16Array[]): Int16Array {
  const n = parts.reduce((a, p) => a + p.length, 0), o = new Int16Array(n);
  let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o;
}
function concatU8(parts: Uint8Array[]): Uint8Array {
  const n = parts.reduce((a, p) => a + p.length, 0), o = new Uint8Array(n);
  let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o;
}
function concatU32(parts: Uint32Array[]): Uint32Array {
  const n = parts.reduce((a, p) => a + p.length, 0), o = new Uint32Array(n);
  let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o;
}
function planar16(src: Int16Array, rows: number): Int16Array {
  const n = src.length / rows, o = new Int16Array(src.length);
  for (let i = 0; i < n; i++) for (let r = 0; r < rows; r++) o[r * n + i] = src[i * rows + r];
  return o;
}
function planar8(src: Uint8Array, rows: number): Uint8Array {
  const n = src.length / rows, o = new Uint8Array(src.length);
  for (let i = 0; i < n; i++) for (let r = 0; r < rows; r++) o[r * n + i] = src[i * rows + r];
  return o;
}

function packOf<M>(meta: M, arrays: Record<string, Float32Array | Uint32Array | Int16Array | Uint16Array | Uint8Array | Int8Array | Int32Array>, shapes: Record<string, number[]>): Pack<M> {
  return { meta, arrays, shapes };
}

function geoPoly(lat: number, lon: number, x0: number, z0: number, x1: number, z1: number): [number[], number[]] {
  // Linear local frame is enough for a 1 km live patch.
  const dLat = 1 / 110540, dLon = 1 / (111320 * Math.cos((lat * Math.PI) / 180));
  void x0; void z0; void x1; void z1;
  return [
    [lat, 0, -dLat * 1000, 0, 0, 0],
    [lon, dLon * 1000, 0, 0, 0, 0],
  ];
}

function pickStart(parsed: LiveParsed): { x: number; z: number; heading: number } {
  const named = parsed.roads.filter((r) => r.name && DRIVE.has(r.kind) && r.kind !== "service");
  const drives = parsed.roads.filter((r) => DRIVE.has(r.kind) && r.kind !== "service");
  const nearDrive = drives.some((r) => closestOnLine(0, 0, r.line).d < 90);
  const trails = parsed.roads.filter((r) => r.kind === "path" || r.kind === "footway" || r.kind === "bridleway");
  const r = (nearDrive ? named.sort((a, b) => closestOnLine(0, 0, a.line).d - closestOnLine(0, 0, b.line).d)[0] : null)
    ?? (nearDrive ? drives[0] : null)
    ?? trails.sort((a, b) => closestOnLine(0, 0, a.line).d - closestOnLine(0, 0, b.line).d)[0]
    ?? parsed.roads[0];
  if (!r) return { x: 0, z: 0, heading: 0 };
  // Stand on the street, inset from a dead end, so the drop looks along the road.
  const pts = densify(r.line, 4);
  let best = closestOnLine(0, 0, r.line), bestScore = Infinity;
  let along = 0;
  const total = lineLength(r.line);
  for (let i = 0; i < pts.length; i++) {
    if (i) along += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const inset = Math.min(along, total - along);
    if (inset < 22) continue;
    const hit = closestOnLine(pts[i][0], pts[i][1], r.line);
    const score = Math.hypot(hit.x, hit.z) + (inset < 36 ? 8 : 0);
    if (score < bestScore) { bestScore = score; best = hit; }
  }
  return { x: best.x, z: best.z, heading: headingOf(best.tx, best.tz) };
}

export function lookOf(lat: number, lon: number): BuiltWorld["look"] {
  return lookOfRegion(lat, lon);
}

export function tzOf(lon: number): string {
  if (lon < -130) return "America/Anchorage";
  if (lon < -115) return "America/Los_Angeles";
  if (lon < -100) return "America/Denver";
  if (lon < -85) return "America/Chicago";
  return "America/New_York";
}

export function inUsa(lat: number, lon: number): boolean {
  if (lat > 49.4 || lat < 24.4 || lon > -66.8 || lon < -124.8) {
    // Alaska and Hawaii
    if (lat > 51 && lat < 72 && lon < -129 && lon > -170) return true;
    if (lat > 18.8 && lat < 22.4 && lon < -154.7 && lon > -160.3) return true;
    return false;
  }
  return true;
}
