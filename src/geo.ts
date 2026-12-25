const DEG = Math.PI / 180;

export interface LocalOrigin {
  lng: number;
  lat: number;
  metersPerDegLng: number;
}

export function makeOrigin(lng: number, lat: number): LocalOrigin {
  return { lng, lat, metersPerDegLng: 111320 * Math.max(0.2, Math.cos(lat * DEG)) };
}

export function toLocal(origin: LocalOrigin, lng: number, lat: number): { x: number; z: number } {
  return {
    x: (lng - origin.lng) * origin.metersPerDegLng,
    z: -(lat - origin.lat) * 111320,
  };
}

export function toLngLat(origin: LocalOrigin, x: number, z: number): { lng: number; lat: number } {
  return {
    lng: origin.lng + x / origin.metersPerDegLng,
    lat: origin.lat - z / 111320,
  };
}

export function lngLatToTile(lng: number, lat: number, z: number): { x: number; y: number } {
  const n = 2 ** z;
  const x = Math.floor(((lng + 180) / 360) * n);
  const latRad = lat * DEG;
  const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  return { x: Math.max(0, Math.min(n - 1, x)), y: Math.max(0, Math.min(n - 1, y)) };
}

export function tileBounds(x: number, y: number, z: number): { west: number; south: number; east: number; north: number } {
  const n = 2 ** z;
  const west = (x / n) * 360 - 180;
  const east = ((x + 1) / n) * 360 - 180;
  const north = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI;
  const south = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 1)) / n))) * 180) / Math.PI;
  return { west, south, east, north };
}

export function hashId(id: number): number {
  let x = id | 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function pointInPoly(x: number, z: number, pts: Array<{ x: number; z: number }>): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x;
    const zi = pts[i].z;
    const xj = pts[j].x;
    const zj = pts[j].z;
    const hit = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}
