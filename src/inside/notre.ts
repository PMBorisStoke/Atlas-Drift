import { Look, type Build, type Plan, type V } from "./hall";
import { bar, disc, figure, great, mid, pews, pier, rose, shafts, storey, vault, type Hole, type Style } from "./gothic";
import { head, limb, type P2 } from "./parts";

/** Notre-Dame. Every pillar stands where Lassus and Viollet-le-Duc drew it (Monographie de Notre-Dame de Paris, 1853, plates 48-49, plan, and 56-57, long section): numbers below are points of their plate, 24.4 to the metre.
 * The choir really does bend away from the nave. Heights off the same section. By eye: carving, glass, furniture. */
const S = 24.4, p = (x: number, y: number): P2 => [(1906 - x) / S, (757 - y) / S], row = (s: string): P2[] => s.split(" ").map((q) => p(...(q.split(",").map(Number) as [number, number])));
const CAP = 6.7, ARC = 10.1, GAL = 11.3, GCAP = 15.7, GTOP = 19.1, SILL = 20.5, SPRING = 24.6, WIN = 30.9, KEY = 33.1, AISLE = 9.9;
// South and north rows: the main pillars, those between the aisles, the wall before the chapels.
const NS = row("2080,583 2232,582 2367,581 2501,580 2638,579 2777,578 2928,579 3065,576 3212,573 3341,574 3485,572"), NN = row("2096,922 2250,921 2388,918 2524,919 2660,918 2796,918 2938,915 3073,915 3210,914 3344,914 3488,912");
const MS = row("2077,443 2231,441 2366,440 2502,439 2639,438 2776,437 2926,435 3064,435 3202,430 3338,430 3482,430"), MN = row("2108,1062 2253,1062 2389,1062 2526,1064 2661,1065 2797,1066 2939,1067 3073,1067 3209,1066 3347,1066 3490,1066");
const WS = row("2074,316 2228,316 2364,316 2499,316 2636,316 2774,316 2924,316 3064,316 3200,316 3336,316 3480,316"), WN = row("2113,1197 2253,1197 2389,1197 2526,1197 2661,1197 2797,1197 2939,1197 3076,1197 3212,1197 3350,1197 3492,1197");
const CS = row("1717,607 1529,617 1395,623 1262,630 1129,636 997,642"), CN = row("1731,919 1543,930 1409,937 1276,944 1142,950 1010,955"), APSE = [CS[5], ...row("888,662 817,750 822,864 900,944"), CN[5]];
const AS = row("1702,470 1524,478 1390,485 1255,491 1122,500 991,507"), AN = row("1732,1058 1553,1068 1416,1072 1281,1078 1148,1083 1016,1089"), RING = [AS[5], ...row("897,514 823,545 741,613 690,707 675,813 700,917 760,1005 847,1067 924,1088"), AN[5]];
const OS = row("1690,346 1515,358 1382,365 1249,370 1115,376 982,382"), ON = row("1745,1182 1555,1190 1423,1194 1288,1200 1155,1206 1023,1214"), OUT = [OS[5], ...row("858,377 745,425 663,488 605,562 560,662 536,773 541,867 572,972 630,1072 697,1140 790,1192 899,1230"), ON[5]];
const HUB = p(1002, 797), WEST = 3488;
const st: Style = { stone: "dccfb0", web: "e4d8bc", rib: "e2d5b8", look: Look.Stone };
const len = (a: P2, c: P2) => Math.hypot(c[0] - a[0], c[1] - a[1]);

