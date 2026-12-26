import { finish, Mat, type Finish, type V2 } from "../render/mesh";
import type { Hero } from "./heroes";
import { redrawn, type Hole, type Plan, type Way } from "./kit";

/**
 * Schmucker Hall, now the Seminary Ridge Museum: walls, roofs, chimneys and cupola placed from the 2017 lidar; bays,
 * stepped gables, dormers and the road front set by eye against a photograph (Stone Sentinels, for reference only).
 * The far side, with its portico, is assumed to repeat the front.
 */
const P = (hex: string) => finish(Mat.Plain, hex);
const BRICK = finish(Mat.Brick, "#a65f49"), STACK = finish(Mat.Brick, "#8a4a3a"), LIME = finish(Mat.Ashlar, "#aaa293"), WHITE = P("#eceae3"), CAP = P("#6b5348"), ROOF = finish(Mat.Slate, "#3a3c40"), COPPER = finish(Mat.Seam, "#86aa97"), DARK = P("#2b3036");
const LOOK = { wall: BRICK, trim: WHITE, door: WHITE, lintel: "stone" as const, lintelFinish: WHITE, panes: { across: 3, up: 2, down: 2 }, cornice: 0, winW: 1.15, winH: 2.2 };
const FLOORS = [2.9, 6.6, 10.2];
const bays = (ats: number[], from = 0): Hole[] => ats.flatMap((at) => [...FLOORS.slice(from).map((y) => ({ at, y, w: 1.12, h: y > 10 ? 2 : 2.25 })), { at, y: 0.4, w: 1.1, h: 0.95 }]);

type Step = [number, number, number];
/** A brick front rising above the roof in steps, each capped; seen from both sides. */
function crow(p: Plan, way: Way, d: number, steps: Step[], back: number, holes: Hole[]): void {
  const n = steps.length, k = way[0] === "+" ? 1 : -1, lo = steps[0][0], hi = steps[n - 1][1], line: V2[] = [];
  for (const [a, b, h] of [...steps].reverse()) line.push([b, h], [a, h]);
  const cut: V2[] = [[lo, 2], [hi, 2], ...line], other = ((k > 0 ? "-" : "+") + way[1]) as Way;
  p.wall(way, d, [[lo, -2.2], [hi, -2.2], [hi, 2], [lo, 2]], LIME, holes.filter((q) => q.y < 1.5));
  p.wall(way, d, cut, BRICK, holes.filter((q) => q.y > 1.5));
  p.wall(other, d - k * 0.45, [[lo, back], [hi, back], ...line], BRICK);
  steps.forEach(([a, b, h], i) => {
    const m = (a + b) / 2, w = b - a + 0.12;
    if (way[1] === "u") p.box(d - k * 0.22, m, h - 0.02, 0.62, 0.12, w, CAP, ""); else p.box(m, d - k * 0.22, h - 0.02, w, 0.12, 0.62, CAP, "");
    for (const [edge, side, next] of [[a, -1, steps[i - 1]?.[2] ?? back], [b, 1, steps[i + 1]?.[2] ?? back]] as const) if (next < h) {
      const c = d - k * 0.22, face = ((side > 0 ? "+" : "-") + (way[1] === "u" ? "v" : "u")) as Way;
      p.wall(face, edge, [[c - 0.22, next], [c + 0.22, next], [c + 0.22, h], [c - 0.22, h]], BRICK);
    }
  });
}

/** A half-round window: white frame, dark glass, spokes. */
function fan(p: Plan, way: Way, d: number, at: number, y: number, r: number, rays: number, glass: Finish = DARK): void {
  const o = way[0] === "+" ? 1 : -1;
  p.disc(way, d + o * 0.02, at, y - 0.12, r + 0.14, WHITE, 0, Math.PI); p.disc(way, d + o * 0.04, at, y, r, glass, 0, Math.PI);
  if (p.near) for (let i = 1; i < rays; i++) p.disc(way, d + o * 0.055, at, y, r, WHITE, (i / rays) * Math.PI - 0.025, (i / rays) * Math.PI + 0.025);
}

