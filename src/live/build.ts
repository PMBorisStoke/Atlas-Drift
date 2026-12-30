import * as THREE from "three";
import type { Pack } from "../world/pack";
import type { Part } from "../world/buildings";
import type { FurnitureData } from "../world/furniture";
import { fetchOsm, type OsmDump } from "./overpass";
import { fetch3depElevation, fetchCoarseElevation, fetchElevation, type ElevGrid } from "./elevation";
import { applyOvertureHeights, fetchOvertureHeights, type HeightHit } from "./heights";
import { applyOverturePlaces, fetchOverturePlaces, type PlaceHit } from "./places";
import { applyMapillary, fetchMapillary, mapillaryToken, type MapillaryHit } from "./mapillary";
import { geyserKey, loadGeyserPlans, typicalOf } from "./geysers";
import { canopyFromGrids, fetchCanopyHeight, type CanopyGrid, type CanopyHeightMap } from "./canopyh";
import { parseOsm, DRIVE, type LiveParsed, type LiveRoad } from "./osm";
import { fetchFootprints, mergeFootprints, type FootprintHit } from "./footprints";
import { liveKey, readCache, writeCache } from "./cache";
import { coverAt, fetchCover, type CoverKind, type CoverMaps } from "./cover";
import { applyRoofColours, canopyHint, drivewayPavement, fetchAerial, lawnSample, pavementSample, sampleGround, stylizedGround } from "./imagery";
import { applyFacadeCues, fetchFacadeCues, type FacadeCue } from "./facade";
import { waitOr, withTimeout } from "./net";
import type { Raster } from "./raster";
import { lookOfRegion, regionOf, type RegionStyle } from "./region";
import { colourHex, inferMissing, surroundings } from "./attrs";
import { Near } from "./near";
import { bulbsFor, culdesacShape, curbTarget, driveGap, fitBulbFromPavement, inCuldesacThroat, planDrives, type Bulb, type DrivePlan } from "./suburb";
import { shopFasciaY, shopSignLines, type ShopSign } from "../world/shopsign";
import type { FenceLine } from "../world/fences";
import {
  bufferLine, carriagewayHit, centroid, clipOffsetRibbon, closestOnLine, densify, lineLength, offsetPolyline, orient, pointInRing,
  primaryAxis, rgb8, signedArea, type XY,
} from "./geom";

export type Stage = (label: string, frac: number) => void;
export type SourceReport = (id: string, state: "waiting" | "loading" | "done" | "skipped", detail?: string) => void;

export interface BuiltWorld {
  lat: number; lon: number; base: number; look: "adobe" | "clapboard" | "brick" | "mixed";
  tz: string; name: string; region: string;
  basePack: Pack<BaseMeta>;
  tiles: Record<string, Pack<TileMeta>>;
  woods: Record<string, Pack>;
  furniture: FurnitureData;
  start: { x: number; z: number; heading: number };
  /** Resolves when fine terrain and remaining mapped detail have been packed. */
  detail?: Promise<BuiltWorld>;
  partial?: boolean;
}

export interface LiveSources {
  lat: number;
  lon: number;
  osm: OsmDump;
  elev: ElevGrid;
  footprints: FootprintHit;
  coverMaps: CoverMaps;
  aerial: { img: Raster; src?: string } | null;
  facades: { cues: FacadeCue[]; src?: string[] };
  overture: HeightHit[];
  canopyH: CanopyHeightMap | { src: string; grids: CanopyGrid[] } | null;
  places: PlaceHit[];
  mapillary: MapillaryHit;
  token: string;
}

interface BaseMeta {
  x0: number; z0: number; step: number; scale: number; cols: number; rows: number; tile: number; coarse: number;
  geo: [number[], number[]]; woods: [number, number][];
  square: { lamps: [number, number][]; trees: []; flagpole: [number, number]; furniture: FurnitureData };
  kind: string; lat: number; lon: number; base: number;
}
interface TileMeta { ground: [string, number, number, number, number, number, number][]; buildings: Part[]; fences: FenceLine[]; markers: [] }

const TILE = 512, STEP = 2, HALF = 512, INNER = 225;
const ROAD_Z = 0.08, WALK_Z = 0.22, PAINT_Z = 0.13;
const COL = {
  road: rgb8("#7b7b79"), lot: rgb8("#5e5e5c"), walk: rgb8("#a9a59b"), curb: rgb8("#b4b0a6"),
  grass: rgb8("#5f7f3a"), white: rgb8("#dcdcd6"), yellow: rgb8("#d6a93a"), blue: rgb8("#3a6ea5"),
  dirt: rgb8("#8d7352"), gravel: rgb8("#a08f74"), board: rgb8("#8a6a45"), water: rgb8("#2f6f86"),
};
const LAYER = { asphalt: 8, concrete: 6, grass: 11, plain: 16, gravel: 14, wood: 13 };

const near = {
  /** Buildings by their mapped outline. */
  buildings: (list: LiveParsed["buildings"], pad = 0) => new Near(list, (b) => b.ring, () => pad),
  /** Finished building parts, each with its outline worked out once. */
  parts: (list: Part[], pad = 0) => new Near(list.map((part) => ({ part, ring: ringOf(part) })), (p) => p.ring, () => pad),
};

const EMPTY_COVER: CoverMaps = { land: null, canopy: null, landSrc: null, canopySrc: null };
const EMPTY_FOOT: FootprintHit = { source: "microsoft", features: [] };
const EMPTY_MLY: MapillaryHit = { cues: [], marks: [], lamps: [], benches: [] };

function bboxOf(lat: number, lon: number, half: number): { west: number; east: number; south: number; north: number } {
  const dLat = half / 110540, dLon = half / (111320 * Math.cos((lat * Math.PI) / 180));
  return { west: lon - dLon, east: lon + dLon, south: lat - dLat, north: lat + dLat };
}

function toLlOf(lat: number, lon: number) {
  return (x: number, z: number): [number, number] => [lat + (-z) / 110540, lon + x / (111320 * Math.cos((lat * Math.PI) / 180))];
}

export async function assembleLive(src: LiveSources, stage: Stage = () => {}): Promise<BuiltWorld> {
  const { lat, lon } = src;
  const canopyH = src.canopyH && "sample" in src.canopyH && typeof src.canopyH.sample === "function"
    ? src.canopyH
    : src.canopyH && "grids" in src.canopyH
      ? canopyFromGrids(src.canopyH.src, src.canopyH.grids)
      : null;
  stage("Reading streets and buildings", 0.26);
  const parsed = parseOsm(src.osm, lat, lon);
  const x0 = -HALF, z0 = -HALF;
  const added = mergeFootprints(parsed, src.footprints, lat, lon);
  if (added) stage(`Placing ${parsed.buildings.length} buildings`, 0.48);
  const heightened = applyOvertureHeights(parsed, src.overture, lat, lon);
  if (heightened) stage(`Applying measured building heights (${heightened})`, 0.5);
  const named = applyOverturePlaces(parsed, src.places, lat, lon);
  if (named) stage(`Filling missing store names (${named})`, 0.51);
  if (src.aerial) applyRoofColours(parsed.buildings, src.aerial.img, lat, lon);
  fitLiveBulbs(parsed, src.aerial?.img ?? null, lat, lon);
  if (src.aerial) (parsed as LiveParsed & { driveAerial?: { img: typeof src.aerial.img; lat: number; lon: number } }).driveAerial = { img: src.aerial.img, lat, lon };
  applyFacadeCues(parsed.buildings, src.facades.cues, lat, lon, lookOfRegion(lat, lon) === "adobe");
  if (src.token) applyMapillary(parsed, src.mapillary, lat, lon, lookOfRegion(lat, lon) === "adobe");
  applyRegionalDefaults(parsed, lat, lon);
  await pause();

  attachFrontageWalks(parsed);
  stage("Building terrain and roads", 0.54);
  const roads = rasterRoads(parsed, src.elev, x0, z0);
  gradeRoads(parsed, src.elev, x0, z0, parsed.buildings);
  seatBuildingWalks(parsed, src.elev, x0, z0);
  seatBuildingPads(parsed, src.elev, x0, z0);
  seatSprings(parsed, src.elev, x0, z0);
  gradeDrives(parsed, [], src.elev, x0, z0);
  await pause();
  stage("Painting parking lots", 0.64);
  const lots = rasterLots(parsed, src.elev, x0, z0, roads.drive);
  await pause();
  stage("Building buildings", 0.72);
  const parts = fitBuildings(parsed, src.elev, x0, z0, roads, lat, lon);
  stampDrives(parsed, parts);
  gradeDrives(parsed, parts, src.elev, x0, z0);
  await pause();
  stage("Placing signs, lamps and trees", 0.82);
  const furniture = await placeFurniture(parsed, roads, src.elev, x0, z0, parts);
  const trees = placeTrees(parsed, src.elev, x0, z0, roads, parts, src.coverMaps, lat, lon, canopyH, src.aerial?.img ?? null);
  const fences = packFences(parsed);
  await pause();
  stage("Finalizing scene", 0.92);
  return packWorld(lat, lon, src.elev, parsed, roads, lots, parts, furniture, trees, fences, src.coverMaps, src.aerial?.img ?? null, stage);
}

let assembleWorker: Worker | null = null;
let assembleSeq = 0;
const assembleWait = new Map<number, { ok: (b: BuiltWorld) => void; bad: (e: Error) => void; beat: () => void; stage: Stage }>();

function workerSources(src: LiveSources): LiveSources {
  const canopy = src.canopyH && "grids" in src.canopyH ? { src: src.canopyH.src, grids: src.canopyH.grids } : null;
  return { ...src, canopyH: canopy };
}

async function assembleOffThread(src: LiveSources, stage: Stage): Promise<BuiltWorld> {
  if (typeof Worker === "undefined") return assembleLive(src, stage);
  try {
    if (!assembleWorker) {
      assembleWorker = new Worker(new URL("./assemble.worker.ts", import.meta.url), { type: "module" });
      assembleWorker.onmessage = (ev: MessageEvent<{ id: number; built?: BuiltWorld; error?: string; stage?: [string, number] }>) => {
        const wait = assembleWait.get(ev.data.id);
        if (!wait) return;
        wait.beat();
        if (ev.data.stage) { wait.stage(ev.data.stage[0], ev.data.stage[1]); return; }
        assembleWait.delete(ev.data.id);
        if (ev.data.error || !ev.data.built) wait.bad(new Error(ev.data.error || "assemble failed"));
        else {
          try { wait.ok(revive(ev.data.built)); }
          catch (e) { wait.bad(e instanceof Error ? e : new Error(String(e))); }
        }
      };
      assembleWorker.onerror = () => {
        for (const wait of assembleWait.values()) wait.bad(new Error("assemble worker failed"));
        assembleWait.clear();
        assembleWorker = null;
      };
    }
    const id = ++assembleSeq;
    const built = await new Promise<BuiltWorld>((ok, bad) => {
      let last = Date.now();
      const timer = setInterval(() => {
        if (Date.now() - last < 180000) return;
        clearInterval(timer);
        assembleWait.delete(id);
        assembleWorker?.terminate();
        assembleWorker = null;
        bad(new Error("assemble worker stalled"));
      }, 2000);
      assembleWait.set(id, {
        ok: (b) => { clearInterval(timer); ok(b); },
        bad: (e) => { clearInterval(timer); bad(e); },
        beat: () => { last = Date.now(); },
        stage,
      });
      try { assembleWorker!.postMessage({ id, sources: workerSources(src) }); }
      catch (e) { clearInterval(timer); assembleWait.delete(id); bad(e instanceof Error ? e : new Error(String(e))); }
    });
    return built;
  } catch {
    assembleWorker?.terminate();
    assembleWorker = null;
    assembleWait.clear();
    return assembleLive(src, stage);
  }
}

function pause(): Promise<void> {
  return new Promise((ok) => setTimeout(ok, 0));
}

