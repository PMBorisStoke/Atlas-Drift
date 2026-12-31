import * as THREE from "three";
import { surfaceMaterial } from "../render/materials";
import { finish, Mat, MeshBuilder, type V3 } from "../render/mesh";
import { sign, signMesh } from "./signs";
import { shopSignLines, shopSignWidth, type ShopSign } from "./shopsign";

const IRON = finish(Mat.Plain, "#1c2321");
const RED = finish(Mat.Plain, "#b42318");
const WHITE = finish(Mat.Plain, "#eceae4");
const YELLOW = finish(Mat.Plain, "#d6a93a");
const HYDRANT = finish(Mat.Plain, "#b42318");
const STEEL = finish(Mat.Plain, "#a9adac");
const WOOD = finish(Mat.Wood, "#7a5a3c");

export interface FurnitureData {
  junctions?: { x: number; z: number; names: string[]; heading?: number; blades?: { name: string; dir: [number, number] }[] }[];
  marks?: { kind: string; x: number; z: number; heading?: number; text?: string }[];
  lamps?: ([number, number] | { x: number; z: number })[];
  benches?: ([number, number] | { x: number; z: number })[];
  landmarks?: { kind: string; x: number; z: number; h: number; name?: string; form?: string; material?: string; colour?: string }[];
  shops?: ShopSign[];
  /** direction signs, one panel for each way on */ guides?: { x: number; z: number; heading: number; big: boolean; panels: { rows: string[]; back: string; fore: string }[] }[];
  steps?: { line: [number, number][]; width?: number; count?: number; handrail?: boolean }[];
  thermal?: ThermalSpot[];
  drive?: number[][][];
  walk?: number[][][];
}

export interface ThermalSpot {
  kind: "hot_spring" | "geyser" | "waterfall";
  x: number; z: number; h: number; r?: number; name?: string;
  interval?: number | null; duration?: number | null; height?: number | null;
  next?: number | null; source?: string;
  top?: [number, number]; base?: [number, number];
}

const xz = (p: [number, number] | { x: number; z: number }): [number, number] => Array.isArray(p) ? p : [p.x, p.z];
const rad = (deg = 0) => (deg * Math.PI) / 180;
const dirOf = (deg = 0): V3 => [Math.sin(rad(deg)), 0, -Math.cos(rad(deg))];

/** Street-name blades, stops, signals, hydrants, lamps and benches for a baked town. */
export class Furniture {
  readonly group = new THREE.Group();
  readonly posts: { x: number; z: number; r: number }[] = [];
  readonly landmarks: { kind: string; x: number; z: number; name?: string }[] = [];
  readonly shops: ShopSign[];

