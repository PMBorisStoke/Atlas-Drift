export type TimeOfDay = "sunrise" | "golden" | "midday" | "twilight" | "night";
export type Quality = "ultra" | "high" | "balanced";
export interface Destination {
  id: string;
  name: string;
  region: string;
  lng: number;
  lat: number;
  heading: number;
  lookPitch: number;
  blurb: string;
}

export interface TimeLook {
  id: TimeOfDay;
  label: string;
  sky: string;
  horizon: string;
  fog: string;
  sun: string;
  sunElev: number;
  sunAzimuth: number;
  exposure: number;
  saturation: number;
  contrast: number;
  warmth: number;
  lift: number;
  bloom: number;
  haze: number;
  rasterBrightness: number;
  rasterContrast: number;
  rasterSaturation: number;
  buildingLow: string;
  buildingHigh: string;
  lightAzimuth: number;
  lightPolar: number;
}

export const TIMES: Record<TimeOfDay, TimeLook> = {
  sunrise: {
    id: "sunrise",
    label: "Sunrise",
    sky: "#6f8fb8",
    horizon: "#f2b48a",
    fog: "#e7c2a4",
    sun: "#ffd2a1",
    sunElev: 8,
    sunAzimuth: 82,
    exposure: 1.02,
    saturation: 1.08,
    contrast: 1.06,
    warmth: 0.07,
    lift: 0.008,
    bloom: 0.42,
    haze: 0.34,
    rasterBrightness: 0.0,
    rasterContrast: 0.08,
    rasterSaturation: 0.06,
    buildingLow: "#c4b09a",
    buildingHigh: "#e4d3c0",
    lightAzimuth: 82,
    lightPolar: 78,
  },
  golden: {
    id: "golden",
    label: "Golden Hour",
    sky: "#4d7eae",
    horizon: "#f0b56a",
    fog: "#e8c49a",
    sun: "#ffcc7a",
    sunElev: 12,
    sunAzimuth: 255,
    exposure: 1.02,
    saturation: 1.08,
    contrast: 1.06,
    warmth: 0.08,
    lift: 0.002,
    bloom: 0.34,
    haze: 0.22,
    rasterBrightness: 0.0,
    rasterContrast: 0.08,
    rasterSaturation: 0.04,
    buildingLow: "#cbb79f",
    buildingHigh: "#e7d7c4",
    lightAzimuth: 255,
    lightPolar: 72,
  },
  midday: {
    id: "midday",
    label: "Midday",
    sky: "#4f93d4",
    horizon: "#d7e7f5",
    fog: "#c9d8e6",
    sun: "#fff6de",
    sunElev: 62,
    sunAzimuth: 180,
    exposure: 1.0,
    saturation: 1.04,
    contrast: 1.05,
    warmth: 0.01,
    lift: 0.0,
    bloom: 0.26,
    haze: 0.22,
    rasterBrightness: 0.0,
    rasterContrast: 0.06,
    rasterSaturation: 0.02,
    buildingLow: "#c8c2b8",
    buildingHigh: "#e6e2da",
    lightAzimuth: 180,
    lightPolar: 28,
  },
  twilight: {
    id: "twilight",
    label: "Twilight",
    sky: "#1c2d55",
    horizon: "#d9786a",
    fog: "#8a6a78",
    sun: "#ff9b78",
    sunElev: 2,
    sunAzimuth: 278,
    exposure: 0.98,
    saturation: 1.08,
    contrast: 1.06,
    warmth: 0.05,
    lift: 0.006,
    bloom: 0.58,
    haze: 0.38,
    rasterBrightness: -0.12,
    rasterContrast: 0.14,
    rasterSaturation: 0.02,
    buildingLow: "#5c5360",
    buildingHigh: "#b08978",
    lightAzimuth: 278,
    lightPolar: 84,
  },
  night: {
    id: "night",
    label: "Night",
    sky: "#070b16",
    horizon: "#1a2744",
    fog: "#121a2c",
    sun: "#c9d7ff",
    sunElev: -8,
    sunAzimuth: 20,
    exposure: 0.94,
    saturation: 0.96,
    contrast: 1.08,
    warmth: -0.02,
    lift: 0.01,
    bloom: 0.62,
    haze: 0.28,
    rasterBrightness: -0.46,
    rasterContrast: 0.2,
    rasterSaturation: -0.22,
    buildingLow: "#16141a",
    buildingHigh: "#2a241c",
    lightAzimuth: 20,
    lightPolar: 100,
  },
};

export const DESTINATIONS: Destination[] = [
  {
    id: "gettysburg",
    name: "Lincoln Square",
    region: "Downtown Gettysburg",
    lng: -77.23118,
    lat: 39.83062,
    heading: 48,
    lookPitch: -5,
    blurb: "Stand on the diamond looking toward the hotel and Wills House.",
  },
  {
    id: "soldiers-monument",
    name: "Soldiers’ National Monument",
    region: "Gettysburg National Cemetery",
    lng: -77.2314,
    lat: 39.81885,
    heading: 4,
    lookPitch: -2,
    blurb: "The cemetery monument dedicated with the Gettysburg Address.",
  },
  {
    id: "pa-memorial",
    name: "Pennsylvania State Memorial",
    region: "Cemetery Ridge",
    lng: -77.23572,
    lat: 39.80718,
    heading: 32,
    lookPitch: -2,
    blurb: "The largest monument on the battlefield, facing the fields.",
  },
  {
    id: "little-round-top",
    name: "Little Round Top",
    region: "Gettysburg battlefield",
    lng: -77.23635,
    lat: 39.79215,
    heading: 248,
    lookPitch: -6,
    blurb: "Granite ledges and stone walls above Devil’s Den.",
  },
];

export function defaultQuality(): Quality {
  const mobile = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 820;
  if (mobile) return "balanced";
  const cores = navigator.hardwareConcurrency || 4;
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl");
  const dbg = gl?.getExtension("WEBGL_debug_renderer_info");
  const renderer = dbg ? String(gl?.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "") : "";
  if (/swiftshader|llvmpipe|softpipe|software/i.test(renderer)) return "balanced";
  return cores >= 8 ? "ultra" : "high";
}
