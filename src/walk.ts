export interface WalkState {
  lng: number;
  lat: number;
  alt: number;
  heading: number;
  lookPitch: number;
  speed: number;
  ground: number;
}

export interface WalkInput {
  forward: number;
  strafe: number;
  sprint: boolean;
  lookDx: number;
  lookDy: number;
}

const DEG = Math.PI / 180;
const EARTH = 6378137;
export const EYE_HEIGHT = 2.45;
export const WALK_SPEED = 5.2;
export const SPRINT_SPEED = 16;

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

export function stepWalk(state: WalkState, input: WalkInput, dt: number, terrain: number): void {
  state.heading = (state.heading + input.lookDx + 360) % 360;
  state.lookPitch = clamp(state.lookPitch + input.lookDy, -72, 72);

  const mag = Math.hypot(input.forward, input.strafe);
  const scale = mag > 1 ? 1 / mag : 1;
  const forward = input.forward * scale;
  const strafe = input.strafe * scale;
  const targetSpeed = mag > 0.02 ? (input.sprint ? SPRINT_SPEED : WALK_SPEED) * Math.min(1, mag) : 0;
  state.speed = damp(state.speed, targetSpeed, mag > 0.02 ? 10 : 14, dt);
  if (state.speed < 0.04 && mag <= 0.02) state.speed = 0;

  if (state.speed > 0) {
    const dist = state.speed * dt;
    const heading = state.heading * DEG;
    const east = (Math.sin(heading) * forward + Math.cos(heading) * strafe) * dist;
    const north = (Math.cos(heading) * forward - Math.sin(heading) * strafe) * dist;
    const next = metersToLngLat(state.lng, state.lat, east, north);
    state.lng = next.lng;
    state.lat = next.lat;
  }

  if (Number.isFinite(terrain)) state.ground = damp(state.ground, terrain, 7.5, dt);
  state.alt = state.ground + EYE_HEIGHT;
}

export function cameraPose(state: WalkState): {
  camLng: number;
  camLat: number;
  camAlt: number;
  lookLng: number;
  lookLat: number;
  lookAlt: number;
} {
  const reach = 36;
  const look = offsetLngLat(state.lng, state.lat, state.heading, reach);
  return {
    camLng: state.lng,
    camLat: state.lat,
    camAlt: state.alt,
    lookLng: look.lng,
    lookLat: look.lat,
    lookAlt: state.alt + Math.tan(state.lookPitch * DEG) * reach,
  };
}
