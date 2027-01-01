import type { Front } from "./fronts";
import { beam, linear } from "./sculpt";

/** The Sistine Chapel from outside: a tall, plain fortress of brick, 1473 to 1481, with six windows high up on each side, a walk for guards under its battlements and a low tiled roof.
 *  The outline is the mapped one. Heights and the brickwork are by eye. Front = the long north side; w runs outward from the middle line. */
const B = "b39a78", L = "c3ad8b", D = "97805f", T = "a7694a", G = "3a4350", S = "cdbf9f";
const HALF = 22.9, DEEP = 8.7, LOW = 10.7, EAVE = 27.2;
type Stop = [number, number, number, number, number, number];
export const CHAPEL_STOPS = (): Stop[] => [[-HALF, 0, HALF, 0, LOW, 30]];
export function chapel(f: Front): void {
  f.block(-HALF, HALF, -3, 15.5, -LOW, LOW, B); f.block(-HALF, HALF, 15, EAVE, -DEEP, DEEP, B);
  for (const s of [0, 2]) { const q = f.side(s); // both long sides
    // lean-to roof over the lower part
    for (let i = 0; i < 46; i++) beam(f.sink, q.at(-HALF + i + 0.5, 17, DEEP - 0.1), q.at(-HALF + i + 0.5, 15.5, LOW + 0.3), 1.02, linear(i % 2 ? T : "9d6144"));
    for (let i = 0; i < 7; i++) { const u = -20.3 + i * 6.76; q.block(u - 0.75, u + 0.75, -3, 14.2, LOW, LOW + 0.55, B); q.block(u - 0.85, u + 0.85, 14.2, 14.6, LOW, LOW + 0.65, L); q.block(u - 0.6, u + 0.6, 17, EAVE - 1.6, DEEP, DEEP + 0.3, B); }
    for (let i = 0; i < 6; i++) { const u = -16.9 + i * 6.76; q.hole(u, 2.9, 18.4, 24.6, DEEP + 0.02, [S, L, D, G], 1, 0.12); for (const x of [-0.35, 0.35]) q.block(u + x - 0.03, u + x + 0.03, 18.9, 23.9, DEEP + 0.05, DEEP + 0.1, "6d675a"); for (let k = 0; k < 6; k++) q.block(u - 0.9, u + 0.9, 19.3 + k * 0.72, 19.35 + k * 0.72, DEEP + 0.05, DEEP + 0.09, "6d675a"); q.hole(u, 1.5, 4.6, 7, LOW + 0.02, [S, D, G], 1, 0.16); q.hole(u, 1.3, 9.8, 12, LOW + 0.02, [S, D, G], 1, 0.16); }
    for (let h = 0.8; h < 15; h += 0.9) q.flat(-HALF, HALF, h, h + 0.035, LOW + 0.012, D); for (let h = 17.6; h < EAVE; h += 0.9) q.flat(-HALF, HALF, h, h + 0.035, DEEP + 0.012, D);
  }
  for (const s of [1, 3]) { const q = f.side(s); for (let h = 0.8; h < EAVE; h += 0.9) q.flat(-DEEP, DEEP, h, h + 0.035, HALF + 0.012, D); q.hole(0, 2.4, 19, 23.6, HALF + 0.02, [S, L, D, G], 1, 0.12); }
  // Guards' walk on brackets, then the battlements.
  for (let s = 0; s < 4; s++) { const q = f.side(s), long = s % 2 === 0, u = (long ? HALF : DEEP) + 0.75, w = long ? DEEP : HALF, n = Math.round((u * 2) / 1.25); for (let i = 0; i < n; i++) { const x = -u + ((i + 0.5) * u * 2) / n; q.block(x - 0.2, x + 0.2, EAVE - 1.5, EAVE - 0.3, w, w + 0.45, L); q.block(x - 0.2, x + 0.2, EAVE - 0.8, EAVE - 0.3, w + 0.4, w + 0.75, L); if (i % 2 === 0) q.block(x - 0.62, x + 0.62, EAVE + 1.1, EAVE + 2, w + 0.35, w + 0.75, B); } q.block(-u, u, EAVE - 0.3, EAVE + 1.1, w + 0.35, w + 0.75, B); q.block(-u, u, EAVE - 0.3, EAVE, w - 0.3, w + 0.8, L); }
  // Low roof of tiles inside the battlements.
  for (const s of [0, 2]) { const q = f.side(s); for (let i = 0; i < 46; i++) beam(f.sink, q.at(-HALF + i + 0.5, 31.6, -0.1), q.at(-HALF + i + 0.5, EAVE + 0.5, DEEP), 1.02, linear(i % 2 ? T : "9d6144")); }
  for (const s of [1, 3]) f.side(s).tri([[-DEEP, EAVE], [DEEP, EAVE], [0, 31.6]], HALF - 0.05, B);
}
