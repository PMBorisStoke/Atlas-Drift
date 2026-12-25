import type { CameraMode } from "./data";

export interface FlightState {
  lng: number;
  lat: number;
  alt: number;
  heading: number;
  pitch: number;
  roll: number;
  speed: number;
  yawRate: number;
  lookYaw: number;
  lookPitch: number;
  orbit: number;
}

export interface FlightInput {
  throttle: number;
  strafe: number;
  yaw: number;
  climb: number;
  boost: boolean;
  lookDx: number;
  lookDy: number;
}

const DEG = Math.PI / 180;
const EARTH = 6378137;

export function wrapLng(lng: number): number {
  return ((((lng + 180) % 360) + 360) % 360) - 180;
}

export function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function metersToLngLat(lng: number, lat: number, east: number, north: number): { lng: number; lat: number } {
  const dLat = north / 111320;
  const dLng = east / (111320 * Math.max(0.2, Math.cos(lat * DEG)));
  return { lng: wrapLng(lng + dLng), lat: clamp(lat + dLat, -85, 85) };
}

export function offsetLngLat(lng: number, lat: number, headingDeg: number, distM: number): { lng: number; lat: number } {
  const h = headingDeg * DEG;
  return metersToLngLat(lng, lat, Math.sin(h) * distM, Math.cos(h) * distM);
}

export function haversine(aLng: number, aLat: number, bLng: number, bLat: number): number {
  const dLat = (bLat - aLat) * DEG;
  const dLng = (bLng - aLng) * DEG;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(aLat * DEG) * Math.cos(bLat * DEG) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function bearingTo(aLng: number, aLat: number, bLng: number, bLat: number): number {
  const φ1 = aLat * DEG;
  const φ2 = bLat * DEG;
  const Δλ = (bLng - aLng) * DEG;
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (Math.atan2(y, x) / DEG + 360) % 360;
}

export function cruiseSpeed(agl: number, mode: CameraMode, boost: boolean): number {
  if (mode === "hover") {
    const base = lerp(7, 26, smoothstep(8, 90, agl));
    return boost ? base * 1.7 : base;
  }
  const base = lerp(24, 420, smoothstep(18, 2400, agl));
  return boost ? base * 1.85 : base;
}

export function stepFlight(
  state: FlightState,
  input: FlightInput,
  dt: number,
  terrain: number,
  mode: CameraMode,
  lookPitchRest = -4,
): void {
  const hover = mode === "hover";
  const minAgl = hover ? 6 : 14;
  const agl = Math.max(0, state.alt - terrain);
  const targetSpeed = cruiseSpeed(agl, mode, input.boost) * clamp(0.35 + input.throttle * 0.65, 0.2, 1.15);

  const yawAuth = hover ? 78 : lerp(92, 38, smoothstep(40, 1800, agl));
  const yawTarget = input.yaw * yawAuth + input.strafe * (hover ? 28 : 18);
  state.yawRate = damp(state.yawRate, yawTarget, 7.5, dt);
  state.heading = (state.heading + state.yawRate * dt + 360) % 360;

  const climbRate = hover ? 16 : lerp(22, 90, smoothstep(30, 1600, agl));
  const targetPitch = hover ? -8 + input.climb * 10 : -6 + input.climb * 16 + input.throttle * -2;
  state.pitch = damp(state.pitch, targetPitch, 5.2, dt);
  state.alt += (input.climb * climbRate + Math.sin(state.pitch * DEG) * state.speed * 0.18) * dt;
  state.alt = Math.max(terrain + minAgl, Math.min(12000, state.alt));

  state.speed = damp(state.speed, Math.max(hover ? 4 : 12, targetSpeed), input.boost ? 2.4 : 1.6, dt);

  const bankTarget = clamp(-state.yawRate / 70, -0.72, 0.72) + input.strafe * 0.12;
  state.roll = damp(state.roll, bankTarget, 6.4, dt);

  state.lookYaw = damp(state.lookYaw + input.lookDx, 0, 1.8, dt);
  state.lookPitch = damp(state.lookPitch + input.lookDy, hover ? -12 : lookPitchRest, 1.8, dt);
  state.lookYaw = clamp(state.lookYaw, -70, 70);
  state.lookPitch = clamp(state.lookPitch, -35, 28);

  if (mode === "orbit") state.orbit += dt * 12;

  const dist = state.speed * dt;
  const next = offsetLngLat(state.lng, state.lat, state.heading, dist);
  state.lng = next.lng;
  state.lat = next.lat;
}

export function cameraPose(state: FlightState, mode: CameraMode): {
  camLng: number;
  camLat: number;
  camAlt: number;
  lookLng: number;
  lookLat: number;
  lookAlt: number;
} {
  const heading = state.heading + state.lookYaw;
  if (mode === "drone") {
    const look = offsetLngLat(state.lng, state.lat, heading, 80);
    return {
      camLng: state.lng,
      camLat: state.lat,
      camAlt: state.alt,
      lookLng: look.lng,
      lookLat: look.lat,
      lookAlt: state.alt + Math.sin((state.pitch + state.lookPitch) * DEG) * 80,
    };
  }
  if (mode === "hover") {
    const back = offsetLngLat(state.lng, state.lat, heading + 180, 18);
    const look = offsetLngLat(state.lng, state.lat, heading, 36);
    return {
      camLng: back.lng,
      camLat: back.lat,
      camAlt: state.alt + 7,
      lookLng: look.lng,
      lookLat: look.lat,
      lookAlt: state.alt + state.lookPitch * 0.4,
    };
  }
  if (mode === "orbit") {
    const cam = offsetLngLat(state.lng, state.lat, state.orbit, 90);
    return {
      camLng: cam.lng,
      camLat: cam.lat,
      camAlt: state.alt + 28,
      lookLng: state.lng,
      lookLat: state.lat,
      lookAlt: state.alt,
    };
  }
  const backDist = 210 + state.speed * 0.05;
  const back = offsetLngLat(state.lng, state.lat, heading + 180, backDist);
  const look = offsetLngLat(state.lng, state.lat, heading, 460);
  return {
    camLng: back.lng,
    camLat: back.lat,
    camAlt: state.alt + 52 + Math.abs(state.roll) * 6,
    lookLng: look.lng,
    lookLat: look.lat,
    lookAlt: state.alt - 8 + state.lookPitch * 1.4,
  };
}
