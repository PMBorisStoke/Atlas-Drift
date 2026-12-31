import { Look, type Build, type Plan, type V } from "./hall";
import { head, limb } from "./parts";

/** The Lincoln Memorial. Published by the National Park Service: central chamber 60 by 74 feet, side chambers 38 by 63, all 60 feet high; eight Ionic columns of 50 feet, 5 feet 6 inches thick;
 * statue 19 feet high and wide on a pedestal 10 feet high, 16 wide and 17 deep. By eye: the statue's folds, the girders' pattern, how far it stands from the wall. The two murals appear as colour only. */
const ft = 0.3048, W = 30 * ft, D = 37 * ft, H = 60 * ft, SIDE = 31.5 * ft, T = 1.9, FAR = W + T + 38 * ft, COL = 50 * ft, LIME="cdbfa6", PINK = "b7968a", WHITE = "e2ddd3", BRONZE = "5a4a30";

function ionic(b: Build, x: number, z: number): void {
  const r = (5.5 * ft) / 2, y = COL - 1.15; b.turned(x, z, [[r * 1.38, 0], [r * 1.38, 0.18], [r * 1.42, 0.3], [r * 1.34, 0.42], [r * 1.16, 0.5], [r * 1.16, 0.62], [r * 1.24, 0.74], [r * 1.06, 0.86], [r, 0.98]], LIME, Look.Plain, 24);
  b.turned(x, z, [[r, 0.98], [r * 0.985, 5], [r * 0.93, 10], [r * 0.86, y]], LIME, Look.Flute, 32); b.turned(x, z, [[r * 0.86, y], [r * 0.95, y + 0.08], [r * 0.9, y + 0.2], [r * 1.12, y + 0.42]], LIME, Look.Plain, 24);
  // The scrolls look into the middle hall and out of it.
  for (const s of [-1, 1]) for (const k of [-1, 1]) { const cx = x + k * r * 1.12, cz = z + s * r * 0.92; b.sheet(20, 1, (u, v) => [cx + Math.cos(u * 6.283) * 0.42, y + 0.32 + Math.sin(u * 6.283) * 0.42, cz - s * v * r * 0.9], LIME); for (let q = 0; q < 3; q++) b.sheet(20, 1, (u, v) => { const R = 0.42 - q * 0.13 - v * 0.045; return [cx + Math.cos(u * 6.283) * R, y + 0.32 + Math.sin(u * 6.283) * R, cz + s * (0.03 * (q + 1) + v * 0.03)]; }, q % 2 ? "c9bfab" : LIME); b.sheet(16, 1, (u, v) => [cx + Math.cos(u * 6.283) * 0.16 * v, y + 0.32 + Math.sin(u * 6.283) * 0.16 * v, cz + s * 0.13], LIME); }
  b.box(x - r * 1.05, y + 0.52, z - r * 0.98, x + r * 1.05, y + 0.78, z + r * 0.98, LIME); b.box(x - r * 1.2, y + 0.78, z - r * 1.2, x + r * 1.2, COL, z + r * 1.2, LIME); b.post(x, z, r * 1.35);
}

