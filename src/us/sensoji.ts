import type { Front } from "./fronts";
import { lantern, pagoda, roof, storey, STYLES } from "./eaves";
import { beam, linear } from "./sculpt";

/** The two gates and the pagoda of Senso-ji in Asakusa. Heights, widths, lanterns and sandals as published by the temple and the city: Kaminarimon 11.7 m high and 11.4 m wide with a lantern of 3.9 m,
 *  Hozomon 22.7 m high, 21 m wide and 8 m deep, the pagoda 48.3 m on its five metre base. By eye: posts, beams, and the guardians, who stand in full robes. */
type Stop = [number, number, number, number, number, number];
const S = STYLES.red, RED = S.post, DARK = "2b2320", GOLD = "c9a04a", STONE = "b8b3a7";
const at = (f: Front) => (u: number, y: number, w: number) => f.at(u, y, w);
const post = (u: number, w: number, r: number, h: number): Stop => [u - 0.02, w, u + 0.02, w, r, h];
/** A guardian in robes, one arm raised, on a rock. */
function guard(f: Front, u: number, w: number, y: number, h: number, c: string, arm: number): void {
  f.body(u, w, [[h * 0.3, y], [h * 0.26, y + h * 0.1], [0, y + h * 0.1]], "6d675c", 7); f.body(u, w, [[h * 0.15, y + h * 0.1], [h * 0.2, y + h * 0.2], [h * 0.12, y + h * 0.5], [h * 0.17, y + h * 0.74], [h * 0.07, y + h * 0.82], [0, y + h * 0.83]], c, 10); f.body(u, w, [[h * 0.05, y + h * 0.8], [h * 0.085, y + h * 0.86], [h * 0.085, y + h * 0.92], [h * 0.04, y + h * 0.98], [0, y + h]], "a86a48", 9);
  const k = linear(c), p = (x: number, e: number, o: number) => f.at(u + x * h, y + e * h, w + o * h); beam(f.sink, p(0.14 * arm, 0.7, 0), p(0.27 * arm, 0.82, 0.06), h * 0.07, k); beam(f.sink, p(0.27 * arm, 0.82, 0.06), p(0.24 * arm, 0.98, 0.08), h * 0.055, k); beam(f.sink, p(-0.14 * arm, 0.7, 0), p(-0.25 * arm, 0.52, 0.06), h * 0.07, k);
  for (let i = -2; i <= 2; i++) beam(f.sink, p(i * 0.05, 0.5, 0.11), p(i * 0.085, 0.16, 0.17), h * 0.025, linear("d9b65c")); f.block(u - h * 0.13, u + h * 0.13, y + h * 0.47, y + h * 0.52, w - h * 0.1, w + h * 0.135, "d9b65c");
}
const cage = (f: Front, u0: number, u1: number, w: number, y0: number, y1: number): void => { const n = Math.round((u1 - u0) / 0.3); for (let i = 1; i < n; i++) { const u = u0 + ((u1 - u0) * i) / n; f.block(u - 0.035, u + 0.035, y0, y1, w - 0.035, w + 0.035, RED); } for (const t of [0, 0.5, 1]) f.block(u0, u1, y0 + (y1 - y0) * t - 0.06, y0 + (y1 - y0) * t + 0.06, w - 0.05, w + 0.05, RED); };