  constructor(data: FurnitureData, height: (x: number, z: number) => number) {
    this.shops = data.shops ?? [];
    const m = new MeshBuilder();
    for (const j of data.junctions ?? []) {
      const y = height(j.x, j.z);
      m.lathe([j.x, y, j.z], [[0.028, 0], [0.028, 2.48], [0.022, 2.62], [0.04, 2.66], [0, 2.72]], IRON, 6);
      this.posts.push({ x: j.x, z: j.z, r: 0.08 });
      const blades = j.blades?.length ? j.blades : (j.names ?? []).filter(Boolean).map((name, i) => ({ name, dir: (i ? [0, 1] : [1, 0]) as [number, number] }));
      blades.slice(0, 2).forEach((b, i) => {
        const along: V3 = [b.dir[0], 0, b.dir[1]];
        sign(m, [b.name.toUpperCase()], [j.x, y + 2.42 - i * 0.26, j.z], along, Math.min(1.8, 0.18 * b.name.length + 0.5), 0.22, "#1f6b3a", "#f4f1ea");
      });
    }
    for (const mk of data.marks ?? []) {
      const y = height(mk.x, mk.z);
      const face = dirOf(mk.heading ?? 0);
      const right: V3 = [-face[2], 0, face[0]];
      if (mk.kind === "stop") {
        m.lathe([mk.x, y, mk.z], [[0.035, 0], [0.035, 2.1]], IRON, 6);
        octagon(m, [mk.x, y + 2.25, mk.z], 0.32, RED, face);
        sign(m, ["STOP"], [mk.x + face[0] * 0.02, y + 2.25, mk.z + face[2] * 0.02], right, 0.42, 0.18, "#b42318", "#ffffff");
        this.posts.push({ x: mk.x, z: mk.z, r: 0.08 });
      } else if (mk.kind === "yield") {
        m.lathe([mk.x, y, mk.z], [[0.035, 0], [0.035, 2.1]], IRON, 6);
        sign(m, ["YIELD"], [mk.x + face[0] * 0.02, y + 2.2, mk.z + face[2] * 0.02], right, 0.55, 0.42, "#f4f1ea", "#b42318");
        this.posts.push({ x: mk.x, z: mk.z, r: 0.08 });
      } else if (mk.kind === "speed") {
        m.lathe([mk.x, y, mk.z], [[0.035, 0], [0.035, 2.15]], IRON, 6);
        sign(m, ["SPEED", "LIMIT", (mk.text || "").replace(/[^\d.]/g, "") || mk.text || ""], [mk.x + face[0] * 0.02, y + 2.15, mk.z + face[2] * 0.02], right, 0.48, 0.62, "#f7f4ee", "#1a1a1a");
        this.posts.push({ x: mk.x, z: mk.z, r: 0.08 });
      } else if (mk.kind === "route") {
        m.lathe([mk.x, y, mk.z], [[0.035, 0], [0.035, 2.2]], IRON, 6);
        sign(m, [mk.text || ""], [mk.x + face[0] * 0.02, y + 2.2, mk.z + face[2] * 0.02], right, 0.62, 0.42, "#1f4f8a", "#f7f4ee");
        this.posts.push({ x: mk.x, z: mk.z, r: 0.08 });
      } else if (mk.kind === "sign") {
        m.lathe([mk.x, y, mk.z], [[0.035, 0], [0.035, 2.1]], IRON, 6);
        sign(m, [(mk.text || "SIGN").toUpperCase().slice(0, 12)], [mk.x + face[0] * 0.02, y + 2.15, mk.z + face[2] * 0.02], right, 0.55, 0.28, "#f4f1ea", "#1a1a1a");
        this.posts.push({ x: mk.x, z: mk.z, r: 0.08 });
      } else if (mk.kind === "signal") {
        m.lathe([mk.x, y, mk.z], [[0.06, 0], [0.06, 3.4]], IRON, 6);
        m.box([mk.x, y + 3.15, mk.z], right, face, 0.22, 0.7, 0.22, IRON);
        m.box([mk.x + face[0] * 0.12, y + 3.35, mk.z + face[2] * 0.12], right, face, 0.12, 0.12, 0.04, RED);
        m.box([mk.x + face[0] * 0.12, y + 3.15, mk.z + face[2] * 0.12], right, face, 0.12, 0.12, 0.04, YELLOW);
        m.box([mk.x + face[0] * 0.12, y + 2.95, mk.z + face[2] * 0.12], right, face, 0.12, 0.12, 0.04, finish(Mat.Plain, "#2f9e44"));
        this.posts.push({ x: mk.x, z: mk.z, r: 0.1 });
      } else if (mk.kind === "hydrant") {
        m.lathe([mk.x, y, mk.z], [[0.12, 0], [0.12, 0.18], [0.09, 0.22], [0.09, 0.55], [0.13, 0.58], [0.08, 0.7], [0, 0.78]], HYDRANT, 8);
        this.posts.push({ x: mk.x, z: mk.z, r: 0.16 });
      } else if (mk.kind === "mailbox") {
        m.box([mk.x, y + 0.55, mk.z], [1, 0, 0], [0, 0, 1], 0.18, 0.7, 0.28, finish(Mat.Plain, "#2a4a7a"));
        this.posts.push({ x: mk.x, z: mk.z, r: 0.16 });
      }
    }
    for (const g of data.guides ?? []) {
      const y = height(g.x, g.z), face = dirOf(g.heading), right: V3 = [-face[2], 0, face[0]], to: V3 = [-right[0], 0, -right[2]], line = g.big ? 0.5 : 0.3;
      const wide = Math.max(...g.panels.flatMap((p) => p.rows.map((r) => r.length))) * line * 0.44 + line * 0.7; let up = y + 2.1;
      for (const p of [...g.panels].reverse()) { const h = (p.rows.length + 0.5) * line; m.box([g.x, up + h / 2, g.z], right, face, wide / 2, h / 2, 0.025, STEEL); sign(m, p.rows, [g.x + face[0] * 0.03, up + h / 2, g.z + face[2] * 0.03], to, wide - 0.08, h - 0.08, p.back, p.fore, false, true); up += h + 0.06; }
      for (const s of wide > 1.6 ? [-0.36, 0.36] : [0]) { const px = g.x + right[0] * wide * s - face[0] * 0.07, pz = g.z + right[2] * wide * s - face[2] * 0.07; m.lathe([px, y, pz], [[0.045, -0.4], [0.045, up - y - 0.1], [0, up - y - 0.08]], IRON, 6); this.posts.push({ x: px, z: pz, r: 0.08 }); }
    }
    for (const lamp of data.lamps ?? []) {
      const [x, z] = xz(lamp);
      const y = height(x, z);
      m.lathe([x, y, z], [[0.08, 0], [0.06, 0.2], [0.045, 3.4], [0.12, 3.5], [0.08, 3.7], [0, 3.78]], IRON, 8);
      this.posts.push({ x, z, r: 0.1 });
    }
    for (const shop of data.shops ?? []) {
      const ground = height(shop.x, shop.z);
      const face = dirOf(shop.heading ?? 0);
      const right: V3 = [-face[2], 0, face[0]];
      const lines = shop.lines?.length ? shop.lines : shopSignLines(shop.name);
      const wide = shopSignWidth(lines, shop.mount === "wall" ? 5.4 : 3.6);
      const tall = lines.length > 1 ? 0.7 : 0.4;
      const letter: V3 = [-right[0], 0, -right[2]];
      if (shop.mount === "wall" && shop.y != null) {
        m.box([shop.x, shop.y, shop.z], right, face, wide / 2 + 0.06, tall / 2 + 0.05, 0.05, finish(Mat.Plain, "#1d2a2e"));
        sign(m, lines, [shop.x + face[0] * 0.06, shop.y, shop.z + face[2] * 0.06], letter, wide, tall, "#1d2a2e", "#f3eee2");
      } else {
        const top = ground + 2.7;
        m.lathe([shop.x, ground, shop.z], [[0.07, 0], [0.06, 2.35], [0.05, top - ground]], IRON, 6);
        m.box([shop.x, top, shop.z], right, face, wide / 2 + 0.08, tall / 2 + 0.06, 0.05, finish(Mat.Plain, "#1d2a2e"));
        sign(m, lines, [shop.x + face[0] * 0.06, top, shop.z + face[2] * 0.06], letter, wide, tall, "#1d2a2e", "#f3eee2");
        sign(m, lines, [shop.x - face[0] * 0.06, top, shop.z - face[2] * 0.06], right, wide, tall, "#1d2a2e", "#f3eee2");
        this.posts.push({ x: shop.x, z: shop.z, r: 0.12 });
      }
    }
    for (const mark of data.landmarks ?? []) {
      const y = height(mark.x, mark.z);
      drawLandmark(m, mark, y);
      this.landmarks.push({ kind: mark.kind, x: mark.x, z: mark.z, name: mark.name });
      this.posts.push({ x: mark.x, z: mark.z, r: mark.kind === "fountain" ? 2.4 : /flamingo/i.test(mark.name || "") ? 3.2 : 0.7 });
    }
    for (const bench of data.benches ?? []) {
      const [x, z] = xz(bench);
      const y = height(x, z);
      m.box([x, y + 0.42, z], [1, 0, 0], [0, 0, 1], 1.6, 0.06, 0.4, WOOD);
      this.posts.push({ x, z, r: 0.45 });
    }
    const mesh = new THREE.Mesh(m.geometry(), surfaceMaterial());
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
    const words = signMesh(m);
    if (words) this.group.add(words);
  }