/** Lincoln seated, by Daniel Chester French, seen from the front as looking along +x. The chair's arms end in bundles of rods. */
function lincoln(b: Build): void {
  const X = -7.1, by = 10 * ft, y = by + 1.58 * ft, M = Look.Marble, C = WHITE;
  b.box(X - 2.6, 0, -2.44, X + 2.58, 0.5, 2.44, WHITE, M, true); b.box(X - 2.45, 0.5, -2.3, X + 2.45, by - 0.35, 2.3, WHITE, M); b.box(X - 2.6, by - 0.35, -2.44, X + 2.58, by, 2.44, WHITE, M); b.box(X - 2.3, by, -2.1, X + 2.35, y, 2.1, WHITE, M);
  for (let i = 0; i < 3; i++) b.quad([X + 2.46, 0.8, -2.05 + i * 1.4], [X + 2.46, 0.8, -0.75 + i * 1.4], [X + 2.46, by - 0.6, -0.75 + i * 1.4], [X + 2.46, by - 0.6, -2.05 + i * 1.4], "e4dfd5", M, [1, 0, 0]);
  const L = (p: [number, number, number, number, number?][], s = 14) => limb(b, p.map(([x, h, z, a, c]) => [X + x, y + h, z, a, c]), C, M, s);
  // Chair: seat, back, arms.
  b.box(X - 1.9, y, -1.75, X + 0.35, y + 1.95, 1.75, C, M); b.box(X - 2.05, y + 1.9, -1.6, X - 1.45, y + 4.35, 1.6, C, M); b.sheet(1, 8, (u, v) => { const a = v * Math.PI; return [X - 1.45 - u * 0.6, y + 4.35 + Math.sin(a) * 0.12, Math.cos(a) * 1.6]; }, C, M);
  for (const s of [-1, 1]) {
    b.box(X - 1.9, y + 1.95, s * 1.62 - 0.36, X + 0.55, y + 2.62, s * 1.62 + 0.36, C, M); // arm
    for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i / 8) * Math.PI, zz = s * 1.62 + Math.sin(a) * 0.36, xx = X + 0.5 + Math.cos(a) * 0.3; b.turned(xx, zz, [[0.085, y], [0.085, y + 2.6], [0.05, y + 2.68]], C, M, 6); } for (const h of [0.5, 1.4, 2.25]) b.sheet(10, 1, (u, v) => { const a = -Math.PI / 2 + u * Math.PI; return [X + 0.5 + Math.cos(a) * 0.41, y + h + v * 0.1, s * 1.62 + Math.sin(a) * 0.46]; }, "e2ddd2", M);
    // Leg: hip, knee, ankle. The right foot is drawn back a little.
    const f = s > 0 ? -0.22 : 0.12;
    L([[-0.9, 2.3, s * 0.42, 0.5, 0.45], [0.0, 2.45, s * 0.52, 0.47, 0.42], [0.95, 2.48, s * 0.6, 0.38, 0.36], [1.28, 2.2, s * 0.61, 0.33, 0.33], [1.22 + f * 0.4, 1.5, s * 0.6, 0.3, 0.31], [1.12 + f, 0.75, s * 0.6, 0.25, 0.27], [1.12 + f, 0.25, s * 0.6, 0.26, 0.28]]);
    L([[0.85 + f, 0.17, s * 0.6, 0.15, 0.16], [1.25 + f, 0.2, s * 0.61, 0.22, 0.2], [1.75 + f, 0.12, s * 0.64, 0.23, 0.13], [2.02 + f, 0.08, s * 0.65, 0.14, 0.08]]);
    // Arm: shoulder, elbow on the chair, hand over its end. The left is clenched, the right open.
    L([[-0.92, 4.02, s * 0.82, 0.3, 0.3], [-0.86, 3.6, s * 1.15, 0.33, 0.31], [-0.72, 3.0, s * 1.42, 0.31, 0.28], [-0.2, 2.86, s * 1.56, 0.27, 0.22], [0.35, 2.8, s * 1.58, 0.21, 0.17]]);
    if (s < 0) { b.lump([X + 0.62, y + 2.84, s * 1.57], 0.21, 0.19, 0.25, [1, 0], C, M); for (let i = 0; i < 4; i++) b.lump([X + 0.8, y + 2.88 - i * 0.075, s * 1.57], 0.17, 0.05, 0.07, [1, 0], C, M); }
    else { b.lump([X + 0.6, y + 2.8, s * 1.57], 0.21, 0.09, 0.26, [1, 0], C, M); for (let i = 0; i < 4; i++) L([[0.75, 2.8, s * 1.57 - 0.16 + i * 0.105, 0.055, 0.055], [0.98, 2.76, s * 1.57 - 0.17 + i * 0.11, 0.05, 0.05], [1.05, 2.56, s * 1.57 - 0.17 + i * 0.11, 0.045, 0.045]], 6); }
  }
  // Coat, open over the waistcoat, its skirts hanging beside the legs.
  L([[-0.98, 2.1, 0, 0.95, 0.66], [-1.0, 2.7, 0, 0.86, 0.6], [-1.02, 3.3, 0, 0.9, 0.57], [-1.05, 3.85, 0, 0.93, 0.48], [-1.05, 4.15, 0, 0.62, 0.36], [-1.02, 4.32, 0, 0.3, 0.27]], 22);
  for (const s of [-1, 1]) { b.sheet(6, 8, (u, v) => { const h = 4.1 - v * 1.75; return [X - 0.6 + Math.sin(v * 2.6) * 0.18 + u * 0.05, y + h, s * (0.1 + v * 0.32 + u * (0.32 - v * 0.05))]; }, "e6e1d7", M); b.sheet(10, 6, (u, v) => [X - 0.3 + u * 1.2 - v * 0.15, y + 2.45 - v * (1.75 + 0.1 * Math.sin(u * 9)), s * (0.98 + 0.07 * Math.sin(u * 14 + v * 3) + v * 0.1)], C, M); }
  b.box(X - 0.62, y + 3.98, -0.2, X - 0.52, y + 4.12, 0.2, "e2ddd2", M);
  for (let i = 0; i < 5; i++) b.lump([X - 0.43 + i * 0.012, y + 3.62 - i * 0.22, 0], 0.035, 0.035, 0.03, [1, 0], C, M);
  // The head bends forward: long face, deep eyes, a beard along the jaw without a moustache, thick hair.
  L([[-1.0, 4.2, 0, 0.27, 0.27], [-0.95, 4.42, 0, 0.23, 0.24], [-0.9, 4.65, 0, 0.23, 0.24]]);
  head(b, [X - 0.8, y + 4.95, 0], 1.1, [1, 0], C, M, { beard: 1, hair: 1, nod: 0.2, lean: 1 });
}

