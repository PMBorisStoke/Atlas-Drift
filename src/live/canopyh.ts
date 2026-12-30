/** Meta/WRI 1 m canopy height, read as COG windows. Falls back to NLCD percent cover. */

import { inflateZlib, rangeBytes, readCogLevels } from "./tiff";

export interface CanopyGrid {
  west: number; south: number; east: number; north: number;
  cols: number; rows: number; h: Float32Array;
}

export interface CanopyHeightMap {
  src: string;
  sample: (lat: number, lon: number) => number | null;
  grids: CanopyGrid[];
}

export function canopyFromGrids(src: string, grids: CanopyGrid[]): CanopyHeightMap {
  return {
    src,
    grids,
    sample: (lat, lon) => {
      for (const g of grids) {
        const v = sampleMosaic(g, lat, lon);
        if (v != null) return v;
      }
      return null;
    },
  };
}

const ROOT = "https://data.source.coop/tge-labs/meta-chm-v2/chm";

export async function fetchCanopyHeight(
  west: number, south: number, east: number, north: number,
  onProgress?: (done: number, total: number) => void,
): Promise<CanopyHeightMap | null> {
  const keys = quadkeysFor(west, south, east, north, 10);
  const grids: Mosaic[] = [];
  const progress = { done: 0, total: 0 };
  onProgress?.(0, Math.max(1, keys.length));
  for (const key of keys) {
    const grid = await readTile(`${ROOT}/${key}.tif`, west, south, east, north, {
      plan: (n) => { progress.total += n; onProgress?.(progress.done, Math.max(progress.total, 1)); },
      tick: () => { progress.done++; onProgress?.(progress.done, Math.max(progress.total, 1)); },
    }).catch(() => null);
    if (grid) grids.push(grid);
    await pause();
  }
  if (!grids.length) return null;
  return canopyFromGrids("Meta/WRI canopy height v2", grids);
}

type Mosaic = CanopyGrid;

async function readTile(
  url: string, west: number, south: number, east: number, north: number,
  onProgress?: { plan: (n: number) => void; tick: () => void },
): Promise<Mosaic | null> {
  const levels = await readCogLevels(url, (seen) => {
    const base = seen.find((lv) => Number.isFinite(lv.px) && Number.isFinite(lv.originX));
    return !!base && seen.some((lv) => lv.w < base.w && lv.w <= 16384);
  });
  if (!levels?.length) return null;
  const native = levels.find((lv) => Number.isFinite(lv.px) && Number.isFinite(lv.originX)) ?? levels[0];
  if (!Number.isFinite(native.px) || !Number.isFinite(native.originX)) return null;
  const level = levels.find((lv) => lv.w < native.w && native.px * (native.w / lv.w) >= 2.2 && native.px * (native.w / lv.w) <= 5)
    ?? levels.find((lv) => lv.w < native.w && lv.w >= 8192)
    ?? native;
  const [x0, y0] = merc(south, west);
  const [x1, y1] = merc(north, east);
  const minX = Math.min(x0, x1), maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1), maxY = Math.max(y0, y1);
  const pixelX = native.px * (native.w / level.w);
  const pixelY = native.py * (native.h / level.h);
  const originX = native.originX, originY = native.originY;
  const col0 = clamp(Math.floor((minX - originX) / pixelX) - 1, 0, level.w - 1);
  const col1 = clamp(Math.ceil((maxX - originX) / pixelX) + 1, 0, level.w - 1);
  const row0 = clamp(Math.floor((originY - maxY) / pixelY) - 1, 0, level.h - 1);
  const row1 = clamp(Math.ceil((originY - minY) / pixelY) + 1, 0, level.h - 1);
  if (col1 <= col0 || row1 <= row0) return null;
  const cols = col1 - col0 + 1, rows = row1 - row0 + 1;
  if (cols * rows > 900_000) return null;
  const h = new Float32Array(cols * rows);
  const tilesX = Math.ceil(level.w / level.tileW);
  const tc0 = Math.floor(col0 / level.tileW), tc1 = Math.floor(col1 / level.tileW);
  const tr0 = Math.floor(row0 / level.tileH), tr1 = Math.floor(row1 / level.tileH);
  let tileTotal = 0;
  for (let tr = tr0; tr <= tr1; tr++) for (let tc = tc0; tc <= tc1; tc++) {
    const idx = tr * tilesX + tc;
    if (level.offsets[idx] != null && level.counts[idx]) tileTotal++;
  }
  onProgress?.plan(Math.max(1, tileTotal));
  let slice = Date.now();
  for (let tr = tr0; tr <= tr1; tr++) for (let tc = tc0; tc <= tc1; tc++) {
    const idx = tr * tilesX + tc;
    const off = level.offsets[idx], n = level.counts[idx];
    if (off == null || !n) continue;
    const raw = await rangeBytes(url, off, off + n - 1, 3000);
    onProgress?.tick();
    if (!raw) { await pause(); continue; }
    const pix = level.compress === 1 ? raw : await inflateZlib(raw);
    for (let j = 0; j < level.tileH; j++) {
      for (let i = 0; i < level.tileW; i++) {
        const c = tc * level.tileW + i, r = tr * level.tileH + j;
        if (c < col0 || r < row0 || c > col1 || r > row1) continue;
        const v = pix[j * level.tileW + i] ?? 0;
        h[(r - row0) * cols + (c - col0)] = v;
      }
      if (Date.now() - slice > 40) {
        await pause();
        slice = Date.now();
      }
    }
  }
  const westM = originX + col0 * pixelX;
  const northM = originY - row0 * pixelY;
  const eastM = originX + (col1 + 1) * pixelX;
  const southM = originY - (row1 + 1) * pixelY;
  const sw = lonLat(southM, westM), ne = lonLat(northM, eastM);
  return { west: sw[1], south: sw[0], east: ne[1], north: ne[0], cols, rows, h };
}

