import { piece, roofs } from "./piece";
import { skyline, towers } from "./far";
import { scout } from "./survey";

const send = (m: unknown, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t);
const buffers = (v: unknown, out: Transferable[] = []): Transferable[] => {
  if (ArrayBuffer.isView(v)) out.push(v.buffer);
  else if (v && typeof v === "object" && !Array.isArray(v)) for (const q of Object.values(v)) buffers(q, out);
  return out;
};
self.onmessage = async (e: MessageEvent<{ id: number; job: "piece" | "roofs" | "scout" | "far" | "towers"; a: number; b: number }>) => {
  const { id, job, a, b } = e.data;
  try {
    const got = job === "piece" ? await piece(a, b) : job === "roofs" ? await roofs(a, b) : job === "scout" ? await scout(16, a, b) : job === "towers" ? await towers(a, b) : await skyline(a, b);
    send({ id, got }, [...new Set(buffers(got))]);
  } catch (err) { send({ id, error: err instanceof Error ? err.stack ?? err.message : String(err) }); }
};