function build(b: Build): void {
  const wall = (a: V, c: V, n: V, y0: number, y1: number) => { b.quad([a[0], y0, a[2]], [c[0], y0, c[2]], [c[0], y1, c[2]], [a[0], y1, a[2]], LIME, Look.Stone, n); };
  b.quad([-D - 1, 0, -FAR], [D + 12, 0, -FAR], [D + 12, 0, FAR], [-D - 1, 0, FAR], PINK, Look.Floor, [0, 1, 0]);
  // Walls on a base of pink marble.
  const run = (x0: number, z0: number, x1: number, z1: number, n: V, solid = true) => { wall([x0, 0, z0], [x1, 0, z1], n, 0, H); const o = 0.12, k = (y0: number, y1: number, d: number, c: string) => { b.quad([x0 + n[0] * d, y0, z0 + n[2] * d], [x1 + n[0] * d, y0, z1 + n[2] * d], [x1 + n[0] * d, y1, z1 + n[2] * d], [x0 + n[0] * d, y1, z0 + n[2] * d], c, Look.Marble, n); b.quad([x0, y1, z0], [x1, y1, z1], [x1 + n[0] * d, y1, z1 + n[2] * d], [x0 + n[0] * d, y1, z0 + n[2] * d], c, Look.Marble, [0, 1, 0]); }; k(0, 1.05, o, PINK); k(COL + 0.05, COL + 0.5, 0.18, LIME); k(H - 0.9, H, 0.5, LIME); if (solid) b.wall(x0, z0, x1, z1); };
  run(-D, W + 0.2, -D, -W - 0.2, [1, 0, 0]);
  for (const s of [-1, 1]) {
    run(-SIDE, s * (W + T), -SIDE, s * FAR, [1, 0, 0]); run(SIDE, s * (W + T), SIDE, s * FAR, [-1, 0, 0]); run(-SIDE, s * FAR, SIDE, s * FAR, [0, 0, -s]);
    // The row of four between middle hall and side hall, under a beam as deep as it is wide.
    for (let i = 0; i < 4; i++) ionic(b, -SIDE + ((i + 1) * SIDE * 2) / 5 + (i - 1.5) * 0.35, s * (W + T / 2));
    b.box(-D, COL, s > 0 ? W : -W - T, D, H, s > 0 ? W + T : -W, LIME, Look.Stone); for (const e of [-1, 1]) { const x0 = e > 0 ? SIDE - 0.35 : -D, x1 = e > 0 ? D : -SIDE + 0.35; b.box(x0, 0, s > 0 ? W : -W - T, x1, COL, s > 0 ? W + T : -W, LIME, Look.Stone, true); }
    // Jules Guerin's mural above the speech: figures in gold, blue and green, too fine to draw here.
    b.sheet(30, 5, (u, v) => [-9.14 + u * 18.28, 37 * ft + v * 12 * ft * 0.98, s * (FAR - 0.06)], (u, v) => { const g = Math.abs(u - 0.5) < 0.09, k = Math.abs(Math.sin(u * 60)) * (v < 0.72 ? 1 : 0); return v < 0.06 ? "6d6a4c" : g && v < 0.85 ? "e6d9b8" : k > 0.75 ? ["6f5f48", "7a6a50", "5c6668", "85744e"][Math.floor(u * 30) % 4] : v > 0.6 ? "8f9a86" : "77835f"; }, Look.Plain, [18, 4]);
    b.plate(s > 0 ? 0 : 1, [s * 7.6, 1.9, s * (FAR - 0.05)], [-s * 7.6, 1.9, s * (FAR - 0.05)], [-s * 7.6, 10.4, s * (FAR - 0.05)], [s * 7.6, 10.4, s * (FAR - 0.05)], LIME);
    for (const q of [-1, 1]) { b.slab(q * 8.5, s * FAR, [0, -s], 0.32, 1.05, 10.9, 0, 0.14, LIME, Look.Flute); b.lump([q * 8.5, 11.4, s * (FAR - 0.12)], 0.5, 0.35, 0.1, [0, -s], LIME, Look.Plain); }
  }
  b.plate(2, [-D + 0.05, 9.1, W * 0.62], [-D + 0.05, 9.1, -W * 0.62], [-D + 0.05, 12.7, -W * 0.62], [-D + 0.05, 12.7, W * 0.62], LIME);
  // Ceiling: bronze girders with panes of marble soaked in wax, so thin that daylight comes through.
  for (const [x0, x1, z0, z1, nx, nz] of [[-D, D, -W, W, 6, 5], [-SIDE, SIDE, W + T, FAR, 5, 3], [-SIDE, SIDE, -FAR, -W - T, 5, 3]]) {
    b.quad([x0, H, z0], [x1, H, z0], [x1, H, z1], [x0, H, z1], "f3ead6", Look.Out, [0, -1, 0]);
    for (let i = 0; i <= nx; i++) { const x = x0 + ((x1 - x0) * i) / nx; b.box(x - 0.28, H - 0.85, z0, x + 0.28, H, z1, BRONZE, Look.Bronze); b.box(x - 0.34, H - 0.62, z0, x + 0.34, H - 0.5, z1, "7d6538", Look.Bronze); }
    for (let i = 0; i <= nz; i++) { const z = z0 + ((z1 - z0) * i) / nz; b.box(x0, H - 0.8, z - 0.22, x1, H - 0.02, z + 0.22, BRONZE, Look.Bronze); }
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) for (let k = 1; k < 4; k++) { const x = x0 + ((x1 - x0) * (i + k / 4)) / nx, a = z0 + ((z1 - z0) * j) / nz, c = z0 + ((z1 - z0) * (j + 1)) / nz; b.box(x - 0.05, H - 0.16, a, x + 0.05, H - 0.01, c, "7d6538", Look.Bronze); }
  }
  // The way in: walls end short, two columns stand between them, and the outer colonnade beyond.
  for (const s of [-1, 1]) { b.box(D, 0, s > 0 ? 6.9 : -W - T, D + 1.7, H, s > 0 ? W + T : -6.9, LIME, Look.Stone, true); b.turned(D + 0.9, s * 2.55, [[1.06, 0], [1.03, 5], [0.84, 12.3], [1.2, 12.9], [1.24, 13.1]], LIME, Look.Flute, 28); b.box(D - 0.4, 13.1, s * 2.55 - 1.3, D + 2.2, 13.6, s * 2.55 + 1.3, LIME); b.post(D + 0.9, s * 2.55, 1.2); b.wall(D + 1.7, s * 6.9, D + 9, s * 6.9); }
  b.box(D, 13.6, -6.9, D + 1.8, H, 6.9, LIME, Look.Stone); b.wall(D + 5.5, -7, D + 5.5, 7);
  for (let i = -3; i < 3; i++) { const z = (i + 0.5) * 4.85; b.turned(D + 6.6, z, [[1.13, 0], [1.1, 5], [0.9, 12.3], [1.25, 13], [1.3, 13.2]], LIME, Look.Flute, 24); } b.box(D + 5.6, 13.41, -W - T, D + 7.7, 16.5, W + T, LIME, Look.Stone); b.quad([D, 15.8, -W - T], [D + 8, 15.8, -W - T], [D + 8, 15.8, W + T], [D, 15.8, W + T], LIME, Look.Plain, [0, -1, 0]);
  b.quad([1900, -300, -2600], [1900, -300, 2600], [1900, 1600, 2600], [1900, 1600, -2600], "ffffff", Look.Sky);
  // Outside, true to distance: the steps fall away to the long pool, and the Washington Monument stands 1.28 km off.
  const O = Look.Out, far = 1280, base = -17; b.quad([D + 9, -0.02, -40], [D + 60, base, -60], [D + 60, base, 60], [D + 9, -0.02, 40], "b9b4a8", O); b.quad([D + 60, base, -700], [far + 400, base, -700], [far + 400, base, 700], [D + 60, base, 700], "6f8453", O); b.quad([D + 105, base + 0.4, -25.5], [D + 723, base + 0.4, -25.5], [D + 723, base + 0.4, 25.5], [D + 105, base + 0.4, 25.5], "9fb4c4", O);
  for (const s of [-1, 1]) for (let i = 0; i < 46; i++) { const x = D + 90 + i * 15, z = s * (52 + (i % 3) * 9), h = 15 + ((i * 7) % 5) * 1.6; b.sheet(8, 4, (u, v) => [x + Math.cos(u * 6.28) * Math.cos((v - 0.5) * 3.14) * 9, base + h * 0.6 + Math.sin((v - 0.5) * 3.14) * h * 0.5, z + Math.sin(u * 6.28) * Math.cos((v - 0.5) * 3.14) * 9], i % 2 ? "4f6b3c" : "587544", O); }
  { const h = 169 - 16.8, a = 8.4, t = 5.25, top = -2, P = (r: number, y: number, k: number): V => [far + r * [-1, 1, 1, -1][k], y, r * [-1, -1, 1, 1][k]]; for (let k = 0; k < 4; k++) { const q = (k + 1) % 4, c = k === 3 ? "efe9dc" : "d5cfc2", f = (y: number) => a + ((t - a) * y) / h; b.quad(P(a, top, k), P(a, top, q), P(f(46), top + 46, q), P(f(46), top + 46, k), c, O); b.quad(P(f(46), top + 46, k), P(f(46), top + 46, q), P(t, top + h, q), P(t, top + h, k), k === 3 ? "e2dac9" : "c8c1b2", O); b.quad(P(t, top + h, k), P(t, top + h, q), P(0.1, top + h + 16.8, q), P(0.1, top + h + 16.8, k), c, O); } }
  lincoln(b);
}