export async function buildLive(lat: number, lon: number, stage: Stage, token = mapillaryToken(), report: SourceReport = () => {}): Promise<BuiltWorld> {
  token = token || mapillaryToken();
  const key = liveKey(lat, lon, token);
  stage("Checking saved tiles", 0.04);
  const hit = await readCache(key);
  if (hit?.built) {
    stage("Loaded from this device", 1);
    const built = revive(hit.built as BuiltWorld);
    built.detail = Promise.resolve(built);
    built.partial = false;
    return built;
  }

  const full = bboxOf(lat, lon, HALF);
  const inner = bboxOf(lat, lon, INNER);
  const x0 = -HALF, z0 = -HALF, x1 = HALF, z1 = HALF;
  const toLl = toLlOf(lat, lon);
  let firstDone = 0;
  const firstTotal = 3;
  const markFirst = (label: string) => {
    firstDone++;
    stage(label, 0.12 + 0.5 * (firstDone / firstTotal));
  };

  stage("Fetching nearby streets and coarse elevation", 0.1);
  report("osm", "loading");
  report("elev", "loading");
  report("footprints", "loading");
  const osmInner = fetchOsm(inner.south, inner.west, inner.north, inner.east, (msg) => stage(msg, 0.18)).then((d) => { markFirst("Reading nearby streets"); report("osm", "loading", `${d.elements.length} nearby features`); return d; });
  const osmFull = fetchOsm(full.south, full.west, full.north, full.east);
  const coarse = fetchCoarseElevation(lat, lon, x0, z0, x1, z1, STEP, toLl, (d, t) => {
    report("elev", "loading", `${d} of ${t} tiles`);
    stage(`Fetching elevation: ${d} of ${t} tiles`, 0.22 + 0.2 * (d / t));
  }).then((g) => { markFirst("Coarse elevation ready"); return g; });
  const fineTerrarium = fetchElevation(lat, lon, x0, z0, x1, z1, STEP, toLl);
  const dep = fetch3depElevation(x0, z0, x1, z1, STEP, toLl);
  const footprints = fetchFootprints(full.south, full.west, full.north, full.east, (msg) => stage(msg, 0.4));
  const footprintsInner = fetchFootprints(inner.south, inner.west, inner.north, inner.east);
  const coverMaps = fetchCover(full.west, full.south, full.east, full.north).catch(() => EMPTY_COVER);
  const aerial = fetchAerial(full.west, full.south, full.east, full.north).catch(() => null);
  const facades = fetchFacadeCues(lat, lon).catch(() => ({ cues: [], src: [] as string[] }));
  const overture = fetchOvertureHeights(full.west, full.south, full.east, full.north).catch(() => [] as HeightHit[]);
  report("canopy", "loading");
  const canopyH = fetchCanopyHeight(full.west, full.south, full.east, full.north, (d, t) => {
    report("canopy", "loading", `${d} of ${t} tiles`);
    stage(`Reading canopy height: ${d} of ${t} tiles`, 0.5);
  }).catch(() => null);
  const places = fetchOverturePlaces(full.west, full.south, full.east, full.north).catch(() => [] as PlaceHit[]);
  const mapillary = token
    ? fetchMapillary(lat, lon, token, full.west, full.south, full.east, full.north).catch(() => EMPTY_MLY)
    : Promise.resolve(EMPTY_MLY);

  const osmQuick = await waitOr(osmInner, 3200, null) ?? await waitOr(osmFull, 8000, null);
  if (!osmQuick?.elements?.length) throw new Error("OpenStreetMap download failed");
  report("osm", "done", `${osmQuick.elements.length} features`);
  const elevQuick = await coarse;
  report("elev", "loading", elevQuick.src);
  const fpQuick = await waitOr(footprintsInner, 3500, EMPTY_FOOT);
  if (fpQuick.features.length) {
    markFirst("Nearby building footprints");
    report("footprints", "loading", `${fpQuick.features.length} nearby outlines`);
  }
  stage("Drawing nearby streets and buildings", 0.7);
  const first = await assembleOffThread({
    lat, lon, osm: osmQuick, elev: elevQuick, footprints: fpQuick, coverMaps: EMPTY_COVER,
    aerial: null, facades: { cues: [], src: [] }, overture: [], canopyH: null, places: [], mapillary: EMPTY_MLY, token: "",
  }, stage);
  first.partial = true;

  const detail = (async () => {
    const jobs = [osmFull, fineTerrarium, dep, footprints, coverMaps, aerial, facades, overture, canopyH, places, mapillary] as const;
    let done = 0;
    const tick = (label: string) => { done++; stage(label, Math.min(0.96, 0.55 + 0.4 * (done / jobs.length))); };
    const osm = await osmFull.then((v) => { tick("Outer streets and buildings"); report("osm", "done", `${v.elements.length} features`); return v; }).catch(() => osmQuick);
    const elevFine = await fineTerrarium.then((v) => { tick("Fine terrain"); return v; }).catch(() => elevQuick);
    const elev3 = await dep.then((v) => { tick("Measured elevation"); return v; }).catch(() => null);
    const elev = elev3 ?? elevFine ?? elevQuick;
    report("elev", "done", elev.src);
    const [fp, cover, photo, faces, heights, canopy, shops, mly] = await Promise.all([
      footprints.then((v) => { tick("Building footprints"); report("footprints", v.features.length ? "done" : "skipped", v.features.length ? `${v.features.length} outlines` : "no outlines"); return v; }).catch(() => EMPTY_FOOT),
      coverMaps.then((v) => { tick("Land cover"); report("cover", v.land || v.canopy ? "done" : "skipped"); return v; }),
      aerial.then((v) => { tick("Ground colour samples"); report("aerial", v ? "done" : "skipped"); return v; }),
      facades.then((v) => { tick("Facade cues"); report("facade", v.cues.length ? "done" : "skipped"); return v; }),
      withTimeout(overture, 12000, [] as HeightHit[]).then((v) => { tick(v.length ? `Building heights (${v.length})` : "Building heights"); report("heights", v.length ? "done" : "skipped", v.length ? `${v.length} heights` : "timed out"); return v; }),
      withTimeout(canopyH, 16000, null).then((v) => { tick("Canopy height"); report("canopy", v ? "done" : "skipped", v ? v.src : "timed out"); return v; }),
      withTimeout(places, 12000, [] as PlaceHit[]).then((v) => { tick(v.length ? `Store names (${v.length})` : "Store names"); report("places", v.length ? "done" : "skipped", v.length ? `${v.length} names` : "timed out"); return v; }),
      withTimeout(mapillary, 12000, EMPTY_MLY).then((v) => { tick("Street detail"); if (token) report("mapillary", v.cues.length || v.marks.length ? "done" : "skipped"); return v; }),
    ]);
    stage("Streaming full detail", 0.94);
    const built = await assembleOffThread({
      lat, lon, osm, elev, footprints: fp, coverMaps: cover, aerial: photo, facades: faces,
      overture: heights, canopyH: canopy, places: shops, mapillary: mly, token,
    }, stage);
    built.partial = false;
    const { detail: _detail, ...stored } = built;
    await withTimeout(writeCache(key, stored), 2000, undefined);
    stage("Ready", 1);
    return built;
  })();

  first.detail = detail;
  return first;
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
  for (const bulb of suburbBulbs(parsed)) {
    paint(drive, bulb.x, bulb.z, bulb.r);
    paint(walk, bulb.x, bulb.z, bulb.r + 1.8);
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
  const bld = near.buildings(parsed.buildings);
  const shops = near.buildings(parsed.buildings.filter((b) => b.shop || b.storefront || ["retail", "commercial", "supermarket"].includes(b.cls)), 4.4);
  for (const ring of parsed.lots) {
    fillPoly(lots, ring, elev, x0, z0, ROAD_Z - 0.005, COL.lot, LAYER.asphalt, (x, z) => !onMask(drive, elev.cols, elev.rows, x0, z0, x, z) && !bld.at(x, z).some((b) => pointInRing(x, z, b.ring)));
    const [bx0, bz0, bx1, bz1] = boundsOf(ring);
    for (let j = Math.max(0, Math.floor((bz0 - z0) / STEP)); j <= Math.min(elev.rows - 1, Math.ceil((bz1 - z0) / STEP)); j++)
      for (let i = Math.max(0, Math.floor((bx0 - x0) / STEP)); i <= Math.min(elev.cols - 1, Math.ceil((bx1 - x0) / STEP)); i++)
        if (pointInRing(x0 + i * STEP, z0 + j * STEP, ring)) mask[j * elev.cols + i] = 1;
    paintStalls(paint, ring, parsed, elev, x0, z0, drive, bld, shops);
  }
  return { lots, paint, mask };
}

function paintStalls(paint: Sheet, ring: XY[], parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, drive: Uint8Array, bld: Near<LiveParsed["buildings"][number]>, shops: Near<LiveParsed["buildings"][number]>): void {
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
  const nearRetail = (x: number, z: number) => shops.at(x, z).some((b) => b.ring.some((q, n) => closestOnLine(x, z, [q, b.ring[(n + 1) % b.ring.length]]).d < 4.4));
  const inside = (x: number, z: number) => pointInRing(x, z, ring) && !onMask(drive, elev.cols, elev.rows, x0, z0, x, z) && !bld.at(x, z).some((b) => pointInRing(x, z, b.ring)) && !nearRetail(x, z);
  while (v + stallD < v1 - 0.4) {
    for (let u = u0 + 0.5; u + stallW < u1 - 0.4; u += stallW) {
      const a = local(u, v, ca, sa), b = local(u, v + stallD, ca, sa);
      if (inside(a[0], a[1]) && inside(b[0], b[1])) {
        stripe(paint, a, b, 0.06, elev, x0, z0, ada && row === 0 ? COL.blue : COL.white);
        if (ada && row === 0) ada--;
      }
    }
    const e0 = local(u0 + 0.5, v + stallD, ca, sa), e1 = local(u1 - 0.5, v + stallD, ca, sa);
    if (inside(e0[0], e0[1]) && inside(e1[0], e1[1]) && inside((e0[0] + e1[0]) / 2, (e0[1] + e1[1]) / 2)) {
      stripe(paint, e0, e1, 0.05, elev, x0, z0, COL.yellow);
    }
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
    inferMissing(b, area, near, region.wallMats[Math.abs(hashId(b.id)) % region.wallMats.length], region.roofShape, region.look === "adobe");
    if (region.look === "adobe" && (b.material || "").toLowerCase().includes("glass") && !b.taggedGlass) {
      b.material = "adobe";
      if (b.win === "curtain" || b.win === "ribbon") b.win = "sash";
    }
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
  const lots = new Near(parsed.lots, (l) => l, () => 0);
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
    let h = minH && rawH > minH + 1.4 ? rawH : rawH + minH;
    const retailShell = ["retail", "commercial", "supermarket"].includes(b.cls) || !!b.shop || !!b.storefront;
    // Untagged U.S. strip-mall and big-box shells stay one storey unless a measured height or levels say otherwise.
    if (retailShell && (b.n ?? 0) < 2 && !(b.h && b.h >= 7) && h >= 7) h = 5.7;
    const town = wantsFlatRoof(b.cls, area, h, b.n, !!b.shop || !!b.office);
    const shape = (b.roofShape || "").toLowerCase();
    const taggedPitch = !!b.roofTagged && ["gable", "gabled", "hip", "hipped", "pyramidal", "half_hipped", "gambrel", "mansard"].includes(shape);
    const explicitFlat = !!b.roofTagged && (shape === "flat" || shape === "skillion");
    const houseCls = ["house", "detached", "residential", "bungalow", "semidetached_house", "terrace"].includes(b.cls) || ((b.cls === "yes" || !b.cls) && area < 700 && h < 12 && (b.n ?? 0) < 3);
    const houseLike = (houseCls && area < 700 && (b.n ?? 0) < 3) || (!town && area < 420 && h < 9.6);
    // Suburban houses keep a pitched roof unless OSM or Overture explicitly tags a flat roof.
    const pitched = !explicitFlat && (taggedPitch || houseLike || (houseCls && shape !== "flat" && shape !== "skillion") || (houseCls && !b.roofTagged));
    if (houseLike && !explicitFlat) {
      const floors = (b.n ?? 0) >= 2 || h >= 6.3 ? 2 : 1;
      h = Math.max(h, floors === 2 ? 7.6 : 5.4);
    }
    const hip = pitched && (shape.startsWith("hip") || shape === "pyramidal" || shape === "half_hipped" || (!taggedPitch && region.roofShape === "hip" && !(region.id === "socal" && Math.abs(hashId(b.id)) % 5 === 0)));
    const shortSpan = shortSpanOf(ring);
    const riseCap = b.roofHeight && b.roofHeight > 0.6 ? b.roofHeight : Math.max(houseLike ? 2.2 : 1.5, Math.min(houseLike ? 3.4 : 3.4, shortSpan * (houseLike ? 0.36 : 0.22)));
    const floors = (b.n ?? 0) >= 2 || h >= 6.3 ? 2 : 1;
    const wallH = pitched ? Math.max(minH + (houseLike ? (floors === 2 ? 6.1 : 3.15) : 2.6), houseLike ? h - riseCap : h * 0.78) : h;
    const e = base + wallH;
    const r = base + (pitched ? Math.max(wallH + (houseLike ? 1.8 : 0.8), h) : h);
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
        if (lots.at(x, z).some((lot) => pointInRing(x, z, lot))) { front = 1; break; }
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
      rf: explicitFlat ? 1 : undefined,
    };
    if (minH) part.g = round2(base + minH);
    if (b.holes.length) part.h = b.holes.map((hole) => orient(hole, false).flatMap(([x, z]) => [Math.round(x * 100), Math.round(z * 100)]));
    out.push(part);
  }
  for (const entrance of parsed.entrances ?? []) {
    let best: Part | null = null, bestD = 8;
    for (const part of out) {
      const ring = ringOf(part);
      let d = 99;
      for (let i = 0; i < ring.length; i++) d = Math.min(d, closestOnLine(entrance.x, entrance.z, [ring[i], ring[(i + 1) % ring.length]]).d);
      if (d < bestD) { bestD = d; best = part; }
    }
    if (best) best.es = [...(best.es ?? []), round2(entrance.x), round2(entrance.z), entrance.count];
  }
  return out;
}

function ringArea(ring: XY[]): number {
  return Math.abs(signedArea(ring));
}

