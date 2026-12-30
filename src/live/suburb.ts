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
  /** Unit direction from the incoming street into the bulb. */
  dx?: number;
  dz?: number;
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
    .map((c) => ({ x: c.x, z: c.z, r: clampRadius(c.r && c.r > 6 ? c.r : 12.8) }));
  for (const road of streets) {
    if (road.kind !== "residential" && road.kind !== "living_street") continue;
    for (const end of [road.line[0], road.line[road.line.length - 1]]) {
      const junction = roads.some((other) => other !== road && DRIVEABLE.has(other.kind) && other.service !== "driveway" && closestOnLine(end[0], end[1], other.line).d < 2.4);
      if (junction) continue;
      if (bulbs.some((b) => Math.hypot(b.x - end[0], b.z - end[1]) < 8)) continue;
      bulbs.push({ x: end[0], z: end[1], r: clampRadius(Math.max(11.2, road.width * 1.7)) });
    }
  }
  for (const bulb of bulbs) {
    const approach = bulbApproach(bulb, roads);
    if (approach) { bulb.dx = approach.dir[0]; bulb.dz = approach.dir[1]; }
  }
  return bulbs;
}

/** Fit a turning bulb to pavement pixels. Falls back to the suburban default when the sample is weak. */
export function fitBulbFromPavement(
  bulb: Bulb,
  pavementAt: (x: number, z: number) => boolean,
): Bulb {
  const hits: XY[] = [];
  for (let z = bulb.z - 18; z <= bulb.z + 18; z += 0.9) {
    for (let x = bulb.x - 18; x <= bulb.x + 18; x += 0.9) {
      if ((x - bulb.x) ** 2 + (z - bulb.z) ** 2 > 18 * 18) continue;
      if (pavementAt(x, z)) hits.push([x, z]);
    }
  }
  if (hits.length < 36) return bulb;
  // Keep the blob connected to the mapped node so a nearby driveway is not mistaken for the bulb.
  const seed = hits.reduce((best, p) => Math.hypot(p[0] - bulb.x, p[1] - bulb.z) < Math.hypot(best[0] - bulb.x, best[1] - bulb.z) ? p : best, hits[0]);
  if (Math.hypot(seed[0] - bulb.x, seed[1] - bulb.z) > 5) return bulb;
  const blob = hits.filter((p) => Math.hypot(p[0] - seed[0], p[1] - seed[1]) < 16);
  if (blob.length < 36) return bulb;
  const cx = blob.reduce((n, p) => n + p[0], 0) / blob.length;
  const cz = blob.reduce((n, p) => n + p[1], 0) / blob.length;
  const radius = clampRadius(Math.sqrt(blob.length * 0.9 * 0.9 / Math.PI));
  let ox = cx - bulb.x, oz = cz - bulb.z;
  const off = Math.hypot(ox, oz);
  if (off > 4) { ox *= 4 / off; oz *= 4 / off; }
  return { ...bulb, x: bulb.x + ox, z: bulb.z + oz, r: radius };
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
  return { id: house.id, wall: picked.wall, garageAt: garage, doorAt: door, edge, curb: target.curb, apron: target.apron, half: 1.72 };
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

/** A quick test that settles most pairs: their middles are too far apart for the drives to come near each other. */
function farApart(a: DrivePlan, b: DrivePlan): boolean {
  const reach = (p: DrivePlan) => Math.hypot(p.apron[0] - p.edge[0], p.apron[1] - p.edge[1]) / 2 + p.half + 0.72;
  return Math.hypot(a.apron[0] + a.edge[0] - b.apron[0] - b.edge[0], a.apron[1] + a.edge[1] - b.apron[1] - b.edge[1]) / 2 - reach(a) - reach(b) > 0.36;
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
        if (farApart(plans[i], plans[j]) || driveGap(plans[i], plans[j]) >= 0.35) continue;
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
      if (farApart(plans[i], plans[j]) || driveGap(plans[i], plans[j]) >= 0.35) continue;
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

function clampRadius(r: number): number {
  return Math.max(7, Math.min(15, r));
}

function norm(x: number, z: number): XY {
  const L = Math.hypot(x, z) || 1;
  return [x / L, z / L];
}

/** Incoming street for a bulb, with a unit direction pointing into the turnaround. */
export function bulbApproach(bulb: Bulb, roads: SuburbRoad[]): { road: SuburbRoad; dir: XY; width: number } | null {
  let best: { road: SuburbRoad; dir: XY; width: number; d: number } | null = null;
  for (const road of roads) {
    if (!driveableRoad(road)) continue;
    const hit = closestOnLine(bulb.x, bulb.z, road.line);
    if (hit.d > Math.max(6, bulb.r)) continue;
    const end0 = road.line[0], end1 = road.line[road.line.length - 1];
    const atEnd = Math.min(Math.hypot(end0[0] - bulb.x, end0[1] - bulb.z), Math.hypot(end1[0] - bulb.x, end1[1] - bulb.z)) < bulb.r + 2.5;
    if (!atEnd && hit.d > 4.5) continue;
    const dir = norm(bulb.x - (bulb.x - hit.tx * 4), bulb.z - (bulb.z - hit.tz * 4));
    // Prefer the tangent that points from the road body into the bulb.
    const toward: XY = Math.hypot(end1[0] - bulb.x, end1[1] - bulb.z) < Math.hypot(end0[0] - bulb.x, end0[1] - bulb.z)
      ? norm(end1[0] - road.line[road.line.length - 2][0], end1[1] - road.line[road.line.length - 2][1])
      : norm(end0[0] - road.line[1][0], end0[1] - road.line[1][1]);
    const use = atEnd ? toward : dir;
    if (!best || hit.d < best.d) best = { road, dir: use, width: road.width, d: hit.d };
  }
  return best ? { road: best.road, dir: best.dir, width: best.width } : null;
}

function lineCircle(origin: XY, dir: XY, center: XY, radius: number): XY[] {
  const fx = origin[0] - center[0], fz = origin[1] - center[1];
  const b = 2 * (fx * dir[0] + fz * dir[1]);
  const c = fx * fx + fz * fz - radius * radius;
  const disc = b * b - 4 * c;
  if (disc < 0) return [];
  const s = Math.sqrt(disc);
  return [(-b - s) / 2, (-b + s) / 2].map((t) => [origin[0] + dir[0] * t, origin[1] + dir[1] * t] as XY);
}

function arcPoints(cx: number, cz: number, r: number, a0: number, a1: number, ccw: boolean, step = 0.28): XY[] {
  let sweep = a1 - a0;
  if (ccw) { while (sweep <= 0) sweep += Math.PI * 2; }
  else { while (sweep >= 0) sweep -= Math.PI * 2; }
  const n = Math.max(2, Math.ceil(Math.abs(sweep) * r / step));
  const pts: XY[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + sweep * (i / n);
    pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  return pts;
}

/** Shorter arc between two angles. Neck fillets must not take the long way around. */
function minorArc(cx: number, cz: number, r: number, a0: number, a1: number, step = 0.28): XY[] {
  let sweep = a1 - a0;
  while (sweep > Math.PI) sweep -= Math.PI * 2;
  while (sweep < -Math.PI) sweep += Math.PI * 2;
  const n = Math.max(2, Math.ceil(Math.abs(sweep) * r / step));
  const pts: XY[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + sweep * (i / n);
    pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  return pts;
}

export interface CuldesacShape {
  outline: XY[];
  curb: XY[];
  dir: XY;
  width: number;
}

/** One asphalt outline: straight street, reverse-curve neck fillets, then the bulb. */
const shapes = new WeakMap<SuburbRoad[], Map<string, CuldesacShape | null>>();
export function culdesacShape(bulb: Bulb, roads: SuburbRoad[]): CuldesacShape | null {
  let known = shapes.get(roads);
  if (!known) shapes.set(roads, (known = new Map()));
  const id = `${bulb.x},${bulb.z},${bulb.r}`;
  let shape = known.get(id);
  if (shape === undefined) known.set(id, (shape = makeCuldesac(bulb, roads)));
  return shape;
}

function makeCuldesac(bulb: Bulb, roads: SuburbRoad[]): CuldesacShape | null {
  const approach = bulbApproach(bulb, roads);
  if (!approach) return null;
  const dir = approach.dir;
  const w = Math.max(1.7, approach.width / 2);
  const R = bulb.r;
  if (R < w + 1.2) return null;
  const F = Math.max(4.2, Math.min(8.5, R - w + 0.8));
  const left: XY = [-dir[1], dir[0]];
  const fillets: { road: XY; bulb: XY; center: XY; side: number }[] = [];
  for (const side of [1, -1]) {
    const origin: XY = [bulb.x + left[0] * side * (w + F) - dir[0] * (R + F + 8), bulb.z + left[1] * side * (w + F) - dir[1] * (R + F + 8)];
    const hits = lineCircle(origin, dir, [bulb.x, bulb.z], R + F);
    if (!hits.length) return null;
    // Upstream centre: the hit farther back along the incoming street.
    hits.sort((a, b) => ((a[0] - bulb.x) * dir[0] + (a[1] - bulb.z) * dir[1]) - ((b[0] - bulb.x) * dir[0] + (b[1] - bulb.z) * dir[1]));
    const center = hits[0];
    const roadPt: XY = [center[0] - left[0] * side * F, center[1] - left[1] * side * F];
    const vx = center[0] - bulb.x, vz = center[1] - bulb.z, L = Math.hypot(vx, vz) || 1;
    const bulbPt: XY = [bulb.x + vx / L * R, bulb.z + vz / L * R];
    fillets.push({ road: roadPt, bulb: bulbPt, center, side });
  }
  const [Lft, Rgt] = fillets;
  const back = R + F + 6;
  const leftBack: XY = [Lft.road[0] - dir[0] * back, Lft.road[1] - dir[1] * back];
  const rightBack: XY = [Rgt.road[0] - dir[0] * back, Rgt.road[1] - dir[1] * back];
  const leftArc = minorArc(Lft.center[0], Lft.center[1], F, Math.atan2(Lft.road[1] - Lft.center[1], Lft.road[0] - Lft.center[0]), Math.atan2(Lft.bulb[1] - Lft.center[1], Lft.bulb[0] - Lft.center[0]));
  const rightArc = minorArc(Rgt.center[0], Rgt.center[1], F, Math.atan2(Rgt.bulb[1] - Rgt.center[1], Rgt.bulb[0] - Rgt.center[0]), Math.atan2(Rgt.road[1] - Rgt.center[1], Rgt.road[0] - Rgt.center[0]));
  const aL = Math.atan2(Lft.bulb[1] - bulb.z, Lft.bulb[0] - bulb.x);
  const aR = Math.atan2(Rgt.bulb[1] - bulb.z, Rgt.bulb[0] - bulb.x);
  // Keep the long arc around the back of the bulb, not the throat facing the street.
  const midA = (a0: number, a1: number, ccw: boolean) => {
    let sweep = a1 - a0;
    if (ccw) { while (sweep <= 0) sweep += Math.PI * 2; } else { while (sweep >= 0) sweep -= Math.PI * 2; }
    return a0 + sweep / 2;
  };
  const farCcw = Math.cos(midA(aL, aR, true)) * dir[0] + Math.sin(midA(aL, aR, true)) * dir[1];
  const bulbArc = arcPoints(bulb.x, bulb.z, R, aL, aR, farCcw >= 0);
  const curb = [...leftArc, ...bulbArc.slice(1), ...rightArc.slice(1)];
  const outline = [leftBack, ...curb, rightBack];
  return { outline, curb, dir, width: approach.width };
}

/** True where a street curb or sidewalk would cut across the cul-de-sac throat. */
export function inCuldesacThroat(x: number, z: number, bulb: Bulb, roads: SuburbRoad[]): boolean {
  const shape = culdesacShape(bulb, roads);
  const dir = shape?.dir ?? (bulb.dx != null && bulb.dz != null ? [bulb.dx, bulb.dz] as XY : null);
  if (!dir) return Math.hypot(x - bulb.x, z - bulb.z) < bulb.r + 0.4;
  const along = (x - bulb.x) * dir[0] + (z - bulb.z) * dir[1];
  const lat = Math.abs((x - bulb.x) * -dir[1] + (z - bulb.z) * dir[0]);
  const half = (shape?.width ?? 7.3) / 2;
  return along < bulb.r * 0.15 && along > -bulb.r - 1.5 && lat < half + 0.55;
}

export function bulbRing(bulb: Bulb, radius: number, segs = 36): XY[] {
  const ring: XY[] = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    ring.push([bulb.x + Math.cos(a) * radius, bulb.z + Math.sin(a) * radius]);
  }
  return ring;
}
