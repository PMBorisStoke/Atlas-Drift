import * as THREE from "three";
import { SIGNS, type Row } from "./signlist";

interface Kind { back: string; fore: string; serif?: boolean; edge?: boolean; left?: boolean; caps?: boolean; row: number; up: number; posts: 1 | 2; wood: string }
const BROWN = "#6b3423", OAK = "#5a4332";
const KIND: Record<string, Kind> = {
  p: { back: "#4b3527", fore: "#f1ead8", caps: true, row: 0.085, up: 0.95, posts: 1, wood: OAK },
  r: { back: "#47332a", fore: "#f4efe2", caps: true, row: 0.1, up: 0.9, posts: 2, wood: "#4d3930" },
  w: { back: "#a58e6d", fore: "#332a20", caps: true, row: 0.11, up: 0.85, posts: 1, wood: "#8d7656" },
  b: { back: BROWN, fore: "#f7f4ee", serif: true, edge: true, row: 0.12, up: 1.15, posts: 2, wood: "#8a7a5e" },
  o: { back: BROWN, fore: "#f7f4ee", serif: true, edge: true, row: 0.1, up: 1.15, posts: 1, wood: "#5b4433" },
  g: { back: "#14503a", fore: "#efe6c6", serif: true, edge: true, row: 0.15, up: 1.0, posts: 2, wood: "#8a4e2e" },
  n: { back: "#7a3527", fore: "#f5f1ea", serif: true, row: 0.11, up: 1.1, posts: 2, wood: "#54382c" },
  q: { back: "#9aa0a4", fore: "#f8f8f6", caps: true, row: 0.075, up: 0.85, posts: 2, wood: "#8b7355" },
  h: { back: "#5f4a38", fore: "#f5efdf", caps: true, row: 0.19, up: 1.45, posts: 2, wood: "#6a5845" },
  s: { back: "", fore: "#3b3126", serif: true, row: 0.17, up: 0.35, posts: 1, wood: "" },
  m: { back: "#8f4537", fore: "#f6f2ea", caps: true, row: 0.17, up: 0.5, posts: 2, wood: "" },
  j: { back: "#3a322d", fore: "#f3efe6", caps: true, row: 0.18, up: 0.62, posts: 2, wood: "" },
  u: { back: "#8c7a68", fore: "#f6f3ec", serif: true, left: true, row: 0.17, up: 0.85, posts: 2, wood: "" },
  a: { back: "#54443a", fore: "#efe6d4", serif: true, left: true, row: 0.17, up: 0.95, posts: 2, wood: "" },
  f: { back: "#a08c78", fore: "#8a4b34", serif: true, row: 0.3, up: 0.9, posts: 1, wood: "" },
  t: { back: "#553f31", fore: "#f0e8d6", caps: true, row: 0.095, up: 0.3, posts: 1, wood: "" },
  k: { back: "#b9cbdd", fore: "#23262b", serif: true, left: true, row: 0.11, up: 0.62, posts: 2, wood: "#5f4636" },
  e: { back: "#4a3c30", fore: "#f3ead6", serif: true, row: 0.12, up: 1.95, posts: 2, wood: "#5c4a3a" },
};
const PX = 300;

