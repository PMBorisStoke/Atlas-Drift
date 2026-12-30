/** USGS 3DEP laser-scan heights. Used only as numbers; never drawn. */

import { centroid, pointInRing } from "./geom";
import type { LiveParsed } from "./osm";

export interface ScanHeights {
  src: string;
  sample: (x: number, z: number) => number | null;
}

const TNM = "https://tnmaccess.nationalmap.gov/api/v1/products";

/**
 * 3DEP LPC is usually LAZ in a projected CRS, which a static page cannot decode
 * without a heavy codec. Uncompressed LAS in geographic coordinates is read when
 * a tile is published that way. FEMA HEIGHT remains the lidar-derived fallback.
 */
export async function fetchScanHeights(
  west: number, south: number, east: number, north: number,
  lat0: number, lon0: number,
): Promise<ScanHeights | null> {
  const url = `${TNM}?datasets=${encodeURIComponent("Lidar Point Cloud (LPC)")}&bbox=${west},${south},${east},${north}&max=4`;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 9000);
    const r = await fetch(url, { signal: ctrl.signal, mode: "cors" });
    clearTimeout(t);
    if (!r.ok) return null;
    const js = await r.json() as { items?: { downloadURL?: string; downloadLazURL?: string }[] };
    for (const it of js.items ?? []) {
      const href = it.downloadURL || it.downloadLazURL || "";
      if (!/\.las$/i.test(href)) continue;
      const grid = await readLasWindow(href, west, south, east, north, lat0, lon0);
      if (grid) return grid;
    }
  } catch { /* optional source */ }
  return null;
}

async function readLasWindow(
  url: string, west: number, south: number, east: number, north: number, lat0: number, lon0: number,
): Promise<ScanHeights | null> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 14000);
    const r = await fetch(url, { signal: ctrl.signal, mode: "cors", headers: { Range: "bytes=0-375" } });
    clearTimeout(t);
    if (!r.ok && r.status !== 206) return null;
    const head = new DataView(await r.arrayBuffer());
    if (head.byteLength < 227) return null;
    const sig = String.fromCharCode(head.getUint8(0), head.getUint8(1), head.getUint8(2), head.getUint8(3));
    if (sig !== "LASF") return null;
    const offset = head.getUint32(96, true);
    const recLen = head.getUint16(105, true);
    const count = head.getUint32(107, true);
    if (!count || recLen < 20) return null;
    const scaleX = head.getFloat64(131, true), scaleY = head.getFloat64(139, true), scaleZ = head.getFloat64(147, true);
    const offX = head.getFloat64(155, true), offY = head.getFloat64(163, true), offZ = head.getFloat64(171, true);
    const bytes = Math.min(count, 180000) * recLen;
    const ctrl2 = new AbortController();
    const t2 = setTimeout(() => ctrl2.abort(), 16000);
    const body = await fetch(url, { signal: ctrl2.signal, mode: "cors", headers: { Range: `bytes=${offset}-${offset + bytes - 1}` } });
    clearTimeout(t2);
    if (!body.ok && body.status !== 206) return null;
    const buf = await body.arrayBuffer();
    const view = new DataView(buf);
    const cell = 2;
    const mPerDegLon = 111320 * Math.cos((lat0 * Math.PI) / 180);
    const halfX = ((east - west) * mPerDegLon) / 2;
    const halfZ = ((north - south) * 110540) / 2;
    const cols = Math.ceil((halfX * 2) / cell) + 2;
    const rows = Math.ceil((halfZ * 2) / cell) + 2;
    if (cols < 4 || rows < 4 || cols * rows > 400000) return null;
    const maxH = new Float32Array(cols * rows);
    maxH.fill(-1e9);
    const n = Math.min(count, Math.floor(buf.byteLength / recLen));
    const dLon = 1 / mPerDegLon;
    let kept = 0;
    for (let i = 0; i < n; i++) {
      const o = i * recLen;
      const lon = view.getInt32(o, true) * scaleX + offX;
      const lat = view.getInt32(o + 4, true) * scaleY + offY;
      const z = view.getInt32(o + 8, true) * scaleZ + offZ;
      if (Math.abs(lon) > 180 || Math.abs(lat) > 90) return null;
      if (lon < west - 0.002 || lon > east + 0.002 || lat < south - 0.002 || lat > north + 0.002) continue;
      const lx = (lon - lon0) / dLon;
      const lz = -(lat - lat0) * 110540;
      const col = Math.round((lx + halfX) / cell);
      const row = Math.round((lz + halfZ) / cell);
      if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
      const k = row * cols + col;
      if (z > maxH[k]) maxH[k] = z;
      kept++;
    }
    if (kept < 40) return null;
    return {
      src: "USGS 3DEP lidar",
      sample: (lx, lz) => {
        const col = Math.round((lx + halfX) / cell);
        const row = Math.round((lz + halfZ) / cell);
        if (col < 0 || row < 0 || col >= cols || row >= rows) return null;
        const v = maxH[row * cols + col];
        return v > -1e8 ? v : null;
      },
    };
  } catch {
    return null;
  }
}

export function applyScanHeights(parsed: LiveParsed, scan: ScanHeights | null, groundAt: (x: number, z: number) => number): number {
  if (!scan) return 0;
  let n = 0;
  for (const b of parsed.buildings) {
    if (b.h && b.h > 2) continue;
    const c = centroid(b.ring);
    const samples: number[] = [];
    const push = (x: number, z: number) => {
      const top = scan.sample(x, z);
      if (top == null) return;
      const h = top - groundAt(x, z);
      if (h > 2 && h < 40) samples.push(h);
    };
    push(c[0], c[1]);
    for (const p of b.ring) {
      const x = c[0] * 0.55 + p[0] * 0.45, z = c[1] * 0.55 + p[1] * 0.45;
      if (pointInRing(x, z, b.ring)) push(x, z);
    }
    if (samples.length < 2) continue;
    samples.sort((a, b) => a - b);
    const h = samples[Math.floor(samples.length * 0.7)];
    if (h > 2.4 && h < 40) {
      b.h = h;
      if (!b.n) b.n = h >= 6.3 ? 2 : 1;
      n++;
    }
  }
  return n;
}
