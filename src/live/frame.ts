/** Local walking frame: metres, x east, y up, z south, origin at the jump point. */
const DEG = Math.PI / 180;

export interface Origin { lat: number; lon: number; elev: number }

export function metresPerDeg(lat: number): { lat: number; lon: number } {
  const p = lat * DEG;
  return { lat: 111132.92 - 559.82 * Math.cos(2 * p) + 1.175 * Math.cos(4 * p), lon: 111412.84 * Math.cos(p) - 93.5 * Math.cos(3 * p) };
}

export function toLocal(lat: number, lon: number, o: Origin): { x: number; z: number } {
  const m = metresPerDeg(o.lat);
  return { x: (lon - o.lon) * m.lon, z: -(lat - o.lat) * m.lat };
}

export function toLatLon(x: number, z: number, o: Origin): [number, number] {
  const m = metresPerDeg(o.lat);
  return [o.lat - z / m.lat, o.lon + x / m.lon];
}

/** Continental US, Alaska, Hawaii and Puerto Rico. */
export function inUS(lat: number, lon: number): boolean {
  if (lat >= 24.4 && lat <= 49.5 && lon >= -125 && lon <= -66.8) return true;
  if (lat >= 51 && lat <= 71.5 && (lon >= -180 && lon <= -129 || lon >= 170 && lon <= 180)) return true;
  if (lat >= 18.8 && lat <= 22.4 && lon >= -160.3 && lon <= -154.7) return true;
  if (lat >= 17.8 && lat <= 18.6 && lon >= -67.3 && lon <= -65.2) return true;
  return false;
}

/** Time zone for the clock. The sun itself uses latitude and longitude, so a nearby zone is enough. */
export function zoneAt(lat: number, lon: number): string {
  if (lat >= 18.8 && lat <= 22.4 && lon <= -154) return "Pacific/Honolulu";
  if (lat >= 51 && (lon <= -129 || lon >= 170)) return lon < -169.5 || lon > 0 ? "America/Adak" : "America/Anchorage";
  if (lat >= 31.3 && lat <= 37 && lon >= -114.9 && lon <= -109 && !(lat >= 36.9 && lon >= -110.1)) return "America/Phoenix";
  if (lon < -115) return "America/Los_Angeles";
  if (lon < -101.5) return "America/Denver";
  if (lon < -86.2) return "America/Chicago";
  return "America/New_York";
}

export function parseCoords(q: string): { lat: number; lon: number } | null {
  const m = q.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return null;
  let a = Number(m[1]), b = Number(m[2]);
  if (Math.abs(a) > 90 && Math.abs(b) <= 90) [a, b] = [b, a];
  if (Math.abs(a) > 90 || Math.abs(b) > 180) return null;
  return { lat: a, lon: b };
}