  setNight(_n: number): void {}
}

function drawLandmark(m: MeshBuilder, mark: { kind: string; x: number; z: number; h: number; name?: string; form?: string; material?: string; colour?: string }, y: number): void {
  const tint = landmarkColour(mark.colour);
  const stone = finish(Mat.Ashlar, tint || "#b7b1a4");
  const body = landmarkFinish({ ...mark, colour: tint });
  const water = finish(Mat.Plain, "#4f9eb0");
  const h = Math.max(1.4, Math.min(18, mark.h));
  const name = (mark.name || "").toLowerCase();
  if (mark.kind === "fountain") {
    m.lathe([mark.x, y, mark.z], [[2.15, 0], [2.15, 0.42], [1.78, 0.5], [0.32, 0.56], [0.26, 1.18], [0.72, 1.28], [0.64, 1.4], [0, 1.46]], stone, 16);
    m.lathe([mark.x, y + 0.5, mark.z], [[1.72, 0], [1.72, 0.12], [0.16, 0.12]], finish(Mat.Plain, "#3f97ad"), 18);
    m.lathe([mark.x, y + 1.3, mark.z], [[0.54, 0], [0.54, 0.1], [0.08, 0.1]], finish(Mat.Plain, "#4aa6b8"), 12);
    m.lathe([mark.x, y + 1.46, mark.z], [[0.1, 0], [0.16, 0.5], [0.07, 1.05], [0.18, 1.28], [0.04, 1.55]], finish(Mat.Plain, "#d5f4f8"), 8);
    return;
  }
  if (name.includes("flamingo")) {
    const red = finish(Mat.Plain, tint || "#e23b2f");
    // Calder's Flamingo: about 16 m of vermilion steel plate. OSM tags artwork_type=sculpture and material=steel.
    const tall = Math.max(14, Math.min(17, mark.h || 16));
    const p = (dx: number, dy: number, dz: number): V3 => [mark.x + dx, y + dy, mark.z + dz];
    const knee = p(-1.05, tall * 0.74, 0.22);
    const crown = p(0.12, tall * 0.97, -0.04);
    const hip = p(0.62, tall * 0.7, -0.18);
    const plate = (a: V3, b: V3, w: number, t: number) => steelPlate(m, a, b, w, t, red);
    const past = (from: V3, joint: V3, extra: number): V3 => {
      const dx = joint[0] - from[0], dy = joint[1] - from[1], dz = joint[2] - from[2], L = Math.hypot(dx, dy, dz) || 1;
      return [joint[0] + dx / L * extra, joint[1] + dy / L * extra, joint[2] + dz / L * extra];
    };
    const before = (joint: V3, toward: V3, extra: number): V3 => {
      const dx = toward[0] - joint[0], dy = toward[1] - joint[1], dz = toward[2] - joint[2], L = Math.hypot(dx, dy, dz) || 1;
      return [joint[0] - dx / L * extra, joint[1] - dy / L * extra, joint[2] - dz / L * extra];
    };
    // Each plate runs through its joint so the stabile reads as one welded piece.
    plate(p(-5.4, 0.08, 2.5), past(p(-5.4, 0.08, 2.5), knee, 0.55), 1.45, 0.22);
    plate(p(4.8, 0.08, -2.3), past(p(4.8, 0.08, -2.3), hip, 0.55), 1.32, 0.22);
    plate(before(knee, crown, 0.45), past(knee, crown, 0.62), 1.55, 0.24);
    plate(before(hip, crown, 0.45), past(hip, crown, 0.62), 1.38, 0.24);
    plate(before(crown, p(-6.8, tall * 0.5, 2.9), 0.55), p(-6.8, tall * 0.5, 2.9), 1.15, 0.2);
    plate(before(crown, p(7.6, tall * 0.6, -2.7), 0.55), p(7.6, tall * 0.6, -2.7), 1.12, 0.2);
    plate(before(hip, p(3.9, tall * 0.16, -3.5), 0.4), p(3.9, tall * 0.16, -3.5), 0.92, 0.16);
    m.box([knee[0], knee[1], knee[2]], [1, 0, 0], [0, 0, 1], 0.92, 0.7, 0.55, red);
    m.box([hip[0], hip[1], hip[2]], [1, 0, 0], [0, 0, 1], 0.86, 0.66, 0.52, red);
    m.box([crown[0], crown[1] - 0.18, crown[2]], [1, 0, 0], [0, 0, 1], 1.05, 0.78, 0.7, red);
    return;
  }
  if (name.includes("cloud gate")) {
    m.lathe([mark.x, y, mark.z], [[4.6, 0.2], [5.1, 2.2], [4.4, 4.6], [2.2, 6.2], [0, 6.6]], finish(Mat.Plain, "#c5ced4"), 16);
    return;
  }
  if (mark.kind === "obelisk") {
    m.box([mark.x, y + 0.25, mark.z], [1, 0, 0], [0, 0, 1], 1.3, 0.5, 1.3, stone);
    m.lathe([mark.x, y + 0.5, mark.z], [[0.42, 0], [0.28, h - 1.1], [0, h - 0.4]], stone, 4);
    return;
  }
  if (mark.kind === "statue" || mark.kind === "sculpture") {
    m.box([mark.x, y + 0.35, mark.z], [1, 0, 0], [0, 0, 1], 1.1, 0.7, 1.1, stone);
    m.lathe([mark.x, y + 0.7, mark.z], [[0.22, 0], [0.28, h * 0.42], [0.16, h * 0.62], [0.2, h * 0.78], [0, h]], body, 8);
    return;
  }
  m.box([mark.x, y + 0.28, mark.z], [1, 0, 0], [0, 0, 1], 1.6, 0.56, 1.1, stone);
  m.box([mark.x, y + 0.56 + h * 0.38, mark.z], [1, 0, 0], [0, 0, 1], 1.15, h * 0.76, 0.28, body);
  if (mark.name) sign(m, [mark.name.toUpperCase().slice(0, 22)], [mark.x, y + 0.7, mark.z + 0.18], [1, 0, 0], Math.min(1.4, 0.08 * mark.name.length + 0.4), 0.18, "#cfc8ba", "#3a342c");
}

