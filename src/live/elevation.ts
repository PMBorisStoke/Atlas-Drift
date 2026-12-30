/** Live terrain: USGS 3DEP ImageServer where it answers, otherwise AWS Terrarium tiles. */

import { fetchTiff, readFloatTiff, sampleGrid } from "./tiff";
import { cached, fetchTimed, NET_MS, waitOr } from "./net";
import { sourceKey } from "./cache";

const TILE = 256;
const SRC = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";
const DEP = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage";

export interface ElevGrid {
  h: Float32Array;
  cols: number;
  rows: number;
  base: number;
  src: string;
}

type ToLl = (x: number, z: number) => [number, number];

export async function fetchElevation(
  lat0: number, lon0: number,
  x0: number, z0: number, x1: number, z1: number, step: number,
  toLl: ToLl,
  onTile?: (done: number, total: number) => void,
): Promise<ElevGrid> {
  void lat0; void lon0;
  return fetchTerrarium(x0, z0, x1, z1, step, toLl, onTile, 14);
}

/** Coarse Terrarium grid for the first walkable frame. Does not wait on 3DEP. */
export async function fetchCoarseElevation(
  lat0: number, lon0: number,
  x0: number, z0: number, x1: number, z1: number, step: number,
  toLl: ToLl,
  onTile?: (done: number, total: number) => void,
): Promise<ElevGrid> {
  void lat0; void lon0;
  return fetchTerrarium(x0, z0, x1, z1, step, toLl, onTile, 13);
}

/** Fine 3DEP when it answers, otherwise Terrarium at the original zoom. */
export async function fetchFineElevation(
  lat0: number, lon0: number,
  x0: number, z0: number, x1: number, z1: number, step: number,
  toLl: ToLl,
  onTile?: (done: number, total: number) => void,
): Promise<ElevGrid> {
  const cols = Math.round((x1 - x0) / step) + 1;
  const rows = Math.round((z1 - z0) / step) + 1;
  const corners = [toLl(x0, z0), toLl(x1, z0), toLl(x0, z1), toLl(x1, z1)];
  let west = 180, east = -180, south = 90, north = -90;
  for (const [lat, lon] of corners) { west = Math.min(west, lon); east = Math.max(east, lon); south = Math.min(south, lat); north = Math.max(north, lat); }

  const terrarium = fetchTerrarium(x0, z0, x1, z1, step, toLl, onTile, 14);
  const dep = fetch3dep(west, south, east, north, cols, rows, x0, z0, step, toLl);
  const fine = await waitOr(dep, NET_MS, null);
  if (fine) {
    void terrarium.catch(() => null);
    void lat0; void lon0;
    return fine;
  }
  return terrarium;
}

/** 3DEP request that may finish after the first frame. Used to upgrade coarse terrain. */
export function fetch3depElevation(
  x0: number, z0: number, x1: number, z1: number, step: number, toLl: ToLl,
): Promise<ElevGrid | null> {
  const cols = Math.round((x1 - x0) / step) + 1;
  const rows = Math.round((z1 - z0) / step) + 1;
  const corners = [toLl(x0, z0), toLl(x1, z0), toLl(x0, z1), toLl(x1, z1)];
  let west = 180, east = -180, south = 90, north = -90;
  for (const [lat, lon] of corners) { west = Math.min(west, lon); east = Math.max(east, lon); south = Math.min(south, lat); north = Math.max(north, lat); }
  return fetch3dep(west, south, east, north, cols, rows, x0, z0, step, toLl);
}

async function fetch3dep(
  west: number, south: number, east: number, north: number,
  cols: number, rows: number, x0: number, z0: number, step: number,
  toLl: ToLl,
): Promise<ElevGrid | null> {
  const key = sourceKey("3dep", [west, south, east, north, cols, rows]);
  return cached(key, async () => {
    const url = `${DEP}?bbox=${west},${south},${east},${north}&bboxSR=4326&imageSR=4326&size=${cols},${rows}&format=tiff&pixelType=F32&interpolation=RSP_BilinearInterpolation&adjustAspectRatio=false&f=image`;
    const buf = await fetchTiff(url, 20000);
    if (!buf) return null;
    await new Promise((ok) => setTimeout(ok, 0));
    const grid = readFloatTiff(buf, west, south, east, north);
    if (!grid) return null;
    const h = new Float32Array(cols * rows);
    let sum = 0, n = 0, missing = 0;
    let slice = Date.now();
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const [lat, lon] = toLl(x0 + i * step, z0 + j * step);
        const v = sampleGrid(grid, lat, lon);
        if (v == null || !Number.isFinite(v) || v < -400 || v > 9000) { h[j * cols + i] = NaN; missing++; }
        else { h[j * cols + i] = v; sum += v; n++; }
      }
      if (Date.now() - slice > 40) {
        await new Promise((ok) => setTimeout(ok, 0));
        slice = Date.now();
      }
    }
    if (n < cols * rows * 0.85) return null;
    const base = sum / n;
    fillMissing(h, cols, rows, base);
    for (let i = 0; i < h.length; i++) h[i] -= base;
    void missing;
    return { h, cols, rows, base, src: "USGS 3DEP elevation" };
  }, (v) => !!v);
}

