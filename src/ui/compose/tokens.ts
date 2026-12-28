// What a conversation has used, in numbers one can read at a glance. Pure functions over the agent's state.
import type { AgentState } from "../../shared/protocol.ts";
import type { Tokens } from "../../shared/usage.ts";

/** How full the context is: `used` of `window` tokens, and the share in whole percent. */
export interface Fullness {
  used: number;
  window: number;
  percent: number;
}

/** What a summary left of a conversation: the state goes on naming the last request, `context`, until there is another. */
export interface Packed {
  context: number;
  after: number;
}

/** Null while there is nothing to say: no request yet, or a window of unknown size. */
export function fullness(agent: AgentState | null, packed?: Packed): Fullness | null {
  const context = agent?.stats?.context;
  const window = agent?.contextWindow;
  if (!context || !window) return null;
  const used = packed?.context === context ? packed.after : context;
  return { used, window, percent: Math.min(100, Math.max(1, Math.round((100 * used) / window))) };
}

/** The share of the input that came from the cache, in whole percent; null when it is not told. */
export function cached({ input, cacheRead }: Partial<Tokens>): number | null {
  return input && cacheRead !== undefined ? Math.round((100 * cacheRead) / input) : null;
}

/** A count in three digits or so: 950, 18.2k, 114k, 1.2M. */
export function short(n: number): string {
  for (const [unit, name] of [
    [1e6, "M"],
    [1e3, "k"],
  ] as const) {
    // What would round up to a thousand of a unit is one of the next.
    if (n < unit * 0.9995) continue;
    const v = n / unit;
    return `${v < 99.95 ? v.toFixed(1).replace(/\.0$/, "") : Math.round(v)}${name}`;
  }
  return String(n);
}
