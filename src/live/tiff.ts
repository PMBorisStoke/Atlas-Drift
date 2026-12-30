/** Small GeoTIFF readers for CORS rasters. Used as numeric data, never drawn. */

export interface TiffGrid {
  w: number;
  h: number;
  west: number;
  south: number;
  east: number;
  north: number;
  values: Float32Array;
}

interface Ifd {
  tags: Map<number, { type: number; count: number; value: number; offset: number }>;
  next: number;
}

const TYPE_SIZE: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 12: 8 };

export async function fetchTiff(url: string, timeout = 20000): Promise<ArrayBuffer | null> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeout);
    const r = await fetch(url, { signal: ctrl.signal, mode: "cors" });
    clearTimeout(t);
    if (!r.ok) return null;
    const buf = await r.arrayBuffer();
    return buf.byteLength > 64 ? buf : null;
  } catch {
    return null;
  }
}

export async function rangeBytes(url: string, start: number, end: number, timeout = 16000): Promise<Uint8Array | null> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeout);
    const r = await fetch(url, { signal: ctrl.signal, mode: "cors", headers: { Range: `bytes=${start}-${end}` } });
    clearTimeout(t);
    if (!r.ok && r.status !== 206) return null;
    return new Uint8Array(await r.arrayBuffer());
  } catch {
    return null;
  }
}

/** Uncompressed float32 elevation GeoTIFF, tiled or stripped, covering a known lon/lat box. */
export function readFloatTiff(buf: ArrayBuffer, west: number, south: number, east: number, north: number): TiffGrid | null {
  const view = new DataView(buf);
  if (view.byteLength < 8) return null;
  const le = view.getUint16(0, false) === 0x4949;
  if (!le && view.getUint16(0, false) !== 0x4d4d) return null;
  const ifdOff = view.getUint32(4, le);
  const ifd = readIfd(view, ifdOff, le);
  if (!ifd) return null;
  const w = scalar(ifd, 256), h = scalar(ifd, 257);
  const bits = scalar(ifd, 258) ?? 32;
  const compress = scalar(ifd, 259) ?? 1;
  const sample = scalar(ifd, 339) ?? 1;
  if (!w || !h || bits !== 32 || compress !== 1 || sample !== 3) return null;
  const values = new Float32Array(w * h);
  const tileW = scalar(ifd, 322), tileH = scalar(ifd, 323);
  if (tileW && tileH) {
    const offs = array(view, ifd, 324, le);
    const counts = array(view, ifd, 325, le);
    if (!offs || !counts) return null;
    const tilesX = Math.ceil(w / tileW);
    for (let ty = 0; ty < Math.ceil(h / tileH); ty++) for (let tx = 0; tx < tilesX; tx++) {
      const idx = ty * tilesX + tx;
      const off = offs[idx], n = counts[idx];
      if (off == null || !n) continue;
      for (let j = 0; j < tileH; j++) for (let i = 0; i < tileW; i++) {
        const x = tx * tileW + i, y = ty * tileH + j;
        if (x >= w || y >= h) continue;
        values[y * w + x] = view.getFloat32(off + (j * tileW + i) * 4, le);
      }
    }
  } else {
    const offs = array(view, ifd, 273, le);
    const counts = array(view, ifd, 279, le);
    const rows = scalar(ifd, 278) ?? h;
    if (!offs || !counts) return null;
    let y = 0;
    for (let s = 0; s < offs.length && y < h; s++) {
      const off = offs[s];
      for (let j = 0; j < rows && y < h; j++, y++) {
        for (let x = 0; x < w; x++) values[y * w + x] = view.getFloat32(off + (j * w + x) * 4, le);
      }
    }
  }
  return { w, h, west, south, east, north, values };
}

export function sampleGrid(grid: TiffGrid, lat: number, lon: number): number | null {
  const u = (lon - grid.west) / Math.max(grid.east - grid.west, 1e-12);
  const v = (grid.north - lat) / Math.max(grid.north - grid.south, 1e-12);
  if (u < 0 || v < 0 || u > 1 || v > 1) return null;
  const fx = u * (grid.w - 1), fy = v * (grid.h - 1);
  const i = Math.min(grid.w - 2, Math.max(0, Math.floor(fx)));
  const j = Math.min(grid.h - 2, Math.max(0, Math.floor(fy)));
  const p = fx - i, q = fy - j;
  const a = grid.values[j * grid.w + i], b = grid.values[j * grid.w + i + 1];
  const c = grid.values[(j + 1) * grid.w + i], d = grid.values[(j + 1) * grid.w + i + 1];
  const v0 = (a * (1 - p) + b * p) * (1 - q) + (c * (1 - p) + d * p) * q;
  return Number.isFinite(v0) ? v0 : null;
}

