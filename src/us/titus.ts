import { ball, letters, limb, skin, type Put } from "./carve";
import { carved } from "./constantine";
import type { Sink, V } from "./sculpt";

/** What is carved on the Arch of Titus. The middle, of Greek marble, is of about the year 81; the plain outer parts are Valadier's of 1822, in paler travertine, and he left his columns without flutes.
 *  Overall sizes are published; places of the mouldings are measured by eye. The two reliefs in the passage show the known scenes with free, simple figures. */
const linear = (h: string): V => [0, 2, 4].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2 * 0.92) as V;
const MARBLE = linear("d9cdb6"), PALE = linear("e3dac8"), TRAV = linear("ddd6c8"), DARK = linear("a99c86"), INK = linear("5b5144");
const W = 6.75, D = 2.375, R = 2.68, SPRING = 8.3 - 2.68;
const EAST = ["SENATVS", "POPVLVSQVE ROMANVS", "DIVO TITO DIVI VESPASIANI F", "VESPASIANO AVGVSTO"];
const WEST = ["INSIGNE RELIGIONIS ATQVE ARTIS MONVMENTVM", "VETVSTATE FATISCENS", "PIVS SEPTIMVS PONTIFEX MAX", "NOVIS OPERIBVS PRISCVM EXEMPLAR IMITANTIBVS", "FVLCIRI SERVARIQVE IVSSIT", "ANNO SACRI PRINCIPATVS EIVS XXIV"];

