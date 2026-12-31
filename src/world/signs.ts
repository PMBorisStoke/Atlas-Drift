import * as THREE from "three";
import { dressed } from "../render/materials";
import type { MeshBuilder, V3 } from "../render/mesh";

/** Lettering for shop and street signs, drawn onto shared sheets. A sheet is wiped for new signs once nothing shown uses it. */
const SIZE = 1024;
interface Sheet { ink: CanvasRenderingContext2D; texture: THREE.CanvasTexture; material: THREE.Material; placed: Map<string, Print>; x: number; y: number; row: number; uses: number }
interface Print { on: Sheet; uv: [number, number, number, number] }
const sheets: Sheet[] = [];
let now: Sheet | null = null;

function fresh(): Sheet {
  const old = sheets.find((s) => s !== now && !s.uses);
  if (old) { old.placed.clear(); old.x = old.y = old.row = 0; return old; }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const s: Sheet = { ink: canvas.getContext("2d")!, texture, material: dressed(new THREE.MeshLambertMaterial({ map: texture }), "sign"), placed: new Map(), x: 0, y: 0, row: 0, uses: 0 };
  sheets.push(s);
  return s;
}

function print(lines: string[], ratio: number, back: string, fore: string, road = false): Print {
  const key = `${lines.join("|")}|${back}|${ratio.toFixed(2)}${road ? "r" : ""}`;
  for (const s of sheets) { const had = s.placed.get(key); if (had) return had; }
  const wide = road ? Math.min(512, Math.max(192, Math.max(...lines.map((t) => t.length)) * 18)) : lines.join("").length > 24 ? 320 : lines.join("").length > 16 ? 256 : 176;
  const w = Math.round(ratio > 1 ? wide : 256 * ratio), h = Math.round(w / ratio);
  let on = (now ??= fresh());
  if (on.x + w > SIZE) { on.x = 0; on.y += on.row + 4; on.row = 0; }
  if (on.y + h > SIZE) on = now = fresh();
  const { ink, x, y } = on;
  ink.fillStyle = back;
  ink.fillRect(x, y, w, h);
  ink.fillStyle = fore;
  ink.textAlign = "center";
  ink.textBaseline = "middle";
  const each = h / lines.length;
  const s = each * (road ? 0.74 : 0.66), face = road ? 'Figtree, "Helvetica Neue", Arial, sans-serif' : "Georgia, serif";
  ink.font = `600 ${s}px ${face}`;
  const over = Math.max(1, ...lines.map((t) => ink.measureText(t).width / (w * 0.9)));
  ink.font = `600 ${s / over}px ${face}`;
  lines.forEach((t, i) => ink.fillText(t, x + w / 2, y + each * (i + 0.52)));
  const got: Print = { on, uv: [x / SIZE, 1 - (y + h) / SIZE, (x + w) / SIZE, 1 - y / SIZE] };
  on.placed.set(key, got);
  on.x += w + 4;
  on.row = Math.max(on.row, h);
  on.texture.needsUpdate = true;
  return got;
}

export interface SignMesh { pos: number[]; nor: number[]; uv: number[]; idx: number[]; on: Sheet[] }
const waiting = new WeakMap<MeshBuilder, SignMesh>();

/** Adds a flat sign centred on `c`, running along `r`. `turn` stands the words on end, reading downwards. `road` letters it like a traffic sign. */
export function sign(m: MeshBuilder, lines: string[], c: V3, r: V3, w: number, h: number, back: string, fore: string, turn = false, road = false): void {
  let s = waiting.get(m);
  if (!s) waiting.set(m, (s = { pos: [], nor: [], uv: [], idx: [], on: [] }));
  const { on, uv: [u0, v0, u1, v1] } = print(lines, turn ? h / w : w / h, back, fore, road);
  s.on.push(on);
  const b = s.pos.length / 3;
  for (const [a, k, u, v] of [[-1, -1, ...(turn ? [u1, v0] : [u0, v0])], [1, -1, ...(turn ? [u1, v1] : [u1, v0])], [1, 1, ...(turn ? [u0, v1] : [u1, v1])], [-1, 1, ...(turn ? [u0, v0] : [u0, v1])]] as number[][]) {
    s.pos.push(c[0] + (r[0] * a * w) / 2, c[1] + (k * h) / 2, c[2] + (r[2] * a * w) / 2);
    s.nor.push(-r[2], 0, r[0]);
    s.uv.push(u, v);
  }
  s.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
}

export function signMesh(m: MeshBuilder): THREE.Mesh | null {
  const s = waiting.get(m);
  if (!s) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(s.pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(s.nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(s.uv, 2));
  // Signs on the same sheet are drawn together.
  const used = [...new Set(s.on)], idx: number[] = [];
  used.forEach((on, k) => { const from = idx.length; s.on.forEach((o, i) => { if (o === on) idx.push(...s.idx.slice(i * 6, i * 6 + 6)); }); g.addGroup(from, idx.length - from, k); on.uses++; });
  g.setIndex(idx);
  let gone = false;
  g.addEventListener("dispose", () => { if (!gone) { gone = true; for (const on of used) on.uses--; } });
  return new THREE.Mesh(g, used.map((on) => on.material));
}
