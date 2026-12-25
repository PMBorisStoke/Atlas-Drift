import { TIMES, type TimeLook, type TimeOfDay } from "./data";

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

export interface SolarPosition {
  elevation: number;
  azimuth: number;
  rising: boolean;
}

export type TimeMode = "live" | TimeOfDay;

function wrap360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function julianDay(date: Date): number {
  return date.getTime() / 86400000 + 2440587.5;
}

/** NOAA-style solar elevation and azimuth from lat/lng and UTC time. */
export function solarPosition(lat: number, lng: number, date: Date): SolarPosition {
  const jd = julianDay(date);
  const n = jd - 2451545.0;
  const L = wrap360(280.46 + 0.9856474 * n);
  const g = wrap360(357.528 + 0.9856003 * n) * DEG;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
  const epsilon = (23.439 - 0.0000004 * n) * DEG;
  const decl = Math.asin(Math.sin(epsilon) * Math.sin(lambda));
  const ra = Math.atan2(Math.cos(epsilon) * Math.sin(lambda), Math.cos(lambda));

  const gmst = (18.697374558 + 24.06570982441908 * n) % 24;
  const lstHours = ((gmst + lng / 15) % 24 + 24) % 24;
  const ha = lstHours * 15 * DEG - ra;

  const latR = lat * DEG;
  const sinEl = Math.sin(latR) * Math.sin(decl) + Math.cos(latR) * Math.cos(decl) * Math.cos(ha);
  const elevation = Math.asin(Math.max(-1, Math.min(1, sinEl))) * RAD;
  const azimuth = wrap360(
    Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(latR) - Math.tan(decl) * Math.cos(latR)) * RAD + 180,
  );

  const later = solarElevationOnly(lat, lng, new Date(date.getTime() + 60000));
  return { elevation, azimuth, rising: later > elevation };
}

function solarElevationOnly(lat: number, lng: number, date: Date): number {
  const jd = julianDay(date);
  const n = jd - 2451545.0;
  const L = wrap360(280.46 + 0.9856474 * n);
  const g = wrap360(357.528 + 0.9856003 * n) * DEG;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
  const epsilon = (23.439 - 0.0000004 * n) * DEG;
  const decl = Math.asin(Math.sin(epsilon) * Math.sin(lambda));
  const ra = Math.atan2(Math.cos(epsilon) * Math.sin(lambda), Math.cos(lambda));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24;
  const lstHours = ((gmst + lng / 15) % 24 + 24) % 24;
  const ha = lstHours * 15 * DEG - ra;
  const latR = lat * DEG;
  const sinEl = Math.sin(latR) * Math.sin(decl) + Math.cos(latR) * Math.cos(decl) * Math.cos(ha);
  return Math.asin(Math.max(-1, Math.min(1, sinEl))) * RAD;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mixHex(a: string, b: string, t: number): string {
  const pa = hexToRgb(a);
  const pb = hexToRgb(b);
  const r = Math.round(lerp(pa[0], pb[0], t));
  const g = Math.round(lerp(pa[1], pb[1], t));
  const bl = Math.round(lerp(pa[2], pb[2], t));
  return `#${[r, g, bl].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function mixLook(a: TimeLook, b: TimeLook, t: number, id: TimeOfDay, label: string, sun: SolarPosition): TimeLook {
  const k = Math.max(0, Math.min(1, t));
  return {
    id,
    label,
    sky: mixHex(a.sky, b.sky, k),
    horizon: mixHex(a.horizon, b.horizon, k),
    fog: mixHex(a.fog, b.fog, k),
    sun: mixHex(a.sun, b.sun, k),
    sunElev: sun.elevation,
    sunAzimuth: sun.azimuth,
    exposure: lerp(a.exposure, b.exposure, k),
    saturation: lerp(a.saturation, b.saturation, k),
    contrast: lerp(a.contrast, b.contrast, k),
    warmth: lerp(a.warmth, b.warmth, k),
    lift: lerp(a.lift, b.lift, k),
    bloom: lerp(a.bloom, b.bloom, k),
    haze: lerp(a.haze, b.haze, k),
    rasterBrightness: lerp(a.rasterBrightness, b.rasterBrightness, k),
    rasterContrast: lerp(a.rasterContrast, b.rasterContrast, k),
    rasterSaturation: lerp(a.rasterSaturation, b.rasterSaturation, k),
    buildingLow: mixHex(a.buildingLow, b.buildingLow, k),
    buildingHigh: mixHex(a.buildingHigh, b.buildingHigh, k),
    lightAzimuth: sun.azimuth,
    lightPolar: Math.max(8, 90 - Math.max(sun.elevation, -8)),
  };
}

function withSun(look: TimeLook, sun: SolarPosition, label = look.label): TimeLook {
  return {
    ...look,
    label,
    sunElev: sun.elevation,
    sunAzimuth: sun.azimuth,
    lightAzimuth: sun.azimuth,
    lightPolar: Math.max(8, 90 - Math.max(sun.elevation, -8)),
  };
}

/** Blend sky and grade from real local solar elevation. */
export function lookFromSun(sun: SolarPosition): TimeLook {
  const e = sun.elevation;
  const dawn = sun.rising ? TIMES.sunrise : TIMES.twilight;
  if (e <= -12) return withSun(TIMES.night, sun, "Live · Night");
  if (e <= -6) return mixLook(TIMES.night, TIMES.twilight, (e + 12) / 6, "twilight", "Live · Night", sun);
  if (e <= 6) return mixLook(TIMES.twilight, dawn, (e + 6) / 12, dawn.id, sun.rising ? "Live · Dawn" : "Live · Dusk", sun);
  if (e <= 16) return mixLook(dawn, TIMES.golden, (e - 6) / 10, "golden", "Live · Golden Hour", sun);
  if (e <= 32) return mixLook(TIMES.golden, TIMES.midday, (e - 16) / 16, "midday", "Live · Daylight", sun);
  return withSun(TIMES.midday, sun, "Live · Daylight");
}

export function lookForMode(mode: TimeMode, lat: number, lng: number, date = new Date()): TimeLook {
  if (mode === "live") return lookFromSun(solarPosition(lat, lng, date));
  return TIMES[mode];
}
