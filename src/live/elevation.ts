import { getBuf } from "./net";
import { cachedBuf } from "./cache";
import { readFloatTiff } from "./tiff";

const ROOT = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage";
let usgsFails = 0;

export interface Dem {
  west: number; south: number; east: number; north: number;
  cols: number; rows: number;
  h: Float32Array;
  /** True when bounds are pixel edges from the GeoTIFF, so samples sit at pixel centres. */
  cell?: boolean;
}

/** Bare-earth heights in metres from USGS 3DEP. Rows run north to south, as the ImageServer returns them. */
export async function fetchDem(west: number, south: number, east: number, north: number, cols: number, rows: number): Promise<Dem> {
  const q = new URLSearchParams({
    bbox: `${west},${south},${east},${north}`,
    bboxSR: "4326",
    imageSR: "4326",
    size: `${cols},${rows}`,
    format: "tiff",
    pixelType: "F32",
    interpolation: "RSP_BilinearInterpolation",
    f: "image",
  });
  if (usgsFails < 3) {
    for (const size of [[cols, rows], [Math.min(cols, 265), Math.min(rows, 265)]]) {
      try {
        q.set("size", `${size[0]},${size[1]}`);
        const url = `${ROOT}?${q}`;
        const t = readFloatTiff(await cachedBuf(url, () => getBuf(url)));
        usgsFails = 0;
        return finish(t.west ?? west, t.south ?? south, t.east ?? east, t.north ?? north, t.w, t.h, t.v, t.west !== undefined);
      } catch { /* try a coarser USGS grid before leaving 3DEP */ }
    }
    usgsFails++;
  }
  if (cols > 128 || rows > 128) throw new Error("USGS elevation tile unavailable");
  return finish(west, south, east, north, cols, rows, await fallbackDem(west, south, east, north, cols, rows), false);
}

function finish(west: number, south: number, east: number, north: number, cols: number, rows: number, h: Float32Array, cell = false): Dem {
  let fill = 0, n = 0;
  for (const y of h) if (y > -400 && y < 9000) { fill += y; n++; }
  fill = n ? fill / n : 0;
  for (let i = 0; i < h.length; i++) if (!(h[i] > -400 && h[i] < 9000)) h[i] = fill;
  return { west, south, east, north, cols, rows, h, cell };
}

/** Open-Elevation (SRTM) if the USGS ImageServer is down. Coarser, but CORS-friendly. */
async function fallbackDem(west: number, south: number, east: number, north: number, cols: number, rows: number): Promise<Float32Array> {
  const sc = Math.min(cols, 16), sr = Math.min(rows, 16);
  const src = new Float32Array(sc * sr);
  const pts: { latitude: number; longitude: number }[] = [];
  for (let j = 0; j < sr; j++) for (let i = 0; i < sc; i++) {
    pts.push({ latitude: north - (j / Math.max(1, sr - 1)) * (north - south), longitude: west + (i / Math.max(1, sc - 1)) * (east - west) });
  }
  for (let at = 0; at < pts.length; at += 80) {
    const batch = pts.slice(at, at + 80);
    let res: Response | null = null;
    for (let t = 0; t < 5; t++) {
      res = await fetch("https://api.open-elevation.com/api/v1/lookup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ locations: batch }) });
      if (res.ok) break;
      await new Promise((ok) => setTimeout(ok, 800 * 2 ** t));
    }
    if (!res?.ok) throw new Error("Elevation fallback failed");
    const json = await res.json() as { results: { elevation: number }[] };
    json.results.forEach((r, i) => { src[at + i] = r.elevation; });
  }
  const h = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const u = (i / Math.max(1, cols - 1)) * (sc - 1), v = (j / Math.max(1, rows - 1)) * (sr - 1);
    const i0 = Math.floor(u), j0 = Math.floor(v), p = u - i0, q = v - j0;
    const i1 = Math.min(sc - 1, i0 + 1), j1 = Math.min(sr - 1, j0 + 1);
    h[j * cols + i] = (src[j0 * sc + i0] * (1 - p) + src[j0 * sc + i1] * p) * (1 - q) + (src[j1 * sc + i0] * (1 - p) + src[j1 * sc + i1] * p) * q;
  }
  return h;
}

export function sampleDem(d: Dem, lat: number, lon: number): number {
  const u = d.cell ? ((lon - d.west) / (d.east - d.west)) * d.cols - 0.5 : ((lon - d.west) / (d.east - d.west)) * (d.cols - 1);
  const v = d.cell ? ((d.north - lat) / (d.north - d.south)) * d.rows - 0.5 : ((d.north - lat) / (d.north - d.south)) * (d.rows - 1);
  const i = Math.max(0, Math.min(d.cols - 2, Math.floor(u)));
  const j = Math.max(0, Math.min(d.rows - 2, Math.floor(v)));
  const p = Math.max(0, Math.min(1, u - i)), q = Math.max(0, Math.min(1, v - j));
  const a = d.h[j * d.cols + i], b = d.h[j * d.cols + i + 1], c = d.h[(j + 1) * d.cols + i], e = d.h[(j + 1) * d.cols + i + 1];
  return (a * (1 - p) + b * p) * (1 - q) + (c * (1 - p) + e * p) * q;
}