export const SEMINARY: Hero = redrawn(-1136.8, -136.2, 79.8, 43.6, LOOK, ROOF, [[-15.7, 17, -5.4, 8.6, 13], [-1.6, 3.4, -9.4, -5.4, 6], [-3.2, 4, 8.6, 11.4, 3.2]], (p) => {
  const V0 = -5.4, V1 = 8.6, ridge = 1.6, west = [-13, -8.8], east = [10.4, 14.6], mid = [-4.4, -1.9, 0.6, 3.1, 5.6];
  const sides = bays([...west, ...east]);
  p.block({ u: [-15.7, 17], v: [V0, V1], roof: [[V0, 12.95], [ridge, 15.75], [V1, 12.95]], wall: BRICK, base: [2, LIME], skip: ["+u", "-u"], eave: 0.35, verge: 0, open: { "+v": sides, "-v": sides } });
  for (const [a, b, v] of [[-15.6, -5.9, V1], [7.2, 16.9, V1], [-15.6, -5.9, V0], [7.2, 16.9, V0]]) p.box((a + b) / 2, v + (v > 0 ? 0.14 : -0.14), 12.5, b - a, 0.34, 0.3, WHITE, "");
  // end walls, stepped, with a pair of chimneys on each
  const half: Step[] = [[V0, -3.9, 13.9], [-3.9, -2.5, 14.8], [-2.5, -1.2, 15.8]], ends: Step[] = [...half, [-1.2, 4.4, 16.6], ...half.map(([a, b, h]): Step => [3.2 - b, 3.2 - a, h]).reverse()];
  for (const [way, d] of [["-u", -15.7], ["+u", 17]] as const) {
    crow(p, way, d, ends, 12.6, bays([-2.6, 1.6, 5.8])); fan(p, way, d, 1.6, 13.6, 0.7, 4);
    for (const v of [-0.5, 3.7]) p.chimney(d + (d > 0 ? -0.5 : 0.5), v, 14.5, 18.3, 0.95, 1.3, STACK);
  }
  // the centre: five bays under a stepped parapet, on both long sides
  const stage: Step[] = [[-5.9, -2.9, 15.3], [-2.9, -1.2, 16.1], [-1.2, 2.5, 16.9], [2.5, 4.2, 16.1], [4.2, 7.2, 15.3]];
  for (const [way, d] of [["+v", V1 + 0.3], ["-v", V0 - 0.3]] as const) {
    crow(p, way, d, stage, 13, [...bays(mid.filter((u) => u !== 0.6)), ...bays([0.6], 1).filter((q) => q.y > 1.5)]);
    fan(p, way, d, 0.65, 13.6, 1.05, 8); for (const u of [-2.3, 3.6]) fan(p, way, d, u, 13.6, 0.65, 1, P("#d9d6cd"));
    fan(p, way, d, 0.6, 4.95, 1.35, 9); p.wall(way, d + Math.sign(d) * 0.05, [[-0.85, 2.3], [2.05, 2.3], [2.05, 4.9], [-0.85, 4.9]], WHITE, [{ at: 0.6, y: 2.35, w: 1.15, h: 2.4, kind: "door" }, { at: -0.4, y: 3, w: 0.4, h: 1.7 }, { at: 1.6, y: 3, w: 0.4, h: 1.7 }]);
    for (const u of [-5.9, 7.2]) p.wall(u < 0 ? "-u" : "+u", u, d > 0 ? [[V1, -2.2], [d, -2.2], [d, 15.3], [V1, 15.3]] : [[d, -2.2], [V0, -2.2], [V0, 15.3], [d, 15.3]], BRICK);
  }
  p.block({ u: [-5.9, 7.2], v: [V0 + 0.1, V1 - 0.1], ridge: "v", roof: [[-5.9, 13.6], [0.65, 15.7], [7.2, 13.6]], wall: BRICK, from: 12.9, eave: 0, verge: 0 });
  for (const u of [-6.3, 7.7]) for (const [v, w] of [[4.4, 1.5], [-1.3, 1.5]]) p.chimney(u, v, 13, 18.1, 1.5, w, STACK);
  // dormers with an arched sash
  for (const u of [-10.7, 11.4]) for (const s of [1, -1]) {
    const f = s > 0 ? V1 - 1.2 : V0 + 1.2, way = s > 0 ? "+v" : "-v", b = f - s * 4.4;
    p.block({ u: [u - 0.95, u + 0.95], v: s > 0 ? [b, f] : [f, b], ridge: "v", roof: [[u - 0.95, 15.1], [u, 15.8], [u + 0.95, 15.1]], wall: ROOF, from: 12.8, eave: 0.2, verge: 0.2, skip: [way] });
    p.wall(way, f, [[u - 0.95, 13], [u + 0.95, 13], [u + 0.95, 15.1], [u, 15.8], [u - 0.95, 15.1]], WHITE, [{ at: u, y: 13.3, w: 0.95, h: 1.25 }]); fan(p, way, f, u, 14.55, 0.48, 3);
  }
  // front steps: a stone landing, then a flight down toward the right, white balustrades
  p.box(0.2, 10.2, -1, 6.4, 3, 2.7, LIME, ""); 
  for (let i = 0; i < 12; i++) p.box(3.4 + 0.16 + i * 0.32, 10.2, -1, 0.34, 2.85 - i * 0.165, 2.3, LIME, "");
  p.rail(-3, 11.5, 3.4, 11.5, 2, 0.95, WHITE); p.rail(-3, 8.95, -3, 11.5, 2, 0.95, WHITE);
  for (const v of [9.05, 11.4]) for (let i = 0; i < 6; i++) p.box(3.4 + 0.32 + i * 0.64, v, 1.85 - i * 0.33 - 0.33, 0.68, 1.15, 0.12, WHITE, "");
  for (const u of [-3, 3.4]) p.post(u, 11.5, 2, 3.1, 0.26, WHITE);
  // portico on the far side, seen only in the lidar
  p.box(0.9, -7.5, -1, 5, 3, 3.7, LIME, ""); for (const u of [-1.2, 3]) p.lathe(u, -8.9, [[0.24, 2], [0.2, 5.7]], WHITE, 12); p.box(0.9, -7.5, 5.7, 5.2, 0.7, 3.9, WHITE, "");
  for (let i = 0; i < 10; i++) p.box(0.9, -9.5 - i * 0.3, -1, 4.4, 2.8 - i * 0.2, 0.32, LIME, "");
  // open round cupola
  const cu = 0.6, cv = 0.9;
  p.box(cu, cv, 14.5, 5.4, 2.9, 5.4, ROOF, ""); p.lathe(cu, cv, [[2.45, 17.2], [2.45, 18], [2.6, 18.05], [2.6, 18.2], [0, 18.2]], WHITE, 20);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; p.lathe(cu + Math.cos(a) * 2.2, cv + Math.sin(a) * 2.2, [[0.2, 18.2], [0.17, 20.7]], WHITE, 8); }
  if (p.near) for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; p.post(cu + Math.cos(a) * 2.2, cv + Math.sin(a) * 2.2, 18.2, 19, 0.05, WHITE); }
  p.lathe(cu, cv, [[2.22, 18.95], [2.28, 18.95], [2.28, 19.05], [2.2, 19.05]], WHITE, 20);
  p.arcade(cu, cv, 2.33, 10, 20.6, 21.5, WHITE);
  p.lathe(cu, cv, [[2.33, 21.5], [2.7, 21.65], [2.7, 21.95], [2.4, 22]], WHITE, 24); p.lathe(cu, cv, [[0, 21.4], [2.2, 21.4]], WHITE, 20);
  p.lathe(cu, cv, [[2.45, 22], [2.3, 22.7], [1.85, 23.4], [1.1, 23.95], [0.3, 24.2], [0.25, 24.7], [0.38, 24.9], [0.25, 25.15], [0.1, 25.3], [0.04, 27.6], [0, 27.6]], COPPER, 20);
  p.box(cu, cv, 26.9, 0.7, 0.06, 0.06, DARK, "");
});