/** The small pictures on park signs, white on brown in a rounded frame; what is forbidden is struck through in red. */
function picture(g: CanvasRenderingContext2D, c: string, x: number, y: number, s: number): void {
  const at = (a: number, b: number): [number, number] => [x + a * s, y + b * s], path = (w: number, ...p: [number, number][]) => { g.lineWidth = w * s; g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(...at(...q)) : g.moveTo(...at(...q)))); g.stroke(); };
  const dot = (a: number, b: number, r: number, fill = true) => { g.beginPath(); g.arc(...at(a, b), r * s, 0, 7); if (fill) g.fill(); else { g.lineWidth = s * 0.05; g.stroke(); } };
  g.save(); g.lineCap = g.lineJoin = "round"; g.strokeStyle = g.fillStyle = "#f7f4ee"; g.lineWidth = s * 0.04; g.beginPath(); g.roundRect(x + s * 0.03, y + s * 0.03, s * 0.94, s * 0.94, s * 0.14); g.stroke();
  const dog = (a: number, b: number) => { path(0.13, [a, b], [a + 0.26, b]); path(0.06, [a, b], [a - 0.02, b + 0.2]); path(0.06, [a + 0.26, b], [a + 0.27, b + 0.2]); path(0.1, [a + 0.28, b - 0.02], [a + 0.33, b - 0.12], [a + 0.42, b - 0.11]); path(0.04, [a - 0.03, b - 0.02], [a - 0.1, b - 0.12]); };
  const walker = (a: number, b: number, k = 1) => { const t = (p: number, q: number): [number, number] => [a + p * k, b + q * k]; dot(...t(0, -0.3), 0.075 * k); path(0.14 * k, t(-0.02, -0.16), t(-0.03, 0.06)); path(0.07 * k, t(-0.02, 0.08), t(0.09, 0.2), t(0.07, 0.38)); path(0.07 * k, t(-0.03, 0.08), t(-0.08, 0.22), t(-0.17, 0.38)); path(0.055 * k, t(0, -0.15), t(0.1, -0.02), t(0.18, -0.04)); };
  if (c === "h") { walker(0.5, 0.5); path(0.12, [0.37, 0.33], [0.35, 0.48]); path(0.025, [0.69, 0.42], [0.74, 0.88]); }
  else if (c === "s") { walker(0.46, 0.45); path(0.035, [0.14, 0.86], [0.84, 0.86]); path(0.025, [0.64, 0.4], [0.8, 0.8]); }
  else if (c === "l" || c === "e") { walker(0.32, 0.5, 0.9); dog(0.56, 0.68); path(0.02, [0.48, 0.47], [0.84, 0.58]); }
  else if (c === "d") dog(0.32, 0.5);
  else if (c === "t" || c === "c") { path(0.07, [0.16, 0.76], [0.5, 0.26], [0.84, 0.76], [0.16, 0.76]); path(0.05, [0.5, 0.45], [0.4, 0.74]); path(0.05, [0.5, 0.45], [0.6, 0.74]); }
  else if (c === "f") { path(0.07, [0.22, 0.8], [0.78, 0.68]); path(0.07, [0.22, 0.68], [0.78, 0.8]); g.beginPath(); g.moveTo(...at(0.5, 0.16)); g.bezierCurveTo(...at(0.86, 0.46), ...at(0.66, 0.64), ...at(0.5, 0.64)); g.bezierCurveTo(...at(0.3, 0.64), ...at(0.24, 0.46), ...at(0.5, 0.16)); g.fill(); }
  else if (c === "b") { dot(0.28, 0.62, 0.15, false); dot(0.72, 0.62, 0.15, false); path(0.045, [0.28, 0.62], [0.42, 0.42], [0.62, 0.42], [0.5, 0.62], [0.28, 0.62]); path(0.045, [0.72, 0.62], [0.6, 0.32], [0.68, 0.3]); path(0.045, [0.5, 0.62], [0.4, 0.36]); }
  else if (c === "x") { dot(0.72, 0.5, 0.08); path(0.1, [0.64, 0.46], [0.36, 0.34]); path(0.05, [0.36, 0.34], [0.2, 0.22]); path(0.05, [0.64, 0.46], [0.8, 0.62]); path(0.04, [0.2, 0.8], [0.35, 0.74], [0.5, 0.8], [0.65, 0.74], [0.8, 0.8]); }
  else if (c === "w") { dot(0.44, 0.22, 0.07); path(0.07, [0.44, 0.34], [0.46, 0.56], [0.64, 0.56], [0.74, 0.76], [0.82, 0.74]); path(0.05, [0.45, 0.42], [0.62, 0.42]); g.lineWidth = s * 0.06; g.beginPath(); g.arc(...at(0.46, 0.64), s * 0.2, 0.3, 4.1); g.stroke(); }
  else if (c === "P") { g.font = `700 ${s * 0.78}px Figtree, Arial, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("P", ...at(0.5, 0.54)); }
  if (/[dtfbx]/.test(c)) { g.strokeStyle = "#c8281e"; path(0.065, [0.12, 0.12], [0.88, 0.88]); }
  g.restore();
}

/** Writes the words on a canvas just large enough, and says how large the board is in metres. */
function letter(k: Kind, kind: string, rows: string[]): { c: HTMLCanvasElement; w: number; h: number } {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, face = k.serif ? "Georgia, 'Times New Roman', serif" : "Figtree, Arial, sans-serif";
  const set = rows.map((r) => { const big = r[0] === "*", small = r[0] === "~", t = big || small ? r.slice(1) : r, [a, b] = t.split(">"); return { a, b, pic: /\[/.test(t), s: k.row * (big ? 1.32 : small ? 0.55 : 1) }; });
  const arrow = (p: string) => /^[←→↑↖↗]$/.test(p), font = (s: number) => { g.font = `${k.caps ? 600 : 500} ${s * PX}px ${face}`; (g as unknown as { letterSpacing: string }).letterSpacing = k.caps ? `${s * PX * 0.05}px` : "0px"; };
  const parts = (t: string) => t.split(/(\[\w+\]|[←→↑↖↗])/).filter(Boolean), wide = (t: string, s: number) => parts(t).reduce((n, p) => n + (p[0] === "[" ? (p.length - 2) * s * PX * 1.75 : arrow(p) ? s * PX * 1.1 : (font(s), g.measureText(p).width)), 0);
  const pad = k.row * 0.75, high = (q: (typeof set)[number]) => q.s * (q.pic ? 2 : 1.3), inner = Math.max(...set.map((q) => wide(q.a, q.s) + (q.b ? wide(q.b, q.s) + q.s * PX * 1.3 : 0))) / PX;
  let w = inner + pad * 2, h = set.reduce((n, q) => n + high(q), 0) + pad * 1.5;
  if (kind === "k") { w = Math.max(1.05, w); h = 1.35; } if (kind === "m") w = Math.max(w, 2.1); if (kind === "n") h += 0.16;
  c.width = Math.round(w * PX); c.height = Math.round(h * PX); const W = c.width, H = c.height;
  g.fillStyle = k.back || "#c9a877"; g.fillRect(0, 0, W, H);
  if (k.caps && k.wood && kind !== "q") for (let i = 0; i < H / 5; i++) { g.fillStyle = `rgba(${i % 2 ? "255,230,190" : "20,10,0"},${0.02 + ((i * 37) % 11) * 0.006})`; g.fillRect(0, (i * 61) % H, W, 1 + (i % 3)); }
  if (k.edge) { g.strokeStyle = k.fore; g.lineWidth = PX * 0.014; g.beginPath(); g.roundRect(PX * 0.018, PX * 0.018, W - PX * 0.036, H - PX * 0.036, PX * 0.04); g.stroke(); }
  let y = pad * 0.75 * PX;
  if (kind === "n") { g.fillStyle = "#24453f"; g.fillRect(0, 0, W, PX * 0.16); g.fillStyle = k.fore; g.textBaseline = "middle"; font(0.05); g.fillText("Harpers Ferry National Historical Park", PX * 0.06, PX * 0.085); y += PX * 0.16; }
  if (kind === "k") { // a printed panel: its heading is read, the small print and the map are only hinted at
    g.fillStyle = "#16181b"; g.fillRect(0, 0, W, PX * 0.09); y = PX * 0.13; g.fillStyle = "#e9eee6"; g.fillRect(W * 0.5, PX * 0.36, W * 0.44, PX * 0.48); g.strokeStyle = "#8fa39a"; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < 5; i++) { g.moveTo(W * 0.52, PX * (0.42 + i * 0.09)); g.bezierCurveTo(W * 0.65, PX * (0.34 + i * 0.1), W * 0.75, PX * (0.5 + i * 0.07), W * 0.92, PX * (0.4 + i * 0.09)); } g.stroke();
    g.fillStyle = "rgba(40,48,58,.42)"; for (let i = 0; i < 13; i++) g.fillRect(W * 0.06, PX * (0.37 + i * 0.037), W * (i % 5 === 4 ? 0.22 : 0.37), PX * 0.011); for (const a of [0.06, 0.36, 0.66]) for (let i = 0; i < 9; i++) g.fillRect(W * a, PX * (0.91 + i * 0.037), W * (i % 4 === 3 ? 0.16 : 0.27), PX * 0.011);
  }
  const point = (p: string, x: number, m: number, s: number) => { g.save(); g.translate(x, m); g.rotate({ "→": 0, "↗": -0.785, "↑": -1.571, "↖": -2.356, "←": 3.1416 }[p]!); g.strokeStyle = k.fore; g.lineWidth = s * 0.3; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); g.moveTo(-s * 0.9, 0); g.lineTo(s * 0.85, 0); g.moveTo(s * 0.25, -s * 0.55); g.lineTo(s * 0.85, 0); g.lineTo(s * 0.25, s * 0.55); g.stroke(); g.restore(); };
  g.textBaseline = "middle"; g.textAlign = "left";
  for (const q of set) {
    const a = high(q) * PX, n = wide(q.a, q.s), left = k.left || q.b !== undefined || kind === "q"; let x = left ? pad * PX : (W - n) / 2; const mid = y + a / 2;
    for (const p of parts(q.a)) if (p[0] === "[") for (const ch of p.slice(1, -1)) { picture(g, ch, x + q.s * PX * 0.06, mid - q.s * PX * 0.8, q.s * PX * 1.6); x += q.s * PX * 1.75; } else if (arrow(p)) { point(p, x + q.s * PX * 0.55, mid, q.s * PX * 0.5); x += q.s * PX * 1.1; } else { font(q.s); g.fillStyle = k.fore; g.fillText(p, x, mid); x += g.measureText(p).width; }
    if (q.b) { x = W - pad * PX - wide(q.b, q.s); for (const p of parts(q.b)) if (arrow(p)) { point(p, x + q.s * PX * 0.55, mid, q.s * PX * 0.5); x += q.s * PX * 1.1; } else { font(q.s); g.fillStyle = k.fore; g.fillText(p, x, mid); x += g.measureText(p).width; } } y += a;
  }
  return { c, w, h };
}

/** Courses of stone or brick, drawn once and shared. */
const coursed = new Map<string, THREE.Texture>();
function courses(tone: string, rows: number, joint: string): THREE.Texture {
  const had = coursed.get(tone); if (had) return had;
  const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d")!, base = new THREE.Color(tone), q = new THREE.Color(), h = 256 / rows; g.fillStyle = joint; g.fillRect(0, 0, 256, 256);
  let n = 7; const r = () => (n = (n * 73 + 41) % 1009) / 1009; for (let i = 0; i < rows; i++) for (let x = -r() * 40; x < 256;) { const w = h * (rows > 7 ? 2.4 : 1.2 + r() * 1.9); q.copy(base).offsetHSL((r() - 0.5) * 0.02, 0, (r() - 0.5) * 0.11); g.fillStyle = `#${q.getHexString()}`; g.fillRect(x + 1.5, i * h + 1.5, w - 3, h - 3); x += w; }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; coursed.set(tone, t); return t;
}

