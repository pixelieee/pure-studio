// Sums over what was used, for the page that shows it. Pure functions.
import type { DayUsage, Tokens } from "../../../shared/usage.ts";

export const NOTHING: Tokens = { input: 0, output: 0, cacheRead: 0 };

export const plus = (a: Tokens, b: Tokens): Tokens => ({
  input: a.input + b.input,
  output: a.output + b.output,
  cacheRead: a.cacheRead + b.cacheRead,
});

export const total = (x: Tokens): number => x.input + x.output;

/** The name of a day on this computer's calendar: "2026-12-27". */
const nameOf = (d: Date): string => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

export interface Day extends Tokens {
  day: string;
}

/** The last `count` days up to `today`, the days without use too. */
export function byDay(rows: readonly DayUsage[], count: number, today: Date): Day[] {
  const sums = new Map<string, Tokens>();
  for (const r of rows) if (r.day) sums.set(r.day, plus(sums.get(r.day) ?? NOTHING, r));
  return Array.from({ length: count }, (_, i) => {
    const day = nameOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() - count + 1 + i));
    return { day, ...(sums.get(day) ?? NOTHING) };
  });
}

export interface ModelSum extends Tokens {
  /** Empty when the conversation does not say. */
  provider: string;
  model: string;
}

/** What each model used on days that are known, the most first. */
export function byModel(rows: readonly DayUsage[]): ModelSum[] {
  const sums = new Map<string, ModelSum>();
  for (const { day, provider = "", model = "", ...used } of rows) {
    if (!day) continue;
    const key = JSON.stringify([provider, model]);
    sums.set(key, { provider, model, ...plus(sums.get(key) ?? NOTHING, used) });
  }
  return [...sums.values()].sort((a, b) => total(b) - total(a));
}

/** The next number up that is easy to read, for the top of the drawing: 1, 2 or 5 and noughts. */
export function ceiling(n: number): number {
  if (n <= 0) return 1;
  const unit = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 5, 10].map((k) => k * unit).find((v) => v >= n)!;
}
