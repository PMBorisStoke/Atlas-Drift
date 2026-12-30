/** Fill missing appearance from the nearest building that already has real evidence. */

import { centroid } from "./geom";
import type { LiveBuilding } from "./osm";

const RANGE = 86;

export function fillFromNeighbors(buildings: LiveBuilding[]): number {
  let n = 0;
  const centres = buildings.map((b) => centroid(b.ring));
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const c = centres[i];
    if (!b.roofColour) {
      const hit = nearest(buildings, centres, i, c, (o) => !!o.roofColour);
      if (hit?.roofColour && Math.hypot(centroid(hit.ring)[0] - c[0], centroid(hit.ring)[1] - c[1]) < 28) {
        b.roofColour = hit.roofColour; n++;
      }
    }
    if (!b.colour) {
      const hit = nearest(buildings, centres, i, c, (o) => !!o.colour);
      if (hit?.colour) { b.colour = hit.colour; n++; }
    }
    if (!b.material) {
      const hit = nearest(buildings, centres, i, c, (o) => !!o.material);
      if (hit?.material) { b.material = hit.material; n++; }
    }
    if ((!b.h || b.h <= 2) && !b.n) {
      const hit = nearest(buildings, centres, i, c, (o) => !!(o.h && o.h > 2) || !!o.n);
      if (hit?.h && hit.h > 2) { b.h = hit.h; n++; }
      else if (hit?.n) { b.n = hit.n; n++; }
    }
    if (!b.roofShape) {
      const hit = nearest(buildings, centres, i, c, (o) => !!o.roofShape);
      if (hit?.roofShape) { b.roofShape = hit.roofShape; n++; }
    }
  }
  return n;
}

function nearest(
  buildings: LiveBuilding[], centres: [number, number][], skip: number, c: [number, number],
  pred: (b: LiveBuilding) => boolean,
): LiveBuilding | null {
  let best: LiveBuilding | null = null, bestD = RANGE;
  for (let j = 0; j < buildings.length; j++) {
    if (j === skip || !pred(buildings[j])) continue;
    const d = Math.hypot(centres[j][0] - c[0], centres[j][1] - c[1]);
    if (d < bestD) { bestD = d; best = buildings[j]; }
  }
  return best;
}
