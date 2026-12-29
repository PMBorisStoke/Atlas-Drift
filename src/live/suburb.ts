/** Suburban cul-de-sac bulbs, driveway plans, and house roof defaults. */
import { closestOnLine, orient, signedArea, type XY } from "./geom";

export interface SuburbRoad {
  kind: string;
  width: number;
  line: XY[];
  service?: string;
  bridge?: boolean;
  layer?: number;
}

export interface SuburbHouse {
  id: string;
  ring: XY[];
  cls?: string;
}

export interface Bulb {
  x: number;
  z: number;
  r: number;
}

export interface DrivePlan {
  id: string;
  wall: number;
  garageAt: number;
  doorAt: number;
  edge: XY;
  curb: XY;
  apron: XY;
  half: number;
}

const HOUSE = new Set(["house", "detached", "residential", "bungalow", "semidetached_house", "terrace", "yes", ""]);
const SUBURB = new Set(["residential", "unclassified", "living_street", "tertiary", "secondary"]);
const DRIVEABLE = new Set(["motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "service"]);

function driveableRoad(road: SuburbRoad): boolean {
  return DRIVEABLE.has(road.kind) && road.service !== "driveway" && !road.bridge && (road.layer ?? 0) === 0 && road.line.length >= 2;
}

export function suburbanHouse(cls: string | undefined, area: number, h: number, n: number | null | undefined): boolean {
  const kind = cls || "yes";
  if (!HOUSE.has(kind) && kind !== "yes") return false;
  if (["commercial", "retail", "apartments", "industrial", "warehouse", "office", "hotel", "school", "church"].includes(kind)) return false;
  return area >= 70 && area < 700 && h < 12 && (n ?? 0) < 3;
}

export function houseRoofShape(cls: string | undefined, area: number, h: number, n: number | null | undefined, tagged: string | undefined, regionRoof: string): string {
  const shape = (tagged || "").toLowerCase();
  if (shape) return shape;
  if (suburbanHouse(cls, area, h, n)) return regionRoof === "flat" ? "hip" : regionRoof || "gable";
  return "";
}

export function bulbsFor(roads: SuburbRoad[], circles: { x: number; z: number; r?: number }[]): Bulb[] {
  const streets = roads.filter(driveableRoad);
  const bulbs: Bulb[] = circles
    .filter((c) => streets.some((road) => closestOnLine(c.x, c.z, road.line).d < 4.5))
    .map((c) => ({ x: c.x, z: c.z, r: c.r && c.r > 6 ? c.r : 12.8 }));
  for (const road of streets) {
    if (road.kind !== "residential" && road.kind !== "living_street") continue;
    for (const end of [road.line[0], road.line[road.line.length - 1]]) {
      const junction = streets.some((other) => other !== road && closestOnLine(end[0], end[1], other.line).d < 2.4);
      if (junction) continue;
      if (bulbs.some((b) => Math.hypot(b.x - end[0], b.z - end[1]) < 8)) continue;
      bulbs.push({ x: end[0], z: end[1], r: Math.max(11.2, road.width * 1.7) });
    }
  }
  return bulbs;
}

export function curbTarget(edge: XY, roads: SuburbRoad[], bulbs: Bulb[]): { curb: XY; apron: XY; road?: SuburbRoad; d: number } | null {
  let best: { curb: XY; apron: XY; road?: SuburbRoad; d: number } | null = null;
  for (const road of roads) {
    if (!driveableRoad(road)) continue;
    const hit = closestOnLine(edge[0], edge[1], road.line);
    const dx = edge[0] - hit.x, dz = edge[1] - hit.z, L = Math.hypot(dx, dz) || 1;
    const curb: XY = [hit.x + (dx / L) * (road.width / 2), hit.z + (dz / L) * (road.width / 2)];
    const apron: XY = [hit.x + (dx / L) * (road.width / 2 - 0.45), hit.z + (dz / L) * (road.width / 2 - 0.45)];
    const d = Math.hypot(edge[0] - curb[0], edge[1] - curb[1]);
    if (!best || d < best.d) best = { curb, apron, road, d };
  }
  for (const bulb of bulbs) {
    const dx = edge[0] - bulb.x, dz = edge[1] - bulb.z, L = Math.hypot(dx, dz) || 1;
    if (L < bulb.r - 0.2 || L > bulb.r + 42) continue;
    const curb: XY = [bulb.x + (dx / L) * bulb.r, bulb.z + (dz / L) * bulb.r];
    const apron: XY = [bulb.x + (dx / L) * (bulb.r - 0.45), bulb.z + (dz / L) * (bulb.r - 0.45)];
    const d = Math.hypot(edge[0] - curb[0], edge[1] - curb[1]);
    // A house around a turning bulb meets the bulb curb, even if the street centreline ends short of it.
    if (!best || d <= best.d + 2.4) best = { curb, apron, d };
  }
  return best;
}

function wallPoint(ring: XY[], wall: number, at: number): XY {
  const p = ring[wall], q = ring[(wall + 1) % ring.length];
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  const t = Math.max(0.08, Math.min(0.92, at / len));
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
}

function facingTarget(mx: number, mz: number, nx: number, nz: number, roads: SuburbRoad[], bulbs: Bulb[]): { curb: XY; apron: XY; d: number } | null {
  let best: { curb: XY; apron: XY; d: number; score: number } | null = null;
  const consider = (curb: XY, apron: XY, d: number) => {
    if (d < 0.18 || d > 40) return;
    const fx = curb[0] - mx, fz = curb[1] - mz, fl = Math.hypot(fx, fz) || 1;
    const facing = (fx / fl) * nx + (fz / fl) * nz;
    if (facing < 0.12) return;
    const score = facing * 8 - d;
    if (!best || score > best.score) best = { curb, apron, d, score };
  };
  for (const road of roads) {
    if (!driveableRoad(road)) continue;
    const hit = closestOnLine(mx, mz, road.line);
    const dx = mx - hit.x, dz = mz - hit.z, L = Math.hypot(dx, dz) || 1;
    consider(
      [hit.x + (dx / L) * (road.width / 2), hit.z + (dz / L) * (road.width / 2)],
      [hit.x + (dx / L) * (road.width / 2 - 0.45), hit.z + (dz / L) * (road.width / 2 - 0.45)],
      Math.max(0, L - road.width / 2),
    );
  }
  for (const bulb of bulbs) {
    const dx = mx - bulb.x, dz = mz - bulb.z, L = Math.hypot(dx, dz) || 1;
    if (L < bulb.r - 0.2 || L > bulb.r + 42) continue;
    consider(
      [bulb.x + (dx / L) * bulb.r, bulb.z + (dz / L) * bulb.r],
      [bulb.x + (dx / L) * (bulb.r - 0.45), bulb.z + (dz / L) * (bulb.r - 0.45)],
      L - bulb.r,
    );
  }
  return best;
}

function pickWall(ring: XY[], roads: SuburbRoad[], bulbs: Bulb[]): { wall: number; len: number } | null {
  let best: { wall: number; len: number; score: number } | null = null;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < 4.2) continue;
    const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
    const nx = (q[1] - p[1]) / len, nz = -(q[0] - p[0]) / len;
    const target = facingTarget(mx, mz, nx, nz, roads, bulbs);
    if (!target) continue;
    const score = len * 0.12 - target.d;
    if (!best || score > best.score) best = { wall: i, len, score };
  }
  return best;
}

