import { Look, type Build, type Plan, type V } from "./hall";

/** The Pantheon's rotunda: a sphere 43.5 m across fits inside it exactly. Measured: the diameter, the oculus, the heights of dome and wall, five rings of 28 coffers, the ring of 18 columns, the depth of the wall. By eye: the coffers' steps, the finer mouldings and the exact paving. */
const R = 21.75, EYE = 4.45, ORDER = 12.9, SPRING = 21.75, HALF = 4.75;
const rad = Math.PI / 180, dir = (a: number): [number, number] => [Math.sin(a * rad), -Math.cos(a * rad)];
const at = (a: number, r: number, y: number): V => { const d = dir(a); return [d[0] * r, y, d[1] * r]; };
const CREAM = "d9ccb0", PALE = "e8dec9", YELLOW = "c99a4e", PURPLE = "7a4038", GREEN = "5d6a55", GREY = "8d8a86", VIOLET = "b7a19c";

function arc(b: Build, a0: number, a1: number, r: number, y0: number, y1: number, col: string, look = Look.Marble): void { b.sheet(Math.max(1, Math.round(Math.abs(a1 - a0) / 3)), 1, (u, v) => at(a0 + (a1 - a0) * u, r, y0 + (y1 - y0) * v), col, look, [Math.abs(a1 - a0) * rad * r, y1 - y0]); }
/** A moulding that runs around the wall: steps of distance inward and height. */
function band(b: Build, a0: number, a1: number, steps: [number, number][], col: string, look = Look.Marble): void { for (let i = 1; i < steps.length; i++) b.sheet(Math.max(1, Math.round((a1 - a0) / 3)), 1, (u, v) => at(a0 + (a1 - a0) * u, R - steps[i - 1][0] - (steps[i][0] - steps[i - 1][0]) * v, steps[i - 1][1] + (steps[i][1] - steps[i - 1][1]) * v), col, look, [30, 1]); }