export function titus(m: Sink, at: (u: number, y: number, w: number) => V, turned: (o: V, rows: [number, number][], c: V, n: number) => void, a: number): void {
  const ca = Math.cos(a), sa = Math.sin(a), T = 9.35;
  for (const s of [1, -1]) {
    // s = 1 looks east to the Colosseum, -1 west to the Forum.
    const put: Put = ([x, y, z]) => at(x * s, y, (D + z) * s), n: V = [-sa * s, 0, ca * s], { slab, ring, man, flat, frame } = carved(m, put, n);
    for (const [p, q] of [[-W, -R], [R, W]]) { slab(p, q, -1, 0.55, 0.42, TRAV); slab(p, q, 0.55, 0.75, 0.34, PALE); slab(p, q, 3.12, 3.24, 0.36, PALE); slab(p, q, 3.24, 3.42, 0.46, TRAV); slab(p, q, 0.75, 3.12, 0.24, TRAV); }
    // Blind windows between the columns, each with a little gable-less hood.
    for (const u of [-4.8, 4.8]) { flat([[u - 0.55, 4.75], [u + 0.55, 4.75], [u + 0.55, 6.55], [u - 0.55, 6.55]], 0.012, DARK); frame(u - 0.55, u + 0.55, 4.75, 6.55, 0.13, 0.08, PALE); slab(u - 0.8, u + 0.8, 6.7, 6.86, 0.2, PALE); slab(u - 0.76, u + 0.76, 4.5, 4.62, 0.15, PALE); flat([[u - 0.8, 7.25], [u + 0.8, 7.25], [u + 0.8, 8.35], [u - 0.8, 8.35]], 0.012, MARBLE); frame(u - 0.8, u + 0.8, 7.25, 8.35, 0.07, 0.05, PALE); }
    // The great arch: three bands, a scroll with a goddess for keystone, and the mouldings it springs from.
    ring(0, SPRING, R, R + 0.2, 0.1, PALE, 0, Math.PI); ring(0, SPRING, R + 0.2, R + 0.4, 0.14, MARBLE, 0, Math.PI); ring(0, SPRING, R + 0.4, R + 0.52, 0.22, PALE, 0, Math.PI);
    for (const q of [-1, 1]) { slab(q * R, q * (R + 0.66), SPRING - 0.42, SPRING - 0.12, 0.18, PALE); slab(q * R, q * (R + 0.7), SPRING - 0.12, SPRING, 0.25, PALE); }
    limb(m, put, [[0, 8.15, 0.28, 0.2], [0, 8.5, 0.36, 0.26], [0, 9, 0.5, 0.3], [0, 9.3, 0.46, 0.3]], PALE, 8); slab(-0.4, 0.4, 8.2, 9.35, 0.3, PALE); man(0, 8.36, 0.95, { w: 0.52, pole: s > 0 ? 1.05 : 0, arm: 0.5 });
    // Winged Victories on globes, with banner, wreath and palm.
    for (const q of [-1, 1]) {
      limb(m, put, [[q * 1.02, 8.98, 0.08, 0.09], [q * 1.42, 8.78, 0.11, 0.17], [q * 1.9, 8.42, 0.13, 0.22], [q * 2.32, 7.85, 0.12, 0.2], [q * 2.7, 7.2, 0.1, 0.12]], PALE, 9, (_, j) => (j % 2 ? 0.8 : 1)); ball(m, put, [q * 0.86, 9.1, 0.12], [0.13, 0.16, 0.14], PALE, 8, 5); ball(m, put, [q * 2.76, 6.98, 0.08], [0.17, 0.17, 0.12], MARBLE, 9, 5);
      for (const [e, f] of [[2.15, 9.12], [2.5, 8.9], [2.74, 8.6]]) limb(m, put, [[q * 1.45, 8.86, 0.06, 0.08], [q * (e - 0.4), f, 0.06, 0.12], [q * e, f - 0.12, 0.04, 0.03]], MARBLE, 5, (_, j) => (j % 2 ? 0.82 : 1));
      limb(m, put, [[q * 1.15, 8.9, 0.15, 0.05], [q * 0.72, 8.72, 0.17, 0.045], [q * 0.58, 8.86, 0.17, 0.04]], PALE, 5); limb(m, put, [[q * 0.6, 8.5, 0.14, 0.025], [q * 0.6, 9.2, 0.14, 0.025]], PALE, 4);
    }
    // The beam: three steps, a frieze with the procession of offerings over the arch, teeth, and the cornice.
    const beam = (u0: number, u1: number, w: number, c: V) => { slab(u0, u1, T, T + 0.17, w, c); slab(u0, u1, T + 0.17, T + 0.36, w + 0.03, c); slab(u0, u1, T + 0.36, T + 0.52, w + 0.1, PALE); slab(u0, u1, T + 0.52, T + 1.08, w - 0.02, c); slab(u0 - 0.04, u1 + 0.04, T + 1.08, T + 1.18, w + 0.08, PALE); for (let u = u0; u < u1 - 0.05; u += 0.2) slab(u, u + 0.12, T + 1.18, T + 1.33, w + 0.18, PALE, w); };
    beam(-W, W, 0.08, TRAV); beam(-3.95, 3.95, 0.5, MARBLE); for (const q of [-1, 1]) beam(Math.min(q * 5.62, q * 6.62), Math.max(q * 5.62, q * 6.62), 0.5, TRAV);
    for (const [p, q, w, c] of [[-W - 0.3, W + 0.3, 0.42, TRAV], [-4.3, 4.3, 0.92, MARBLE], [5.3, 7.1, 0.92, TRAV], [-7.1, -5.3, 0.92, TRAV]] as [number, number, number, V][]) { slab(p, q, T + 1.33, T + 1.5, w, c); slab(p - 0.05, q + 0.05, T + 1.5, T + 1.66, w + 0.12, PALE); for (let u = p + 0.1; u < q - 0.15; u += 0.42) slab(u, u + 0.2, T + 1.2, T + 1.33, w - 0.08, PALE, 0.4); }
    if (s > 0) for (let i = 0; i < 25; i++) { const x = -3.7 + i * 0.308; if (i % 6 === 3) { limb(m, put, [[x - 0.16, T + 0.75, 0.52, 0.07], [x + 0.06, T + 0.77, 0.52, 0.085], [x + 0.2, T + 0.85, 0.52, 0.05]], PALE, 6); for (const k of [-0.12, 0.08]) limb(m, put, [[x + k, T + 0.72, 0.52, 0.025], [x + k, T + 0.54, 0.52, 0.02]], PALE, 4); } else man(x, T + 0.54, 0.5, { w: 0.49, arm: (i * 0.37) % 1 }); }
    // Half columns: the inner two old and fluted, Valadier's at the corners plain.
    for (const u of [-6.12, -3.45, 3.45, 6.12]) {
      const old = Math.abs(u) < 5, c = old ? MARBLE : TRAV, w = 0.22, o = put([u, 0, w]); slab(u - 0.52, u + 0.52, -1, 0.6, w + 0.62, TRAV); slab(u - 0.44, u + 0.44, 0.6, 3.14, w + 0.5, c); slab(u - 0.52, u + 0.52, 3.14, 3.42, w + 0.6, PALE); slab(u - 0.46, u + 0.46, 3.42, 3.56, w + 0.46, PALE);
      turned(o, [[0.44, 3.56], [0.46, 3.66], [0.38, 3.74], [0.42, 3.82], [0.34, 3.9]], PALE, 14);
      const K = old ? 40 : 18, rows = [3.9, 5.2, 7, 8.52].map((y, i) => Array.from({ length: K }, (_, j): V => { const t = (j / K) * Math.PI * 2, r = [0.33, 0.33, 0.315, 0.285][i] * (old && j % 2 ? 0.9 : 1); return [u + Math.cos(t) * r, y, w + Math.sin(t) * r]; })); skin(m, put, rows, c, (_, j) => (old && j % 2 ? 0.66 : 1));
      turned(o, [[0.3, 8.52], [0.34, 8.57], [0.3, 8.62], [0.32, 8.95], [0.44, 9.22]], PALE, 12);
      for (const [y, h, r, k] of [[8.63, 0.3, 0.31, 0], [8.84, 0.3, 0.33, 0.5]]) for (let i = 0; i < 8; i++) { const t = ((i + k) / 8) * Math.PI * 2, x = Math.cos(t), z = Math.sin(t); limb(m, put, [[u + x * r, y, w + z * r, 0.08], [u + x * (r + 0.03), y + h * 0.7, w + z * (r + 0.03), 0.075], [u + x * (r + 0.12), y + h, w + z * (r + 0.12), 0.03]], PALE, 5); }
      for (const q of [-1, 1]) ball(m, put, [u + q * 0.4, 9.15, w + 0.36], [0.11, 0.11, 0.11], PALE, 8, 5); slab(u - 0.46, u + 0.46, 9.24, T, w + 0.42, PALE);
    }
    // The attic and its words: the senate's on the east, Pius VII's on the west.
    slab(-W + 0.1, W - 0.1, 11.4, 11.7, -0.05, TRAV); slab(-4.1, 4.1, 11.5, 14.85, 0.12, MARBLE); frame(-3.65, 3.65, 11.95, 14.45, 0.14, 0.2, PALE); slab(-W, W, 14.8, 14.95, 0.05, PALE);
    const T1 = s > 0 ? EAST : WEST, big = s > 0 ? [0.52, 0.42, 0.42, 0.42] : [0.24, 0.24, 0.3, 0.24, 0.24, 0.24], gap = s > 0 ? 0.58 : 0.385; T1.forEach((t, i) => letters(m, (u, v) => put([u, v, 0.135]), n, t, 0, (s > 0 ? 13.78 : 14.12) - i * gap, big[i], 7, INK));
    // In the passage. North: Titus in his chariot, crowned by Victory. South: the table, the trumpets and the seven-armed lamp from the Temple in Jerusalem, carried to the gate. Both walk toward the Forum.
    const wall: Put = ([x, y, z]) => at(s * (R - z), y, s * x), nn: V = [-ca * s, 0, -sa * s], P = carved(m, wall, nn), y0 = 3.35, y1 = 5.35, f = 1.92;
    P.flat([[-f, y0], [f, y0], [f, y1], [-f, y1]], 0.012, DARK); P.frame(-f, f, y0, y1, 0.14, 0.16, PALE); P.slab(-D, D, SPRING - 0.2, SPRING, 0.16, PALE); P.slab(-D, D, 2.95, 3.12, 0.1, PALE); P.slab(-D, D, -1, 0.5, 0.12, MARBLE);
    if (s > 0) { // looking north: they go left
      for (let i = 0; i < 9; i++) limb(m, wall, [[-1.7 + i * 0.36, y0 + 0.9, 0.03, 0.03], [-1.55 + i * 0.36, y1 - 0.08, 0.03, 0.035]], MARBLE, 4);
      for (let i = 0; i < 4; i++) P.horse(-0.72 + i * 0.13, y0 + 0.06 + i * 0.05, 1.02, -1); P.man(-1.6, y0 + 0.02, 1.5, { w: 0.18, arm: 0.6 });
      P.slab(0.5, 1.42, y0 + 0.5, y0 + 1.02, 0.34, PALE); P.ring(0.98, y0 + 0.36, 0.28, 0.36, 0.42, PALE); P.ring(0.98, y0 + 0.36, 0, 0.07, 0.44, PALE); for (let i = 0; i < 4; i++) { const t = (i * Math.PI) / 4; limb(m, wall, [[0.98 - Math.cos(t) * 0.3, y0 + 0.36 - Math.sin(t) * 0.3, 0.4, 0.02], [0.98 + Math.cos(t) * 0.3, y0 + 0.36 + Math.sin(t) * 0.3, 0.4, 0.02]], PALE, 4); }
      P.man(0.88, y0 + 0.62, 1.28, { w: 0.16, arm: 0.5 }); P.man(1.3, y0 + 0.66, 1.26, { w: 0.08, arm: 1 }); limb(m, wall, [[1.36, y0 + 1.55, 0.06, 0.07], [1.62, y0 + 1.86, 0.06, 0.1], [1.78, y0 + 1.5, 0.05, 0.03]], MARBLE, 5); P.man(1.7, y0 + 0.02, 1.4, { w: 0.1, arm: 0.2 }); P.man(0.28, y0 + 0.02, 1.36, { w: 0.24, arm: 0.1 });
    } else { // looking south: they go right
      for (let i = 0; i < 11; i++) { const x = -1.72 + i * 0.275; P.man(x, y0 + 0.02 + (i % 2) * 0.05, 1.2, { kind: "soldier", arm: 0.7, lean: 0.09, step: 1, w: 0.03 + (i % 2) * 0.1 }); }
      // The lamp: a stepped base on its litter, a stem, and three pairs of arms rising to one height.
      const x = -0.52, b = y0 + 0.98; P.slab(x - 0.62, x + 0.62, b - 0.05, b + 0.02, 0.32, MARBLE); P.slab(x - 0.3, x + 0.3, b + 0.02, b + 0.14, 0.32, PALE, 0.08); P.slab(x - 0.2, x + 0.2, b + 0.14, b + 0.24, 0.3, PALE, 0.1); limb(m, wall, [[x, b + 0.2, 0.2, 0.045], [x, b + 0.84, 0.2, 0.035]], PALE, 7);
      for (const r of [0.14, 0.27, 0.4]) for (const q of [-1, 1]) limb(m, wall, Array.from({ length: 6 }, (_, i): [number, number, number, number] => { const t = (i / 5) * (Math.PI / 2); return [x + q * Math.sin(t) * r, b + 0.8 - Math.cos(t) * r, 0.2, 0.027]; }), PALE, 6); for (const r of [-0.4, -0.27, -0.14, 0, 0.14, 0.27, 0.4]) ball(m, wall, [x + r, b + 0.85, 0.2], [0.05, 0.045, 0.05], PALE, 7, 4);
      // The table with two trumpets crossed before it, and name boards on poles.
      P.slab(0.42, 1.02, b + 0.02, b + 0.1, 0.3, PALE, 0.06); P.slab(0.46, 0.98, b + 0.42, b + 0.5, 0.3, PALE, 0.06); for (const q of [0.48, 0.9]) P.slab(q, q + 0.07, b + 0.1, b + 0.42, 0.28, PALE, 0.08); for (const q of [-1, 1]) limb(m, wall, [[0.72 - q * 0.3, b + 0.06, 0.33, 0.018], [0.72 + q * 0.26, b + 0.72, 0.33, 0.025], [0.72 + q * 0.31, b + 0.8, 0.33, 0.055]], PALE, 6);
      for (const q of [-1.45, 0.12, 1.12]) { limb(m, wall, [[q, y0 + 0.7, 0.1, 0.018], [q, y1 - 0.4, 0.1, 0.018]], PALE, 4); P.slab(q - 0.22, q + 0.22, y1 - 0.42, y1 - 0.14, 0.14, PALE, 0.08); }
      // The gate they pass through, seen aslant.
      P.slab(1.36, 1.5, y0, y0 + 1.35, 0.16, PALE); P.ring(1.68, y0 + 1.35, 0.18, 0.32, 0.16, PALE, 0, Math.PI); P.slab(1.32, 1.92, y0 + 1.66, y0 + 1.76, 0.18, PALE); for (let i = 0; i < 2; i++) P.horse(1.5 + i * 0.22, y0 + 1.77, 0.2, 1);
    }
  }
  // The vault: sunk squares with a rose in each, and in the middle the emperor carried up by an eagle.
  const N = 11, M = 7; for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const mid = (Math.PI * (i + 0.5)) / N, z = -D + (2 * D * (j + 0.5)) / M, h = (Math.PI * R) / N / 2, d = D / M, up: Put = ([x, y, q]) => { const t = mid - x / R, r = R - q; return at(Math.cos(t) * r, SPRING + Math.sin(t) * r, z + y); }, face = [-Math.cos(mid) * ca, -Math.sin(mid), -Math.cos(mid) * sa] as V;
    const C = carved(m, up, face); if (i === 5 && j > 1 && j < 5) { if (j === 3) { C.frame(-h * 0.9, h * 0.9, -d * 2.7, d * 2.7, 0.06, 0.1, PALE); C.flat([[-h * 0.88, -d * 2.7], [h * 0.88, -d * 2.7], [h * 0.88, d * 2.7], [-h * 0.88, d * 2.7]], 0.02, DARK); C.man(0, -0.35, 0.95, { w: 0.08, arm: 0.6 }); for (const q of [-1, 1]) limb(m, up, [[q * 0.03, -0.4, 0.06, 0.09], [q * 0.2, -0.24, 0.06, 0.1], [q * 0.3, -0.02, 0.05, 0.03]], MARBLE, 5); } continue; }
    C.flat([[-h * 0.72, -d * 0.74], [h * 0.72, -d * 0.74], [h * 0.72, d * 0.74], [-h * 0.72, d * 0.74]], 0.012, DARK); C.frame(-h * 0.72, h * 0.72, -d * 0.74, d * 0.74, 0.07, 0.09, PALE); for (let k = 0; k < 5; k++) { const t = (k / 5) * Math.PI * 2; ball(m, up, [Math.cos(t) * 0.09, Math.sin(t) * 0.09, 0.03], [0.07, 0.07, 0.04], PALE, 5, 3); } ball(m, up, [0, 0, 0.06], [0.05, 0.05, 0.04], MARBLE, 5, 3);
  }
}