const SPEECH = `FOUR SCORE AND SEVEN YEARS AGO OUR FATHERS BROUGHT FORTH ON THIS CONTINENT A NEW NATION CONCEIVED IN LIBERTY AND DEDICATED TO THE PROPOSITION THAT ALL MEN ARE CREATED EQUAL ·
NOW WE ARE ENGAGED IN A GREAT CIVIL WAR TESTING WHETHER THAT NATION OR ANY NATION SO CONCEIVED AND SO DEDICATED CAN LONG ENDURE · WE ARE MET ON A GREAT BATTLEFIELD OF THAT WAR · WE HAVE COME TO DEDICATE A PORTION OF THAT FIELD AS A FINAL RESTING PLACE FOR THOSE WHO HERE GAVE THEIR LIVES THAT THAT NATION MIGHT LIVE · IT IS ALTOGETHER FITTING AND PROPER THAT WE SHOULD DO THIS · BUT IN A LARGER SENSE WE CAN NOT DEDICATE~WE CAN NOT CONSECRATE~WE CAN NOT HALLOW~THIS GROUND · THE BRAVE MEN LIVING AND DEAD WHO STRUGGLED HERE HAVE CONSECRATED IT FAR ABOVE OUR POOR POWER TO ADD OR DETRACT · THE WORLD WILL LITTLE NOTE NOR LONG REMEMBER WHAT WE SAY HERE BUT IT CAN NEVER FORGET WHAT THEY DID HERE · IT IS FOR US THE LIVING RATHER TO BE DEDICATED HERE TO THE UNFINISHED WORK WHICH THEY WHO FOUGHT HERE HAVE THUS FAR SO NOBLY ADVANCED · IT IS RATHER FOR US TO BE HERE DEDICATED TO THE GREAT TASK REMAINING BEFORE US~THAT FROM THESE HONORED DEAD WE TAKE INCREASED DEVOTION TO THAT CAUSE FOR WHICH THEY GAVE THE LAST FULL MEASURE OF DEVOTION~THAT WE HERE HIGHLY RESOLVE THAT THESE DEAD SHALL NOT HAVE DIED IN VAIN~THAT THIS NATION UNDER GOD SHALL HAVE A NEW BIRTH OF FREEDOM~AND THAT GOVERNMENT OF THE PEOPLE BY THE PEOPLE FOR THE PEOPLE SHALL NOT PERISH FROM THE EARTH ·`.replace(/~/g, "—");
const SECOND = `FELLOW COUNTRYMEN · AT THIS SECOND APPEARING TO TAKE THE OATH OF THE PRESIDENTIAL OFFICE THERE IS LESS OCCASION FOR AN EXTENDED ADDRESS THAN THERE WAS AT THE FIRST · THEN A STATEMENT SOMEWHAT IN DETAIL OF A COURSE TO BE PURSUED SEEMED FITTING AND PROPER · NOW AT THE EXPIRATION OF FOUR YEARS DURING WHICH PUBLIC DECLARATIONS HAVE BEEN CONSTANTLY CALLED FORTH ON EVERY POINT AND PHASE OF THE GREAT CONTEST WHICH STILL ABSORBS THE ATTENTION AND ENGROSSES THE ENERGIES OF THE NATION LITTLE THAT IS NEW COULD BE PRESENTED · THE PROGRESS OF OUR ARMS UPON WHICH ALL ELSE CHIEFLY DEPENDS IS AS WELL KNOWN TO THE PUBLIC AS TO MYSELF AND IT IS I TRUST REASONABLY SATISFACTORY AND ENCOURAGING TO ALL · WITH HIGH HOPE FOR THE FUTURE NO PREDICTION IN REGARD TO IT IS VENTURED ·
ON THE OCCASION CORRESPONDING TO THIS FOUR YEARS AGO ALL THOUGHTS WERE ANXIOUSLY DIRECTED TO AN IMPENDING CIVIL WAR · ALL DREADED IT~ALL SOUGHT TO AVERT IT · WHILE THE INAUGURAL ADDRESS WAS BEING DELIVERED FROM THIS PLACE DEVOTED ALTOGETHER TO SAVING THE UNION WITHOUT WAR INSURGENT AGENTS WERE IN THE CITY SEEKING TO DESTROY IT WITHOUT WAR~SEEKING TO DISSOLVE THE UNION AND DIVIDE EFFECTS BY NEGOTIATION · BOTH PARTIES DEPRECATED WAR BUT ONE OF THEM WOULD MAKE WAR RATHER THAN LET THE NATION SURVIVE AND THE OTHER WOULD ACCEPT WAR RATHER THAN LET IT PERISH · AND THE WAR CAME ·
ONE EIGHTH OF THE WHOLE POPULATION WERE COLORED SLAVES NOT DISTRIBUTED GENERALLY OVER THE UNION BUT LOCALIZED IN THE SOUTHERN PART OF IT · THESE SLAVES CONSTITUTED A PECULIAR AND POWERFUL INTEREST · ALL KNEW THAT THIS INTEREST WAS SOMEHOW THE CAUSE OF THE WAR · TO STRENGTHEN PERPETUATE AND EXTEND THIS INTEREST WAS THE OBJECT FOR WHICH THE INSURGENTS WOULD REND THE UNION EVEN BY WAR WHILE THE GOVERNMENT CLAIMED NO RIGHT TO DO MORE THAN TO RESTRICT THE TERRITORIAL ENLARGEMENT OF IT · NEITHER PARTY EXPECTED FOR THE WAR THE MAGNITUDE OR THE DURATION WHICH IT HAS ALREADY ATTAINED · NEITHER ANTICIPATED THAT THE CAUSE OF THE CONFLICT MIGHT CEASE WITH OR EVEN BEFORE THE CONFLICT ITSELF SHOULD CEASE · EACH LOOKED FOR AN EASIER TRIUMPH AND A RESULT LESS FUNDAMENTAL AND ASTOUNDING · BOTH READ THE SAME BIBLE AND PRAY TO THE SAME GOD AND EACH INVOKES HIS AID AGAINST THE OTHER · IT MAY SEEM STRANGE THAT ANY MEN SHOULD DARE TO ASK A JUST GOD'S ASSISTANCE IN WRINGING THEIR BREAD FROM THE SWEAT OF OTHER MEN'S FACES BUT LET US JUDGE NOT THAT WE BE NOT JUDGED · THE PRAYERS OF BOTH COULD NOT BE ANSWERED~THAT OF NEITHER HAS BEEN ANSWERED FULLY · THE ALMIGHTY HAS HIS OWN PURPOSES · “WOE UNTO THE WORLD BECAUSE OF OFFENSES FOR IT MUST NEEDS BE THAT OFFENSES COME BUT WOE TO THAT MAN BY WHOM THE OFFENSE COMETH ·” IF WE SHALL SUPPOSE THAT AMERICAN SLAVERY IS ONE OF THOSE OFFENSES WHICH IN THE PROVIDENCE OF GOD MUST NEEDS COME BUT WHICH HAVING CONTINUED THROUGH HIS APPOINTED TIME HE NOW WILLS TO REMOVE AND THAT HE GIVES TO BOTH NORTH AND SOUTH THIS TERRIBLE WAR AS THE WOE DUE TO THOSE BY WHOM THE OFFENSE CAME SHALL WE DISCERN THEREIN ANY DEPARTURE FROM THOSE DIVINE ATTRIBUTES WHICH THE BELIEVERS IN A LIVING GOD ALWAYS ASCRIBE TO HIM · FONDLY DO WE HOPE~FERVENTLY DO WE PRAY~THAT THIS MIGHTY SCOURGE OF WAR MAY SPEEDILY PASS AWAY · YET IF GOD WILLS THAT IT CONTINUE UNTIL ALL THE WEALTH PILED BY THE BONDSMAN'S TWO HUNDRED AND FIFTY YEARS OF UNREQUITED TOIL SHALL BE SUNK AND UNTIL EVERY DROP OF BLOOD DRAWN WITH THE LASH SHALL BE PAID BY ANOTHER DRAWN WITH THE SWORD AS WAS SAID THREE THOUSAND YEARS AGO SO STILL IT MUST BE SAID “THE JUDGMENTS OF THE LORD ARE TRUE AND RIGHTEOUS ALTOGETHER ·”
WITH MALICE TOWARD NONE WITH CHARITY FOR ALL WITH FIRMNESS IN THE RIGHT AS GOD GIVES US TO SEE THE RIGHT LET US STRIVE ON TO FINISH THE WORK WE ARE IN TO BIND UP THE NATION'S WOUNDS TO CARE FOR HIM WHO SHALL HAVE BORNE THE BATTLE AND FOR HIS WIDOW AND HIS ORPHAN~TO DO ALL WHICH MAY ACHIEVE AND CHERISH A JUST AND LASTING PEACE AMONG OURSELVES AND WITH ALL NATIONS ·`.replace(/~/g, "—");

