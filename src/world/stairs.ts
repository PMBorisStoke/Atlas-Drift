import * as THREE from "three";
import { surfaceMaterial } from "../render/materials";
import { finish, Mat, MeshBuilder, type V3 } from "../render/mesh";

export interface StairWay {
  line: [number, number][];
  width?: number;
  count?: number;
  handrail?: boolean;
}

const STONE = finish(Mat.Concrete, "#b7b1a6");
const RAIL = finish(Mat.Plain, "#3a3d40");

/** Stepped flights for mapped highway=steps, following the terrain rise along each way. */
export class Stairs {
  readonly group = new THREE.Group();
  readonly flights: number;
  readonly ways: StairWay[];

  constructor(ways: StairWay[], height: (x: number, z: number) => number) {
    this.ways = ways;
    const m = new MeshBuilder();
    let flights = 0;
    for (const way of ways) {
      if (drawFlight(m, way, height)) flights++;
    }
    this.flights = flights;
    if (!flights) return;
    const mesh = new THREE.Mesh(m.geometry(), surfaceMaterial());
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
  }
}

function drawFlight(m: MeshBuilder, way: StairWay, height: (x: number, z: number) => number): boolean {
  const line = way.line;
  if (line.length < 2) return false;
  const samples: { x: number; z: number; y: number; d: number }[] = [];
  let dist = 0;
  samples.push({ x: line[0][0], z: line[0][1], y: height(line[0][0], line[0][1]), d: 0 });
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(len / 0.6));
    for (let s = 1; s <= n; s++) {
      const t = s / n;
      const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      dist += len / n;
      samples.push({ x, z, y: height(x, z), d: dist });
    }
  }
  if (dist < 0.8) return false;
  const y0 = samples[0].y, y1 = samples[samples.length - 1].y;
  const mapped = way.count && way.count > 0 ? Math.round(way.count) : 0;
  const terrainRise = Math.abs(y1 - y0);
  const count = Math.max(1, mapped || Math.max(1, Math.round(Math.max(terrainRise, 0.17) / 0.17)));
  const rise = terrainRise;
  const width = Math.max(1.1, Math.min(3.2, way.width || 1.8));
  const ascending = y1 >= y0;
  const at = (t: number) => {
    const d = t * dist;
    let i = 1;
    while (i < samples.length - 1 && samples[i].d < d) i++;
    const a = samples[i - 1], b = samples[i];
    const u = (d - a.d) / Math.max(1e-4, b.d - a.d);
    return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, y: a.y + (b.y - a.y) * u };
  };
  const rails = !!way.handrail || rise > 1.15 || count >= 8;
  for (let i = 0; i < count; i++) {
    const t0 = i / count, t1 = (i + 1) / count;
    const a = at(ascending ? t0 : 1 - t0), b = at(ascending ? t1 : 1 - t1);
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 0.28;
    const along: V3 = [dx / len, 0, dz / len];
    const side: V3 = [-along[2], 0, along[0]];
    const cx0 = (a.x + b.x) / 2, cz0 = (a.z + b.z) / 2;
    const corners: number[] = [];
    for (const sx of [-1.2, -0.6, 0, 0.6, 1.2]) for (const sz of [-0.6, 0, 0.6]) {
      corners.push(height(cx0 + side[0] * sx * width / 2 + along[0] * sz * len, cz0 + side[2] * sx * width / 2 + along[2] * sz * len));
    }
    const top = Math.max(...corners) + 0.08;
    const base = Math.min(...corners) - 0.12;
    m.box([cx0, base, cz0], side, along, width, Math.max(0.1, top - base), Math.max(0.24, len), STONE);
    const riseH = Math.max(0.12, top - Math.min(a.y, b.y));
    m.box([cx0 - along[0] * len / 2, top - riseH, cz0 - along[2] * len / 2], side, along, width, riseH, 0.08, STONE);
    if (rails && (i === 0 || i === count - 1 || i % 3 === 0)) {
      for (const s of [-1, 1]) {
        m.box([cx0 + side[0] * s * (width / 2 + 0.04), top, cz0 + side[2] * s * (width / 2 + 0.04)], side, along, 0.05, 0.92, 0.05, RAIL);
      }
    }
  }
  if (rails) {
    const a = at(0), b = at(1);
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
    const along: V3 = [dx / len, 0, dz / len];
    const side: V3 = [-along[2], 0, along[0]];
    for (const s of [-1, 1]) {
      const y = Math.max(a.y, b.y) + 0.88;
      m.box([(a.x + b.x) / 2 + side[0] * s * (width / 2 + 0.04), y, (a.z + b.z) / 2 + side[2] * s * (width / 2 + 0.04)], side, along, 0.05, 0.05, len, RAIL);
    }
  }
  return true;
}