/** Main wall over one bay: arcade, gallery, high window. */
function bay(b: Build, A: P2, B: P2, plan: { arcade?: boolean; gallery?: number; window?: boolean } = {}): void {
  const L = len(A, B), m = L / 2, T = 1.05, r = Math.max(0.5, m - 0.78);
  storey(b, A, B, CAP, GAL, plan.arcade === false ? [] : [{ m, h: r, foot: CAP, spring: CAP, rise: Math.min(ARC - CAP, r * 1.75), ring: 0.4 }], T, st);
  // The gallery opens in two or three small arches under a wide one.
  const n = plan.gallery ?? 2, g = Math.max(0.6, m - 0.85), w = (g * 2) / n, small: Hole[] = Array.from({ length: n }, (_, i) => ({ m: m - g + w * (i + 0.5), h: w / 2 - 0.09, foot: GAL + 0.25, spring: GCAP, rise: (w / 2) * 1.25 }));
  storey(b, A, B, GAL, GTOP + 1.4, small, 0.5, st); const dx = (B[0] - A[0]) / L, dz = (B[1] - A[1]) / L, P = (u: number, y: number, o: number): V => [A[0] + dx * u - dz * o, y, A[1] + dz * u + dx * o];
  for (const s of [-1, 1]) { bar(b, (t) => { const k = t * 2 - 1; return P(m + k * (g + 0.1), GCAP + Math.sqrt(Math.max(0, 1 - Math.abs(k) ** 1.7)) * (GTOP - GCAP), s * 0.36); }, 0.17, 18, st.rib); for (let i = 1; i < n; i++) bar(b, (t) => P(m - g + w * i, GAL + 0.3 + t * (GCAP - GAL - 0.3), s * 0.16), 0.11, 1, st.rib, Look.Plain, 8); }
  for (const s of [-1, 1]) for (const y of [GAL, SILL]) bar(b, (t) => P(L * t, y, s * 0.6), 0.11, 1, st.rib, Look.Plain, 6);
  const k = Math.min(1.75, m - 0.75); storey(b, A, B, SILL - 0.02, KEY + 0.5, plan.window === false || k < 0.5 ? [] : [{ m, h: k, foot: SILL + 0.25, spring: WIN - k * 1.45, rise: k * 1.35, glass: { lights: k > 0.9 ? 2 : 1, eye: k > 0.9 ? k * 0.52 : 0, col: "d8dcef" }, ring: 0.18 }], 0.8, st);
}
/** A chapel behind an aisle bay: its vault, side walls and great window. */
function chapel(b: Build, A: P2, B: P2, C: P2, D: P2, open = true): void {
  const L = len(D, C), m = L / 2; vault(b, [A, B, C, D], 6.4, 3.2, 2.7, st, { rib: 0.09 }); storey(b, A, D, 0, 9.8, [], 0.7, st); storey(b, B, C, 0, 9.8, [], 0.7, st);
  storey(b, D, C, 0, 9.8, [{ m, h: Math.max(0.4, m - 0.75), foot: 2.9, spring: 6.3, rise: Math.min(2.6, m * 0.95), glass: { lights: L > 4.4 ? 4 : L > 2.6 ? 2 : 1, eye: L > 2.6 ? Math.min(0.75, m * 0.36) : 0, col: "c9cfea" } }], 0.6, st);
  storey(b, A, B, 6.2, AISLE + 0.4, [{ m: len(A, B) / 2, h: len(A, B) / 2 - 0.45, foot: 6.2, spring: 6.4, rise: 3, ring: 0.25 }], 0.7, st);
  // A low railing keeps visitors in the aisle, as in the church.
  if (!open) return; const n = Math.round(len(A, B) / 0.34); for (let i = 1; i < n; i++) { const q = mid(A, B, i / n); b.box(q[0] - 0.015, 0, q[1] - 0.015, q[0] + 0.015, 1.25, q[1] + 0.015, "3a332a", Look.Bronze); } const [a, c] = [mid(A, B, 0.02), mid(A, B, 0.98)]; bar(b, (t) => [a[0] + (c[0] - a[0]) * t, 1.25, a[1] + (c[1] - a[1]) * t], 0.03, 1, "3a332a", Look.Bronze); b.wall(...A, ...B);
  const o = mid(mid(D, C), mid(A, B), 0.28), w = mid(D, C), f: P2 = [mid(A, B)[0] - w[0], mid(A, B)[1] - w[1]], fl = Math.hypot(...f); b.slab(o[0], o[1], [f[0] / fl, f[1] / fl], Math.min(1.1, m * 0.5), 0, 1.05, -0.4, 0.4, "d6cbb2", Look.Marble);
}