export const LINCOLN: Plan = {
  id: "lincoln", name: "Inside the Lincoln Memorial", lat: 38.889269, lon: -77.050176, turn: 0,
  about: `<p>Built from the National Park Service's measurements: a middle chamber of 60 by 74 feet, two side chambers of 38 by 63, all 60 feet high, with eight Ionic columns of 50 feet. The statue is 19 feet high on a pedestal of 10 feet. Both speeches can be read in full. The statue's folds and the bronze girders were drawn by eye, and the two murals appear only as colour.</p>`,
  out: { lat: 38.88927, lon: -77.049945, heading: 270 }, start: { x: D - 1.2, z: 0, to: [-D, 0] }, exit: { x: D + 5, z: 0, r: 1 },
  open: [{ at: [D + 2, 6, 0], r: 7, face: [-1, 0, 0] }, { at: [-6, H - 0.2, 0], r: 3.4, face: [0, -1, 0], soft: true }, { at: [5, H - 0.2, 0], r: 2.8, face: [0, -1, 0], soft: true }, { at: [0, H - 0.2, W + T + 5.8], r: 2.8, face: [0, -1, 0], soft: true }, { at: [0, H - 0.2, -W - T - 5.8], r: 2.8, face: [0, -1, 0], soft: true }],
  lamps: [[-1.5, 16, 0, 0.9], [-3, 15, 3, 0.35], [0, 14, 17, 0.55], [0, 14, -17, 0.55]], glow: [0.24, 0.2],
  plates: [{ text: SPEECH, w: 15.2, h: 8.5, cols: 3, size: 0.155 }, { text: SECOND, w: 15.2, h: 8.5, cols: 3, size: 0.097 }, { text: "IN THIS TEMPLE\nAS IN THE HEARTS OF THE PEOPLE\nFOR WHOM HE SAVED THE UNION\nTHE MEMORY OF ABRAHAM LINCOLN\nIS ENSHRINED FOREVER", w: 11.3, h: 3.6, size: 0.3, middle: true }],
  floor: `vec2 g=m/vec2(1.52,1.52),q=abs(fract(g)-.5); float e=.5-max(q.x,q.y); return vein(vec3(.42,.31,.27)*(.93+.14*h2(floor(g))),vP)*(1.-.35*(1.-smoothstep(.004,.012+px,e))*smoothstep(.3,.05,px));`,
  stops: [
    { name: "Abraham Lincoln", note: "Carved from 28 blocks of Georgia marble by the Piccirilli brothers, after Daniel Chester French. If he stood up he would be 28 feet tall", at: [5.6, 0], to: [-7, 0], pitch: 22 },
    { name: "His hands", note: "One is clenched and one is open. French said he wanted to show both strength and compassion", at: [-1.4, 2.6], to: [-6.4, -0.3], pitch: 34 },
    { name: "The Gettysburg Address", note: "The whole speech of 1863, in the south chamber. The mural above shows an angel freeing slaves", at: [0, 14.5], to: [0, 22], pitch: 14 },
    { name: "The Second Inaugural Address", note: "From March 1865, weeks before Lincoln's death: “With malice toward none, with charity for all”", at: [0, -14.5], to: [0, -22], pitch: 14 },
    { name: "Looking out over the Mall", note: "The Reflecting Pool and the Washington Monument. Martin Luther King Jr. spoke from the steps below in 1963", at: [D + 2.4, 0], to: [D + 40, 0], pitch: -2 },
  ],
  build,
};
