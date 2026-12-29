/** Shop-sign lettering and placement. Names stay whole; boards grow or wrap instead of clipping a word. */

export interface ShopSign {
  x: number;
  z: number;
  name: string;
  heading?: number;
  mount?: "wall" | "pole";
  y?: number;
  lines?: string[];
  post?: number;
}

export function shopSignLines(name: string): string[] {
  const text = name.trim().replace(/\s+/g, " ").toUpperCase();
  if (!text) return [];
  const words = text.split(" ");
  if (text.length <= 18 || words.length === 1) return [text];
  let best = [text];
  let bestScore = text.length;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(" ");
    const b = words.slice(i).join(" ");
    const score = Math.max(a.length, b.length) + Math.abs(a.length - b.length) * 0.2;
    if (score < bestScore) {
      bestScore = score;
      best = [a, b];
    }
  }
  return best;
}

export function shopSignWidth(lines: string[], max = 6.2): number {
  const longest = Math.max(1, ...lines.map((line) => line.length));
  return Math.min(max, Math.max(1.7, longest * 0.2 + 0.55));
}

export function shopSignText(lines: string[] | undefined, name: string): string {
  return (lines?.length ? lines : shopSignLines(name)).join(" ");
}