function typicalHeight(cls: string, area: number, region: RegionStyle): number {
  if (cls === "apartments" || cls === "office" || cls === "hotel") return region.id === "chicago" ? 12.4 : 9.6;
  if (cls === "commercial" || cls === "retail" || cls === "supermarket") return 5.7;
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
  if (["house", "detached", "residential", "bungalow", "semidetached_house", "terrace"].includes(cls) && area < 700 && h < 12 && (n ?? 0) < 3) return false;
  if ((cls === "yes" || cls === "" || !cls) && area < 700 && h < 12 && (n ?? 0) < 3) return false;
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

async function placeFurniture(parsed: LiveParsed, roads: RoadField, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, parts: Part[]): Promise<FurnitureData> {
  const driveRoads = parsed.roads.filter((r) => DRIVE.has(r.kind) && lineLength(r.line) > 4);
  const lanes = new Near(driveRoads, (r) => r.line, (r) => r.width / 2 + 0.18, false), walls = near.parts(parts, 0.7);
  const clear = (x: number, z: number) => !onMask(roads.drive, roads.cols, roads.rows, roads.x0, roads.z0, x, z)
    && lanes.at(x, z).every((r) => closestOnLine(x, z, r.line).d >= r.width / 2 + 0.18)
    && walls.at(x, z).every(({ ring }) => !pointInRing(x, z, ring) && ring.every((q, n) => closestOnLine(x, z, [q, ring[(n + 1) % ring.length]]).d >= 0.7));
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
  const shops = mountShops(parsed.shops, parts, parsed.roads, place);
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
    const drop = Math.max(f.h ?? 0, fallDrop(parsed, elev, x0, z0, f.x, f.z));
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
  const steps = parsed.roads.filter((r) => r.kind === "steps" && r.line.length > 1).map((r) => ({
    line: r.line.map(([x, z]) => [round2(x), round2(z)] as [number, number]),
    width: r.width, count: r.stepCount, handrail: !!r.handrail,
  }));
  return { junctions, marks, lamps, benches, drive, walk, landmarks, shops, thermal, steps };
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
    if (top && base) {
      if (heightAt(elev, x0, z0, base[0], base[1]) > heightAt(elev, x0, z0, top[0], top[1])) {
        const swap = top; top = base; base = swap;
      }
      return snapFallLip(elev, x0, z0, top, base);
    }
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
  if (heightAt(elev, x0, z0, base[0], base[1]) > heightAt(elev, x0, z0, top[0], top[1])) {
    const swap = top; top = base; base = swap;
  }
  return snapFallLip(elev, x0, z0, top, base);
}

function snapFallLip(elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, top: [number, number], base: [number, number]): { top: [number, number]; base: [number, number] } {
  const dx = base[0] - top[0], dz = base[1] - top[1], len = Math.hypot(dx, dz) || 1;
  const ux = dx / len, uz = dz / len;
  let plateau = heightAt(elev, x0, z0, top[0], top[1]);
  for (let d = -32; d <= 4; d += 1.1) {
    plateau = Math.max(plateau, heightAt(elev, x0, z0, top[0] + ux * d, top[1] + uz * d));
  }
  let lip: [number, number] = top;
  let found = false;
  for (let d = -28; d <= Math.min(len + 4, 36); d += 0.55) {
    const x = top[0] + ux * d, z = top[1] + uz * d;
    const y = heightAt(elev, x0, z0, x, z);
    const ahead = heightAt(elev, x0, z0, x + ux * 3.4, z + uz * 3.4);
    if (y >= plateau - 2.4 && ahead < y - 3.2) { lip = [x, z]; found = true; }
    else if (found && y < plateau - 3.5) break;
  }
  return { top: lip, base };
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

function mountShops(
  shops: { x: number; z: number; name: string }[],
  parts: Part[],
  roads: LiveRoad[],
  place: (x: number, z: number, face?: boolean) => { x: number; z: number; heading: number } | null,
): ShopSign[] {
  const hosts = parts.map((part) => ({ part, ring: orient(ringOf(part), true) }));
  const placed: ShopSign[] = [];
  const groups = new Map<string, { host: { part: Part; ring: XY[] }; shops: { x: number; z: number; name: string }[] }>();
  for (const shop of shops) {
    const host = hostBuilding(shop.x, shop.z, hosts);
    const label = (host?.part.brand || host?.part.name || "").trim();
    if (host && label && label.toLowerCase() === shop.name.trim().toLowerCase()) continue;
    if (!host) {
      const lines = shopSignLines(shop.name);
      const spot = place(shop.x, shop.z) ?? { x: shop.x, z: shop.z, heading: 0 };
      placed.push({ x: round2(spot.x), z: round2(spot.z), name: shop.name, heading: spot.heading, mount: "pole", lines, post: 1 });
      continue;
    }
    const group = groups.get(host.part.id) ?? { host, shops: [] };
    group.shops.push(shop);
    groups.set(host.part.id, group);
  }
  for (const group of groups.values()) {
    const walls = streetWalls(group.host.ring, group.host.part, roads);
    const used = new Map<number, number[]>();
    const bays: number[] = [];
    group.host.part.shop = 1;
    group.host.part.sf = 1;
    const label = (group.host.part.brand || group.host.part.name || "").trim();
    const tenants: { x: number; z: number; name: string; host?: boolean }[] = label ? [...group.shops, { x: group.host.ring[0][0], z: group.host.ring[0][1], name: label, host: true }] : group.shops;
    for (const shop of tenants) {
      const lines = shopSignLines(shop.name);
      let mounted = false;
      const ordered = [...walls].sort((a, b) => wallDist(shop.x, shop.z, a) - wallDist(shop.x, shop.z, b));
      for (const wall of ordered) {
        const along = shop.host ? wall.len * 0.5 : projectAlong(shop.x, shop.z, wall.p, wall.q, wall.len);
        const taken = used.get(wall.i) ?? [];
        const at = separateAlong(along, taken, wall.len);
        if (taken.some((other) => Math.abs(at - other) < 1.6)) continue;
        const px = wall.p[0] + (wall.q[0] - wall.p[0]) * (at / wall.len);
        const pz = wall.p[1] + (wall.q[1] - wall.p[1]) * (at / wall.len);
        if (bays.some((_, i) => i % 2 === 0 && Math.hypot(bays[i] - px, bays[i + 1] - pz) < 1.6)) continue;
        taken.push(at);
        used.set(wall.i, taken);
        bays.push(round2(px), round2(pz));
        if (shop.host) { group.host.part.sx = round2(px); group.host.part.sz = round2(pz); mounted = true; break; }
        const y = shopFasciaY(group.host.part.g ?? group.host.part.y, group.host.part.e, group.host.part.n);
        placed.push({ x: round2(px + wall.nx * 0.14), z: round2(pz + wall.nz * 0.14), name: shop.name, heading: headingOf(wall.nx, wall.nz), mount: "wall", y: round2(y), lines, post: 0 });
        mounted = true;
        break;
      }
      if (!mounted && !shop.host) {
        const spot = place(shop.x, shop.z) ?? { x: shop.x, z: shop.z, heading: 0 };
        placed.push({ x: round2(spot.x), z: round2(spot.z), name: shop.name, heading: spot.heading, mount: "pole", lines, post: 1 });
      }
    }
    group.host.part.sb = bays;
    delete group.host.part.gw;
    delete group.host.part.ga;
    delete group.host.part.da;
    delete group.host.part.gx;
    delete group.host.part.gz;
  }
  // Buildings that hold a shop node but had no separate tenant sign still need a storefront bay.
  for (const host of hosts) {
    if (host.part.sb?.length || !(host.part.shop || host.part.sf || ["retail", "commercial", "supermarket"].includes(host.part.c ?? ""))) continue;
    const wall = streetWalls(host.ring, host.part, roads)[0] ?? longestWall(host.ring);
    if (!wall) continue;
    const px = wall.p[0] + (wall.q[0] - wall.p[0]) * 0.5, pz = wall.p[1] + (wall.q[1] - wall.p[1]) * 0.5;
    host.part.sb = [round2(px), round2(pz)];
    host.part.shop = 1;
    host.part.sf = 1;
    delete host.part.gw;
    delete host.part.ga;
    delete host.part.da;
    delete host.part.gx;
    delete host.part.gz;
  }
  return placed;
}

function longestWall(ring: XY[]): { p: XY; q: XY } | null {
  let best: { p: XY; q: XY; len: number } | null = null;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (!best || len > best.len) best = { p, q, len };
  }
  return best;
}

function wallDist(x: number, z: number, wall: { p: XY; q: XY }): number {
  const dx = wall.q[0] - wall.p[0], dz = wall.q[1] - wall.p[1], L2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - wall.p[0]) * dx + (z - wall.p[1]) * dz) / L2));
  return Math.hypot(x - (wall.p[0] + dx * t), z - (wall.p[1] + dz * t));
}

function hostBuilding(x: number, z: number, hosts: { part: Part; ring: XY[] }[]): { part: Part; ring: XY[] } | null {
  let best: { part: Part; ring: XY[]; d: number } | null = null;
  for (const host of hosts) {
    const inside = pointInRing(x, z, host.ring);
    let d = inside ? 0 : 99;
    if (!inside) for (let i = 0; i < host.ring.length; i++) d = Math.min(d, closestOnLine(x, z, [host.ring[i], host.ring[(i + 1) % host.ring.length]]).d);
    const commercial = !!host.part.shop || ["retail", "commercial", "yes"].includes(host.part.c ?? "") || ["restaurant", "cafe", "fast_food", "bank", "pharmacy"].includes(host.part.amenity ?? "");
    const limit = inside ? 0 : commercial ? 28 : 14;
    if (d > limit) continue;
    if (!best || d < best.d) best = { ...host, d };
  }
  return best;
}

function streetWalls(ring: XY[], part: Part, roads: LiveRoad[]): { i: number; p: XY; q: XY; len: number; nx: number; nz: number }[] {
  const walls: { i: number; p: XY; q: XY; len: number; nx: number; nz: number; score: number }[] = [];
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < 4) continue;
    const nx = (q[1] - p[1]) / len, nz = -(q[0] - p[0]) / len;
    const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
    let roadD = 99;
    for (const road of roads) {
      if (!DRIVE.has(road.kind) || road.service === "driveway") continue;
      roadD = Math.min(roadD, closestOnLine(mx, mz, road.line).d);
    }
    const front = part.f[i * 3] === 1 ? 8 : 0;
    if (!front && roadD > 28) continue;
    walls.push({ i, p, q, len, nx, nz, score: front * 4 + len * 0.15 - roadD });
  }
  return walls.sort((a, b) => b.score - a.score);
}

function projectAlong(x: number, z: number, p: XY, q: XY, len: number): number {
  const dx = q[0] - p[0], dz = q[1] - p[1];
  return Math.max(0, Math.min(len, ((x - p[0]) * dx + (z - p[1]) * dz) / (len || 1)));
}

function separateAlong(along: number, used: number[], len: number): number {
  const clamp = (v: number) => Math.max(1.4, Math.min(len - 1.4, v));
  const free = (v: number) => used.every((other) => Math.abs(v - other) >= 2.8);
  const start = clamp(along);
  if (free(start)) return start;
  for (let step = 1; step < 24; step++) {
    for (const cand of [clamp(start + step * 2.8), clamp(start - step * 2.8)]) {
      if (free(cand)) return cand;
    }
  }
  return start;
}

function placeTrees(
  parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number,
  roads: RoadField, parts: Part[], maps: CoverMaps, lat: number, lon: number,
  canopyH: CanopyHeightMap | null = null,
  aerial: import("./raster").Raster | null = null,
): { x: number; z: number; y: number; h: number; r: number; kind: number }[] {
  const region = regionOf(lat, lon);
  const trees: { x: number; z: number; y: number; h: number; r: number; kind: number }[] = [];
  const paths = parsed.roads.filter((r) => r.kind === "path" || r.kind === "footway" || r.kind === "cycleway" || r.kind === "bridleway" || r.kind === "steps" || r.boardwalk);
  const walls = near.parts(parts, 6), trails = new Near(paths, (r) => r.line, (r) => r.width / 2 + 2.4, false);
  const middles = parts.map((p) => centroid(ringOf(p)));
  const blocked = (x: number, z: number) => onMask(roads.drive, roads.cols, roads.rows, roads.x0, roads.z0, x, z)
    || onMask(roads.walk, roads.cols, roads.rows, roads.x0, roads.z0, x, z)
    || walls.at(x, z).some(({ ring }) => pointInRing(x, z, ring) || ring.some((q, n) => closestOnLine(x, z, [q, ring[(n + 1) % ring.length]]).d < 2.6))
    || trails.at(x, z).some((r) => closestOnLine(x, z, r.line).d < r.width / 2 + 2.4)
    || parsed.landmarks.some((lm) => Math.hypot(lm.x - x, lm.z - z) < (lm.kind === "fountain" ? 11 : lm.kind === "statue" || lm.kind === "sculpture" || lm.kind === "monument" || lm.kind === "memorial" ? 4.2 : 2.4))
    || parsed.springs.some((s) => Math.hypot(s.x - x, s.z - z) < (s.kind === "geyser" ? 8 : (s.r ?? 4) + 2))
    || parsed.falls.some((f) => Math.hypot(f.x - x, f.z - z) < 28)
    || slopeAt(elev, x0, z0, x, z) > 0.28
    || Math.abs(heightAt(elev, x0, z0, x + 12, z) - heightAt(elev, x0, z0, x - 12, z)) > 6
    || Math.abs(heightAt(elev, x0, z0, x, z + 12) - heightAt(elev, x0, z0, x, z - 12)) > 6;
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
    const nearTown = middles.some((c) => Math.hypot(c[0] - x, c[1] - z) < 90);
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
  if (maps.canopy || canopyH || aerial) {
    const cells: [number, number][] = [];
    for (let x = -HALF + 8; x < HALF - 8; x += 10) for (let z = -HALF + 8; z < HALF - 8; z += 10) cells.push([x, z]);
    cells.sort((a, b) => (a[0] * a[0] + a[1] * a[1]) - (b[0] * b[0] + b[1] * b[1]));
    for (const [x, z] of cells) {
      const [la, lo] = ll(x, z);
      const canopy = maps.canopy ? coverAt(maps, la, lo).canopy : (aerial ? canopyHint(aerial, la, lo) : 0);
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
          if (ch == null && coverCanopy(maps, aerial, la, lo) < 5) continue;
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
  if (maps.canopy || canopyH || aerial) {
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
        if (ch == null && coverCanopy(maps, aerial, la, lo) < 5) continue;
        push(x, z, ch ?? (region.treeH[0] + 0.8), speciesKind(undefined, undefined, region, x, z), ch != null);
        break;
      }
      if (trees.length > 2000) break;
    }
  }
  return trees.filter((t) => {
    if (blocked(t.x, t.z) || Math.abs(t.x) >= HALF - 4 || Math.abs(t.z) >= HALF - 4) return false;
    // A crown is at most 3.4 m in radius, within the 6 m the walls are sorted with.
    return walls.at(t.x, t.z).every(({ ring }) => {
      if (pointInRing(t.x, t.z, ring)) return false;
      return ring.every((q, n) => closestOnLine(t.x, t.z, [q, ring[(n + 1) % ring.length]]).d >= t.r + 0.35);
    });
  });
}

