import * as THREE from "three";
import { clamp } from "../geo";
import { surfaceMaterial } from "../render/materials";
import { Mat, rgb } from "../render/mesh";
import { STEP, TILE, type TileBake } from "./bake";

const FAR = 1800;

/** Coarse ground everywhere nearby, sharpened to 2 m tiles as they arrive. */
export class LiveTerrain {
  readonly group = new THREE.Group();
  private tiles = new Map<string, TileBake>();
  private meshes = new Map<string, THREE.Mesh>();
  private coarse: { x0: number; z0: number; step: number; cols: number; rows: number; h: Float32Array } | null = null;
  private mat = surfaceMaterial();
  private far: THREE.Mesh | null = null;
  tintPark = new Set<string>();

  setCoarse(x0: number, z0: number, step: number, cols: number, rows: number, h: Float32Array): void {
    this.coarse = { x0, z0, step, cols, rows, h };
    this.far?.geometry.dispose();
    if (this.far) this.group.remove(this.far);
    this.far = new THREE.Mesh(this.grid(x0, z0, step, cols, rows, h, null), this.mat);
    this.far.receiveShadow = true;
    this.far.renderOrder = -1;
    this.group.add(this.far);
  }

  add(tile: TileBake): void {
    const key = `${tile.i},${tile.j}`;
    this.tiles.set(key, tile);
    const old = this.meshes.get(key);
    if (old) { this.group.remove(old); old.geometry.dispose(); }
    const mesh = new THREE.Mesh(this.grid(tile.x0, tile.z0, STEP, tile.cols, tile.cols, tile.h, tile.cover), this.mat);
    mesh.receiveShadow = true;
    this.meshes.set(key, mesh);
    this.group.add(mesh);
  }

  heightAt(x: number, z: number): number {
    const i = Math.floor(x / TILE), j = Math.floor(z / TILE);
    const t = this.tiles.get(`${i},${j}`);
    if (t) return sample(t.h, t.cols, t.x0, t.z0, STEP, x, z);
    const c = this.coarse;
    if (!c) return 0;
    return sample(c.h, c.cols, c.x0, c.z0, c.step, x, z, c.rows);
  }

  update(x: number, z: number): void {
    for (const [key, mesh] of this.meshes) {
      const [i, j] = key.split(",").map(Number);
      mesh.visible = Math.hypot((i + 0.5) * TILE - x, (j + 0.5) * TILE - z) < FAR;
    }
  }

  private grid(x0: number, z0: number, step: number, cols: number, rows: number, h: Float32Array, cover: Uint8Array | null): THREE.BufferGeometry {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], tint: number[] = [], layer: number[] = [], idx: number[] = [];
    const grass = rgb("#6f8a45"), park = rgb("#5f8a3c"), wood = rgb("#4d6a32");
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = x0 + i * step, z = z0 + j * step, y = h[j * cols + i];
      pos.push(x, y, z);
      const dx = (sample(h, cols, x0, z0, step, x - step, z, rows) - sample(h, cols, x0, z0, step, x + step, z, rows)) / (2 * step);
      const dz = (sample(h, cols, x0, z0, step, x, z - step, rows) - sample(h, cols, x0, z0, step, x, z + step, rows)) / (2 * step);
      const l = 1 / Math.hypot(dx, 1, dz);
      nor.push(dx * l, l, dz * l);
      uv.push(x, z);
      const c = cover ? grass : grass;
      const col = c;
      tint.push(Math.sqrt(col[0]), Math.sqrt(col[1]), Math.sqrt(col[2]), 1);
      layer.push(Mat.Grass);
      void park; void wood;
    }
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i;
      if (cover && cover[a] && cover[a + 1] && cover[a + cols] && cover[a + cols + 1]) continue;
      idx.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    const tc = new Uint8Array(tint.length);
    for (let i = 0; i < tint.length; i++) tc[i] = Math.round(Math.min(1, tint[i]) * 255);
    g.setAttribute("tint", new THREE.BufferAttribute(tc, 4, true));
    g.setAttribute("layer", new THREE.BufferAttribute(new Uint8Array(layer), 1));
    g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : idx);
    g.computeBoundingSphere();
    return g;
  }
}

function sample(h: Float32Array, cols: number, x0: number, z0: number, step: number, x: number, z: number, rows = cols): number {
  const fx = clamp((x - x0) / step, 0, cols - 1.001);
  const fz = clamp((z - z0) / step, 0, rows - 1.001);
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * cols + i;
  return u + v <= 1 ? h[k] + (h[k + 1] - h[k]) * u + (h[k + cols] - h[k]) * v : h[k + cols + 1] + (h[k + cols] - h[k + cols + 1]) * (1 - u) + (h[k + 1] - h[k + cols + 1]) * (1 - v);
}