function planOne(house: SuburbHouse, roads: SuburbRoad[], bulbs: Bulb[], garageAt?: number): DrivePlan | null {
  const ring = orient(house.ring, true);
  const area = Math.abs(signedArea(ring));
  if (area < 36 || area > 900) return null;
  if (!HOUSE.has(house.cls || "yes")) return null;
  const picked = pickWall(ring, roads, bulbs);
  if (!picked) return null;
  const garage = garageAt ?? Math.min(picked.len - 2.3, Math.max(2.3, picked.len * 0.68));
  const door = Math.min(picked.len - 1.3, Math.max(1.2, picked.len * 0.28));
  const edge = wallPoint(ring, picked.wall, garage);
  const p = ring[picked.wall], q = ring[(picked.wall + 1) % ring.length];
  const nx = (q[1] - p[1]) / picked.len, nz = -(q[0] - p[0]) / picked.len;
  const target = facingTarget(edge[0], edge[1], nx, nz, roads, bulbs) ?? curbTarget(edge, roads, bulbs);
  if (!target || Math.hypot(edge[0] - target.curb[0], edge[1] - target.curb[1]) < 0.18) return null;
  return { id: house.id, wall: picked.wall, garageAt: garage, doorAt: door, edge, curb: target.curb, apron: target.apron, half: 1.55 };
}

export function driveGap(a: DrivePlan, b: DrivePlan): number {
  const samples = 8;
  let best = 99;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const ax = a.apron[0] + (a.edge[0] - a.apron[0]) * t, az = a.apron[1] + (a.edge[1] - a.apron[1]) * t;
    for (let j = 0; j <= samples; j++) {
      const u = j / samples;
      const bx = b.apron[0] + (b.edge[0] - b.apron[0]) * u, bz = b.apron[1] + (b.edge[1] - b.apron[1]) * u;
      best = Math.min(best, Math.hypot(ax - bx, az - bz));
    }
  }
  // Mouths flare at the curb, so keep a wider gap than the mid-drive half-width.
  return best - (a.half + 0.72) - (b.half + 0.72);
}