function coverCanopy(maps: CoverMaps, aerial: import("./raster").Raster | null, lat: number, lon: number): number {
  if (maps.canopy) return coverAt(maps, lat, lon).canopy;
  return aerial ? canopyHint(aerial, lat, lon) : 0;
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
  const walls = near.buildings(parsed.buildings, 0.45);
  const inside = (x: number, z: number) => walls.at(x, z).some((b) => pointInRing(x, z, b.ring) || b.ring.some((q, n) => closestOnLine(x, z, [q, b.ring[(n + 1) % b.ring.length]]).d < 0.45));
  for (const f of parsed.fences) {
    if (f.line.length < 2) continue;
    let run: XY[] = [];
    const flush = () => {
      if (run.length >= 2) out.push([f.kind, ...run.flatMap(([x, z]) => [Math.round(x * 10), Math.round(z * 10)])]);
      run = [];
    };
    for (const p of f.line) {
      if (inside(p[0], p[1])) flush();
      else run.push(p);
    }
    flush();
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
  stage: Stage = () => {},
): BuiltWorld {
  const x0 = -HALF, z0 = -HALF;
  const ground = new Sheet();
  stage("Building street meshes", 0.93);
  emitRibbons(ground, parsed, elev, x0, z0, parts, stage);
  // lots already triangulated
  const cover = new Uint8Array(elev.cols * elev.rows);
  const paved = new Uint8Array(elev.cols * elev.rows);
  // Punch only cells the emitted road, curb, sidewalk, lot, apron, or driveway mesh covers.
  // Masks that run past the mesh left sky holes beside cul-de-sacs and parking lots.
  stampPavement(ground, paved, elev.cols, elev.rows, x0, z0);
  stampPavement(lots.lots, paved, elev.cols, elev.rows, x0, z0);
  for (let j = 0; j < elev.rows; j++) for (let i = 0; i < elev.cols; i++) {
    const k0 = j * elev.cols + i;
    // Duck terrain under pavement instead of punching it out. Coarse terrain quads
    // can span a 2 m cell, and a punch opens a sky hole wherever the mesh misses a corner.
    let duck = paved[k0] ? 2 : 0;
    if (!duck) {
      for (let dj = -1; dj <= 1 && !duck; dj++) for (let di = -1; di <= 1 && !duck; di++) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= elev.cols || jj >= elev.rows) continue;
        if (paved[jj * elev.cols + ii]) duck = 2;
      }
    }
    cover[k0] = duck;
  }
  const colour = colourGrid(lat, lon, elev, x0, z0, parsed, maps, aerial);

  const tiles: Record<string, Pack<TileMeta>> = {};
  let packed = 0;
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
    stage(`Packing tile ${++packed} of 4`, 0.94 + packed * 0.01);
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
function seatBuildingWalks(parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number): void {
  const drives = parsed.roads.filter((r) => DRIVE.has(r.kind) && !r.bridge && r.layer === 0 && r.service !== "driveway");
  for (const b of parsed.buildings) {
    for (let i = 0; i < b.ring.length; i++) {
      const p = b.ring[i], q = b.ring[(i + 1) % b.ring.length];
      const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
      let hit = { x: 0, z: 0, d: 99 }, road: LiveRoad | null = null;
      for (const r of drives) {
        const h = closestOnLine(mx, mz, r.line);
        if (h.d < hit.d) { hit = h; road = r; }
      }
      if (!road) continue;
      const walk = Math.max(road.sidewalkLeft, road.sidewalkRight, road.walk ? road.sidewalk : 0, 1.5);
      const outer = road.width / 2 + walk;
      if (hit.d < road.width / 2 + 0.2 || hit.d > outer + 12) continue;
      const yRoad = heightAt(elev, x0, z0, hit.x, hit.z);
      const yWall = heightAt(elev, x0, z0, mx, mz);
      const steps = Math.max(4, Math.ceil(hit.d - road.width / 2 + 1.6));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const x = hit.x + (mx - hit.x) * t;
        const z = hit.z + (mz - hit.z) * t;
        // Follow the street, then ease up to the wall so a steep block does not leave a flat gray shelf.
        const y = yRoad + (yWall - yRoad) * t * t * (3 - 2 * t);
        const i0 = Math.round((x - x0) / STEP), j0 = Math.round((z - z0) / STEP);
        if (i0 < 1 || j0 < 1 || i0 >= elev.cols - 1 || j0 >= elev.rows - 1) continue;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const i1 = i0 + di, j1 = j0 + dj;
          if (i1 < 1 || j1 < 1 || i1 >= elev.cols - 1 || j1 >= elev.rows - 1) continue;
          const px = x0 + i1 * STEP, pz = z0 + j1 * STEP;
          if (Math.hypot(px - x, pz - z) > 2.3) continue;
          const k = j1 * elev.cols + i1;
          elev.h[k] = elev.h[k] * 0.12 + y * 0.88;
        }
      }
    }
  }
}

function seatBuildingPads(parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number): void {
  const drives = parsed.roads.filter((r) => DRIVE.has(r.kind) && !r.bridge && r.layer === 0 && r.service !== "driveway");
  for (const b of parsed.buildings) {
    const c = centroid(b.ring);
    let near = 99, yRoad = heightAt(elev, x0, z0, c[0], c[1]);
    for (const r of drives) {
      const h = closestOnLine(c[0], c[1], r.line);
      if (h.d < near) { near = h.d; yRoad = heightAt(elev, x0, z0, h.x, h.z); }
    }
    if (near > 28) continue;
    let minY = Infinity, maxY = -Infinity;
    for (const [x, z] of b.ring) {
      const y = heightAt(elev, x0, z0, x, z);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    if (maxY - minY < 0.45 && Math.abs(minY - yRoad) < 0.8) continue;
    const yPad = Math.min(minY + 0.15, yRoad + 0.35);
    const xs = b.ring.map((p) => p[0]), zs = b.ring.map((p) => p[1]);
    const i0 = Math.max(1, Math.floor((Math.min(...xs) - 1.5 - x0) / STEP)), i1 = Math.min(elev.cols - 2, Math.ceil((Math.max(...xs) + 1.5 - x0) / STEP));
    const j0 = Math.max(1, Math.floor((Math.min(...zs) - 1.5 - z0) / STEP)), j1 = Math.min(elev.rows - 2, Math.ceil((Math.max(...zs) + 1.5 - z0) / STEP));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + i * STEP, z = z0 + j * STEP;
      if (!pointInRing(x, z, b.ring) && !b.ring.some((p, n) => {
        const q = b.ring[(n + 1) % b.ring.length];
        return closestOnLine(x, z, [p, q]).d < 1.6;
      })) continue;
      const k = j * elev.cols + i;
      elev.h[k] = elev.h[k] * 0.12 + yPad * 0.88;
    }
  }
}

function gradeDriveLine(elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, curb: XY, house: XY, streetY: number, houseY: number): void {
  const span = Math.hypot(house[0] - curb[0], house[1] - curb[1]) || 1;
  for (const p of densify([curb, house], 1.0)) {
    const t = Math.min(1, Math.hypot(p[0] - curb[0], p[1] - curb[1]) / span);
    const y = streetY + (houseY - streetY) * t;
    const i0 = Math.round((p[0] - x0) / STEP), j0 = Math.round((p[1] - z0) / STEP);
    for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
      const i = i0 + di, j = j0 + dj;
      if (i < 1 || j < 1 || i >= elev.cols - 1 || j >= elev.rows - 1) continue;
      const px = x0 + i * STEP, pz = z0 + j * STEP;
      if (Math.hypot(px - p[0], pz - p[1]) > 4.4) continue;
      const k = j * elev.cols + i;
      elev.h[k] = Math.min(elev.h[k], y - 0.06);
    }
  }
}

function gradeDrives(parsed: LiveParsed, parts: Part[], elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number): void {
  const streets = parsed.roads.filter((r) => DRIVE.has(r.kind) && r.service !== "driveway" && !r.bridge && r.layer === 0);
  for (const r of parsed.roads) {
    if (r.service !== "driveway" || r.line.length < 2) continue;
    const line = extendDriveToCurb(r, streets, suburbBulbs(parsed));
    const a = line[0], b = line[line.length - 1];
    const streetEnd = streets.reduce((best, road) => {
      const da = closestOnLine(a[0], a[1], road.line).d, db = closestOnLine(b[0], b[1], road.line).d;
      return Math.min(da, db) < best.d ? { d: Math.min(da, db), streetAtA: da <= db } : best;
    }, { d: 99, streetAtA: true });
    const curb = streetEnd.streetAtA ? a : b;
    const house = streetEnd.streetAtA ? b : a;
    const streetY = heightAt(elev, x0, z0, curb[0], curb[1]);
    const houseY = Math.max(streetY, heightAt(elev, x0, z0, house[0], house[1]));
    gradeDriveLine(elev, x0, z0, curb, house, streetY, houseY);
  }
  for (const spec of plannedDrives(parsed, parts)) {
    const streetY = heightAt(elev, x0, z0, spec.curb[0], spec.curb[1]);
    const houseY = Math.max(streetY, heightAt(elev, x0, z0, spec.edge[0], spec.edge[1]));
    gradeDriveLine(elev, x0, z0, spec.apron, spec.edge, streetY, houseY);
  }
}

function seatSprings(parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number): void {
  for (const s of parsed.springs) {
    const radius = s.kind === "geyser" ? 12 : Math.max(4, Math.min(70, s.r ?? 6));
    const apron = radius + Math.max(8, radius * 0.38);
    const y0 = heightAt(elev, x0, z0, s.x, s.z);
    const i0 = Math.max(1, Math.floor((s.x - apron - 2 - x0) / STEP)), i1 = Math.min(elev.cols - 2, Math.ceil((s.x + apron + 2 - x0) / STEP));
    const j0 = Math.max(1, Math.floor((s.z - apron - 2 - z0) / STEP)), j1 = Math.min(elev.rows - 2, Math.ceil((s.z + apron + 2 - z0) / STEP));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + i * STEP, z = z0 + j * STEP;
      const d = Math.hypot(x - s.x, z - s.z);
      if (d > apron) continue;
      const t = d <= radius * 0.96 ? 0 : (d - radius * 0.96) / Math.max(0.1, apron - radius * 0.96);
      const ease = t * t * (3 - 2 * t);
      const blend = d <= radius * 0.96 ? 0.88 : 0.88 * (1 - ease);
      const k = j * elev.cols + i;
      elev.h[k] = elev.h[k] * (1 - blend) + y0 * blend;
    }
  }
}