export function kaminari(f: Front): void {
  const A = 5.35, B = 3.2, x = [-A, -2.35, 2.35, A];
  f.block(-7, 7, -0.6, 0.12, -4.6, 4.6, STONE);
  for (const u of x) for (const w of [-B, 0, B]) { f.column(u, w, 0.1, 5.5, 0.36, RED, 14); f.body(u, w, [[0.55, 0.1], [0.5, 0.34], [0.36, 0.36]], STONE, 14); }
  for (const w of [-B, B]) { f.block(-A - 0.7, A + 0.7, 5, 5.5, w - 0.2, w + 0.2, RED); f.block(-A - 0.5, A + 0.5, 4.25, 4.5, w - 0.14, w + 0.14, RED); } for (const u of x) for (const y of [4.4, 5.25]) f.block(u - 0.16, u + 0.16, y - 0.2, y + 0.2, -B - 0.6, B + 0.6, RED);
  // White plaster closes the side bays at the back and between them and the way through.
  for (const s of [-1, 1]) { const a = s < 0 ? -A : 2.35, b = s < 0 ? -2.35 : A; f.block(a, b, 0.1, 5, -0.12, 0.12, S.wall); for (const u of [a, b]) f.block(u - 0.08, u + 0.08, 0.1, 5, -B, B, S.wall); for (const w of [B, -B]) cage(f, a + 0.3, b - 0.3, w, 0.5, 4.2); guard(f, (a + b) / 2, 1.5, 0.3, 3.1, s > 0 ? "3f7f68" : "a3402c", s); const q = f.side(2); guard(q, (a + b) / 2, 1.5, 0.3, 2.9, s > 0 ? "3b6a8c" : "8c6a2f", -s); }
  f.block(-A - 0.5, A + 0.5, 5.5, 6.7, -B + 0.1, B - 0.1, S.wall); for (let k = 0; k < 4; k++) { const g = f.side(k), [l, d] = k % 2 ? [B, A] : [A, B]; for (let u = -l; u <= l + 0.01; u += l / (k % 2 ? 3 : 6)) for (let j = 0; j < 3; j++) g.block(u - 0.14 - j * 0.14, u + 0.14 + j * 0.14, 5.5 + j * 0.36, 5.5 + j * 0.36 + 0.26, d - 0.2, d + 0.2 + j * 0.36, j === 1 ? GOLD : RED); }
  roof(f.sink, at(f), { a: 8.9, b: 6.2, aw: A, bw: B, e: 6.9, rise: 3.9, kind: "gable", fine: true }, S);
  lantern(f, 0, 0.9, 1.75, 3.9, 1.65, "雷門");
  for (const s of [-1, 1]) f.body(s * 3.85, 4.2, [[0.05, 4.5], [0.28, 4.45], [0.34, 4.1], [0.34, 3.5], [0.28, 3.2], [0.05, 3.15]], "c0281c", 12);
}
export const KAMI_STOPS = (): Stop[] => [-1, 1].flatMap((s): Stop[] => { const a = s * 2.35, b = s * 5.35; return [[a, -3.2, a, 3.2, 0.4, 5], [b, -3.2, b, 3.2, 0.4, 5], [a, 3.2, b, 3.2, 0.3, 5], [a, -3.2, b, -3.2, 0.3, 5]]; });

