/** Fetch with timeout, retries and a pause after a refusal, for the open map services. */
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

export async function request(url: string, init: RequestInit = {}, tries = 4): Promise<Response> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 28000);
    try {
      const res = await fetch(url, { ...init, signal: ac.signal });
      if (res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504) {
        last = new Error(`${res.status} from ${url}`);
        await wait(1200 * 2 ** i);
        continue;
      }
      if (!res.ok) throw new Error(`${res.status} from ${url}`);
      return res;
    } catch (e) {
      last = e;
      if (i + 1 < tries) await wait(500 * 2 ** i);
    } finally {
      clearTimeout(t);
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

export const getJSON = async <T>(url: string, init?: RequestInit): Promise<T> => (await request(url, init)).json() as Promise<T>;
export const getBuf = async (url: string): Promise<ArrayBuffer> => (await request(url, {}, 2)).arrayBuffer();