function sampleMosaic(g: Mosaic, lat: number, lon: number): number | null {
  const u = (lon - g.west) / Math.max(g.east - g.west, 1e-12);
  const v = (g.north - lat) / Math.max(g.north - g.south, 1e-12);
  if (u < 0 || v < 0 || u > 1 || v > 1) return null;
  const i = Math.min(g.cols - 1, Math.max(0, Math.round(u * (g.cols - 1))));
  const j = Math.min(g.rows - 1, Math.max(0, Math.round(v * (g.rows - 1))));
  return g.h[j * g.cols + i];
}

function quadkeysFor(west: number, south: number, east: number, north: number, z: number): string[] {
  const [x0, y0] = tileXY(west, north, z);
  const [x1, y1] = tileXY(east, south, z);
  const out: string[] = [];
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) out.push(quadkey(x, y, z));
  }
  return out;
}

function tileXY(lon: number, lat: number, z: number): [number, number] {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const s = Math.sin((Math.max(-85.05, Math.min(85.05, lat)) * Math.PI) / 180);
  const y = Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n);
  return [Math.max(0, Math.min(n - 1, x)), Math.max(0, Math.min(n - 1, y))];
}

function quadkey(x: number, y: number, z: number): string {
  let q = "";
  for (let i = z; i > 0; i--) {
    let d = 0; const mask = 1 << (i - 1);
    if (x & mask) d += 1;
    if (y & mask) d += 2;
    q += String(d);
  }
  return q;
}

function merc(lat: number, lon: number): [number, number] {
  const x = (lon * 20037508.342789244) / 180;
  const y = Math.log(Math.tan(((90 + lat) * Math.PI) / 360)) * 6378137;
  return [x, y];
}

function lonLat(y: number, x: number): [number, number] {
  const lon = (x / 20037508.342789244) * 180;
  const lat = (Math.atan(Math.exp(y / 6378137)) * 360) / Math.PI - 90;
  return [lat, lon];
}

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

function pause(): Promise<void> {
  return new Promise((ok) => setTimeout(ok, 0));
}