export function hozo(f: Front): void {
  const x = [-10.3, -6.4, -2.5, 2.5, 6.4, 10.3], B = 4, E = 7.9;
  f.block(-12.2, 12.2, -0.6, 0.14, -5.6, 5.6, STONE);
  for (const u of x) for (const w of [-B, 0, B]) { f.column(u, w, 0.1, 6.5, 0.44, RED, 14); f.body(u, w, [[0.66, 0.1], [0.6, 0.4], [0.44, 0.42]], STONE, 14); }
  for (const w of [-B, 0, B]) { f.block(-11, 11, 6, 6.5, w - 0.22, w + 0.22, RED); if (w) f.block(-10.8, 10.8, 5.1, 5.4, w - 0.16, w + 0.16, RED); } for (const u of x) f.block(u - 0.2, u + 0.2, 6, 6.5, -B - 0.6, B + 0.6, RED);
  f.block(-10.5, 10.5, 6.5, 8, -B, B, S.wall);
  for (const s of [-1, 1]) { const a = Math.min(s * 6.4, s * 10.3), b = Math.max(s * 6.4, s * 10.3); for (const u of [a, b]) f.block(u - 0.1, u + 0.1, 0.1, 6, -B, B, S.wall); f.block(a, b, 0.1, 6, -B, -B + 0.2, S.wall); cage(f, a + 0.35, b - 0.35, B, 0.5, 5); guard(f, s * 8.35, 1.6, 0.4, 5.2, s > 0 ? "a9502f" : "96432c", s);
    // Straw sandals, 4.5 m high, hang on the side toward the main hall.
    const q = f.side(2), straw = "c7a866", p = -s * 8.35; for (let i = 0; i < 12; i++) { const y = 1 + i * 0.37, t = (i + 0.5) / 6 - 1, h = 0.95 * Math.sqrt(Math.max(0.12, 1 - t ** 4)) * (1 - 0.08 * t); q.block(p - h, p + h, y, y + 0.35, B + 0.1, B + 0.42 - (i % 2) * 0.05, i % 2 ? straw : "b99856"); } for (const e of [-1, 1]) beam(f.sink, q.at(p, 4.5, B + 0.5), q.at(p + e * 0.9, 2.6, B + 0.5), 0.24, linear("b08d48")); }
  for (let k = 0; k < 4; k++) { const g = f.side(k), [l, d, n] = k % 2 ? [B, 10.3, 4] : [10.3, B, 10]; for (let i = 0; i <= n; i++) { const u = -l + (i * 2 * l) / n; for (let j = 0; j < 3; j++) g.block(u - 0.18 - j * 0.18, u + 0.18 + j * 0.18, 6.5 + j * 0.46, 6.84 + j * 0.46, d - 0.2, d + 0.25 + j * 0.5, j === 1 ? GOLD : RED); } }
  roof(f.sink, at(f), { a: 14.6, b: 8.2, aw: 10.4, bw: B, e: E, rise: 2.5, kind: "skirt", ai: 9.9, bi: 3.7, fine: true }, S);
  storey(f, 9.4, 3.3, 10.9, 15.3, S, { doors: "front", bay: 3.6, rail: 1.1, fine: true });
  roof(f.sink, at(f), { a: 14.9, b: 8.6, aw: 9.4, bw: 3.3, e: 15.2, rise: 6.1, fine: true }, S);
  lantern(f, 0, 1.2, 1.9, 3.75, 1.35, "小舟町");
  for (const s of [-1, 1]) { const u = s * 4.45; f.body(u, 1.2, [[0.1, 5.9], [0.1, 5.1], [0.9, 4.9], [0.55, 4.65], [0.62, 4.5], [0.62, 3.1], [0.75, 2.95], [0.5, 2.6], [0.1, 2.5]], "4b5a44", 12); for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2; f.block(u + Math.cos(t) * 0.6 - 0.12, u + Math.cos(t) * 0.6 + 0.12, 3.3, 4.3, 1.2 + Math.sin(t) * 0.6 - 0.12, 1.2 + Math.sin(t) * 0.6 + 0.12, GOLD); } }
  void DARK;
}
export const HOZO_STOPS = (): Stop[] => [...[-1, 1].flatMap((s): Stop[] => { const a = s * 6.4, b = s * 10.3; return [[a, -4, a, 4, 0.45, 6], [b, -4, b, 4, 0.45, 6], [a, 4, b, 4, 0.3, 6], [a, -4, b, -4, 0.45, 6]]; }), ...[-2.5, 2.5].flatMap((u) => [-4, 0, 4].map((w) => post(u, w, 0.46, 6)))];

export function tower5(f: Front): void {
  f.block(-8.9, 8.9, -1, 4.6, -8.9, 8.9, S.wall); for (let k = 0; k < 4; k++) { const g = f.side(k); for (let i = 0; i < 6; i++) { const u = -8.75 + i * 3.5; g.block(u - 0.2, u + 0.2, 0, 4.6, 8.8, 9.05, RED); } for (const y of [0.3, 3.9]) g.block(-8.9, 8.9, y - 0.15, y + 0.15, 8.8, 9.02, RED); for (let i = 0; i < 5; i++) { const u = -7 + i * 3.5; g.flat(u - 0.9, u + 0.9, 1.2, 3.4, 8.93, "3b4a44"); for (let j = -3; j <= 3; j++) g.flat(u + j * 0.28 - 0.05, u + j * 0.28 + 0.05, 1.2, 3.4, 8.96, "4f7a68"); } }
  f.block(-9.4, 9.4, 4.6, 5, -9.4, 9.4, STONE); for (let k = 0; k < 4; k++) { const g = f.side(k); g.block(-9.3, 9.3, 5.9, 6.05, 9.1, 9.25, RED); g.row(17, -9.2, 9.2, (u) => g.block(u - 0.07, u + 0.07, 5, 5.95, 9.1, 9.24, RED)); }
  pagoda(f, 8.1, 5, 5, 53.3, S, true, 0.3);
}
export const TOWER5_STOPS = (): Stop[] => [[-8.9, -8.9, 8.9, -8.9, 0.1, 30], [8.9, -8.9, 8.9, 8.9, 0.1, 30], [8.9, 8.9, -8.9, 8.9, 0.1, 30], [-8.9, 8.9, -8.9, -8.9, 0.1, 30]];