export function planDrives(houses: SuburbHouse[], roads: SuburbRoad[], bulbs: Bulb[]): DrivePlan[] {
  const plans: DrivePlan[] = [];
  for (const house of houses) {
    const plan = planOne(house, roads, bulbs);
    if (plan) plans.push(plan);
  }
  for (let pass = 0; pass < 8; pass++) {
    for (let i = 0; i < plans.length; i++) {
      for (let j = i + 1; j < plans.length; j++) {
        if (driveGap(plans[i], plans[j]) >= 0.35) continue;
        const house = houses.find((h) => h.id === plans[j].id);
        if (!house) continue;
        const ring = orient(house.ring, true);
        const len = Math.hypot(ring[(plans[j].wall + 1) % ring.length][0] - ring[plans[j].wall][0], ring[(plans[j].wall + 1) % ring.length][1] - ring[plans[j].wall][1]);
        const curbGap = Math.hypot(plans[i].curb[0] - plans[j].curb[0], plans[i].curb[1] - plans[j].curb[1]);
        const step = curbGap < 4.2 ? 1.15 : 0.7;
        const shifted = Math.max(2.2, Math.min(len - 2.2, plans[j].garageAt + (plans[j].garageAt > len * 0.5 ? -step : step)));
        const next = planOne(house, roads, bulbs, shifted);
        if (next) plans[j] = { ...next, half: Math.min(plans[j].half, curbGap < 4.2 ? 1.2 : 1.4) };
        else plans[j] = { ...plans[j], half: Math.max(1.15, plans[j].half - 0.2) };
      }
    }
  }
  for (let i = 0; i < plans.length; i++) {
    for (let j = i + 1; j < plans.length; j++) {
      if (driveGap(plans[i], plans[j]) >= 0.35) continue;
      plans[i] = { ...plans[i], half: Math.max(1.05, Math.min(plans[i].half, 1.15)) };
      plans[j] = { ...plans[j], half: Math.max(1.05, Math.min(plans[j].half, 1.15)) };
    }
  }
  separateCurbs(plans, bulbs);
  for (let i = 0; i < plans.length; i++) {
    for (let j = i + 1; j < plans.length; j++) {
      if (driveGap(plans[i], plans[j]) >= 0.45) continue;
      plans[i] = { ...plans[i], half: Math.max(1.02, Math.min(plans[i].half, 1.12)) };
      plans[j] = { ...plans[j], half: Math.max(1.02, Math.min(plans[j].half, 1.12)) };
    }
  }
  return plans;
}

function separateCurbs(plans: DrivePlan[], bulbs: Bulb[]): void {
  for (const bulb of bulbs) {
    const onBulb = plans.filter((p) => Math.abs(Math.hypot(p.curb[0] - bulb.x, p.curb[1] - bulb.z) - bulb.r) < 0.45);
    onBulb.sort((a, b) => Math.atan2(a.curb[1] - bulb.z, a.curb[0] - bulb.x) - Math.atan2(b.curb[1] - bulb.z, b.curb[0] - bulb.x));
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < onBulb.length; i++) {
        const a = onBulb[i], b = onBulb[(i + 1) % onBulb.length];
        if (a === b) continue;
        const need = a.half + b.half + 1.35;
        const gap = Math.hypot(a.curb[0] - b.curb[0], a.curb[1] - b.curb[1]);
        if (gap >= need) continue;
        const push = (need - gap) / 2 + 0.05;
        nudgeCurb(a, bulb, -push);
        nudgeCurb(b, bulb, push);
      }
    }
  }
}

function nudgeCurb(plan: DrivePlan, bulb: Bulb, meters: number): void {
  const ang = Math.atan2(plan.curb[1] - bulb.z, plan.curb[0] - bulb.x) + meters / Math.max(bulb.r, 1);
  plan.curb = [bulb.x + Math.cos(ang) * bulb.r, bulb.z + Math.sin(ang) * bulb.r];
  plan.apron = [bulb.x + Math.cos(ang) * (bulb.r - 0.45), bulb.z + Math.sin(ang) * (bulb.r - 0.45)];
}

export function driveReachesCurb(plan: DrivePlan, roads: SuburbRoad[], bulbs: Bulb[]): boolean {
  const target = curbTarget(plan.edge, roads, bulbs);
  if (!target) return false;
  if (Math.hypot(plan.apron[0] - target.apron[0], plan.apron[1] - target.apron[1]) < 0.8
    && Math.hypot(plan.curb[0] - target.curb[0], plan.curb[1] - target.curb[1]) < 0.8) return true;
  // A cul-de-sac curb may slide along the bulb so neighbouring aprons stay apart.
  return bulbs.some((bulb) => Math.abs(Math.hypot(plan.curb[0] - bulb.x, plan.curb[1] - bulb.z) - bulb.r) < 0.35
    && Math.hypot(plan.curb[0] - target.curb[0], plan.curb[1] - target.curb[1]) < 4.2);
}

/** WallPen measures openings from the wall end; driveway plans measure from the wall start. */
export function facadeAlong(len: number, fromStart: number): number {
  return Math.max(0.7, Math.min(len - 0.7, len - fromStart));
}

export function bulbRing(bulb: Bulb, radius: number, segs = 36): XY[] {
  const ring: XY[] = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    ring.push([bulb.x + Math.cos(a) * radius, bulb.z + Math.sin(a) * radius]);
  }
  return ring;
}
