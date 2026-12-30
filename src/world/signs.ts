import * as THREE from "three";
import { dressed } from "../render/materials";
import type { MeshBuilder, V3 } from "../render/mesh";

/** Lettering for shop and street signs, drawn once into a shared sheet. */
const SIZE = 2048;
const canvas = document.createElement("canvas");
canvas.width = canvas.height = SIZE;
const ink = canvas.getContext("2d")!;
const texture = new THREE.CanvasTexture(canvas);
texture.colorSpace = THREE.SRGBColorSpace;
texture.anisotropy = 4;
const placed = new Map<string, [number, number, number, number]>();
let x = 0, y = 0, row = 0;

function print(lines: string[], ratio: number, back: string, fore: string): [number, number, number, number] {
  const key = `${lines.join("|")}|${back}|${ratio.toFixed(2)}`;
  const had = placed.get(key);
  if (had) return had;
  const wide = lines.join("").length > 24 ? 320 : lines.join("").length > 16 ? 256 : 176;
  const w = Math.round(ratio > 1 ? wide : 256 * ratio), h = Math.round(w / ratio);
  if (x + w > SIZE) { x = 0; y += row + 4; row = 0; }
  if (y + h > SIZE) { x = y = row = 0; placed.clear(); } // full after many miles: start over the oldest signs
  ink.fillStyle = back;
  ink.fillRect(x, y, w, h);
  ink.fillStyle = fore;
  ink.textAlign = "center";
  ink.textBaseline = "middle";
  const each = h / lines.length;
  const s = each * 0.66;
  ink.font = `600 ${s}px Georgia, serif`;
  const over = Math.max(1, ...lines.map((t) => ink.measureText(t).width / (w * 0.9)));
  ink.font = `600 ${s / over}px Georgia, serif`;
  lines.forEach((t, i) => ink.fillText(t, x + w / 2, y + each * (i + 0.52)));
  const uv: [number, number, number, number] = [x / SIZE, 1 - (y + h) / SIZE, (x + w) / SIZE, 1 - y / SIZE];
  placed.set(key, uv);
  x += w + 4;
  row = Math.max(row, h);
  texture.needsUpdate = true;
  return uv;
}

export interface SignMesh { pos: number[]; nor: number[]; uv: number[]; idx: number[] }
const waiting = new WeakMap<MeshBuilder, SignMesh>();

/** Adds a flat sign centred on `c`, running along `r`. `turn` stands the words on end, reading downwards. */
export function sign(m: MeshBuilder, lines: string[], c: V3, r: V3, w: number, h: number, back: string, fore: string, turn = false): void {
  let s = waiting.get(m);
  if (!s) waiting.set(m, (s = { pos: [], nor: [], uv: [], idx: [] }));
  const [u0, v0, u1, v1] = print(lines, turn ? h / w : w / h, back, fore);
  const b = s.pos.length / 3;
  for (const [a, k, u, v] of [[-1, -1, ...(turn ? [u1, v0] : [u0, v0])], [1, -1, ...(turn ? [u1, v1] : [u1, v0])], [1, 1, ...(turn ? [u0, v1] : [u1, v1])], [-1, 1, ...(turn ? [u0, v0] : [u0, v1])]] as number[][]) {
    s.pos.push(c[0] + (r[0] * a * w) / 2, c[1] + (k * h) / 2, c[2] + (r[2] * a * w) / 2);
    s.nor.push(-r[2], 0, r[0]);
    s.uv.push(u, v);
  }
  s.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
}

const material = dressed(new THREE.MeshLambertMaterial({ map: texture }), "sign");

export function signMesh(m: MeshBuilder): THREE.Mesh | null {
  const s = waiting.get(m);
  if (!s) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(s.pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(s.nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(s.uv, 2));
  g.setIndex(s.idx);
  return new THREE.Mesh(g, material);
}