function build(b: Build): void {
  const open = Math.asin(HALF / R) / rad, F = at;
  b.sheet(1, 1, (u, v) => [(u - 0.5) * 46, 0, (v - 0.5) * 46], CREAM, Look.Floor, [46, 46]);
  for (let k = 0; k < 8; k++) {
    const a = k * 45, d = dir(a), side = (s: number, r: number, y: number): V => [d[0] * r - d[1] * s, y, d[1] * r + d[0] * s], X = Math.sqrt(R * R - HALF * HALF), round = k === 2 || k === 6 || k === 4, back = X + (k === 0 ? 7.6 : round ? 0.6 : 4.3);
    // The pier between this recess and the next, faced with marble panels, and a small temple front standing before it.
    const p0 = a + open, p1 = a + 45 - open, m = a + 22.5, n = dir(m), inn: [number, number] = [-n[0], -n[1]];
    arc(b, p0, p1, R, 0, ORDER, "cdb98f"); arc(b, p0, p1, R - 0.05, 0, 1.25, PALE); arc(b, p0 + 1.4, p1 - 1.4, R - 0.06, 7.6, 10.2, PURPLE); arc(b, p0 + 1.9, p1 - 1.9, R - 0.09, 7.9, 9.9, YELLOW);
    for (const e of [p0 + 0.9, p1 - 0.9]) { const q = dir(e), z: [number, number] = [-q[0], -q[1]]; b.slab(q[0] * R, q[1] * R, z, 0.52, 0, 9.5, -0.2, 0.26, k % 2 ? VIOLET : YELLOW, Look.Marble); b.slab(q[0] * R, q[1] * R, z, 0.62, 9.5, 10.7, -0.2, 0.34, PALE); }
    for (let i = 0; i < 6; i++) { const e = p0 + ((p1 - p0) * i) / 6, f = p0 + ((p1 - p0) * (i + 1)) / 6, u = F(e, R, 0), w = F(f, R, 0); b.wall(u[0], u[2], w[0], w[2]); }
    b.slab(n[0] * R, n[1] * R, inn, 2.25, 0, 1.45, -0.3, 1.25, PALE, Look.Marble); b.slab(n[0] * R, n[1] * R, inn, 1.05, 2.2, 5.6, -0.3, 0.12, "4a4038");
    for (const s of [-1.55, 1.55]) b.column(n[0] * (R - 0.85) - n[1] * s, n[1] * (R - 0.85) + n[0] * s, 1.45, 5.75, 0.25, k % 3 === 0 ? PURPLE : k % 3 === 1 ? YELLOW : GREY, PALE, false, 12);
    b.slab(n[0] * R, n[1] * R, inn, 2.1, 5.75, 6.5, -0.3, 1.25, PALE, Look.Marble);
    { const f = R - 1.3, P = (s: number, y: number, r = f): V => [n[0] * r - n[1] * s, y, n[1] * r + n[0] * s]; // pointed and curved gables take turns
      if (k % 2) { b.quad(P(-2.25, 6.5), P(2.25, 6.5), P(0, 7.65), P(0, 7.65), PALE, Look.Marble, [inn[0], 0, inn[1]]); for (const s of [-1, 1]) b.quad(P(2.25 * s, 6.5), P(0, 7.65), P(0, 7.65, R), P(2.25 * s, 6.5, R), PALE, Look.Marble); }
      else b.sheet(10, 1, (u, v) => { const s = (u - 0.5) * 4.5; return P(s, 6.5 + 1.05 * (1 - (s / 2.25) ** 2) * v); }, PALE, Look.Marble, [4.5, 1]); }
    const holy = k === 2; // Raphael lies under the third of these on the left
    b.statue(n[0] * (R - 0.35), n[1] * (R - 0.35), 1.45, holy ? 2.6 : 2.4); { const u = F(m, R - 1.3, 0); b.wall(u[0] - n[1] * 2.25, u[2] + n[0] * 2.25, u[0] + n[1] * 2.25, u[2] - n[0] * 2.25); for (const s of [-1, 1]) b.wall(u[0] - n[1] * 2.25 * s, u[2] + n[0] * 2.25 * s, n[0] * R - n[1] * 2.25 * s, n[1] * R + n[0] * 2.25 * s); }
    // The recess itself.
    b.dim = 0.72;
    const top = k === 0 || k === 4 ? ORDER : ORDER - 0.3;
    for (const s of [-HALF, HALF]) { b.quad(side(s, X, 0), side(s, back, 0), side(s, back, top), side(s, X, top), "cbb88f", Look.Marble); const u = side(s, X, 0), w = side(s, back, 0); b.wall(u[0], u[2], w[0], w[2]); }
    b.quad(side(-HALF, X - 0.5, 0.01), side(HALF, X - 0.5, 0.01), side(HALF, back + (round ? HALF : 0), 0.01), side(-HALF, back + (round ? HALF : 0), 0.01), "b9a98c", Look.Marble, [0, 1, 0]);
    if (round) {
      const c = (t: number, r: number, y: number): V => side(-Math.cos(t * Math.PI) * r, back + Math.sin(t * Math.PI) * r, y);
      b.sheet(16, 1, (u, v) => c(u, HALF, top * v), k === 4 ? "c8b48a" : "bfa67a", Look.Marble, [15, top]); for (let i = 0; i < 8; i++) { const u = c(i / 8, HALF, 0), w = c((i + 1) / 8, HALF, 0); b.wall(u[0], u[2], w[0], w[2]); }
      b.sheet(16, 1, (u, v) => c(u, HALF - 0.05, 1.3 * v), PALE, Look.Marble, [15, 1]);
      if (k === 4) b.sheet(16, 8, (u, v) => { const e = v * 90 * rad; return c(u, HALF * Math.cos(e), ORDER + HALF * Math.sin(e)); }, "b58f3e", Look.Mosaic, [15, 8]); else b.quad(side(-HALF, X, top), side(HALF, X, top), side(HALF, back + HALF, top), side(-HALF, back + HALF, top), PALE, Look.Plain, [0, -1, 0]);
    } else if (k) { b.quad(side(-HALF, back, 0), side(HALF, back, 0), side(HALF, back, top), side(-HALF, back, top), "bfa67a", Look.Marble); const u = side(-HALF, back, 0), w = side(HALF, back, 0); b.wall(u[0], u[2], w[0], w[2]); b.quad(side(-HALF, X, top), side(HALF, X, top), side(HALF, back, top), side(-HALF, back, top), PALE, Look.Plain, [0, -1, 0]); }
    if (round && k !== 4 || !round && k) { // shrines, altars and the tombs of the kings
      const r = back + (round ? HALF : 0) - 0.1, q = side(0, r, 0), i: [number, number] = [-d[0], -d[1]], king = k === 2 || k === 6;
      b.slab(q[0], q[2], i, king ? 2.3 : 1.7, 0, 1.2, 0, king ? 1.3 : 1.1, king ? "4b3b36" : PALE, Look.Marble); b.slab(q[0], q[2], i, king ? 1.7 : 1.2, 1.2, king ? 4.6 : 5, 0, 0.35, king ? "3b3a36" : "8d6f4c", king ? Look.Bronze : Look.Marble); if (king) { b.slab(q[0], q[2], i, 1.2, 2.4, 3.4, 0.35, 0.42, "b98a3a", Look.Gold); b.slab(q[0], q[2], i, 0.5, 4.6, 5.6, 0, 0.3, "b98a3a", Look.Gold); } else b.statue(q[0] + i[0] * 0.75, q[2] + i[1] * 0.75, 1.2, 2.5);
      const e = side(0, r - 1.6, 0); b.post(e[0], e[2], 0.3); b.wall(q[0] - d[1] * 2.3 - d[0] * 1.4, q[2] + d[0] * 2.3 - d[1] * 1.4, q[0] + d[1] * 2.3 - d[0] * 1.4, q[2] - d[0] * 2.3 - d[1] * 1.4);
    }
    b.dim = 1;
    if (k && k !== 4) { // two columns stand in the mouth of each, under a beam
      for (const s of [-1.62, 1.62]) { const p = side(s, X + 0.35, 0); b.column(p[0], p[2], 0, 10.7, 0.56, k % 2 ? VIOLET : YELLOW, PALE); }
      for (const [y0, y1, o] of [[10.7, 11.35, 0.05], [11.35, 12.1, 0], [12.1, ORDER, 0.05]] as const) { b.quad(side(-HALF, X - 0.2 - o, y0), side(HALF, X - 0.2 - o, y0), side(HALF, X - 0.2 - o, y1), side(-HALF, X - 0.2 - o, y1), o ? PALE : PURPLE, Look.Marble); } b.quad(side(-HALF, X - 0.2, 10.7), side(HALF, X - 0.2, 10.7), side(HALF, X + 0.95, 10.7), side(-HALF, X + 0.95, 10.7), PALE, Look.Plain, [0, -1, 0]);
      arc(b, a - open, a + open, R - 0.02, 10.7, 11.35, PALE); arc(b, a - open, a + open, R - 0.01, 11.35, 12.1, PURPLE);
    } else { // the entrance and the apse opposite rise through the upper storey under an arch
      for (const s of [-HALF - 0.05, HALF + 0.05]) { const p = side(s * 1.06, X - 0.75, 0); if (k === 4) b.column(p[0], p[2], 0, 10.7, 0.56, VIOLET, PALE); }
      b.sheet(18, 1, (u, v) => side(-Math.cos(u * Math.PI) * HALF, X + (back - X) * v - 0.3, ORDER + Math.sin(u * Math.PI) * HALF), k ? "c0a05c" : PALE, k ? Look.Mosaic : Look.Plain, [15, 6]);
      // Wall of the upper storey around the arch.
      b.sheet(18, 6, (u, v) => { const s = -Math.cos(u * Math.PI) * HALF, y = ORDER + Math.sin(u * Math.PI) * HALF, e = a + Math.asin(s / R) / rad, r = Math.sqrt(R * R); return at(e, r, y + (SPRING - 0.9 - y) * v); }, "d3c4a2", Look.Marble, [9.5, 4]);
      b.sheet(24, 1, (u, v) => { const t = u * Math.PI, q = HALF + 0.75 * v; return at(a + Math.asin((-Math.cos(t) * q) / R) / rad, R - 0.12, ORDER + Math.sin(t) * q); }, PALE, Look.Marble, [16, 1]);
    }
  }
  { // The doorway: bronze doors stand open, and the porch beyond is bright.
    const X = Math.sqrt(R * R - HALF * HALF), z = -(X + 6.2), w = 3, h = 11.6;
    for (const s of [-1, 1]) { b.box(Math.min(s * w, s * 6), 0, z - 0.7, Math.max(s * w, s * 6), 17.7, z, PALE, Look.Marble); b.quad([s * w, 0, z - 0.7], [s * (w + 0.35), 0, z - 3.7], [s * (w + 0.35), 7.2, z - 3.7], [s * w, 7.2, z - 0.7], "4d4a34", Look.Bronze); b.wall(s * w, z, s * w, z - 6); }
    b.box(-w, 7.6, z - 0.7, w, 17.7, z, PALE, Look.Marble); b.quad([-w, 7.6, z + 0.02], [w, 7.6, z + 0.02], [w, h, z + 0.02], [-w, h, z + 0.02], "4d4a34", Look.Bronze);
    b.quad([-8, -0.1, z - 5], [8, -0.1, z - 5], [8, 12, z - 5], [-8, 12, z - 5], "cfd6da", Look.Glow); b.quad([-w, 0.015, z + 0.2], [w, 0.015, z + 0.2], [w, 0.015, z - 5], [-w, 0.015, z - 5], "b9a98c", Look.Marble); b.wall(-w, z - 4.5, w, z - 4.5);
  }
  // Two great cornices, above the columns and at the foot of the dome. The first stops at the two arches.
  for (const [a0, a1] of [[open, 180 - open], [180 + open, 360 - open]]) { band(b, a0, a1, [[0, 12.1], [0.12, 12.15], [0.18, 12.5], [0.75, 12.75], [0.8, 13.15], [0, 13.2]], PALE); }
  band(b, 0, 360, [[0, 20.7], [0.15, 20.8], [0.2, 21.1], [0.75, 21.3], [0.8, 21.7], [0, 21.75]], PALE);
  // The upper storey, as it was redone in 1747: panels, and blind windows under small gables.
  for (const [a0, a1] of [[open, 180 - open], [180 + open, 360 - open]]) {
    arc(b, a0, a1, R, 13.1, 20.8, "d3c4a2"); arc(b, a0, a1, R - 0.05, 13.2, 14.2, VIOLET);
    const n = 13; for (let i = 0; i < n; i++) { const m = a0 + ((a1 - a0) * (i + 0.5)) / n, q = dir(m), z: [number, number] = [-q[0], -q[1]]; if (i % 2 === 0) { b.slab(q[0] * R, q[1] * R, z, 1.15, 14.6, 18.6, -0.3, 0.14, PALE, Look.Marble); b.slab(q[0] * R, q[1] * R, z, 0.82, 15, 18.3, 0.1, 0.16, "3f3a35"); b.quad([q[0] * (R - 0.22) + q[1] * 1.4, 18.7, q[1] * (R - 0.22) - q[0] * 1.4], [q[0] * (R - 0.22) - q[1] * 1.4, 18.7, q[1] * (R - 0.22) + q[0] * 1.4], [q[0] * (R - 0.22), 19.5, q[1] * (R - 0.22)], [q[0] * (R - 0.22), 19.5, q[1] * (R - 0.22)], PALE, Look.Marble); } else { b.slab(q[0] * R, q[1] * R, z, 1.3, 15, 19, -0.3, 0.05, PURPLE, Look.Marble); b.slab(q[0] * R, q[1] * R, z, 1.02, 15.3, 18.7, 0, 0.08, YELLOW, Look.Marble); } }
  }
  // The dome: concrete, cast around five rings of 28 stepped coffers, smooth above, with the eye open to the sky.
  const dome = (a: number, e: number, deep = 0): V => at(a, (R + deep) * Math.cos(e * rad), SPRING + (R + deep) * Math.sin(e * rad)), rows = [3.5, 16.5, 28, 38.5, 48, 56], C = "c9bca2", w = 360 / 28, top = Math.acos(EYE / R) / rad;
  const shell = (a0: number, a1: number, e0: number, e1: number, d0 = 0, nu = 1, nv = 1) => b.sheet(nu, nv, (u, v) => dome(a0 + (a1 - a0) * u, e0 + (e1 - e0) * v, d0), C, Look.Plain, [1, 1]);
  shell(0, 360, 0, rows[0], 0, 112, 1); shell(0, 360, rows[5], top, 0, 96, 8);
  for (let r = 0; r < 5; r++) for (let i = 0; i < 28; i++) {
    let a0 = i * w, a1 = a0 + w, e0 = rows[r], e1 = rows[r + 1]; const h = e1 - e0; let deep = 0;
    for (let s = 0; s < 4; s++) {
      const ga = s ? w * 0.075 : w * 0.105, up = s ? h * 0.05 : h * 0.085, down = s ? h * 0.1 : h * 0.085, b0 = a0 + ga, b1 = a1 - ga, f0 = e0 + down, f1 = e1 - up, next = deep + (s < 3 ? 0.3 - s * 0.03 : 0);
      b.dim = 1 - s * 0.07; for (const [x0, x1] of [[a0, b0], [b0, b1], [b1, a1]]) { shell(x0, x1, e0, f0, deep); shell(x0, x1, f1, e1, deep); } shell(a0, b0, f0, f1, deep); shell(b1, a1, f0, f1, deep);
      b.dim = 0.8 - s * 0.06; const ring = (p: [number, number], q: [number, number]) => b.sheet(1, 1, (u, v) => dome(p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, deep + (next - deep) * v), C); if (s < 3) { ring([b0, f0], [b1, f0]); ring([b1, f0], [b1, f1]); ring([b1, f1], [b0, f1]); ring([b0, f1], [b0, f0]); }
      if (s === 3) { b.dim = 0.74; shell(b0, b1, f0, f1, deep); }
      a0 = b0; a1 = b1; e0 = f0; e1 = f1; deep = next;
    }
    b.dim = 1;
  }
  const y = SPRING + R * Math.sin(top * rad); b.sheet(48, 1, (u, v) => at(u * 360, EYE - 0.02, y + v * 1.4), "6d6a52", Look.Bronze, [27, 1]); b.sheet(48, 1, (u, v) => at(u * 360, EYE * v, y + 1.4), "000000", Look.Sky);
  // The high altar and a rope before it.
  b.box(-1.7, 0, 21.5, 1.7, 1.15, 22.6, PALE, Look.Marble, true); b.box(-0.35, 1.15, 22, 0.35, 2.4, 22.3, "b98a3a", Look.Gold); b.box(-3.4, 0, 20.4, 3.4, 0.16, 26, PALE, Look.Marble);
  for (const s of [-1, 1]) for (const z of [9, 11.2, 13.4]) { b.box(s * 3.2 - 1.9, 0.42, z, s * 3.2 + 1.9, 0.5, z + 0.42, "5a3d26"); b.box(s * 3.2 - 1.9, 0.5, z + 0.36, s * 3.2 + 1.9, 0.95, z + 0.42, "5a3d26"); }
}

