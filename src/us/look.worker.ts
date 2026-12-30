import { outdoors } from "./outdoors";
import { sights, villages } from "./sights";

const jobs = { sights, villages, outdoors } as Record<string, (...a: never[]) => Promise<unknown>>;
self.onmessage = async (e: MessageEvent<{ id: number; job: string; with: never[] }>) => {
  const { id, job } = e.data;
  try { self.postMessage({ id, got: await jobs[job](...e.data.with) }); } catch (err) { self.postMessage({ id, error: String(err) }); }
};