function build(b: Build): void {
  b.quad([-66, 0, -26], [40, 0, -26], [40, 0, 26], [-66, 0, 26], "ffffff", Look.Floor, [0, 1, 0]); b.quad([40, 0, -26], [64, 0, -26], [64, 0, 26], [40, 0, 26], "ffffff", Look.Floor, [0, 1, 0]);
  // Pillars. In the nave's outer row plain ones take turns with ones wrapped in shafts.
  for (const R of [NS, NN]) for (let i = 1; i < 8; i++) pier(b, R[i], i > 5 ? 0.72 : 0.66, CAP, st, i > 5 ? 4 : 0);
  for (const R of [CS, CN]) for (let i = 1; i < 6; i++) pier(b, R[i], 0.66, CAP, st); for (let i = 1; i < 5; i++) pier(b, APSE[i], 0.66, CAP, st);
  for (const R of [MS, MN]) for (let i = 1; i < 8; i++) pier(b, R[i], 0.44, CAP - 0.3, st, i % 2 ? 0 : 12); for (const R of [AS, AN]) for (let i = 1; i < 6; i++) pier(b, R[i], 0.45, CAP - 0.3, st); for (let i = 1; i < 10; i++) pier(b, RING[i], 0.42, CAP - 0.3, st);
  for (const q of [NS[0], NN[0], CS[0], CN[0]]) great(b, q, 1.35, SPRING, st); for (const q of [NS[8], NN[8]]) great(b, q, 2.35, SPRING, st, 0); for (const q of [MS[0], MN[0], AS[0], AN[0], MS[8], MN[8]]) great(b, q, 0.95, CAP, st, 0); for (const q of [NS[9], NN[9]]) great(b, q, 0.75, CAP, st, 0);
  // Walls of the tall middle space.
  for (const R of [NS, NN]) for (let i = 0; i < 10; i++) bay(b, R[i], R[i + 1], { gallery: i > 7 ? 2 : 3 }); for (const R of [CS, CN]) for (let i = 0; i < 5; i++) bay(b, R[i], R[i + 1]); for (let i = 0; i < 5; i++) bay(b, APSE[i], APSE[i + 1]);
  for (const R of [NS, NN]) for (let i = 1; i < 10; i++) { if (i === 8) continue; const s = R === NS ? -1 : 1; shafts(b, [R[i][0], R[i][1] + s * 0.5], [0, s], CAP, SPRING, st, i % 2 ? 1 : 3); } for (const R of [CS, CN]) for (let i = 1; i < 6; i++) { const s = R === CS ? -1 : 1; shafts(b, [R[i][0], R[i][1] + s * 0.5], [0.04, s], CAP, SPRING, st, i % 2 ? 1 : 3); }
  for (let i = 1; i < 5; i++) { const q = APSE[i], d: P2 = [HUB[0] - q[0], HUB[1] - q[1]], l = Math.hypot(...d), n: P2 = [d[0] / l, d[1] / l]; shafts(b, [q[0] + n[0] * 0.5, q[1] + n[1] * 0.5], n, CAP, SPRING, st); }
  // High vaults, six webs over every two bays.
  const K = KEY - SPRING, E = K - 0.5; const six = (A: P2[], B: P2[], i: number) => vault(b, [A[i], A[i + 1], A[i + 2], B[i + 2], B[i + 1], B[i]], SPRING, K, [E, E, E, E, E, E], st, { edges: 0.26, rib: 0.17 });
  for (const i of [0, 2, 4, 6, 8]) six(NS, NN, i); for (const i of [0, 2]) six(CS, CN, i); vault(b, [CS[4], ...APSE, CN[4]], SPRING, K, [E, E, E, E, E, E, E, E], st, { key: HUB, edges: 0.22, rib: 0.17 });
  vault(b, [NS[0], CS[0], CN[0], NN[0]], SPRING, K + 0.3, E, st, { edges: 0.4, rib: 0.22 });
  // Aisles, twice as many vaults as you count at first.
  const low = CAP - 0.3, R = AISLE - low; const lane = (A: P2[], B: P2[]) => { for (let i = 0; i + 1 < A.length; i++) { vault(b, [A[i], A[i + 1], B[i + 1], B[i]], low, R, R - 0.4, st, { rib: 0.11, edges: 0.18 }); } };
  lane(NS, MS); lane(MS, WS); lane(NN, MN); lane(MN, WN); lane(CS, AS); lane(AS, OS); lane(CN, AN); lane(AN, ON);
  // Round the apse the vaults are triangles.
  for (let k = 0; k < 5; k++) { const [A, B] = [APSE[k], APSE[k + 1]], q = RING.slice(k * 2, k * 2 + 3); vault(b, [A, q[0], q[1]], low, R, R - 0.5, st, { rib: 0.09 }); vault(b, [A, q[1], B], low, R, R - 0.5, st, { rib: 0.09 }); vault(b, [B, q[1], q[2]], low, R, R - 0.5, st, { rib: 0.09 }); }
  for (let k = 0; k < 13; k++) { const a = Math.min(10, Math.round((k * 10) / 13)), c = Math.min(10, Math.round(((k + 1) * 10) / 13)); vault(b, a === c ? [RING[a], OUT[k], OUT[k + 1]] : [RING[a], OUT[k], OUT[k + 1], RING[c]], low, R, R - 0.5, st, { rib: 0.09 }); }
  // Chapels behind every bay.
  const push = (q: P2, d: number, n: P2): P2 => [q[0] + n[0] * d, q[1] + n[1] * d]; for (let i = 0; i < 7; i++) { chapel(b, WS[i], WS[i + 1], push(WS[i + 1], 4.9, [0, 1]), push(WS[i], 4.9, [0, 1])); chapel(b, WN[i], WN[i + 1], push(WN[i + 1], 4.9, [0, -1]), push(WN[i], 4.9, [0, -1])); }
  for (let i = 0; i < 5; i++) { chapel(b, OS[i], OS[i + 1], push(OS[i + 1], 4.6, [0.05, 1]), push(OS[i], 4.6, [0.05, 1])); chapel(b, ON[i], ON[i + 1], push(ON[i + 1], 4.6, [0.05, -1]), push(ON[i], 4.6, [0.05, -1])); }
  for (let k = 0; k < 13; k++) { const o = (q: P2) => { const d: P2 = [q[0] - HUB[0], q[1] - HUB[1]], l = Math.hypot(...d); return push(q, 4.6, [d[0] / l, d[1] / l]); }; chapel(b, OUT[k], OUT[k + 1], o(OUT[k + 1]), o(OUT[k])); }
  for (const R of [WS, WN]) for (let i = 7; i < 10; i++) { storey(b, R[i], R[i + 1], 0, AISLE + 0.4, [], 0.8, st); b.wall(...R[i], ...R[i + 1]); }
  // The transept: two bays each way beyond the crossing, an end wall with its rose.
  for (const s of [1, -1]) {
    const W = s > 0 ? [NS[0], MS[0], WS[0], p(2070, 208)] : [NN[0], MN[0], WN[0], p(2122, 1312)], O = s > 0 ? [CS[0], AS[0], OS[0], p(1712, 222)] : [CN[0], AN[0], ON[0], p(1752, 1298)];
    for (const L of [W, O]) { bay(b, L[0], L[1]); bay(b, L[1], L[2]); storey(b, L[2], L[3], 0, SPRING, [{ m: len(L[2], L[3]) / 2, h: 0.8, foot: 2.5, spring: 6, rise: 1.3, blind: 0.35 }], 0.9, st); storey(b, L[2], L[3], SPRING, KEY + 0.4, [], 0.8, st); b.wall(...L[2], ...L[3]); shafts(b, mid(L[1], [0, L[1][1]], 0.09), [L === W ? 1 : -1, 0], CAP, SPRING, st); shafts(b, mid(L[2], [0, L[2][1]], 0.09), [L === W ? 1 : -1, 0], 0, SPRING, st); }
    vault(b, [W[0], W[1], mid(W[1], W[2], 0.5), mid(O[1], O[2], 0.5), O[1], O[0]], SPRING, K, E, st, { edges: 0.24, rib: 0.17 }); vault(b, [mid(W[1], W[2], 0.5), W[2], W[3], O[3], O[2], mid(O[1], O[2], 0.5)], SPRING, K, E, st, { edges: 0.24, rib: 0.17 });
    const A = W[3], B = O[3], L = len(A, B), dx = (B[0] - A[0]) / L, dz = (B[1] - A[1]) / L, at = (r: number, a: number, w: number): V => { const u = L / 2 + Math.cos(a) * r; return [A[0] + dx * u - dz * w, 26.1 + Math.sin(a) * r, A[1] + dz * u + dx * w]; };
    b.wall(...A, ...B); storey(b, A, B, 0, 13.6, [{ m: L / 2 - 1.5, h: 1.25, foot: 0, spring: 4.2, rise: 1.6, blind: 0.4 }, { m: L / 2 + 1.5, h: 1.25, foot: 0, spring: 4.2, rise: 1.6, blind: 0.4 }], 0.8, st);
    for (let i = 0; i < 9; i++) { const q = mid(A, B, (i + 0.5) / 9); for (const e of [-0.38, 0.38]) { const m = [q[0] + dx * e * 1.7, q[1] + dz * e * 1.7]; bar(b, (t) => [m[0] - dz * -s * 0, 8.4 + t * 4, m[1] - s * 0.5], 0.05, 1, st.rib, Look.Plain, 5); } b.quad([q[0] - dx * 0.7, 12.5, q[1] - dz * 0.7 - s * 0.42], [q[0] + dx * 0.7, 12.5, q[1] + dz * 0.7 - s * 0.42], [q[0], 13.5, q[1] - s * 0.42], [q[0], 13.5, q[1] - s * 0.42], st.rib); }
    storey(b, A, B, 13.6, 19.5, Array.from({ length: 9 }, (_, i): Hole => ({ m: (L * (i + 0.5)) / 9, h: L / 18 - 0.1, foot: 14.2, spring: 18.1, rise: 0.95, glass: { lights: 2, col: s > 0 ? "f0c8d0" : "b8c4f4" } })), 0.6, st);
    // The rose fills the whole wall up to the vault; its corners are glazed as well.
    for (const q of [-1, 1]) b.quad(at(6.6, 0, 0).map((v, k) => (k === 1 ? 19.5 : v + (k ? dz : dx) * 0) as number) as V, at(0, 0, 0).map((v, k) => (k === 1 ? 19.5 : v)) as V, at(0, 0, 0), at(6.6, q > 0 ? 0 : Math.PI, 0), "8894d8", Look.Glass);
    for (const [q0, q1] of [[-6.6, 0], [0, 6.6]]) { const u = (x: number, y: number): V => [A[0] + dx * (L / 2 + x), y, A[1] + dz * (L / 2 + x)]; b.quad(u(q0, 19.5), u(q1, 19.5), u(q1, 26), u(q0, 26), s > 0 ? "e8a8b8" : "8c9cf0", Look.Glass); }
    { const w = 0.02, U = (u: number, y: number): V => [A[0] + dx * u, y, A[1] + dz * u + s * w]; b.quad(U(0, 26), U(L, 26), U(L, KEY + 0.5), U(0, KEY + 0.5), st.stone, st.look); for (const e of [0, L - 0.45]) b.quad(U(e, 19.5), U(e + 0.45, 19.5), U(e + 0.45, 26), U(e, 26), st.stone, st.look); }
    rose(b, (r, a, w) => at(r, a, w - s * 0.14), 6.5, s > 0 ? ["ffd0a0", "f09aa8", "c890d8"] : ["d0b8ff", "7f96ff", "a89cf4"], st, 12);
  }
  // The west end: doors, the organ in its loft, and the old rose behind it.
  { const A = p(WEST, 316), B = p(WEST, 1197), x = p(WEST, 757)[0]; b.wall(A[0], A[1], A[0], B[1]); const L = len(A, B), m = L / 2; storey(b, A, B, 0, 11, [{ m: m - 13, h: 1.5, foot: 0, spring: 4.6, rise: 2, blind: 0.4 }, { m, h: 2.3, foot: 0, spring: 5, rise: 2.8, blind: 0.4 }, { m: m + 13, h: 1.5, foot: 0, spring: 4.6, rise: 2, blind: 0.4 }], 0.9, st);
    for (const z of [-13, 0, 13]) { b.box(x + 0.35, 0, z - (z ? 1.45 : 2.25), x + 0.6, z ? 4.6 : 5, z + (z ? 1.45 : 2.25), "5d4028"); b.box(x + 0.6, 0, z - 0.04, x + 0.66, 4.6, z + 0.04, "33241a"); }
    b.quad([x, 11, -7.2], [x, 11, 7.2], [x, KEY + 0.5, 7.2], [x, KEY + 0.5, -7.2], st.stone, st.look, [1, 0, 0]); rose(b, (r, a, w) => [x + 0.2 + w, 26, Math.cos(a) * r], 0.01, ["ffffff"], st, 4); rose(b, (r, a, w) => [x + 0.2 + w, 25.6 + Math.sin(a) * r, Math.cos(a) * r], 4.85, ["f0d0b0", "9fb0f8", "e89aa0"], st, 12);
    const X = x + 6.2, y = 10.8; b.box(x, y, -6.6, X, y + 0.6, 6.6, st.stone, Look.Plain); b.box(X - 0.3, y + 0.6, -6.6, X, y + 1.7, 6.6, "6b4a2c"); vault(b, [[x, -6.4], [x, 6.4], [X, 6.4], [X, -6.4]], 7.2, 3.5, 3, st, { rib: 0.14, edges: 0.2 });
    for (const [z, w, h] of [[0, 1.5, 7.4], [-3.1, 1.3, 5.8], [3.1, 1.3, 5.8], [-5.5, 0.9, 7.2], [5.5, 0.9, 7.2]]) { b.box(X - 2.6, y + 0.6, z - w, X - 0.7, y + 2.2, z + w, "5a3b22"); const n = Math.round(w / 0.17); for (let i = -n; i <= n; i++) { const t = Math.abs(i / n), k = h * (z === 0 ? 0.72 + 0.28 * t : 1 - 0.25 * t); b.turned(X - 0.95 + (1 - t * t) * 0.25, z + (i / n) * (w - 0.12), [[0.02, y + 2.2], [0.09, y + 2.7], [0.09, y + k]], "c9c4b4", Look.Bronze, 5); } b.box(X - 2.5, y + 2.2, z - w, X - 1.15, y + h + 0.5, z + w, "5a3b22"); b.box(X - 2.6, y + h + 0.5, z - w - 0.12, X - 0.6, y + h + 0.8, z + w + 0.12, "6b4a2c"); }
  }
  furniture(b);
}

