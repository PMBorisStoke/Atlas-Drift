import { finish, Mat, type Finish, type V2 } from "../render/mesh";
import type { Hero } from "./heroes";
import { redrawn, type Hole, type Plan } from "./kit";

/**
 * The Evergreen Cemetery gatehouse of 1855 with its later house and porch. Placed from the 2017 lidar; the road front
 * and the north side follow a National Park Service photograph. The cemetery side of the arch is assumed to match.
 */
const P = (hex: string) => finish(Mat.Plain, hex);
const BRICK = finish(Mat.Brick, "#b3633f"), RED = finish(Mat.Brick, "#9d5039"), STONE = finish(Mat.Ashlar, "#8b8680"), WHITE = P("#e9e7e0"), TIN = finish(Mat.Seam, "#b9bcba"), SLATE = finish(Mat.Slate, "#5f6360"), SIDING = finish(Mat.Clapboard, "#e6e5df"), GREEN = P("#2f5a45"), URN = P("#4c6b52"), DARK = P("#23251f");
const LOOK = { wall: BRICK, trim: WHITE, door: P("#4a3b2e"), lintel: "none" as const, panes: { across: 2, up: 1, down: 1 }, cornice: 0, winW: 0.6, winH: 1.7 };
const F = -7.9, BACK = -2.4;

function tower(p: Plan, u0: number, u1: number): void {
  const m = (u0 + u1) / 2, pair: Hole[] = [-0.45, 0.45].flatMap((d) => [{ at: m + d, y: 2.05, w: 0.58, h: 1.75 }, { at: m + d, y: 4.9, w: 0.55, h: 1.1 }]), side: Hole[] = [{ at: -4.6, y: 2.05, w: 0.6, h: 1.75 }, { at: -4.6, y: 4.8, w: 0.6, h: 1.5 }];
  p.block({ u: [u0, u1], v: [F, BACK], roof: [[F, 7.1], [BACK, 7.1]], cover: TIN, eave: 0, verge: 0, wall: BRICK, base: [1.15, STONE], open: { "-v": pair, "+v": pair, "+u": side, "-u": side } });
  const cv = (F + BACK) / 2, du = u1 - u0, dv = BACK - F;
  p.box(m, cv, 0, du + 0.14, 1.12, dv + 0.14, STONE, "");
  for (const [way, d] of [["-v", F], ["+v", BACK]] as const) {
    const o = d === F ? -1 : 1;
    for (const x of [-0.45, 0.45]) { p.disc(way, d + o * 0.03, m + x, 6, 0.36, WHITE, 0, Math.PI); p.disc(way, d + o * 0.05, m + x, 6, 0.25, P("#3b4146"), 0, Math.PI); }
    p.box(m, d, 4.72, 1.8, 0.16, 0.24, STONE, ""); p.box(m, d, 1.86, 1.6, 0.16, 0.2, STONE, "");
    // the raised brick border around the windows
    p.box(m, d, 6.42, du, 0.3, 0.16, BRICK, ""); for (const x of [u0 + 0.22, u1 - 0.22]) p.box(x, d, 1.12, 0.44, 5.4, 0.16, BRICK, "");
  }
  p.box(m, cv, 6.95, du + 0.2, 0.3, dv + 0.2, WHITE, ""); p.box(m, cv, 7.4, du + 0.85, 0.32, dv + 0.85, WHITE, ""); p.box(m, cv, 7.25, du + 0.3, 0.16, dv + 0.3, WHITE, "");
  if (p.near) for (const v of [F - 0.22, BACK + 0.22]) for (let i = 0; i <= 8; i++) p.box(u0 + (du * i) / 8, v, 7.16, 0.12, 0.24, 0.2, WHITE, "");
  p.hip(u0 - 0.42, u1 + 0.42, F - 0.42, BACK + 0.42, 7.72, 8.75, TIN);
}