function gradeRoads(parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, buildings: LiveParsed["buildings"] = []): void {
  const cols = elev.cols, rows = elev.rows;
  const hsum = new Float32Array(cols * rows), wsum = new Float32Array(cols * rows);
  const walls = near.buildings(buildings);
  const inWall = (x: number, z: number) => walls.at(x, z).some((b) => pointInRing(x, z, b.ring));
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
    const walk = Math.max(r.sidewalkLeft, r.sidewalkRight, drive ? 1.6 : 0.4);
    const rad = r.width / 2 + walk + 0.35;
    for (let p = 0; p < pts.length; p++) {
      const [x, z] = pts[p], y = smooth[p];
      const i0 = Math.max(0, Math.floor((x - rad - x0) / STEP)), i1 = Math.min(cols - 1, Math.ceil((x + rad - x0) / STEP));
      const j0 = Math.max(0, Math.floor((z - rad - z0) / STEP)), j1 = Math.min(rows - 1, Math.ceil((z + rad - z0) / STEP));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = x0 + i * STEP, pz = z0 + j * STEP;
        const d = Math.hypot(px - x, pz - z);
        if (d > rad) continue;
        if (d > r.width / 2 + 0.2 && inWall(px, pz)) continue;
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

function emitRibbons(sheet: Sheet, parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, parts: Part[] = [], stage: Stage = () => {}): void {
  const drives = driveRoadsOf(parsed);
  const driveLines = drivewayLines(parsed, parts, drives);
  const streets = new Near(drives, (r) => r.line, (r) => r.width / 2, false), aprons = new Near(driveLines, (l) => l, () => 2.9, false);
  const built = near.parts(parts), mapped = near.buildings(parsed.buildings);
  const blocked = (x: number, z: number) => carriagewayHit(x, z, streets.at(x, z), 0.04);
  const onDrive = (x: number, z: number) => aprons.at(x, z).some((line) => closestOnLine(x, z, line).d < 2.9);
  const inBuilding = (x: number, z: number) => built.at(x, z).some((p) => pointInRing(x, z, p.ring)) || mapped.at(x, z).some((b) => pointInRing(x, z, b.ring));
  const corners: { inner: XY; outer: XY }[] = [];
  const generated: XY[][] = [];
  let roadN = 0;
  for (const r of parsed.roads) {
    if ((DRIVE.has(r.kind) || r.kind === "pedestrian") && !r.bridge && r.layer === 0) {
      if (++roadN % 8 === 0) stage(`Building street meshes: ${roadN} of ${parsed.roads.length}`, 0.93);
      const driveway = r.service === "driveway" || r.service === "parking_aisle";
      const line = driveway ? extendDriveToCurb(r, drives, suburbBulbs(parsed)) : r.line;
      // Mapped driveways are real data and always render. Planned drives yield to them.
      emitStrip(sheet, line, -Math.max(1.7, r.width / 2), Math.max(1.7, r.width / 2), elev, x0, z0, driveway ? 0.3 : ROAD_Z, driveway ? rgb8("#efe8dc") : COL.road, driveway ? LAYER.concrete : LAYER.asphalt, inBuilding);
      if (!driveway && r.markings) emitLaneMarks(sheet, r, elev, x0, z0, parts, parsed);
      const curbBlocked = (x: number, z: number) => blocked(x, z) || onDrive(x, z) || suburbBulbs(parsed).some((bulb) => pastCuldesacNeck(x, z, bulb, parsed.roads));
      if (r.walkLeft && r.sidewalkLeft > 0.4) {
        emitClippedSidewalk(sheet, r.line, r.width / 2, r.width / 2 + r.sidewalkLeft, curbBlocked, elev, x0, z0, corners, generated, inBuilding, r);
        if (r.kerb !== false) emitCurb(sheet, r.line, r.width / 2, curbBlocked, elev, x0, z0, r);
      } else if (!driveway && r.kerb !== false && SUBURB.has(r.kind)) emitCurb(sheet, r.line, r.width / 2, curbBlocked, elev, x0, z0, r);
      if (r.walkRight && r.sidewalkRight > 0.4) {
        emitClippedSidewalk(sheet, r.line, -(r.width / 2), -(r.width / 2 + r.sidewalkRight), curbBlocked, elev, x0, z0, corners, generated, inBuilding, r);
        if (r.kerb !== false) emitCurb(sheet, r.line, -r.width / 2, curbBlocked, elev, x0, z0, r);
      } else if (!driveway && r.kerb !== false && SUBURB.has(r.kind)) emitCurb(sheet, r.line, -r.width / 2, curbBlocked, elev, x0, z0, r);
      if (r.separate) fillSeparateWalk(sheet, r, parsed, (x, z) => blocked(x, z) || onDrive(x, z), elev, x0, z0, corners, generated, inBuilding);
    }
  }
  emitBulbs(sheet, parsed, elev, x0, z0, plannedDrives(parsed, parts));
  emitWallWalks(sheet, parsed, parts, elev, x0, z0, drives);
  emitRetailAprons(sheet, parsed, parts, elev, x0, z0, drives);
  emitCurbJoins(sheet, parsed, elev, x0, z0);
  emitYards(sheet, parts, parsed, elev, x0, z0, (x, z) => blocked(x, z) || onDrive(x, z));
  emitDriveways(sheet, parsed, parts, elev, x0, z0);
  emitDriveAprons(sheet, parsed, parts, elev, x0, z0);
  const drawnCross: XY[] = [];
  const walkGrade = (p: XY) => nearestWalkY(p, drives, elev, x0, z0);
  const inWalkCorridor = (x: number, z: number) => drives.some((road) => {
    if (!(road.walkLeft || road.walkRight || road.separate || road.walk)) return false;
    const walk = Math.max(road.sidewalkLeft, road.sidewalkRight, road.walk ? road.sidewalk : 0, 1.6);
    return closestOnLine(x, z, road.line).d < road.width / 2 + walk + 2.8;
  });
  const paved = new Near(generated, (l) => l, () => 2.4, false);
  for (const r of parsed.roads) {
    if (r.footway === "crossing") {
      const mid = r.line[Math.floor(r.line.length / 2)];
      if (lineLength(r.line) < 22 && drawnCross.every((p) => Math.hypot(p[0] - mid[0], p[1] - mid[1]) > 11)) {
        emitCrosswalk(sheet, r, drives, elev, x0, z0);
        drawnCross.push(mid);
      }
      continue;
    }
    if (r.kind === "steps") continue;
    if (!(r.kind === "footway" || r.kind === "path" || r.kind === "cycleway")) continue;
    const mappedSidewalk = r.footway === "sidewalk" || (r.kind === "footway" && !r.name);
    if (mappedSidewalk && (r.line.some((p) => paved.at(p[0], p[1]).some((line) => closestOnLine(p[0], p[1], line).d < 2.4)) || r.line.some((p) => inWalkCorridor(p[0], p[1])))) continue;
    const trail = trailPaint(r);
    const half = Math.max(0.85, r.width / 2 + 0.28);
    const walkHit = (x: number, z: number) => blocked(x, z) || inBuilding(x, z) || onDrive(x, z);
    for (const run of clipOffsetRibbon(r.line, -half, half, mappedSidewalk ? walkHit : blocked, 0.45)) {
      emitRibbonRun(sheet, run.inner, run.outer, elev, x0, z0, ROAD_Z + 0.01, trail.col, trail.layer, mappedSidewalk ? walkHit : blocked, mappedSidewalk ? walkGrade : undefined);
    }
  }
  emitCornerJoins(sheet, corners, (x, z) => blocked(x, z) || onDrive(x, z), elev, x0, z0, walkGrade);
  for (const w of parsed.waters) {
    const thermal = parsed.springs.some((s) => w.line.some((p) => Math.hypot(p[0] - s.x, p[1] - s.z) < (s.r ?? 8) + 70));
    const half = thermal ? Math.max(0.42, Math.min(1.05, w.width / 2)) : w.kind === "stream" ? Math.max(1.7, w.width / 2) : Math.max(1.2, w.width / 2);
    const skip = (x: number, z: number) => parsed.falls.some((f) => Math.hypot(f.x - x, f.z - z) < 280)
      || parsed.springs.some((s) => Math.hypot(s.x - x, s.z - z) < (s.r ?? 5) * 0.98)
      || slopeAt(elev, x0, z0, x, z) > 0.16
      || Math.abs(heightAt(elev, x0, z0, x + 5, z) - heightAt(elev, x0, z0, x - 5, z)) > 2.2
      || Math.abs(heightAt(elev, x0, z0, x, z + 5) - heightAt(elev, x0, z0, x, z - 5)) > 2.2;
    emitWater(sheet, w.line, half, elev, x0, z0, thermal ? rgb8("#4a93a4") : w.kind === "stream" ? rgb8("#2a6274") : COL.water, skip);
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
  inBuilding: (x: number, z: number) => boolean = () => false,
  road?: LiveRoad,
): void {
  const hit = (x: number, z: number) => blocked(x, z) || inBuilding(x, z);
  const grade = road ? (p: XY) => {
    const on = closestOnLine(p[0], p[1], road.line);
    return heightAt(elev, x0, z0, on.x, on.z) + WALK_Z;
  } : undefined;
  for (const run of clipOffsetRibbon(line, dInner, dOuter, hit, 0.5)) {
    emitRibbonRun(sheet, run.inner, run.outer, elev, x0, z0, WALK_Z, COL.walk, LAYER.concrete, hit, grade);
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
  grade?: (p: XY) => number,
): void {
  const y = (p: XY) => grade ? grade(p) : heightAt(elev, x0, z0, p[0], p[1]) + lift;
  for (let i = 0; i < inner.length - 1; i++) {
    const p0 = inner[i], p1 = outer[i], p2 = inner[i + 1], p3 = outer[i + 1];
    const mx = (p0[0] + p1[0] + p2[0] + p3[0]) / 4, mz = (p0[1] + p1[1] + p2[1] + p3[1]) / 4;
    if (blocked(mx, mz)) continue;
    upTri(sheet, p0, y(p0), p1, y(p1), p2, y(p2), col, layer);
    upTri(sheet, p1, y(p1), p3, y(p3), p2, y(p2), col, layer);
  }
}

function nearestWalkY(
  p: XY, drives: LiveRoad[], elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number,
): number {
  let best = 99, y = heightAt(elev, x0, z0, p[0], p[1]);
  for (const r of drives) {
    const hit = closestOnLine(p[0], p[1], r.line);
    if (hit.d < best) { best = hit.d; y = heightAt(elev, x0, z0, hit.x, hit.z); }
  }
  return y + WALK_Z;
}

function emitCornerJoins(
  sheet: Sheet, ends: { inner: XY; outer: XY }[], blocked: (x: number, z: number) => boolean,
  elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number,
  grade?: (p: XY) => number,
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
    emitCornerPatch(sheet, ends[i], ends[best], blocked, elev, x0, z0, col, layer, grade);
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
  grade?: (p: XY) => number,
): void {
  // Join the nearer edges so the patch follows the corner instead of spanning the roadway.
  const pairs: [XY, XY][] = [[a.inner, b.inner], [a.inner, b.outer], [a.outer, b.inner], [a.outer, b.outer]];
  pairs.sort((p, q) => Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) - Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]));
  const nearA = pairs[0][0], nearB = pairs[0][1];
  const farA = nearA === a.inner ? a.outer : a.inner;
  const farB = nearB === b.inner ? b.outer : b.inner;
  if (!cornerClear({ inner: nearA, outer: farA }, { inner: nearB, outer: farB }, blocked)) return;
  const y = (p: XY) => grade ? grade(p) : heightAt(elev, x0, z0, p[0], p[1]) + WALK_Z;
  // Fillet the corner with a short arc so the join is not a jagged pair of triangles.
  const midNear: XY = [(nearA[0] + nearB[0]) / 2, (nearA[1] + nearB[1]) / 2];
  const midFar: XY = [(farA[0] + farB[0]) / 2, (farA[1] + farB[1]) / 2];
  if (blocked(midNear[0], midNear[1]) || blocked(midFar[0], midFar[1])) return;
  upTri(sheet, farA, y(farA), nearA, y(nearA), midFar, y(midFar), col, layer);
  upTri(sheet, nearA, y(nearA), midNear, y(midNear), midFar, y(midFar), col, layer);
  upTri(sheet, midFar, y(midFar), midNear, y(midNear), farB, y(farB), col, layer);
  upTri(sheet, midNear, y(midNear), nearB, y(nearB), farB, y(farB), col, layer);
}

function emitLaneMarks(sheet: Sheet, road: LiveRoad, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, parts: Part[] = [], parsed?: LiveParsed): void {
  if (road.line.length < 2 || lineLength(road.line) < 12) return;
  const col = road.oneway ? COL.white : COL.yellow;
  const pts = densify(road.line, 1.6);
  const retailFront = (x: number, z: number) => parts.some((p) => {
    const retail = p.shop || p.sf || ["retail", "commercial", "supermarket"].includes(p.c ?? "");
    if (!retail) return false;
    const ring = ringOf(p);
    return ring.some((q, n) => closestOnLine(x, z, [q, ring[(n + 1) % ring.length]]).d < 5.2);
  });
  for (let i = 0; i < pts.length - 1; i += 2) {
    const a = pts[i], b = pts[i + 1];
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    if (retailFront(mx, mz)) continue;
    if (parsed && suburbBulbs(parsed).some((bulb) => Math.hypot(mx - bulb.x, mz - bulb.z) < bulb.r + 1.2)) continue;
    emitStrip(sheet, [a, b], -0.06, 0.06, elev, x0, z0, PAINT_Z, col, LAYER.plain);
  }
}

function emitCurb(
  sheet: Sheet, line: XY[], distOff: number, blocked: (x: number, z: number) => boolean,
  elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number,
  road?: LiveRoad,
): void {
  const sign = distOff < 0 ? -1 : 1;
  const inner = distOff - sign * 0.02;
  const outer = distOff + sign * 0.22;
  const yAt = (p: XY) => {
    const on = closestOnLine(p[0], p[1], road?.line ?? line);
    return heightAt(elev, x0, z0, on.x, on.z);
  };
  for (const run of clipOffsetRibbon(line, Math.min(inner, outer), Math.max(inner, outer), () => false, 0.6)) {
    const yRoad = (p: XY) => yAt(p) + ROAD_Z;
    const yWalk = (p: XY) => yAt(p) + WALK_Z + 0.02;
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

function emitWater(sheet: Sheet, line: XY[], half: number, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, col: [number, number, number], skip?: (x: number, z: number) => boolean): void {
  if (line.length < 2) return;
  const pts = densify(line, 1.4);
  const runs: XY[][] = [];
  let run: XY[] = [];
  for (const p of pts) {
    if (skip?.(p[0], p[1])) {
      if (run.length >= 2) runs.push(run);
      run = [];
    } else run.push(p);
  }
  if (run.length >= 2) runs.push(run);
  const yd = (p: XY) => heightAt(elev, x0, z0, p[0], p[1]) + 0.03;
  for (const piece of runs) {
    const n = piece.length;
    const widthAt = (i: number) => {
      const end = Math.min(i, n - 1 - i);
      const taper = Math.min(1, end / Math.max(14, Math.min(36, n * 0.55)));
      const wobble = 0.86 + 0.14 * Math.sin(i * 0.55 + n);
      return half * wobble * (0.04 + 0.96 * taper * taper * (3 - 2 * taper));
    };
    const left: XY[] = [], right: XY[] = [];
    for (let i = 0; i < n; i++) {
      const a = piece[Math.max(0, i - 1)], b = piece[Math.min(n - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
      const w = widthAt(i);
      left.push([piece[i][0] - (dz / L) * w, piece[i][1] + (dx / L) * w]);
      right.push([piece[i][0] + (dz / L) * w, piece[i][1] - (dx / L) * w]);
    }
    for (let i = 0; i < n - 1; i++) {
      upTri(sheet, left[i], yd(left[i]), right[i], yd(right[i]), left[i + 1], yd(left[i + 1]), col, LAYER.plain);
      upTri(sheet, right[i], yd(right[i]), right[i + 1], yd(right[i + 1]), left[i + 1], yd(left[i + 1]), col, LAYER.plain);
    }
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
  inBuilding: (x: number, z: number) => boolean = () => false,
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
    emitClippedSidewalk(sheet, road.line, side * road.width / 2, side * outer, blocked, elev, x0, z0, corners, generated, inBuilding, road);
    if (road.kerb) emitCurb(sheet, road.line, side * road.width / 2, blocked, elev, x0, z0, road);
  }
}

function yardColour(x: number, z: number): [number, number, number] {
  const patch = Math.abs(Math.sin(x * 0.11 + z * 0.083) * Math.cos(x * 0.061 - z * 0.097));
  if (patch > 0.74) return COL.gravel;
  if (patch > 0.56) return COL.dirt;
  if (patch < 0.2) return rgb8("#3d6c2c");
  if (patch < 0.38) return rgb8("#6d8a3c");
  return rgb8("#547a34");
}

function pastCuldesacNeck(x: number, z: number, bulb: Bulb, roads: LiveParsed["roads"]): boolean {
  if (Math.hypot(x - bulb.x, z - bulb.z) >= bulb.r + 8) return false; // too far for either test below, and the shape is slow to work out
  const shape = culdesacShape(bulb, roads);
  if (!shape) return Math.hypot(x - bulb.x, z - bulb.z) < bulb.r + 0.4;
  const along = (x - bulb.x) * shape.dir[0] + (z - bulb.z) * shape.dir[1];
  const neck = (shape.curb[0][0] - bulb.x) * shape.dir[0] + (shape.curb[0][1] - bulb.z) * shape.dir[1];
  return along > neck - 0.3 && Math.hypot(x - bulb.x, z - bulb.z) < bulb.r + 8;
}

const bulbCache = new WeakMap<LiveParsed, Bulb[]>();
const shapeCache = new WeakMap<LiveParsed, Map<string, ReturnType<typeof culdesacShape>>>();

function suburbBulbs(parsed: LiveParsed): Bulb[] {
  const hit = bulbCache.get(parsed);
  if (hit) return hit;
  const bulbs = (parsed as LiveParsed & { fittedBulbs?: Bulb[] }).fittedBulbs ?? bulbsFor(parsed.roads, parsed.circles ?? []);
  bulbCache.set(parsed, bulbs);
  return bulbs;
}

function cachedShape(parsed: LiveParsed, bulb: Bulb): ReturnType<typeof culdesacShape> {
  let map = shapeCache.get(parsed);
  if (!map) { map = new Map(); shapeCache.set(parsed, map); }
  const key = `${bulb.x.toFixed(2)},${bulb.z.toFixed(2)},${bulb.r.toFixed(2)}`;
  if (!map.has(key)) map.set(key, culdesacShape(bulb, parsed.roads));
  return map.get(key)!;
}

function fitLiveBulbs(parsed: LiveParsed, img: { w: number } | null, lat: number, lon: number): void {
  bulbCache.delete(parsed);
  shapeCache.delete(parsed);
  const bulbs = bulbsFor(parsed.roads, parsed.circles ?? []);
  const fitted = img ? bulbs.map((bulb) => fitBulbFromPavement(bulb, (x, z) => {
    const la = lat - z / 110540;
    const lo = lon + x / (111320 * Math.cos(lat * Math.PI / 180));
    return pavementSample(img as never, la, lo);
  })) : bulbs;
  (parsed as LiveParsed & { fittedBulbs?: Bulb[] }).fittedBulbs = fitted;
  parsed.circles = fitted.map((b) => ({ x: b.x, z: b.z, r: b.r }));
}

/** The plan is needed by the grading, the curbs and the paving, and is the same each time, so it is made once. */
const drivePlans = new WeakMap<Part[], { parsed: LiveParsed; plans: DrivePlan[] }>();
function plannedDrives(parsed: LiveParsed, parts: Part[]): DrivePlan[] {
  const made = drivePlans.get(parts);
  if (made?.parsed === parsed) return made.plans;
  const plans = makeDrivePlans(parsed, parts);
  drivePlans.set(parts, { parsed, plans });
  return plans;
}

function makeDrivePlans(parsed: LiveParsed, parts: Part[]): DrivePlan[] {
  const plans = planDrives(parts.map((p) => ({ id: p.id, ring: ringOf(p), cls: p.c })), parsed.roads, suburbBulbs(parsed));
  const mapped = parsed.roads.filter((r) => r.service === "driveway" && r.line.length >= 2);
  const evidence = (parsed as LiveParsed & { driveAerial?: { img: { w: number }; lat: number; lon: number } }).driveAerial;
  return plans.flatMap((plan) => {
    const part = parts.find((p) => p.id === plan.id);
    const ring = part ? ringOf(part) : [];
    // A mapped driveway already serves this house, or the planned strip crosses one.
    if (mapped.some((road) => ring.some((q) => closestOnLine(q[0], q[1], road.line).d < 3.2) || closestOnLine(plan.edge[0], plan.edge[1], road.line).d < 2.4 || closestOnLine((plan.edge[0] + plan.curb[0]) / 2, (plan.edge[1] + plan.curb[1]) / 2, road.line).d < plan.half + 1.1)) return [];
    const aimed = evidence && part ? aimDriveAtPavement(plan, part, parsed, evidence) : plan;
    if (!aimed) return [];
    if (!suburbDriveReaches(aimed, parsed)) return [];
    if (Math.abs(aimed.garageAt - aimed.doorAt) < 1.2) return [];
    if (!garageFacesStreet(aimed, parsed)) return [];
    // Keep the drive unless a mapped driveway already serves the house, or NAIP shows no pavement.
    if (evidence && driveEvidence(aimed, evidence) === "absent") return [];
    return [aimed];
  }).filter((plan, i, kept) => kept.slice(0, i).every((other) => driveGap(plan, other) >= 0.2));
}

function aimDriveAtPavement(plan: DrivePlan, part: Part, parsed: LiveParsed, evidence: { img: { w: number }; lat: number; lon: number }): DrivePlan | null {
  const ring = orient(ringOf(part), true);
  const p = ring[plan.wall], q = ring[(plan.wall + 1) % ring.length];
  if (!p || !q) return plan;
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  let best = plan;
  let bestScore = pavementScore(plan, evidence);
  for (let at = 2.4; at <= len - 2.4; at += 1.15) {
    const edge: XY = [p[0] + (q[0] - p[0]) * at / len, p[1] + (q[1] - p[1]) * at / len];
    const target = curbTarget(edge, parsed.roads, suburbBulbs(parsed));
    if (!target || Math.hypot(edge[0] - target.curb[0], edge[1] - target.curb[1]) < 1.1) continue;
    const doorAt = Math.abs(at - plan.doorAt) >= 1.2 ? plan.doorAt : (at > len / 2 ? Math.max(1.2, at - 2.4) : Math.min(len - 1.2, at + 2.4));
    const candidate: DrivePlan = { ...plan, garageAt: at, doorAt, edge, curb: target.curb, apron: target.apron };
    const score = pavementScore(candidate, evidence);
    if (score > bestScore) { best = candidate; bestScore = score; }
  }
  return bestScore >= 2 ? best : plan;
}

function pavementScore(plan: DrivePlan, evidence: { img: { w: number }; lat: number; lon: number }): number {
  const dx = plan.edge[0] - plan.curb[0], dz = plan.edge[1] - plan.curb[1];
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len, uz = dz / len;
  let hits = 0;
  for (let i = 1; i <= 5; i++) {
    const t = 0.18 + (0.64 * i) / 5;
    const x = plan.curb[0] + dx * t, z = plan.curb[1] + dz * t;
    for (const side of [0, 1.1, -1.1]) {
      const la = evidence.lat - (z + ux * side) / 110540;
      const lo = evidence.lon + (x - uz * side) / (111320 * Math.cos(evidence.lat * Math.PI / 180));
      if (drivewayPavement(evidence.img as never, la, lo)) { hits++; break; }
    }
  }
  return hits;
}

function garageFacesStreet(plan: DrivePlan, parsed: LiveParsed): boolean {
  const dx = plan.curb[0] - plan.edge[0], dz = plan.curb[1] - plan.edge[1];
  const len = Math.hypot(dx, dz) || 1;
  const roads = parsed.roads.filter((r) => r.service !== "driveway" && r.line.length >= 2);
  const towardRoad = roads.some((road) => {
    const hit = closestOnLine(plan.edge[0], plan.edge[1], road.line);
    const fx = hit.x - plan.edge[0], fz = hit.z - plan.edge[1], fl = Math.hypot(fx, fz) || 1;
    return (fx / fl) * (dx / len) + (fz / fl) * (dz / len) > 0.35;
  });
  const towardBulb = suburbBulbs(parsed).some((bulb) => {
    const fx = bulb.x - plan.edge[0], fz = bulb.z - plan.edge[1], fl = Math.hypot(fx, fz) || 1;
    return (fx / fl) * (dx / len) + (fz / fl) * (dz / len) > 0.35;
  });
  return towardRoad || towardBulb;
}

function driveEvidence(plan: DrivePlan, evidence: { img: { w: number }; lat: number; lon: number }): "present" | "absent" | "unclear" {
  const dx = plan.edge[0] - plan.curb[0], dz = plan.edge[1] - plan.curb[1];
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len, uz = dz / len;
  const at = (x: number, z: number) => {
    const la = evidence.lat - z / 110540;
    const lo = evidence.lon + x / (111320 * Math.cos(evidence.lat * Math.PI / 180));
    return { la, lo };
  };
  let concrete = 0, lawn = 0, n = 0;
  // Sample the yard run, not the street asphalt or the roof edge.
  for (let i = 1; i <= 5; i++) {
    const t = 0.18 + (0.64 * i) / 5;
    const x = plan.curb[0] + dx * t, z = plan.curb[1] + dz * t;
    let hit = false, grass = false;
    for (const side of [0, 1.1, -1.1]) {
      const p = at(x - uz * side, z + ux * side);
      if (drivewayPavement(evidence.img as never, p.la, p.lo)) hit = true;
      else if (lawnSample(evidence.img as never, p.la, p.lo)) grass = true;
    }
    n++;
    if (hit) concrete++;
    else if (grass) lawn++;
  }
  // A curb cut is concrete past the sidewalk, not the sidewalk itself.
  const mouth = at(plan.curb[0] + ux * 3.4, plan.curb[1] + uz * 3.4);
  const curbCut = drivewayPavement(evidence.img as never, mouth.la, mouth.lo);
  if (concrete >= 2 || (curbCut && concrete >= 1)) return "present";
  if (n > 0 && lawn >= 3 && concrete === 0) return "absent";
  return "unclear";
}

function suburbDriveReaches(plan: DrivePlan, parsed: LiveParsed): boolean {
  return Math.hypot(plan.edge[0] - plan.curb[0], plan.edge[1] - plan.curb[1]) > 1.1
    && (parsed.roads.some((r) => r.service !== "driveway" && closestOnLine(plan.curb[0], plan.curb[1], r.line).d < r.width / 2 + 1.2)
      || suburbBulbs(parsed).some((b) => Math.abs(Math.hypot(plan.curb[0] - b.x, plan.curb[1] - b.z) - b.r) < 0.8));
}

function stampDrives(parsed: LiveParsed, parts: Part[]): void {
  const plans = plannedDrives(parsed, parts);
  for (const part of parts) {
    const plan = plans.find((d) => d.id === part.id);
    if (!plan) continue;
    part.gw = plan.wall;
    part.ga = Math.round(plan.garageAt * 100) / 100;
    part.da = Math.round(plan.doorAt * 100) / 100;
    part.gx = Math.round(plan.edge[0] * 100) / 100;
    part.gz = Math.round(plan.edge[1] * 100) / 100;
    if (part.f[plan.wall * 3] !== undefined) part.f[plan.wall * 3] = 1;
  }
  const streets = driveRoadsOf(parsed).filter((r) => r.service !== "driveway");
  for (const part of parts) {
    const ring = ringOf(part);
    const area = ringArea(ring);
    if (area < 70 || area > 700 || (part.n ?? 0) >= 3) continue;
    if (part.f.some((v, i) => i % 3 === 0 && v === 1)) continue;
    let best = -1, bestD = 99;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
      for (const road of streets) {
        const d = closestOnLine(mx, mz, road.line).d;
        if (d < bestD) { bestD = d; best = i; }
      }
      for (const bulb of suburbBulbs(parsed)) {
        const d = Math.abs(Math.hypot(mx - bulb.x, mz - bulb.z) - bulb.r);
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    if (best >= 0 && part.f[best * 3] !== undefined) part.f[best * 3] = 1;
  }
}

function drivewayLines(parsed: LiveParsed, parts: Part[], drives: LiveRoad[]): XY[][] {
  const lines: XY[][] = [];
  for (const r of parsed.roads) {
    if (r.service === "driveway" && r.line.length >= 2) {
      lines.push(extendDriveToCurb(r, drives, suburbBulbs(parsed)));
    }
  }
  for (const plan of plannedDrives(parsed, parts)) lines.push([plan.apron, plan.curb, plan.edge]);
  return lines;
}

function drivewaySpecs(part: Part, drives: LiveRoad[]): { best: LiveRoad; hit: { x: number; z: number; d: number; tx: number; tz: number }; edge: XY; curb: XY; apron: XY }[] {
  const cls = part.c ?? "yes";
  const ring = orient(ringOf(part), true);
  const area = ringArea(ring);
  if (area > 1400 || area < 36) return [];
  if (!["house", "detached", "residential", "bungalow", "semidetached_house", "terrace", "yes", ""].includes(cls)) return [];
  let pick: { best: LiveRoad; hit: { x: number; z: number; d: number; tx: number; tz: number }; mx: number; mz: number; score: number } | null = null;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
    const ex = q[0] - p[0], ez = q[1] - p[1], el = Math.hypot(ex, ez) || 1;
    if (el < 2.4) continue;
    // CCW rings face outward to the right of each edge.
    const nx = ez / el, nz = -ex / el;
    for (const r of drives) {
      const h = closestOnLine(mx, mz, r.line);
      if (h.d < 1.2 || h.d > 40) continue;
      const fx = h.x - mx, fz = h.z - mz, fl = Math.hypot(fx, fz) || 1;
      const facing = (fx / fl) * nx + (fz / fl) * nz;
      if (facing < 0.12) continue;
      const score = facing * 8 + el * 0.15 - h.d;
      if (!pick || score > pick.score) pick = { best: r, hit: h, mx, mz, score };
    }
  }
  if (!pick) {
    // Garage walls can sit side-on to the street; still run a drive from the nearest frontage.
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
      const el = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (el < 2.4) continue;
      for (const r of drives) {
        const h = closestOnLine(mx, mz, r.line);
        if (h.d < 1.2 || h.d > 36) continue;
        const score = el * 0.2 - h.d;
        if (!pick || score > pick.score) pick = { best: r, hit: h, mx, mz, score };
      }
    }
  }
  if (!pick) return [];
  const dx = pick.mx - pick.hit.x, dz = pick.mz - pick.hit.z, L = Math.hypot(dx, dz) || 1;
  const ux = dx / L, uz = dz / L;
  const edge: XY = [pick.mx, pick.mz];
  const curb: XY = [pick.hit.x + ux * (pick.best.width / 2 + 0.04), pick.hit.z + uz * (pick.best.width / 2 + 0.04)];
  const apron: XY = [pick.hit.x + ux * (pick.best.width / 2 - 0.35), pick.hit.z + uz * (pick.best.width / 2 - 0.35)];
  if (Math.hypot(edge[0] - curb[0], edge[1] - curb[1]) < 1.2) return [];
  return [{ best: pick.best, hit: pick.hit, edge, curb, apron }];
}

function emitRetailAprons(
  sheet: Sheet, parsed: LiveParsed, parts: Part[], elev: { h: Float32Array; cols: number; rows: number },
  x0: number, z0: number, drives: LiveRoad[],
): void {
  const lanes = new Near(drives, (r) => r.line, (r) => r.width / 2 + 0.15, false), walls = near.buildings(parsed.buildings);
  for (const part of parts) {
    const retail = part.shop || part.sf || ["retail", "commercial", "supermarket"].includes(part.c ?? "");
    if (!retail) continue;
    const ring = ringOf(part);
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 1.2) continue;
      const nx = (q[1] - p[1]) / len, nz = -(q[0] - p[0]) / len;
      const samples = Math.max(2, Math.ceil(len / 1.8));
      for (let n = 0; n < samples; n++) {
        const t0 = n / samples, t1 = (n + 1) / samples;
        const w0: XY = [p[0] + (q[0] - p[0]) * t0, p[1] + (q[1] - p[1]) * t0];
        const w1: XY = [p[0] + (q[0] - p[0]) * t1, p[1] + (q[1] - p[1]) * t1];
        const o0: XY = [w0[0] + nx * 8.5, w0[1] + nz * 8.5];
        const o1: XY = [w1[0] + nx * 8.5, w1[1] + nz * 8.5];
        const cx = (w0[0] + w1[0] + o0[0] + o1[0]) / 4, cz = (w0[1] + w1[1] + o0[1] + o1[1]) / 4;
        if (lanes.at(cx, cz).some((r) => closestOnLine(cx, cz, r.line).d < r.width / 2 + 0.15)) continue;
        if (walls.at(cx, cz).some((b) => b.ring !== ring && pointInRing(cx, cz, b.ring))) continue;
        const y0 = heightAt(elev, x0, z0, w0[0], w0[1]) + WALK_Z;
        const y1 = heightAt(elev, x0, z0, w1[0], w1[1]) + WALK_Z;
        const y2 = heightAt(elev, x0, z0, o1[0], o1[1]) + WALK_Z;
        const y3 = heightAt(elev, x0, z0, o0[0], o0[1]) + WALK_Z;
        upTri(sheet, w0, y0, w1, y1, o1, y2, COL.walk, LAYER.concrete);
        upTri(sheet, w0, y0, o1, y2, o0, y3, COL.walk, LAYER.concrete);
      }
    }
  }
}

function emitCurbJoins(
  sheet: Sheet, parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number,
): void {
  for (const r of driveRoadsOf(parsed)) {
    if (r.service === "driveway" || r.bridge || r.layer !== 0) continue;
    const walk = Math.max(r.sidewalkLeft, r.sidewalkRight, r.walk ? r.sidewalk : 0, r.kerb === false ? 0 : 1.55);
    if (walk < 0.4) continue;
    for (const side of [-1, 1]) {
      const sideWalk = side > 0 ? (r.sidewalkLeft || walk) : (r.sidewalkRight || walk);
      // Parkway starts at the sidewalk edge so the two surfaces meet without a gap.
      const inner = side * (r.width / 2 + sideWalk - 0.02);
      const outer = side * (r.width / 2 + sideWalk + 0.78);
      const clearOfBulb = (x: number, z: number) => suburbBulbs(parsed).some((bulb) => Math.hypot(x - bulb.x, z - bulb.z) < bulb.r + 2.6);
      const grade = (p: XY) => {
        const on = closestOnLine(p[0], p[1], r.line);
        return heightAt(elev, x0, z0, on.x, on.z) + WALK_Z - 0.01;
      };
      for (const run of clipOffsetRibbon(r.line, Math.min(inner, outer), Math.max(inner, outer), clearOfBulb, 1.4)) {
        emitRibbonRun(sheet, run.inner, run.outer, elev, x0, z0, WALK_Z - 0.01, COL.grass, LAYER.grass, clearOfBulb, grade);
      }
    }
  }
  for (const bulb of suburbBulbs(parsed)) {
    const shapeJoin = cachedShape(parsed, bulb);
    const curb = shapeJoin ? [[shapeJoin.curb[0][0] - shapeJoin.dir[0] * 7, shapeJoin.curb[0][1] - shapeJoin.dir[1] * 7] as XY, ...shapeJoin.curb, [shapeJoin.curb[shapeJoin.curb.length - 1][0] - shapeJoin.dir[0] * 7, shapeJoin.curb[shapeJoin.curb.length - 1][1] - shapeJoin.dir[1] * 7] as XY] : [];
    for (let i = 0; i < curb.length - 1; i++) {
      const p0 = curb[i], p1 = curb[i + 1];
      const mx = (p0[0] + p1[0]) / 2, mz = (p0[1] + p1[1]) / 2;
      const dx = p1[0] - p0[0], dz = p1[1] - p0[1], L = Math.hypot(dx, dz) || 1;
      let nx = dz / L, nz = -dx / L;
      const outline = shapeJoin?.outline;
      if (outline && pointInRing(mx + nx * 0.45, mz + nz * 0.45, outline)) { nx = -nx; nz = -nz; }
      // Meet the bulb sidewalk, which ends 1.22 m outside the curb line.
      const c0: XY = [p0[0] + nx * 1.20, p0[1] + nz * 1.20];
      const c1: XY = [p1[0] + nx * 1.20, p1[1] + nz * 1.20];
      const s0: XY = [p0[0] + nx * 1.98, p0[1] + nz * 1.98];
      const s1: XY = [p1[0] + nx * 1.98, p1[1] + nz * 1.98];
      if (outline && (pointInRing(c0[0], c0[1], outline) || pointInRing(s0[0], s0[1], outline))) continue;
      // Overlap neighbouring strips so the grass reads as one surface, without sidewalk joints.
      const tx = dx / L, tz = dz / L;
      const pad = 0.04;
      const a0: XY = [c0[0] - tx * pad, c0[1] - tz * pad], a1: XY = [c1[0] + tx * pad, c1[1] + tz * pad];
      const b0: XY = [s0[0] - tx * pad, s0[1] - tz * pad], b1: XY = [s1[0] + tx * pad, s1[1] + tz * pad];
      const y = (p: XY) => heightAt(elev, x0, z0, p[0], p[1]) + WALK_Z + 0.01;
      upTri(sheet, a0, y(a0), b0, y(b0), a1, y(a1), COL.grass, LAYER.grass);
      upTri(sheet, b0, y(b0), b1, y(b1), a1, y(a1), COL.grass, LAYER.grass);
    }
  }
}

function emitYards(sheet: Sheet, parts: Part[], parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, blocked: (x: number, z: number) => boolean): void {
  const drives = driveRoadsOf(parsed).filter((r) => r.service !== "driveway" && r.kind !== "pedestrian");
  const home = drivewayLines(parsed, parts, drives);
  const onDrive = (x: number, z: number) => home.some((line) => closestOnLine(x, z, line).d < 5.4);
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
      [c[0] - ux * 3.4 + uz * 5.2, c[1] - uz * 3.4 - ux * 5.2],
      [c[0] + uz * 7.1, c[1] - ux * 7.1],
    ];
    for (const [x, z] of spots) {
      if (blocked(x, z) || pointInRing(x, z, ring) || onDrive(x, z)) continue;
      const s = 4.4;
      const col = yardColour(x, z);
      const s2 = s * (0.95 + (Math.abs(Math.sin(x * 0.3 + z * 0.2)) * 0.4));
      if (blocked(x - s2, z) || blocked(x + s2, z) || blocked(x, z - s2) || blocked(x, z + s2)) continue;
      const y00 = heightAt(elev, x0, z0, x - s2, z - s2) + 0.11;
      const y10 = heightAt(elev, x0, z0, x + s2, z - s2) + 0.11;
      const y11 = heightAt(elev, x0, z0, x + s2, z + s2) + 0.11;
      const y01 = heightAt(elev, x0, z0, x - s2, z + s2) + 0.11;
      const layer = col === COL.gravel ? LAYER.gravel : col === COL.dirt ? LAYER.plain : LAYER.grass;
      upTri(sheet, [x - s2, z - s2], y00, [x + s2, z - s2], y10, [x + s2, z + s2], y11, col, layer);
      upTri(sheet, [x - s2, z - s2], y00, [x + s2, z + s2], y11, [x - s2, z + s2], y01, col, layer);
    }
  }
}