function furniture(b: Build): void {
  // Choir: steps, floor, stalls, the high altar with the Pieta between two kings, and the golden cross.
  const c0 = p(1700, 757)[0], c1 = p(1010, 757)[0], zc = (x: number) => (-(x - 8) * 1.62) / 30, f = 0.45; b.quad([c0, f, zc(c0) - 6], [c1, f, zc(c1) - 6], [c1, f, zc(c1) + 6], [c0, f, zc(c0) + 6], "ffffff", Look.Floor, [0, 1, 0]); for (let i = 0; i < 3; i++) b.box(c0 - 1.05 + i * 0.35, 0, zc(c0) - 6, c0 - 0.7 + i * 0.35 + 0.02, 0.15 * (i + 1), zc(c0) + 6, "cfc4aa", Look.Marble);
  const wood = "5b3d25"; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const A = (s > 0 ? CS : CN)[i], B = (s > 0 ? CS : CN)[i + 1], q = (u: number, o: number, y: number): V => [A[0] + (B[0] - A[0]) * u, y, A[1] + (B[1] - A[1]) * u - s * o];
    b.quad(q(0, 0.4, 0), q(1, 0.4, 0), q(1, 0.4, 4.3), q(0, 0.4, 4.3), wood); b.quad(q(0, -0.5, 0), q(1, -0.5, 0), q(1, -0.5, 4.6), q(0, -0.5, 4.6), st.stone, st.look); b.quad(q(0, -0.5, 4.6), q(1, -0.5, 4.6), q(1, 0.75, 4.4), q(0, 0.75, 4.4), wood); b.wall(q(0, 0.5, 0)[0], q(0, 0.5, 0)[2], q(1, 0.5, 0)[0], q(1, 0.5, 0)[2]); b.wall(q(0, -0.55, 0)[0], q(0, -0.55, 0)[2], q(1, -0.55, 0)[0], q(1, -0.55, 0)[2]);
    // Behind the stalls the painted stone screen: scenes from the life of Christ in high relief.
    for (let k = 0; k < 9; k++) { const a = q((k + 0.1) / 9, -0.56, 0), cx = q((k + 0.52) / 9, -0.62, 0); figure(b, cx[0], cx[2], 2.55, 1.05 + 0.1 * Math.sin(k * 5 + i), ["9a5a4c", "57708a", "b99a5c", "6f7f5c"][(k + i) % 4]); figure(b, a[0], a[2], 2.55, 1, ["5f7690", "ab8a52", "8f5a4e"][(k * 2 + i) % 3]); } for (const y of [2.35, 3.95]) { const o = y < 3 ? 0.14 : 0.2; b.quad(q(0, -0.52 - o, y), q(1, -0.52 - o, y), q(1, -0.52 - o, y + 0.16), q(0, -0.52 - o, y + 0.16), "c9a24c", Look.Gold); b.quad(q(0, -0.5, y), q(1, -0.5, y), q(1, -0.52 - o, y), q(0, -0.52 - o, y), "b99a5a"); }
    for (let k = 0; k < 11; k++) for (const [o, y] of [[0.95, 0.9], [1.95, 0.45]]) { const a = q((k + 0.1) / 11, o - 0.3, y), d = q((k + 0.9) / 11, o + 0.3, y); b.box(Math.min(a[0], d[0]), 0, Math.min(a[2], d[2]), Math.max(a[0], d[0]), y + 0.45, Math.max(a[2], d[2]), wood); }
    b.wall(q(0, 2.3, 0)[0], q(0, 2.3, 0)[2], q(1, 2.3, 0)[0], q(1, 2.3, 0)[2]); }
  const M = Look.Marble, W = "ece6da", x = p(985, 797)[0], z = zc(x), F = (a: number, h: number, o: number, r: number, k = r): [number, number, number, number, number] => [x + a, f + h, z + o, r, k];
  b.box(x - 1.2, f, z - 2.4, x + 1.1, f + 1.15, z + 2.4, "d9cfbb", M, true); b.box(x - 1.25, f + 1.15, z - 2.5, x + 1.15, f + 1.3, z + 2.5, W, M);
  limb(b, [F(-0.1, 1.3, 0, 0.75, 0.8), F(0, 2, 0, 0.62, 0.6), F(0.05, 2.75, 0, 0.5, 0.36), F(0, 3.05, 0, 0.2, 0.18)], W, M, 18); head(b, [x - 0.05, f + 3.38, z], 0.42, [-1, 0], W, M, { hair: 1.2, nod: -0.3 }); for (const s of [-1, 1]) limb(b, [F(0, 2.8, s * 0.45, 0.16), F(-0.25, 2.6, s * 0.85, 0.13), F(-0.35, 2.95, s * 1.25, 0.09), F(-0.4, 3.05, s * 1.45, 0.05)], W, M, 8);
  limb(b, [F(-0.6, 2.25, -0.75, 0.2), F(-0.75, 1.95, -0.35, 0.24, 0.17), F(-0.7, 1.85, 0.2, 0.2, 0.15), F(-0.85, 1.9, 0.65, 0.15), F(-0.95, 1.5, 0.95, 0.1), F(-1, 1.35, 1.35, 0.06)], W, M, 10); /* the shroud covers him from shoulder to shin */ b.sheet(18, 24, (u, v) => { const g = u * 6.2832, d = -0.95 + v * 1.75, r = (0.27 - 0.05 * v) * (1 + 0.05 * Math.sin(v * 40 + g * 2)); return [x - 0.66 - 0.14 * v + Math.cos(g) * r, f + 2.24 - 0.36 * Math.sin(Math.min(1, v * 1.35) * 1.57) + 0.06 * v + Math.sin(g) * r, z + d]; }, W, M); b.lump([x - 0.6, f + 2.45, z - 0.98], 0.15, 0.17, 0.17, [-1, 0], W, M);
  for (const s of [-1, 1]) { const kx = x - 1.6, kz = z + s * 4.1; b.box(kx - 0.6, f, kz - 0.6, kx + 0.6, f + 1.4, kz + 0.6, "cfc3a8", M, true); limb(b, [[kx, f + 1.4, kz, 0.5, 0.65], [kx, f + 2, kz, 0.4, 0.45], [kx - s * 0, f + 2.6, kz, 0.3, 0.26], [kx, f + 2.8, kz, 0.1, 0.1]], W, M, 14); head(b, [kx, f + 3.05, kz], 0.36, [0.5, -s * 0.86], W, M, { hair: 1.3 }); }
  { const gx = x + 1.9, g = "e3b64c"; b.box(gx - 0.12, f + 3.6, z - 0.14, gx + 0.12, f + 8.2, z + 0.14, g, Look.Gold); b.box(gx - 0.12, f + 6.4, z - 1.35, gx + 0.12, f + 6.7, z + 1.35, g, Look.Gold); }
  // At the crossing the bronze altar of 2024 on its low round step, the Virgin of Paris at the south-east pier.
  b.turned(2.2, 0, [[4.3, 0], [4.3, 0.15], [0, 0.15]], "d8ccb0", M, 40); b.sheet(24, 4, (u, v) => { const a = u * Math.PI * 2, k = 0.55 + 0.45 * v ** 1.4; return [2.2 + Math.cos(a) * 0.62 * k, 0.15 + v * 0.9, Math.sin(a) * 1.15 * k]; }, "5e4a30", Look.Bronze); b.sheet(24, 1, (u, v) => { const a = u * Math.PI * 2; return [2.2 + Math.cos(a) * 0.63 * v, 1.06, Math.sin(a) * 1.17 * v]; }, "6d583a", Look.Bronze); b.post(2.2, 0, 1.05);
  { const q = p(1770, 640); b.box(q[0] - 0.4, 0, q[1] - 0.4, q[0] + 0.4, 1.9, q[1] + 0.4, "cbbfa4", M, true); b.statue(q[0], q[1], 1.9, 1.85, "e6dcc6", M, [-1, 0]); head(b, [q[0] - 0.02, 3.62, q[1]], 0.27, [-1, 0], "e6dcc6", M, { hair: 1.1 }); b.lump([q[0] - 0.12, 3.35, q[1] - 0.27], 0.09, 0.17, 0.1, [-1, 0], "e6dcc6"); b.lump([q[0] - 0.12, 3.57, q[1] - 0.27], 0.07, 0.08, 0.07, [-1, 0], "e6dcc6"); disc(b, (r, a) => [q[0] + Math.cos(a) * r, 3.78 + (r > 0.15 ? 0.1 : 0), q[1] + Math.sin(a) * r], 0.12, 0.2, "d8a83a", Look.Gold, 12); }
  // The font inside the doors, and chairs in the nave.
  b.turned(p(3270, 757)[0], 0, [[1.1, 0], [1.1, 0.12], [0.55, 0.14], [0.75, 0.6], [1, 0.95], [0.9, 1.05], [0, 1.12]], "5e4a30", Look.Bronze, 30); b.post(p(3270, 757)[0], 0, 1.15);
  for (const s of [-1, 1]) pews(b, p(2900, 757)[0], p(2130, 757)[0], s > 0 ? 1.3 : -5.7, s > 0 ? 5.7 : -1.3, 1.05, "b98f5c");
}
function level(x: number, z: number): number { const c0 = p(1700, 757)[0], c1 = p(1010, 757)[0]; return x > c0 - 1.05 && x < c1 + 5 && Math.abs(z + ((x - 8) * 1.62) / 30) < (x > c1 ? 5 : 6) ? Math.min(0.45, Math.ceil((x - c0 + 1.05) / 0.35) * 0.15) : 0; }

