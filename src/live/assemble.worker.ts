/** Packs a live drop off the main thread so walking stays smooth while detail streams in. */

import { assembleLive, type LiveSources } from "./build";
import { canopyFromGrids } from "./canopyh";

self.onmessage = async (ev: MessageEvent<{ id: number; sources: LiveSources }>) => {
  const { id, sources } = ev.data;
  try {
    if (sources.canopyH && "grids" in sources.canopyH) {
      sources.canopyH = canopyFromGrids(sources.canopyH.src, sources.canopyH.grids);
    }
    const built = await assembleLive(sources, (label, frac) => {
      (self as unknown as Worker).postMessage({ id, stage: [label, frac] });
    });
    (self as unknown as Worker).postMessage({ id, built });
  } catch (e) {
    (self as unknown as Worker).postMessage({ id, error: e instanceof Error ? e.message : String(e) });
  }
};