function extendDriveToCurb(road: LiveRoad, drives: LiveRoad[], bulbs: Bulb[] = []): XY[] {
  if (road.line.length < 2 || (!drives.length && !bulbs.length)) return road.line;
  const ends = [0, road.line.length - 1];
  let bestI = 0, bestD = 99, hit = { x: 0, z: 0, d: 99, tx: 1, tz: 0 }, street: LiveRoad | null = null;
  for (const i of ends) {
    const p = road.line[i];
    for (const r of drives) {
      if (r === road || r.service === "driveway") continue;
      const h = closestOnLine(p[0], p[1], r.line);
      if (h.d < bestD) { bestD = h.d; bestI = i; hit = h; street = r; }
    }
  }
  const p = road.line[bestI];
  let curb: XY | null = null;
  for (const bulb of bulbs) {
    const dx = p[0] - bulb.x, dz = p[1] - bulb.z, L = Math.hypot(dx, dz) || 1;
    if (L < bulb.r - 0.2 || L > bulb.r + 42) continue;
    const candidate: XY = [bulb.x + (dx / L) * (bulb.r - 0.15), bulb.z + (dz / L) * (bulb.r - 0.15)];
    if (!curb || Math.hypot(p[0] - candidate[0], p[1] - candidate[1]) < Math.hypot(p[0] - curb[0], p[1] - curb[1])) curb = candidate;
  }
  if (!curb) {
    if (!street || bestD < street.width / 2 - 0.4 || bestD > 42) return road.line;
    const dx = p[0] - hit.x, dz = p[1] - hit.z, L = Math.hypot(dx, dz) || 1;
    curb = [hit.x + (dx / L) * (street.width / 2 - 0.12), hit.z + (dz / L) * (street.width / 2 - 0.12)];
  }
  return bestI === 0 ? [curb, ...road.line] : [...road.line, curb];
}