interface Up { group: THREE.Group; free: () => void; posts: { x: number; z: number; r: number }[]; set: boolean; from?: number; /** half its width */ half: number }
function build(row: Row): Up {
  const [, , , , kind, text] = row, k = KIND[kind], { c, w, h } = letter(text[0] === "<" ? { ...k, left: true } : k, kind, text.replace("<", "").split("/")), group = new THREE.Group(), used: { dispose(): void }[] = [], posts: Up["posts"] = [], keep = <T extends { dispose(): void }>(o: T): T => { used.push(o); return o; };
  const words = keep(new THREE.CanvasTexture(c)); words.colorSpace = THREE.SRGBColorSpace; words.anisotropy = 8; const print = keep(new THREE.MeshLambertMaterial({ map: words })), plain = (t: string) => keep(new THREE.MeshLambertMaterial({ color: t }));
  const add = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x: number, y: number, z: number) => { const o = new THREE.Mesh(keep(g), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; group.add(o); return o; };
  const box = (a: number, b: number, d: number, m: THREE.Material | THREE.Material[], x: number, y: number, z: number) => add(new THREE.BoxGeometry(a, b, d), m, x, y, z), log = (r: number, l: number, m: THREE.Material, x: number, y: number, z: number) => add(new THREE.CylinderGeometry(r * 0.94, r, l, 9), m, x, y, z);
  const wall = (a: number, b: number, d: number, m: THREE.Material, x: number, y: number, z: number) => { const g = new THREE.BoxGeometry(a, b, d), uv = g.attributes.uv as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (Math.abs(n.getX(i)) > 0.5 ? d : a) * 0.8, uv.getY(i) * (Math.abs(n.getY(i)) > 0.5 ? d : b) * 0.8); return add(g, m, x, y, z); };
  const board = (x: number, y: number, z: number, d: number, side: THREE.Material) => box(w, h, d, [side, side, side, side, print, side], x, y, z), stone = (t: string, rows: number, j: string) => keep(new THREE.MeshLambertMaterial({ map: courses(t, rows, j) }));
  /** The park service's arrowhead, seen from a few steps away: a brown shield shaped like a spearhead with a dark tree. */
  const arrowhead = (s: number, x: number, y: number, z: number) => { const p = new THREE.Shape(); p.moveTo(0, -0.5 * s); p.quadraticCurveTo(-0.3 * s, -0.2 * s, -0.37 * s, 0.25 * s); p.lineTo(-0.3 * s, 0.44 * s); p.quadraticCurveTo(0, 0.54 * s, 0.3 * s, 0.44 * s); p.lineTo(0.37 * s, 0.25 * s); p.quadraticCurveTo(0.3 * s, -0.2 * s, 0, -0.5 * s); add(new THREE.ExtrudeGeometry(p, { depth: 0.03, bevelEnabled: false }), plain("#8a4a38"), x, y, z); const t = new THREE.Shape(); t.moveTo(-0.24 * s, -0.12 * s); t.lineTo(-0.14 * s, 0.36 * s); t.lineTo(-0.03 * s, -0.12 * s); add(new THREE.ShapeGeometry(t), plain("#1f4a3a"), x, y, z + 0.034); };
  const block = (half: number, depth = 0) => { for (let x = -half; x <= half + 0.01; x += 0.3) posts.push({ x, z: depth, r: 0.28 }); };
  let y = k.up + h / 2;
  if (kind === "s") { // a slab of pale sandstone between rough boulders
    const rock = keep(new THREE.MeshLambertMaterial({ color: "#b99a6d", flatShading: true }));
    const a = w / 2 + 0.22, p = new THREE.Shape(); p.moveTo(-a, 0); p.lineTo(-a + 0.05, h * 0.7 + 0.3); p.quadraticCurveTo(-a + 0.12, h + 0.5, -a * 0.55, h + 0.47); p.lineTo(a * 0.5, h + 0.36); p.quadraticCurveTo(a * 0.92, h + 0.24, a + 0.02, 0); add(new THREE.ExtrudeGeometry(p, { depth: 0.24, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), plain("#c9a877"), 0, -0.1, -0.12); const f = add(new THREE.PlaneGeometry(w, h), print, 0, y - 0.03, 0.155); f.castShadow = false;
    for (const [x, r] of [[-a - 0.3, 0.5], [a + 0.34, 0.42]]) { const b = add(new THREE.DodecahedronGeometry(r, 0), rock, x, r * 0.35, 0.02); b.scale.set(1.15, 0.95, 0.8); b.rotation.set(0.3, x, 0.2); } block(a + 0.3);
  } else if (kind === "m") { const s = stone("#8d7156", 6, "#5e4c3c"), red = plain("#8f4537"); wall(w + 2.5, 0.45, 0.95, s, 0, 0.1, 0); board(0, 0.33 + h / 2, 0.06, 0.34, red); wall(0.95, h + 0.55, 0.6, s, -w / 2 - 0.5, 0.32 + (h + 0.55) / 2, 0); wall(1.0, h + 0.85, 0.6, s, w / 2 + 0.52, 0.32 + (h + 0.85) / 2, 0); arrowhead(1.05, -w / 2 - 0.5, 0.3 + h * 0.55, 0.3); block(w / 2 + 1.1);
  } else if (kind === "j") { const s = stone("#b98f6d", 14, "#8f6d52"), dark = plain("#3a322d"); wall(w + 0.5, h + 0.75, 0.5, s, 0, (h + 0.75) / 2, 0); wall(w + 0.8, 0.45, 0.75, s, 0, 0.2, 0); wall(1.15, h + 1.05, 0.7, s, w / 2 + 0.75, (h + 1.05) / 2, 0); board(0, y, 0.27, 0.06, dark); arrowhead(1.1, w / 2 + 0.75, h * 0.5 + 0.55, 0.35); block(w / 2 + 1.1);
  } else if (kind === "u") { const s = stone("#a59a84", 8, "#726a5b"), tan = plain("#8c7a68"); wall(w + 0.1, k.up, 0.5, s, 0, k.up / 2, 0); for (const q of [-1, 1]) wall(0.8, h + k.up + 0.15, 0.65, s, q * (w / 2 + 0.4), (h + k.up + 0.15) / 2, 0); board(0, y, 0.05, 0.12, tan); block(w / 2 + 0.7);
  } else if (kind === "a") { const s = stone("#a9745a", 5, "#855640"), d = plain("#3b2c25"); wall(w + 0.75, 0.75, 0.75, s, 0, 0.37, 0); wall(w + 0.4, 0.3, 0.6, s, 0, 0.84, 0); box(w + 0.14, h + 0.12, 0.24, d, 0, y + 0.06, 0); board(0, y + 0.06, 0.13, 0.03, d); box(w + 0.3, 0.06, 0.36, d, 0, y + h / 2 + 0.15, 0); block(w / 2 + 0.3);
  } else if (kind === "f") { const s = plain("#a08c78"), p = plain("#a98a66"); box(w + 0.1, 2.6, 0.16, s, 0, 1.25, -0.02); board(0, 1.55, 0.07, 0.03, s); for (let i = 0; i < 6; i++) { const x = w / 2 + 0.2 + i * 0.2; log(0.085, 1.15, p, x, 0.55, 0); add(new THREE.ConeGeometry(0.085, 0.2, 9), p, x, 1.22, 0); } block(w / 2);
  } else if (kind === "t") { const s = plain("#5b4536"), p = new THREE.Shape(), a = w / 2 + 0.16, t = h + 0.55; p.moveTo(-a - 0.1, 0); p.lineTo(-a, t * 0.72); p.lineTo(-a * 0.55, t * 0.86); p.lineTo(-0.1, t * 1.12); p.lineTo(a * 0.5, t * 0.92); p.lineTo(a, t * 0.74); p.lineTo(a + 0.1, 0); add(new THREE.ExtrudeGeometry(p, { depth: 0.3, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }), s, 0, -0.1, -0.2); board(0, y - 0.1, 0.15, 0.04, s); block(a);
  } else if (kind === "h") { const l = plain(k.wood), a = w / 2 + 0.32; for (const q of [-1, 1]) { log(0.13, k.up + h + 0.35, l, q * a, (k.up + h + 0.35) / 2 - 0.1, 0); posts.push({ x: q * a, z: 0, r: 0.15 }); } log(0.14, w + 1.3, l, 0, k.up + h + 0.3, 0).rotation.z = Math.PI / 2; board(0, y, 0, 0.07, l); for (const q of [-1, 1]) box(0.015, 0.16, 0.015, l, q * w * 0.36, k.up + h + 0.08, 0);
  } else if (kind === "e") { const l = plain(k.wood), sheet = keep(new THREE.CanvasTexture(letter(KIND.k, "k", [" "]).c)), pane = keep(new THREE.MeshLambertMaterial({ map: sheet })); sheet.colorSpace = THREE.SRGBColorSpace; for (const q of [-1, 1]) { box(0.14, 2.35, 0.14, l, q * 0.95, 1.1, 0); posts.push({ x: q * 0.95, z: 0, r: 0.12 }); } for (const b of [0.75, 2.02]) box(2.2, 0.14, 0.1, l, 0, b, 0.02); for (const q of [-1, 1]) { box(0.82, 1.05, 0.06, l, q * 0.44, 1.38, 0); box(0.72, 0.95, 0.02, pane, q * 0.44, 1.38, 0.035); } board(0, 2.06 + h / 2, 0.08, 0.05, l);
  } else {
    const l = plain(k.wood), a = k.posts === 1 ? [0] : [-1, 1].map((q) => q * (kind === "k" || kind === "n" || kind === "q" ? w / 2 + 0.05 : w * 0.34)), d = kind === "k" || kind === "n" || kind === "q" ? 0 : -0.08, top = k.up + h + (kind === "k" || kind === "q" || kind === "r" || kind === "n" ? 0.1 : -0.06);
    for (const x of a) { box(0.1, top + 0.3, 0.1, l, x, top / 2 - 0.15, d); posts.push({ x, z: d, r: 0.1 }); } board(0, y, 0, k.edge || kind === "k" ? 0.025 : 0.055, l);
  }
  group.visible = false; const wide = new THREE.Box3().setFromObject(group); return { group, posts, set: false, half: (wide.max.x - wide.min.x) / 2, free: () => { for (const o of used) o.dispose(); group.removeFromParent(); } };
}

