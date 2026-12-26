/**
 * World frame: metres, x = east, y = up, z = south. The origin is the centre of Lincoln Square.
 * tools/ uses the same transverse Mercator (see tools/frame.py), so everything lines up to the centimetre.
 */
export const ORIGIN = { lat: 39.8309, lon: -77.2311 };

const DEG = Math.PI / 180;
const A = 6378137;
const F = 1 / 298.257223563;
const E2 = F * (2 - F);

const phi0 = ORIGIN.lat * DEG;
const w0 = 1 - E2 * Math.sin(phi0) ** 2;
const M = (A * (1 - E2)) / Math.pow(w0, 1.5);
const P = (A / Math.sqrt(w0)) * Math.cos(phi0);

/** Local tangent approximation, good to a few centimetres over the few kilometres we cover. */
export function toLocal(lat: number, lon: number): { x: number; z: number } {
  const dLat = (lat - ORIGIN.lat) * DEG;
  const dLon = (lon - ORIGIN.lon) * DEG;
  const x = P * dLon * (1 - Math.tan(phi0) * dLat);
  const north = M * dLat + 0.5 * P * Math.sin(phi0) * dLon * dLon;
  return { x, z: -north };
}

/** Repeatable pseudo-random number in [0,1) from integers. */
export function hash(a: number, b = 0, c = 0): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));