function emitWallWalks(
  sheet: Sheet, parsed: LiveParsed, parts: Part[], elev: { h: Float32Array; cols: number; rows: number },
  x0: number, z0: number, drives: LiveRoad[],
): void {
  const drivesHome = drivewayLines(parsed, parts, drives.filter((r) => r.service !== "driveway"));
  const homes = new Near(drivesHome, (l) => l, () => 2.35, false);
  const onDrive = (x: number, z: number) => homes.at(x, z).some((line) => closestOnLine(x, z, line).d < 2.35);
  const beyond = (r: LiveRoad) => r.width / 2 + Math.max(r.sidewalkLeft, r.sidewalkRight, r.walk ? r.sidewalk : 0, 1.5) + 8.5;
  const reach = Math.max(0, ...drives.map(beyond)), streets = new Near(drives, (r) => r.line, () => reach, false);
  for (const part of parts) {
    const ring = ringOf(part);
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
      let best: LiveRoad | null = null, hit = { x: 0, z: 0, d: 99, tx: 1, tz: 0 };
      for (const r of streets.at(mx, mz)) {
        if (r.service === "driveway") continue;
        const h = closestOnLine(mx, mz, r.line);
        if (h.d < hit.d) { hit = h; best = r; }
      }
      if (!best) continue;
      const walk = Math.max(best.sidewalkLeft, best.sidewalkRight, best.walk ? best.sidewalk : 0, 1.5);
      const outer = best.width / 2 + walk;
      if (hit.d < best.width / 2 + 0.35 || hit.d > outer + 8.5) continue;
      const edgeLen = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const samples = Math.max(2, Math.ceil(edgeLen / 1.6));
      for (let n = 0; n < samples; n++) {
        const t0 = n / samples, t1 = (n + 1) / samples;
        const w0: XY = [p[0] + (q[0] - p[0]) * t0, p[1] + (q[1] - p[1]) * t0];
        const w1: XY = [p[0] + (q[0] - p[0]) * t1, p[1] + (q[1] - p[1]) * t1];
        const h0 = closestOnLine(w0[0], w0[1], best.line);
        const h1 = closestOnLine(w1[0], w1[1], best.line);
        const inner = Math.max(best.width / 2 + 0.08, outer - 0.06);
        const i0: XY = [h0.x + (w0[0] - h0.x) / Math.max(h0.d, 0.01) * inner, h0.z + (w0[1] - h0.z) / Math.max(h0.d, 0.01) * inner];
        const i1: XY = [h1.x + (w1[0] - h1.x) / Math.max(h1.d, 0.01) * inner, h1.z + (w1[1] - h1.z) / Math.max(h1.d, 0.01) * inner];
        const cx = (w0[0] + w1[0] + i0[0] + i1[0]) / 4, cz = (w0[1] + w1[1] + i0[1] + i1[1]) / 4;
        if (onDrive(cx, cz)) continue;
        if (suburbBulbs(parsed).some((b) => Math.hypot(cx - b.x, cz - b.z) < b.r + 2.1)) continue;
        const yRoad0 = heightAt(elev, x0, z0, h0.x, h0.z);
        const yRoad1 = heightAt(elev, x0, z0, h1.x, h1.z);
        const yWall0 = heightAt(elev, x0, z0, w0[0], w0[1]);
        const yWall1 = heightAt(elev, x0, z0, w1[0], w1[1]);
        const yIn0 = yRoad0 + WALK_Z;
        const yIn1 = yRoad1 + WALK_Z;
        const yOut0 = yRoad0 + (yWall0 - yRoad0) * 0.92 + WALK_Z;
        const yOut1 = yRoad1 + (yWall1 - yRoad1) * 0.92 + WALK_Z;
        upTri(sheet, i0, yIn0, i1, yIn1, w1, yOut1, COL.walk, LAYER.concrete);
        upTri(sheet, i0, yIn0, w1, yOut1, w0, yOut0, COL.walk, LAYER.concrete);
      }
    }
  }
}