/** The real signs near the visitor: made on coming near, thrown away on leaving. */
export class RealSigns {
  readonly group = new THREE.Group(); readonly posts: { x: number; z: number; r: number }[] = [];
  private up = new Map<Row, Up>();
  update(x: number, z: number, lat: number, lon: number, local: (lat: number, lon: number) => { x: number; z: number }, level: (x: number, z: number) => number | null, way: (x: number, z: number) => boolean): void {
    for (const s of SIGNS) {
      const near = Math.abs(s[0] - lat) < 0.006 && Math.abs(s[1] - lon) < 0.01, had = this.up.get(s);
      if (!near) { if (had) { had.free(); this.up.delete(s); this.gather(); } continue; }
      const p = local(s[0], s[1]); if (had?.set && Math.abs(had.from! - p.x) > 1) { had.free(); this.up.delete(s); this.gather(); continue; } // the ground was laid out anew
      const u = had ?? build(s); if (!had) { this.up.set(s, u); this.group.add(u.group); }
      if (u.set) continue;
      const a = (s[2] * Math.PI) / 180, ux = Math.sin(a), uz = -Math.cos(a), side = s[3] || 1, want = s[3] ? 1.3 + Math.max(0.3, u.half) : 0, ahead = s[3] ? 2.5 : 0;
      if (Math.hypot(p.x - x, p.z - z) > 600 || level(p.x, p.z) === null) continue;
      // Beside the path, off the paving and on level ground, as near as can be to where it ought to stand.
      let px = 0, pz = 0, y = 0, best = 1e9;
      for (let o = -8; o <= 8; o += 0.5) for (let f = -4; f <= 4; f++) {
        const off = side * (want + o), on = ahead + f, cx = p.x - uz * off + ux * on, cz = p.z + ux * off + uz * on; let cost = Math.abs(o) + Math.abs(f) * 0.7 + (s[3] && want + o < 0.5 ? 1.5 : 0); if (cost >= best) continue;
        const h = level(cx, cz); if (h === null) continue;
        for (const q of [-1, 0, 1]) { const ex = cx - uz * q * (u.half + 0.6), ez = cz + ux * q * (u.half + 0.6); if (way(ex, ez)) cost += 8; if (q) cost += Math.abs((level(ex, ez) ?? 1e3) - h) * 6; }
        if (cost < best) { best = cost; px = cx; pz = cz; y = h; }
      }
      if (best === 1e9) continue;
      u.group.position.set(px, y, pz); u.group.rotation.y = Math.atan2(-ux, -uz); u.group.visible = u.set = true; u.from = p.x; u.group.updateMatrixWorld();
      const v = new THREE.Vector3(); for (const q of u.posts) { v.set(q.x, 0, q.z).applyMatrix4(u.group.matrixWorld); q.x = v.x; q.z = v.z; } this.gather();
    }
  }
  private gather(): void { this.posts.length = 0; for (const u of this.up.values()) if (u.set) this.posts.push(...u.posts); }
}