export const PANTHEON: Plan = {
  id: "pantheon", name: "Inside the Pantheon", lat: 41.898555, lon: 12.476834, turn: -3.4,
  about: `<p>Built from published measurements: the 43.5-metre sphere that fits inside, the oculus, the ring of 18 columns, five rings of 28 coffers. The steps of the coffers, the marble panels, the paving and small furnishings were drawn by eye, and paintings are left out. Sunlight falls through the oculus where the real sun would send it.</p>`,
  out: { lat: 41.89915, lon: 12.47679, heading: 177 }, start: { x: 0, z: -25.4, to: [0, 0] }, exit: { x: 0, z: -29.6, r: 2.6 },
  open: [{ at: [0, 43.2, 0], r: EYE, face: [0, -1, 0] }, { at: [0, 4, -29.5], r: 2.6, face: [0, 0, 1] }], lamps: [[0, 7, 25.5, 0.55], [-25, 6, 0, 0.35], [25, 6, 0, 0.35], [-17.5, 8, -17.5, 0.2], [17.5, 8, -17.5, 0.2], [-17.5, 8, 17.5, 0.2], [17.5, 8, 17.5, 0.2]], glow: [0.36, 0.1],
  // Squares and discs of coloured stone take turns, between bands of pale marble.
  floor: `vec2 g=(m-23.)/3.98,i=floor(g+.5),q=(g-i)*3.98; vec3 pale=vein(vec3(.62,.56,.44),vP), yel=vein(vec3(.60,.40,.16),vP), pur=vein(vec3(.27,.13,.115),vP), gry=vein(vec3(.30,.30,.29),vP); vec2 a=abs(q); float s=max(a.x,a.y),r=length(q),k=mod(i.x+i.y,2.);
    vec3 f=mix(mix(k<.5?gry:pur,k<.5?pale:yel,edge(s-.78,px)),pale,edge(s-1.42,px)); if(k>.5) f=mix(mix(gry,yel,edge(r-1.28,px)),pale,edge(s-1.42,px)); float b=s-1.58; f=mix(f,mix(yel,pur,step(.5,fract((i.x-i.y)*.5))),edge(b,px)*(1.-edge(s-1.82,px))); return mix(f,vec3(.42,.34,.24),smoothstep(.5,2.,px));`,
  stops: [
    { name: "The great door", note: "Two bronze doors, ancient and much repaired, under a bronze grille", at: [0, -23], to: [0, 0], pitch: 8 },
    { name: "Under the oculus", note: "The only window: a round opening almost 9 metres across, 43 metres up. Rain falls in and drains through the floor", at: [0, -1], to: [0, 8], pitch: 62 },
    { name: "Dome", note: "The largest dome of plain concrete in the world, still, after 1,900 years", at: [0, -15], to: [0, 10], pitch: 34 },
    { name: "Tomb of Raphael", note: "The painter asked to be buried here. He died in 1520, aged 37", at: [12.5, 5.2], to: [20, 8.3], pitch: 4 },
    { name: "Tomb of Victor Emmanuel II", note: "First king of united Italy, died 1878", at: [-14.5, 0], to: [-26, 0], pitch: 6 },
    { name: "Tomb of Umberto I", note: "Second king of Italy, killed in 1900; Queen Margherita lies below", at: [14.5, 0], to: [26, 0], pitch: 6 },
    { name: "High altar", note: "The Pantheon has been a church, Saint Mary and the Martyrs, since 609", at: [0, 14.5], to: [0, 25], pitch: 12 },
  ],
  build,
};