function emitBulbs(sheet: Sheet, parsed: LiveParsed, elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number, drives: DrivePlan[]): void {
  const homes = new Near(drives, (d) => [d.apron, d.curb, d.edge], (d) => d.half + 0.22, false);
  for (const bulb of suburbBulbs(parsed)) {
    const shape = cachedShape(parsed, bulb);
    const yAt = (p: XY) => heightAt(elev, x0, z0, p[0], p[1]) + ROAD_Z;
    if (shape && shape.outline.length >= 3) {
      const tris = THREE.ShapeUtils.triangulateShape(shape.outline.map((p) => new THREE.Vector2(p[0], p[1])), []);
      for (const t of tris) {
        const a = shape.outline[t[0]], b = shape.outline[t[1]], c = shape.outline[t[2]];
        upTri(sheet, a, yAt(a), b, yAt(b), c, yAt(c), COL.road, LAYER.asphalt);
      }
    } else {
      const y = yAt([bulb.x, bulb.z]);
      for (let i = 0; i < 36; i++) {
        const a0 = (i / 36) * Math.PI * 2, a1 = ((i + 1) / 36) * Math.PI * 2;
        upTri(sheet, [bulb.x, bulb.z], y, [bulb.x + Math.cos(a0) * bulb.r, bulb.z + Math.sin(a0) * bulb.r], y, [bulb.x + Math.cos(a1) * bulb.r, bulb.z + Math.sin(a1) * bulb.r], y, COL.road, LAYER.asphalt);
      }
    }
    const curb = shape ? [[shape.curb[0][0] - shape.dir[0] * 7, shape.curb[0][1] - shape.dir[1] * 7] as XY, ...shape.curb, [shape.curb[shape.curb.length - 1][0] - shape.dir[0] * 7, shape.curb[shape.curb.length - 1][1] - shape.dir[1] * 7] as XY] : [];
    for (let i = 0; i < curb.length - 1; i++) {
      const p0 = curb[i], p1 = curb[i + 1];
      const mx = (p0[0] + p1[0]) / 2, mz = (p0[1] + p1[1]) / 2;
      if (homes.at(mx, mz).some((d) => closestOnLine(mx, mz, [d.apron, d.curb, d.edge]).d < d.half + 0.18)) continue;
      const dx = p1[0] - p0[0], dz = p1[1] - p0[1], L = Math.hypot(dx, dz) || 1;
      let nx = dz / L, nz = -dx / L;
      if (shape && pointInRing(mx + nx * 0.45, mz + nz * 0.45, shape.outline)) { nx = -nx; nz = -nz; }
      const c0: XY = [p0[0] + nx * 0.16, p0[1] + nz * 0.16];
      const c1: XY = [p1[0] + nx * 0.16, p1[1] + nz * 0.16];
      const y0 = yAt(p0), y1 = yAt(p1);
      const yWalk0 = y0 - ROAD_Z + WALK_Z + 0.02, yWalk1 = y1 - ROAD_Z + WALK_Z + 0.02;
      upTri(sheet, p0, yWalk0, c0, yWalk0, p1, yWalk1, COL.curb, LAYER.concrete);
      upTri(sheet, c0, yWalk0, c1, yWalk1, p1, yWalk1, COL.curb, LAYER.concrete);
      sheet.tri(p0[0], y0, p0[1], p1[0], y1, p1[1], p1[0], yWalk1, p1[1], COL.curb, LAYER.concrete);
      sheet.tri(p0[0], y0, p0[1], p1[0], yWalk1, p1[1], p0[0], yWalk0, p0[1], COL.curb, LAYER.concrete);
      const s0: XY = [p0[0] + nx * 1.22, p0[1] + nz * 1.22];
      const s1: XY = [p1[0] + nx * 1.22, p1[1] + nz * 1.22];
      if (shape && (pointInRing(c0[0], c0[1], shape.outline) || pointInRing(s0[0], s0[1], shape.outline))) continue;
      if (homes.at(mx + nx * 0.9, mz + nz * 0.9).some((d) => closestOnLine(mx + nx * 0.9, mz + nz * 0.9, [d.apron, d.curb, d.edge]).d < d.half + 0.22)) continue;
      upTri(sheet, c0, yWalk0, s0, yWalk0, c1, yWalk1, COL.walk, LAYER.concrete);
      upTri(sheet, s0, yWalk0, s1, yWalk1, c1, yWalk1, COL.walk, LAYER.concrete);
    }
  }
}

function emitDriveways(sheet: Sheet, parsed: LiveParsed, parts: Part[], elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number): void {
  const drives = driveRoadsOf(parsed).filter((r) => r.service !== "driveway" && r.kind !== "pedestrian");
  if (!drives.length) return;
  for (const spec of plannedDrives(parsed, parts)) {
    const { edge, curb } = spec;
    const dx = edge[0] - curb[0], dz = edge[1] - curb[1], L = Math.hypot(dx, dz) || 1;
    const ux = dx / L, uz = dz / L;
    const yRoad = heightAt(elev, x0, z0, curb[0], curb[1]);
    const yHouse = Math.max(yRoad, heightAt(elev, x0, z0, edge[0], edge[1]));
    const mouth: XY = [curb[0] - ux * 0.7, curb[1] - uz * 0.7];
    const neck: XY = [curb[0] + ux * Math.min(2.2, L * 0.28), curb[1] + uz * Math.min(2.2, L * 0.28)];
    const yAt = (p: XY, along: number) => {
      const t = Math.max(0, Math.min(1, along / Math.max(L, 1)));
      const ground = heightAt(elev, x0, z0, p[0], p[1]);
      const grade = yRoad + (yHouse - yRoad) * t;
      return Math.max(yRoad + WALK_Z + 0.16, Math.max(ground, grade) + 0.34);
    };
    const strip = (a: XY, b: XY, ha: number, hb: number, ya: number, yb: number) => {
      const left0: XY = [a[0] + uz * ha, a[1] - ux * ha], right0: XY = [a[0] - uz * ha, a[1] + ux * ha];
      const left1: XY = [b[0] + uz * hb, b[1] - ux * hb], right1: XY = [b[0] - uz * hb, b[1] + ux * hb];
      const slab = rgb8("#efe8dc"), edge = rgb8("#b9b1a4");
      upTri(sheet, left0, ya, right0, ya, right1, yb, slab, LAYER.concrete);
      upTri(sheet, left0, ya, right1, yb, left1, yb, slab, LAYER.concrete);
      const lip = 0.18;
      const leftIn0: XY = [a[0] + uz * (ha - lip), a[1] - ux * (ha - lip)];
      const leftIn1: XY = [b[0] + uz * (hb - lip), b[1] - ux * (hb - lip)];
      const rightIn0: XY = [a[0] - uz * (ha - lip), a[1] + ux * (ha - lip)];
      const rightIn1: XY = [b[0] - uz * (hb - lip), b[1] + ux * (hb - lip)];
      upTri(sheet, left0, ya + 0.012, leftIn0, ya + 0.012, leftIn1, yb + 0.012, edge, LAYER.concrete);
      upTri(sheet, left0, ya + 0.012, leftIn1, yb + 0.012, left1, yb + 0.012, edge, LAYER.concrete);
      upTri(sheet, rightIn0, ya + 0.012, right0, ya + 0.012, right1, yb + 0.012, edge, LAYER.concrete);
      upTri(sheet, rightIn0, ya + 0.012, right1, yb + 0.012, rightIn1, yb + 0.012, edge, LAYER.concrete);
    };
    const mouthHalf = spec.half + 0.55;
    strip(mouth, neck, mouthHalf, spec.half, yAt(mouth, -0.7), yAt(neck, Math.min(2.2, L * 0.28)));
    strip(neck, edge, spec.half, spec.half, yAt(neck, Math.min(2.2, L * 0.28)), yAt(edge, L));
    for (const p of [mouth, curb, neck, edge]) {
      const y = yAt(p, Math.hypot(p[0] - curb[0], p[1] - curb[1]));
      const i0 = Math.round((p[0] - x0) / STEP), j0 = Math.round((p[1] - z0) / STEP);
      for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
        const i = i0 + di, j = j0 + dj;
        if (i < 1 || j < 1 || i >= elev.cols - 1 || j >= elev.rows - 1) continue;
        const gx = x0 + i * STEP, gz = z0 + j * STEP;
        if (closestOnLine(gx, gz, [mouth, edge]).d > spec.half + 0.85) continue;
        elev.h[j * elev.cols + i] = Math.min(elev.h[j * elev.cols + i], y - 0.1);
      }
    }
  }
}

function emitDriveAprons(sheet: Sheet, parsed: LiveParsed, parts: Part[], elev: { h: Float32Array; cols: number; rows: number }, x0: number, z0: number): void {
  for (const spec of plannedDrives(parsed, parts)) {
    const dx = spec.edge[0] - spec.curb[0], dz = spec.edge[1] - spec.curb[1], L = Math.hypot(dx, dz) || 1;
    const ux = dx / L, uz = dz / L;
    const half = spec.half + 0.7;
    const yCurb = heightAt(elev, x0, z0, spec.curb[0], spec.curb[1]);
    const y = Math.max(yCurb + WALK_Z + 0.12, yCurb + 0.24);
    const inner: XY = [spec.curb[0] - ux * 0.7, spec.curb[1] - uz * 0.7];
    const outer: XY = [spec.curb[0] + ux * 1.7, spec.curb[1] + uz * 1.7];
    const il: XY = [inner[0] + uz * half, inner[1] - ux * half];
    const ir: XY = [inner[0] - uz * half, inner[1] + ux * half];
    const ol: XY = [outer[0] + uz * (spec.half + 0.15), outer[1] - ux * (spec.half + 0.15)];
    const or: XY = [outer[0] - uz * (spec.half + 0.15), outer[1] + ux * (spec.half + 0.15)];
    upTri(sheet, il, y, ir, y, or, y, rgb8("#efe8dc"), LAYER.concrete);
    upTri(sheet, il, y, or, y, ol, y, rgb8("#efe8dc"), LAYER.concrete);
  }
}

function upTri(sheet: Sheet, a: XY, ay: number, b: XY, by: number, c: XY, cy: number, col: [number, number, number], layer: number): void {
  const ny = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
  if (ny >= 0) sheet.tri(a[0], ay, a[1], b[0], by, b[1], c[0], cy, c[1], col, layer);
  else sheet.tri(a[0], ay, a[1], c[0], cy, c[1], b[0], by, b[1], col, layer);
}

function stampPavement(sheet: Sheet, paved: Uint8Array, cols: number, rows: number, x0: number, z0: number): void {
  for (let t = 0; t < sheet.t.length; t += 3) {
    const ia = sheet.t[t], ib = sheet.t[t + 1], ic = sheet.t[t + 2];
    const ax = sheet.v[ia * 3], az = sheet.v[ia * 3 + 2];
    const bx = sheet.v[ib * 3], bz = sheet.v[ib * 3 + 2];
    const cx = sheet.v[ic * 3], cz = sheet.v[ic * 3 + 2];
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(area) < 0.05) continue;
    const minX = Math.min(ax, bx, cx), maxX = Math.max(ax, bx, cx);
    const minZ = Math.min(az, bz, cz), maxZ = Math.max(az, bz, cz);
    const i0 = Math.max(0, Math.floor((minX - x0) / STEP) - 1), i1 = Math.min(cols - 1, Math.ceil((maxX - x0) / STEP) + 1);
    const j0 = Math.max(0, Math.floor((minZ - z0) / STEP) - 1), j1 = Math.min(rows - 1, Math.ceil((maxZ - z0) / STEP) + 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + i * STEP, z = z0 + j * STEP;
      if (pointInPavement(x, z, ax, az, bx, bz, cx, cz)) paved[j * cols + i] = 1;
    }
  }
}

function pointInPavement(x: number, z: number, ax: number, az: number, bx: number, bz: number, cx: number, cz: number): boolean {
  const v0x = cx - ax, v0z = cz - az, v1x = bx - ax, v1z = bz - az, v2x = x - ax, v2z = z - az;
  const dot00 = v0x * v0x + v0z * v0z, dot01 = v0x * v1x + v0z * v1z, dot02 = v0x * v2x + v0z * v2z;
  const dot11 = v1x * v1x + v1z * v1z, dot12 = v1x * v2x + v1z * v2z;
  const den = dot00 * dot11 - dot01 * dot01;
  if (Math.abs(den) < 1e-10) return false;
  const u = (dot11 * dot02 - dot01 * dot12) / den;
  const v = (dot00 * dot12 - dot01 * dot02) / den;
  return u >= -0.02 && v >= -0.02 && u + v <= 1.02;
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
      const ys = ids.map((i) => s.v[i * 3 + 1]);
      const lo = Math.min(...ys), hi = Math.max(...ys);
      const mid = (lo + hi) / 2;
      for (const i of ids) {
        let y = s.v[i * 3 + 1];
        if (hi - lo > 6.5) y = Math.max(mid - 3.2, Math.min(mid + 3.2, y));
        pos.push(Math.round((s.v[i * 3] - ox) * 100), Math.round(y * 100), Math.round((s.v[i * 3 + 2] - oz) * 100));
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
      const styled = photo && !asphaltSample(photo) ? stylizedGround(photo) : null;
      if (styled) {
        const pull = yard ? 0.72 : 0.4;
        rgb = [
          Math.round(styled[0] * pull + sample.rgb[0] * (1 - pull)),
          Math.round(styled[1] * pull + sample.rgb[1] * (1 - pull)),
          Math.round(styled[2] * pull + sample.rgb[2] * (1 - pull)),
        ];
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
    } else if (slope > 0.52 && sample.kind !== "water" && !yard) {
      rgb = cliffColour(lat, lon);
      sinter = true;
    }
    if (yard && sample.kind !== "water" && sample.kind !== "forest") {
      const photo = aerial ? sampleGround(aerial, la, lo) : null;
      const styled = photo && !asphaltSample(photo) ? stylizedGround(photo) : null;
      if (styled) rgb = styled;
      else {
        const patch = Math.abs(Math.sin(x * 0.27 + z * 0.19) * Math.cos(x * 0.16 - z * 0.23));
        const grit = Math.abs(Math.sin(x * 0.41 - z * 0.33 + 0.8));
        const bed = Math.abs(Math.sin(x * 0.53 + z * 0.47));
        if (bed > 0.78) rgb = [38, 86, 32];
        else if (patch > 0.58) rgb = [196, 170, 118];
        else if (patch > 0.42 || grit > 0.72) rgb = [132, 94, 54];
        else if (patch < 0.22) rgb = [40, 104, 34];
        else if (grit > 0.4) rgb = [112, 128, 48];
        else rgb = [78, 122, 40];
      }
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
