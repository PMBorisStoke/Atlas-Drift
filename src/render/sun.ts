import { ORIGIN } from "../geo";
import * as THREE from "three";

const DEG = Math.PI / 180;

export interface SkyState {
  /** Unit vectors toward the sun and moon in world axes (x east, y up, z south). */
  sun: THREE.Vector3;
  moon: THREE.Vector3;
  sunElevation: number;
  /** 0 new, 1 full. */
  moonLit: number;
  /** Rotation of the star field. */
  sidereal: number;
}

function toVector(ra: number, dec: number, lst: number, lat: number): THREE.Vector3 {
  const ha = lst - ra;
  const sinEl = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha);
  const el = Math.asin(sinEl);
  const az = Math.atan2(-Math.cos(dec) * Math.sin(ha), Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(ha));
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
}

let here = { lat: ORIGIN.lat, lon: ORIGIN.lon };

/** Where the walker is standing, so the sun, moon and clock follow that place. */
export function setSkyPlace(lat: number, lon: number): void {
  here = { lat, lon };
}

/** Sun and moon as seen from the current place. Low-precision almanac formulas: sun ~0.01°, moon ~0.3°. */
export function skyAt(date: Date): SkyState {
  const n = date.getTime() / 86400000 + 2440587.5 - 2451545.0;
  const lat = here.lat * DEG;
  const eps = (23.439 - 4e-7 * n) * DEG;
  const lst = ((280.46062 + 360.98564737 * n + here.lon) % 360) * DEG;

  const g = (357.528 + 0.9856003 * n) * DEG;
  const L = 280.46 + 0.9856474 * n;
  const ls = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
  const sun = toVector(Math.atan2(Math.cos(eps) * Math.sin(ls), Math.cos(ls)), Math.asin(Math.sin(eps) * Math.sin(ls)), lst, lat);

  const lm0 = (218.316 + 13.176396 * n) * DEG;
  const mm = (134.963 + 13.064993 * n) * DEG;
  const fm = (93.272 + 13.22935 * n) * DEG;
  const lm = lm0 + 6.289 * DEG * Math.sin(mm);
  const bm = 5.128 * DEG * Math.sin(fm);
  const ra = Math.atan2(Math.sin(lm) * Math.cos(eps) - Math.tan(bm) * Math.sin(eps), Math.cos(lm));
  const dec = Math.asin(Math.sin(bm) * Math.cos(eps) + Math.cos(bm) * Math.sin(eps) * Math.sin(lm));
  const moon = toVector(ra, dec, lst, lat);
  const phase = Math.acos(Math.cos(bm) * Math.cos(lm - ls));
  return { sun, moon, sunElevation: Math.asin(sun.y) / DEG, moonLit: (1 - Math.cos(phase)) / 2, sidereal: lst };
}

let zone = "America/New_York";

export function setClockZone(next: string): void {
  zone = next;
}

/** Clock at the walker's current place. */
export function localClock(date: Date): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(date);
}

/** Today's date at the current place, at the given local hour. */
export function atLocalHour(now: Date, hour: number): Date {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return new Date(now.getTime() + (hour - get("hour") - get("minute") / 60) * 3600000);
}