function steelPlate(m: MeshBuilder, a: V3, b: V3, width: number, thick: number, f: ReturnType<typeof finish>): void {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  const dir: V3 = [dx / len, dy / len, dz / len];
  let side: V3 = [-dir[2], 0, dir[0]];
  const sl = Math.hypot(side[0], side[2]) || 1;
  side = [side[0] / sl, 0, side[2] / sl];
  const n: V3 = [dir[1] * side[2] - dir[2] * side[1], dir[2] * side[0] - dir[0] * side[2], dir[0] * side[1] - dir[1] * side[0]];
  const hw = width / 2, ht = thick / 2;
  const corner = (p: V3, sw: number, sn: number): V3 => [p[0] + side[0] * sw + n[0] * sn, p[1] + side[1] * sw + n[1] * sn, p[2] + side[2] * sw + n[2] * sn];
  const a0 = corner(a, -hw, -ht), a1 = corner(a, hw, -ht), a2 = corner(a, hw, ht), a3 = corner(a, -hw, ht);
  const b0 = corner(b, -hw, -ht), b1 = corner(b, hw, -ht), b2 = corner(b, hw, ht), b3 = corner(b, -hw, ht);
  m.quad(a0, a1, b1, b0, f);
  m.quad(a3, b3, b2, a2, f);
  m.quad(a1, a2, b2, b1, f);
  m.quad(a0, b0, b3, a3, f);
  m.quad(a0, a3, a2, a1, f);
  m.quad(b0, b1, b2, b3, f);
}