export const GATEHOUSE: Hero = redrawn(145.4, 1125.5, 54.4, 55.4, LOOK, TIN, [[-3.7, 0.6, F, BACK, 8], [5.1, 9.4, F, BACK, 8], [-9.7, 0.6, -6.4, 4.7, 7], [-12.6, -5.3, 2.5, 5.6, 4], [-9.4, -3.7, -9.4, -6.4, 4]], (p) => {
  tower(p, -3.7, 0.6); tower(p, 5.1, 9.4);
  // the archway
  const a = 0.6, b = 5.1, mid = 2.85, r = 1.65, spring = 3.25, top = 7.1, bow: V2[] = Array.from({ length: 13 }, (_, i) => { const t = (i / 12) * Math.PI; return [mid - Math.cos(t) * r, spring + Math.sin(t) * r]; });
  const outline: V2[] = [[a, -2], [mid - r, -2], ...bow, [mid + r, -2], [b, -2], [b, top], [a, top]];
  for (const [way, d] of [["-v", F + 0.25], ["+v", BACK - 0.25]] as const) {
    const o = way === "-v" ? -1 : 1;
    p.wall(way, d, outline, BRICK);
    if (p.near) for (let i = 0; i < 12; i++) { const t = ((i + 0.5) / 12) * Math.PI; p.box(mid - Math.cos(t) * (r + 0.95), d, spring + Math.sin(t) * (r + 0.95) - 0.06, 0.16, 0.14, 0.14, BRICK, ""); }
    for (const [x, y] of [[mid - 1.6, 6.3], [mid + 1.6, 6.3], [mid, 7.55]]) { const e = y > 7 ? d + o * 0.13 : d; p.disc(way, e + o * 0.03, x, y, 0.34, DARK); p.disc(way, e + o * 0.05, x, y, 0.2, BRICK); }
  }
  p.tunnel([[mid - r, -1], ...bow, [mid + r, -1]], F + 0.25, BACK - 0.25, BRICK);
  const cv = (F + BACK) / 2, dv = BACK - F;
  p.box(mid, cv, top, b - a, 0.25, dv - 0.3, WHITE, "");
  for (const v of [F + 0.35, BACK - 0.35]) { p.box(mid, v, 7.1, 1.3, 1, 0.46, BRICK, ""); for (const x of [-0.72, 0.72]) p.box(mid + x, v, 7.1, 0.22, 1.05, 0.5, WHITE, ""); p.box(mid, v, 8.1, 1.7, 0.16, 0.6, WHITE, ""); }
  p.box(mid, F + 0.35, 8.26, 0.6, 0.2, 0.5, WHITE, ""); p.lathe(mid, F + 0.35, [[0.2, 8.46], [0.1, 8.62], [0.3, 9.05], [0.34, 9.2], [0.16, 9.35], [0.2, 9.45], [0, 9.75]], URN, 12);
  // the later house: red brick, low hipped roof
  const up = (at: number): Hole => ({ at, y: 4.75, w: 0.85, h: 1.75 });
  p.block({ u: [-9.7, 0.6], v: [-6.4, 2.6], roof: [[-6.4, 6.8], [2.6, 6.8]], eave: 0, verge: 0, wall: RED, open: { "-v": [up(-8), up(-5.2), { at: -5.6, y: 1.5, w: 2.4, h: 1.8 }, { at: -8.6, y: 1.25, w: 0.95, h: 2.1, kind: "door" }], "-u": [up(-4.6), up(-0.6), { at: -4.9, y: 2.3, w: 0.55, h: 1.1 }, { at: -0.8, y: 1.6, w: 1, h: 1.7 }], "+v": [up(-8)] } });
  p.box(-4.55, -1.9, 6.62, 10.5, 0.24, 9.3, WHITE, ""); p.hip(-10.1, 0.9, -6.8, 3, 6.86, 8, SLATE); p.chimney(-3.2, -2.4, 7, 9, 0.8, 0.8, RED);
  p.block({ u: [-5.3, 0.7], v: [BACK, 4.7], roof: [[BACK, 6.95], [4.7, 6.75]], cover: TIN, wall: SIDING, eave: 0.25, verge: 0.2, open: { "+v": [up(-4), up(-1), { at: -1, y: 1.6, w: 0.85, h: 1.6 }] } });
  p.block({ u: [-12.6, -5.3], v: [2.5, 5.6], roof: [[2.5, 4.3], [5.6, 4]], cover: TIN, wall: SIDING, eave: 0.2, open: { "-v": [{ at: -11.2, y: 1.3, w: 0.85, h: 2, kind: "door" }], "-u": [{ at: 4, y: 1.7, w: 0.8, h: 1.4 }], "+v": [{ at: -9, y: 1.7, w: 0.8, h: 1.4 }] } });
  // front porch, steps at the archway end
  const u0 = -9.4, u1 = -3.8, v0 = -9.4, v1 = -6.4, uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
  p.box(uc, vc, 1, u1 - u0, 0.22, v1 - v0, WHITE, ""); p.box(uc, vc + 0.1, -1, u1 - u0 - 0.3, 2, v1 - v0 - 0.3, GREEN, "");
  for (const u of [u0 + 0.25, uc, u1 - 0.25]) { p.box(u, v0 + 0.25, -1, 0.5, u === uc ? 2 : 3.1, 0.5, RED, ""); if (u !== uc) { p.box(u, v0 + 0.25, 2.1, 0.6, 0.12, 0.6, WHITE, ""); p.box(u, v0 + 0.25, 2.2, 0.34, 1.6, 0.34, WHITE, ""); } }
  p.rail(u0 + 0.5, v0 + 0.2, u1 - 0.5, v0 + 0.2, 1.2, 0.8, WHITE); p.rail(u0 + 0.2, v0 + 0.5, u0 + 0.2, v1, 1.2, 0.8, WHITE);
  p.box(uc, vc, 3.75, u1 - u0 + 0.1, 0.35, v1 - v0, WHITE, ""); p.box(uc, vc, 4.1, u1 - u0 + 0.9, 0.18, v1 - v0 + 0.7, WHITE, "");
  for (let i = 0; i < 4; i++) p.box(u1 + 0.15 + i * 0.3, -8.6, -1, 0.3, 2 - i * 0.2, 1.1, P("#a9a59c"), "");
});
