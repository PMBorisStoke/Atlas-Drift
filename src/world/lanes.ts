/** A street as the car knows it. */
export interface Way { name: string; line: ArrayLike<number>; half: number; rank: number; oneway: boolean; /** usual speed, metres a second */ pace: number }
export interface Near { x: number; z: number; dir: number; name: string; half: number; d: number; oneway: boolean }
export interface Lane { /** direction of the street, in radians */ dir: number; /** metres to steer right to be in lane */ off: number; name: string; pace: number }

/** Which side of the road traffic keeps to: 1 right, -1 left. */
export let hand = 1;
export const setHand = (left: boolean): void => { hand = left ? -1 : 1; };

/** The closest street to a point, or `best` when that is closer. */
export function closest(ways: Way[], x: number, z: number, reach: number, named: boolean, best: Near | null = null): Near | null {
  for (const r of ways) {
    if (named && !r.name || !r.rank && !named && best) continue;
    for (let i = 2; i < r.line.length; i += 2) {
      const ax = r.line[i - 2], az = r.line[i - 1], dx = r.line[i] - ax, dz = r.line[i + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < reach && (!best || d < best.d)) best = { x: ax + dx * t, z: az + dz * t, dir: Math.atan2(dx, -dz), name: r.name, half: r.half, d, oneway: r.oneway };
    }
  }
  return best;
}
/** The lane to keep to when heading a certain way: among streets close by, the one that runs most nearly straight on. */
export function laneOf(ways: Way[], x: number, z: number, wish: number, keep = "", sofar: { lane: Lane | null; score: number } = { lane: null, score: 14 }): typeof sofar {
  for (const r of ways) for (let i = 2; i < r.line.length; i += 2) {
    const ax = r.line[i - 2], az = r.line[i - 1], dx = r.line[i] - ax, dz = r.line[i + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), qx = x - ax - dx * t, qz = z - az - dz * t, d = Math.hypot(qx, qz);
    if (d > r.half + 3) continue;
    let dir = Math.atan2(dx, -dz), e = Math.atan2(Math.sin(dir - wish), Math.cos(dir - wish));
    if (Math.abs(e) > Math.PI / 2 && !r.oneway) { dir += Math.PI; e = Math.atan2(Math.sin(dir - wish), Math.cos(dir - wish)); }
    // Side roads and driveways only when nothing better leads on, and the same street before another.
    const q = d * 0.6 + Math.abs(e) * 14 + (r.rank ? 0 : 4) - (keep && r.name === keep ? 4 : 0);
    if (q >= sofar.score) continue;
    const side = qx * Math.cos(dir) + qz * Math.sin(dir), lanes = r.oneway ? Math.max(1, Math.round((r.half * 2 - 1) / 3.6)) : 1, w = r.half * 2 / lanes;
    const want = r.oneway ? -r.half + w * (0.5 + Math.max(0, Math.min(lanes - 1, Math.floor((side + r.half) / w)))) : hand * Math.min(r.half * 0.5, r.half - 1.2);
    sofar = { score: q, lane: { dir, off: want - side, name: r.name, pace: r.pace } };
  }
  return sofar;
}
