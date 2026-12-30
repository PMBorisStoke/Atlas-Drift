/** Fetch a CORS image and read pixels. Used only as data; never drawn on screen. */

export interface Raster {
  w: number;
  h: number;
  data: Uint8ClampedArray;
  west: number;
  south: number;
  east: number;
  north: number;
  /** Palette indexes when the source was an 8-bit indexed PNG. */
  index?: Uint8Array;
}

export async function fetchRaster(url: string, west: number, south: number, east: number, north: number, timeout = 3000): Promise<Raster | null> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeout);
    const r = await fetch(url, { signal: ctrl.signal, mode: "cors" });
    clearTimeout(t);
    if (!r.ok) return null;
    const buf = await r.arrayBuffer();
    if (buf.byteLength < 40) return null;
    const indexed = await decodeIndexedPng(buf);
    const blob = new Blob([buf]);
    const bmp = await createImageBitmap(blob);
    const img = readBitmap(bmp);
    bmp.close();
    if (!img) return null;
    return { w: img.w, h: img.h, data: img.data, west, south, east, north, index: indexed ?? undefined };
  } catch {
    return null;
  }
}

function readBitmap(bmp: ImageBitmap): { w: number; h: number; data: Uint8ClampedArray } | null {
  if (typeof OffscreenCanvas !== "undefined") {
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(bmp, 0, 0);
    const img = ctx.getImageData(0, 0, bmp.width, bmp.height);
    return { w: img.width, h: img.height, data: img.data };
  }
  const c = document.createElement("canvas");
  c.width = bmp.width; c.height = bmp.height;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(bmp, 0, 0);
  const img = ctx.getImageData(0, 0, bmp.width, bmp.height);
  return { w: img.width, h: img.height, data: img.data };
}

export function sampleRgb(r: Raster, lat: number, lon: number): [number, number, number] | null {
  const u = (lon - r.west) / Math.max(r.east - r.west, 1e-12);
  const v = (r.north - lat) / Math.max(r.north - r.south, 1e-12);
  if (u < 0 || v < 0 || u > 1 || v > 1) return null;
  const i = Math.min(r.w - 1, Math.max(0, Math.round(u * (r.w - 1))));
  const j = Math.min(r.h - 1, Math.max(0, Math.round(v * (r.h - 1))));
  const k = (j * r.w + i) * 4;
  if (r.data[k + 3] < 8) return null;
  return [r.data[k], r.data[k + 1], r.data[k + 2]];
}

export function medianRgb(samples: [number, number, number][]): [number, number, number] | null {
  if (samples.length < 3) return null;
  const ch = (n: number) => samples.map((s) => s[n]).sort((a, b) => a - b)[Math.floor(samples.length / 2)];
  return [ch(0), ch(1), ch(2)];
}

export function hexOf(rgb: [number, number, number], step = 12): string {
  return rgb.map((c) => Math.max(0, Math.min(255, Math.round(c / step) * step)).toString(16).padStart(2, "0")).join("");
}

export function lum(rgb: [number, number, number]): number {
  return rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11;
}

export function sampleIndex(r: Raster, lat: number, lon: number): number | null {
  if (!r.index) return null;
  const u = (lon - r.west) / Math.max(r.east - r.west, 1e-12);
  const v = (r.north - lat) / Math.max(r.north - r.south, 1e-12);
  if (u < 0 || v < 0 || u > 1 || v > 1) return null;
  const i = Math.min(r.w - 1, Math.max(0, Math.round(u * (r.w - 1))));
  const j = Math.min(r.h - 1, Math.max(0, Math.round(v * (r.h - 1))));
  return r.index[j * r.w + i];
}

/** Minimal 8-bit indexed PNG reader so NLCD canopy percents stay as class values. */
async function decodeIndexedPng(buf: ArrayBuffer): Promise<Uint8Array | null> {
  const p = new Uint8Array(buf);
  if (p.length < 24 || p[0] !== 0x89 || p[1] !== 0x50) return null;
  let i = 8, w = 0, h = 0, ctype = -1;
  const chunks: Uint8Array[] = [];
  while (i + 12 <= p.length) {
    const n = (p[i] << 24) | (p[i + 1] << 16) | (p[i + 2] << 8) | p[i + 3];
    const typ = String.fromCharCode(p[i + 4], p[i + 5], p[i + 6], p[i + 7]);
    const data = p.subarray(i + 8, i + 8 + n);
    if (typ === "IHDR") {
      w = (data[0] << 24) | (data[1] << 16) | (data[2] << 8) | data[3];
      h = (data[4] << 24) | (data[5] << 16) | (data[6] << 8) | data[7];
      ctype = data[9];
      if (data[8] !== 8 || ctype !== 3) return null;
    } else if (typ === "IDAT") chunks.push(data);
    else if (typ === "IEND") break;
    i += 12 + n;
  }
  if (!w || !h || !chunks.length) return null;
  try {
    const z = concat(chunks);
    const raw = await inflateZlib(z);
    const stride = w;
    const out = new Uint8Array(w * h);
    let o = 0;
    const prev = new Uint8Array(stride);
    for (let y = 0; y < h; y++) {
      const f = raw[o++];
      const row = raw.subarray(o, o + stride);
      o += stride;
      const cur = new Uint8Array(stride);
      for (let x = 0; x < stride; x++) {
        const a = x ? cur[x - 1] : 0, b = prev[x], c = x ? prev[x - 1] : 0;
        let v = row[x];
        if (f === 1) v = (v + a) & 255;
        else if (f === 2) v = (v + b) & 255;
        else if (f === 3) v = (v + ((a + b) >> 1)) & 255;
        else if (f === 4) v = (v + paeth(a, b, c)) & 255;
        cur[x] = v;
      }
      out.set(cur, y * w);
      prev.set(cur);
    }
    return out;
  } catch {
    return null;
  }
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const n = parts.reduce((a, p) => a + p.length, 0);
  const o = new Uint8Array(n);
  let k = 0;
  for (const p of parts) { o.set(p, k); k += p.length; }
  return o;
}

async function inflateZlib(src: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") throw new Error("no inflate");
  const ds = new DecompressionStream("deflate");
  const copy = new Uint8Array(src.byteLength);
  copy.set(src);
  const stream = new Blob([copy]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