const lamp = (x: number, y: number, k = 0.55): [number, number, number, number] => { const q = p(x, y); return [q[0], 6.2, q[1], k]; };
export const NOTRE: Plan = {
  id: "notre", name: "Inside Notre-Dame", lat: 48.852972, lon: 2.34999, turn: 25.8, level: (x, z) => level(x, z),
  about: `<p>Built from the measured plan and section that Lassus and Viollet-le-Duc published in 1853: every pillar stands at its drawn place, the vault is 33 metres up, and the choir bends slightly away from the nave, as it really does. The carving, the glass and the furniture were drawn by eye, and the windows show colour rather than scenes. The towers, galleries and treasury are not included.</p>`,
  out: { lat: 48.85328, lon: 2.34905, heading: 116 }, start: { x: p(3400, 757)[0], z: 0, to: [0, 0] }, exit: { x: p(3470, 757)[0], z: 0, r: 1.5 }, gap: 0.05,
  open: [{ at: [0.6, 26, 21.8], r: 6, face: [0, -0.35, -1], soft: true }, { at: [0, 26, -21.8], r: 5.5, face: [0, -0.35, 1], soft: true }, ...[[-13, 1], [-35, 1], [-13, -1], [-35, -1], [22, 1], [22, -1]].map(([x, s]) => ({ at: [x, 27, s * 6.6 - (x > 0 ? 1.2 : 0)] as V, r: 4.4, face: [0, -0.8, -s] as V, soft: true }))],
  lamps: [lamp(3000, 750, 0.6), lamp(2700, 750, 0.6), lamp(2400, 750, 0.6), lamp(1906, 757, 0.7), lamp(1500, 775, 0.7), lamp(1150, 790, 0.8), lamp(2850, 440), lamp(2450, 440), lamp(2850, 1066), lamp(2450, 1066), lamp(1450, 480), lamp(1450, 1072), lamp(830, 600), lamp(680, 820), lamp(830, 1040), lamp(1906, 330)], glow: [0.3, 0.17],
  floor: `vec2 g=m/.62; vec2 r=vec2(g.x+g.y,g.x-g.y)*.7071; float k=mod(floor(r.x)+floor(r.y),2.); vec2 q=abs(fract(r)-.5); float e=.5-max(q.x,q.y); vec3 f=mix(vein(vec3(.60,.56,.47),vP),vein(vec3(.30,.29,.27),vP),k*(1.-smoothstep(.4,1.4,px))+.45*smoothstep(.4,1.4,px)); return f*(1.-.25*(1.-smoothstep(.005,.02+px,e))*smoothstep(.3,.05,px));`,
  stops: [
    { name: "The nave", note: "33 metres high and 850 years old. The fire of April 2019 burned the roof above, but most of these vaults held", at: [p(3170, 757)[0], 0], to: [0, 0], pitch: 9 },
    { name: "The great organ", note: "About 8,000 pipes under the west rose. It came through the fire filled with lead dust and was cleaned pipe by pipe", at: [p(2990, 757)[0], 0], to: [-60, 0], pitch: 28 },
    { name: "The south rose", note: "A gift of King Louis IX, about 13 metres across, from around 1260", at: [0.5, -6.5], to: [0.5, 22], pitch: 34 },
    { name: "The north rose", note: "From about 1250. Much of its glass is still the original, in blues and purples", at: [0, 6.5], to: [0, -22], pitch: 34 },
    { name: "The Virgin of Paris", note: "A statue from the 1300s. The burning roof fell all around it in 2019 and left it unharmed", at: [p(1880, 690)[0], p(1880, 690)[1]], to: p(1770, 640), pitch: 14 },
    { name: "The Pietà and two kings", note: "Louis XIII, still without an heir, promised this altar to Mary. His son, Louis XIV, had it built, and both kneel beside it", at: [p(1240, 790)[0], p(1240, 790)[1]], to: p(985, 797), pitch: 6 },
    { name: "The choir screen", note: "Scenes from the life of Christ, carved and painted in the 1300s", at: p(1450, 1040), to: p(1470, 935), pitch: 8 },
    { name: "Behind the choir", note: "Two rings of pillars turn around the apse, with chapels behind them", at: p(745, 700), to: p(690, 1000), pitch: 6 },
  ],
  build,
};