async function fetchTerrarium(
  x0: number, z0: number, x1: number, z1: number, step: number,
  toLl: ToLl,
  onTile: ((done: number, total: number) => void) | undefined,
  z: number,
): Promise<ElevGrid> {
  const cols = Math.round((x1 - x0) / step) + 1;
  const rows = Math.round((z1 - z0) / step) + 1;
  const corners = [toLl(x0, z0), toLl(x1, z0), toLl(x0, z1), toLl(x1, z1)];
  let west = 180, east = -180, south = 90, north = -90;
  for (const [lat, lon] of corners) { west = Math.min(west, lon); east = Math.max(east, lon); south = Math.min(south, lat); north = Math.max(north, lat); }
  const [tx0, ty0] = tileXY(west, north, z);
  const [tx1, ty1] = tileXY(east, south, z);
  const tiles = new Map<string, Float32Array>();
  const jobs: Promise<void>[] = [];
  const total = (tx1 - tx0 + 1) * (ty1 - ty0 + 1);
  let done = 0;
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    jobs.push(loadTile(z, tx, ty).then((data) => { tiles.set(`${tx},${ty}`, data); }).catch(() => null).then(() => { onTile?.(++done, total); }));
  }
  await Promise.all(jobs);

  const h = new Float32Array(cols * rows);
  let sum = 0, n = 0;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const [lat, lon] = toLl(x0 + i * step, z0 + j * step);
    const v = sample(tiles, lon, lat, z);
    h[j * cols + i] = v;
    if (Number.isFinite(v)) { sum += v; n++; }
  }
  const base = n ? sum / n : 0;
  for (let i = 0; i < h.length; i++) h[i] = (Number.isFinite(h[i]) ? h[i] : base) - base;
  return { h, cols, rows, base, src: z <= 13 ? "AWS Terrain Tiles (coarse)" : "AWS Terrain Tiles" };
}

function fillMissing(h: Float32Array, cols: number, rows: number, fallback: number): void {
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i;
    if (Number.isFinite(h[k])) continue;
    let sum = 0, n = 0;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const x = i + di, y = j + dj;
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      const v = h[y * cols + x];
      if (Number.isFinite(v)) { sum += v; n++; }
    }
    h[k] = n ? sum / n : fallback;
  }
}

function tileXY(lon: number, lat: number, z: number): [number, number] {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const s = Math.sin((lat * Math.PI) / 180);
  const y = Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n);
  return [x, y];
}

async function loadTile(z: number, x: number, y: number): Promise<Float32Array> {
  const key = sourceKey("terrarium", [z, x, y]);
  return cached(key, async () => {
    const r = await fetchTimed(`${SRC}/${z}/${x}/${y}.png`, {}, NET_MS);
    if (!r.ok) throw new Error(`elevation tile ${z}/${x}/${y} (${r.status})`);
    const bmp = await createImageBitmap(await r.blob());
    const px = readPixels(bmp);
    const out = new Float32Array(TILE * TILE);
    for (let i = 0; i < out.length; i++) {
      const R = px[i * 4], G = px[i * 4 + 1], B = px[i * 4 + 2];
      out[i] = R * 256 + G + B / 256 - 32768;
    }
    return out;
  }, (v) => v instanceof Float32Array && v.length === TILE * TILE);
}

function readPixels(bmp: ImageBitmap): Uint8ClampedArray {
  try {
    if (typeof OffscreenCanvas !== "undefined") {
      const c = new OffscreenCanvas(TILE, TILE);
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.drawImage(bmp, 0, 0);
        return ctx.getImageData(0, 0, TILE, TILE).data;
      }
    }
  } catch { /* Safari can expose OffscreenCanvas without a readable 2d context. */ }
  if (typeof document === "undefined") throw new Error("no canvas for elevation");
  const c = document.createElement("canvas");
  c.width = TILE; c.height = TILE;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(bmp, 0, 0);
  return ctx.getImageData(0, 0, TILE, TILE).data;
}

function sample(tiles: Map<string, Float32Array>, lon: number, lat: number, z: number): number {
  const n = 2 ** z;
  const fx = ((lon + 180) / 360) * n;
  const s = Math.sin((lat * Math.PI) / 180);
  const fy = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n;
  const tx = Math.floor(fx), ty = Math.floor(fy);
  const data = tiles.get(`${tx},${ty}`);
  if (!data) return NaN;
  const u = (fx - tx) * (TILE - 1), v = (fy - ty) * (TILE - 1);
  const i = Math.min(TILE - 2, Math.floor(u)), j = Math.min(TILE - 2, Math.floor(v));
  const p = u - i, q = v - j;
  const a = data[j * TILE + i], b = data[j * TILE + i + 1], c = data[(j + 1) * TILE + i], d = data[(j + 1) * TILE + i + 1];
  return (a * (1 - p) + b * p) * (1 - q) + (c * (1 - p) + d * p) * q;
}