function landmarkColour(raw?: string): string | undefined {
  if (!raw) return undefined;
  const named: Record<string, string> = { red: "#c4453a", vermilion: "#e23b2f", brown: "#6b4a32", gray: "#8a8a86", grey: "#8a8a86", white: "#d8d4cc", black: "#2a2a2a", yellow: "#d2c07a", orange: "#c4783a", blue: "#3a4a6a", green: "#4a6a48", silver: "#b0b0aa" };
  const s = raw.trim().toLowerCase();
  if (named[s]) return named[s];
  if (/^#[0-9a-f]{6}$/i.test(s)) return s;
  if (/^[0-9a-f]{6}$/i.test(s)) return `#${s}`;
  return undefined;
}

function landmarkFinish(mark: { material?: string; colour?: string; kind: string }) {
  const mat = (mark.material || "").toLowerCase();
  const colour = mark.colour || (mat.includes("steel") || mat.includes("metal") ? "#b7c0c6" : mat.includes("bronze") ? "#8a6232" : mat.includes("stone") ? "#b7b1a4" : "#8a6232");
  if (mat.includes("stone")) return finish(Mat.Ashlar, colour);
  return finish(Mat.Plain, colour);
}

function octagon(m: MeshBuilder, c: V3, r: number, f: ReturnType<typeof finish>, face: V3): void {
  const right: V3 = [-face[2], 0, face[0]];
  const pts: V3[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * Math.PI / 4;
    pts.push([c[0] + right[0] * Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2] + right[2] * Math.cos(a) * r]);
  }
  for (let i = 1; i < 7; i++) m.tri(pts[0], pts[i], pts[i + 1], f);
}
