// Where things stand in the drawing when some workers build on others: those who need nobody on top, each further down
// than all it waits for. Pure functions.
import { DROP, LEAD, type Places, type Spot, type Wire } from "./place.ts";

/** Between two rows, and between two that stand in a row. */
const FALL = 24;
const GAP = 6;
const AIR = 7;

/** How many steps come before each: 0 for one that waits for nobody. `after`: the places of those it waits for. */
export function stepsOf(after: readonly (readonly number[])[]): number[] {
  const known: number[] = [];
  const step = (i: number, seen: readonly number[]): number =>
    (known[i] ??= Math.max(0, ...after[i]!.filter((d) => after[d] && !seen.includes(d)).map((d) => step(d, [...seen, i]) + 1)));
  return after.map((_, i) => step(i, [i]));
}

/** Down from under the words of one to the top of another. `aside`: how far beside the straight way, in px. */
function fall(a: Spot, below: number, b: Spot, aside: number) {
  const [from, to] = [a.y + below + 2, b.y - DROP.size / 2 - AIR];
  const k = Math.max(FALL / 2, (to - from) * (aside ? 0.3 : 0.5));
  const [p, q, r, s] = [
    [a.x, from],
    [a.x + aside, from + k],
    [b.x + aside, to - k],
    [b.x, to],
  ] as const;
  return {
    d: `M${p.join(" ")}C${[q, r, s].map((x) => x.map(Math.round).join(" ")).join(" ")}`,
    /** Points on it. */
    way: Array.from({ length: 19 }, (_, i) => {
      const t = (i + 1) / 20;
      const u = 1 - t;
      const on = (n: 0 | 1) => u ** 3 * p[n] + 3 * u * u * t * q[n] + 3 * u * t * t * r[n] + t ** 3 * s[n];
      return [on(0), on(1)] as const;
    }),
  };
}

/** Places the main agent over its workers, `width` pixels wide: a row for each step, and more where one has no room. */
export function order(after: readonly (readonly number[])[], width: number): Places {
  const steps = stepsOf(after);
  const rows = Array.from({ length: Math.max(...steps) + 1 }, (_, s) => steps.flatMap((x, i) => (x === s ? [i] : [])));
  const fit = Math.max(1, Math.floor(width / (DROP.least + GAP)));
  const across = Math.min(fit, Math.max(...rows.map((r) => r.length)));
  const room = Math.min(DROP.most, Math.floor(width / across) - GAP);
  const lead = { x: Math.round(width / 2), y: LEAD.size / 2 + AIR };
  const workers: Spot[] = [];
  let y = lead.y + LEAD.size / 2 + LEAD.below;
  for (const row of rows) {
    // Filled evenly: five in rows of four are three and two.
    const lines = Math.ceil(row.length / across);
    const each = Math.ceil(row.length / lines);
    for (let n = 0; n < row.length; n += each) {
      const line = row.slice(n, n + each);
      y += FALL + DROP.size / 2;
      line.forEach((i, at) => {
        workers[i] = { x: Math.round(width / 2 + (at - (line.length - 1) / 2) * (room + GAP)), y };
      });
      y += DROP.size / 2 + DROP.below;
    }
  }
  const wire = (from: number, to: number): Wire => {
    const [a, b] = [workers[from] ?? lead, workers[to]!];
    const below = workers[from] ? DROP.size / 2 + DROP.below : LEAD.size / 2 + LEAD.below;
    const crossed = (way: readonly (readonly [number, number])[]) =>
      way.filter(([x, y]) =>
        workers.some(
          (w, i) =>
            i !== from && i !== to && Math.abs(x - w.x) < room / 2 - 4 && y > w.y - DROP.size / 2 && y < w.y + DROP.size / 2 + DROP.below,
        ),
      ).length;
    // Straight down, or as little beside it as leads past the others.
    const ways = [0, 0.5, 1, 1.5, 2, 2.5].flatMap((n) => (n ? [-n, n] : [0])).map((n) => fall(a, below, b, n * (room + GAP)));
    const least = Math.min(...ways.map((w) => crossed(w.way)));
    return { from, to, d: ways.find((w) => crossed(w.way) === least)!.d };
  };
  const wires = after.flatMap((before, i) => {
    const known = before.filter((d) => workers[d] && steps[d]! < steps[i]!);
    return known.length ? known.map((d) => wire(d, i)) : [wire(-1, i)];
  });
  return { lead, workers, wires, room, height: y + AIR };
}