function readIfd(view: DataView, off: number, le: boolean): Ifd | null {
  if (off < 0 || off + 2 > view.byteLength) return null;
  const n = view.getUint16(off, le);
  const tags = new Map<number, { type: number; count: number; value: number; offset: number }>();
  for (let i = 0; i < n; i++) {
    const e = off + 2 + i * 12;
    if (e + 12 > view.byteLength) return null;
    const tag = view.getUint16(e, le), type = view.getUint16(e + 2, le), count = view.getUint32(e + 4, le);
    const size = (TYPE_SIZE[type] ?? 1) * count;
    const value = size <= 4 ? view.getUint32(e + 8, le) : view.getUint32(e + 8, le);
    tags.set(tag, { type, count, value, offset: size <= 4 ? e + 8 : view.getUint32(e + 8, le) });
  }
  const next = off + 2 + n * 12 + 4 <= view.byteLength ? view.getUint32(off + 2 + n * 12, le) : 0;
  return { tags, next };
}

function scalar(ifd: Ifd, tag: number): number | null {
  const t = ifd.tags.get(tag);
  if (!t) return null;
  return t.value;
}

function array(view: DataView, ifd: Ifd, tag: number, le: boolean): number[] | null {
  const t = ifd.tags.get(tag);
  if (!t) return null;
  const out: number[] = [];
  if (t.count === 1 && (TYPE_SIZE[t.type] ?? 1) * t.count <= 4) return [t.value];
  for (let i = 0; i < t.count; i++) {
    const o = t.offset + i * (TYPE_SIZE[t.type] ?? 4);
    if (o + 4 > view.byteLength) return null;
    out.push(t.type === 3 ? view.getUint16(o, le) : view.getUint32(o, le));
  }
  return out;
}

export async function inflateZlib(src: Uint8Array): Promise<Uint8Array> {
  const copy = new Uint8Array(src.byteLength);
  copy.set(src);
  try {
    const ds = new DecompressionStream("deflate");
    const stream = new Blob([copy]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    const ds = new DecompressionStream("deflate-raw");
    const stream = new Blob([copy]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
}

export interface CogLevel {
  w: number;
  h: number;
  tileW: number;
  tileH: number;
  compress: number;
  offsets: number[];
  counts: number[];
  originX: number;
  originY: number;
  px: number;
  py: number;
}

/** Read the IFD chain of a remote COG and return georeferenced levels. */
export async function readCogLevels(url: string, enough?: (levels: CogLevel[]) => boolean): Promise<CogLevel[] | null> {
  const head = await rangeBytes(url, 0, 15);
  if (!head || head.byteLength < 8) return null;
  const hv = new DataView(head.buffer, head.byteOffset, head.byteLength);
  const le = hv.getUint16(0, true) === 0x4949;
  if (!le) return null;
  let off = hv.getUint32(4, true);
  const levels: CogLevel[] = [];
  for (let n = 0; n < 16 && off; n++) {
    const raw = await rangeBytes(url, off, off + 2048);
    if (!raw) return null;
    const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    const ifd = readIfd(view, 0, true);
    if (!ifd) return null;
    const w = scalar(ifd, 256), h = scalar(ifd, 257);
    const tileW = scalar(ifd, 322) ?? w, tileH = scalar(ifd, 323) ?? h;
    const compress = scalar(ifd, 259) ?? 1;
    if (!w || !h || !tileW || !tileH) return null;
    const offsets = await readRemoteArray(url, ifd, 324);
    const counts = await readRemoteArray(url, ifd, 325);
    const scale = await readRemoteDoubles(url, ifd, 33550);
    const tie = await readRemoteDoubles(url, ifd, 33922);
    if (!offsets || !counts) return null;
    levels.push({
      w, h, tileW, tileH, compress, offsets, counts,
      originX: tie?.[3] ?? NaN, originY: tie?.[4] ?? NaN, px: scale?.[0] ?? NaN, py: scale?.[1] ?? NaN,
    });
    if (enough?.(levels)) break;
    off = ifd.next;
  }
  return levels.length ? levels : null;
}

async function readRemoteArray(url: string, ifd: Ifd, tag: number): Promise<number[] | null> {
  const t = ifd.tags.get(tag);
  if (!t) return null;
  if (t.count === 1 && (TYPE_SIZE[t.type] ?? 4) <= 4) return [t.value];
  const bytes = t.count * (TYPE_SIZE[t.type] ?? 4);
  const raw = await rangeBytes(url, t.offset, t.offset + bytes - 1);
  if (!raw) return null;
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const out: number[] = [];
  for (let i = 0; i < t.count; i++) out.push(t.type === 3 ? view.getUint16(i * 2, true) : view.getUint32(i * 4, true));
  return out;
}

async function readRemoteDoubles(url: string, ifd: Ifd, tag: number): Promise<number[] | null> {
  const t = ifd.tags.get(tag);
  if (!t) return null;
  const raw = await rangeBytes(url, t.offset, t.offset + t.count * 8 - 1);
  if (!raw) return null;
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const out: number[] = [];
  for (let i = 0; i < t.count; i++) out.push(view.getFloat64(i * 8, true));
  return out;
}
