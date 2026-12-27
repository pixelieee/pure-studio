// Where things stand in the drawing when some workers build on others: those who need nobody on top, each further down
// than all it waits for. Pure functions.
import { type Box, CARD, type Places, type Wire } from "./place.ts";

const LEAD = 32;
const AISLE = 18;
/** Between two rows, and where the wires turn between two steps. */
const ROW = 14;
const DROP = 32;
/** So far below the top of a card a wire arrives beside its name. */
const TAP = 20;
const ROUND = 7;
/** Between the heights of two wires that must not be taken for one, and how far beside the middle these leave a card. */
const LANE = 8;
const BESIDE = 12;

/** How many steps come before each: 0 for one that waits for nobody. `after`: the places of those it waits for. */
export function stepsOf(after: readonly (readonly number[])[]): number[] {
  const known: number[] = [];
  const step = (i: number, seen: readonly number[]): number =>
    (known[i] ??= Math.max(0, ...after[i]!.filter((d) => after[d] && !seen.includes(d)).map((d) => step(d, [...seen, i]) + 1)));
  return after.map((_, i) => step(i, [i]));
}

/**
 * The heights that the wires out of each step need, by where they come from. Those that lead to the same workers share one:
 * "both wait for both" is one bar. Others must not, or nobody could tell who waits for whom.
 */
function lanesOf(after: readonly (readonly number[])[], steps: readonly number[]): Map<number, number>[] {
  const to = new Map<number, number[]>();
  after.forEach((before, i) => {
    for (const d of before) if (steps[d]! < steps[i]!) to.set(d, [...(to.get(d) ?? []), i]);
  });
  const lanes: Map<number, number>[] = [];
  const known: string[][] = [];
  for (const [d, all] of [...to].sort(([a], [b]) => a - b)) {
    const step = steps[d]!;
    const here = lanes[step] ?? new Map<number, number>();
    const kinds = known[step] ?? [];
    lanes[step] = here;
    known[step] = kinds;
    const kind = all.join();
    if (!kinds.includes(kind)) kinds.push(kind);
    here.set(d, kinds.indexOf(kind));
  }
  return lanes;
}

type Point = readonly [number, number];

/** A line of straight parts with round corners. */
function bent(points: readonly Point[]): string {
  const way: Point[] = [];
  for (const p of points) {
    const [a, b] = [way.at(-2), way.at(-1)];
    if (b && b[0] === p[0] && b[1] === p[1]) continue;
    // Straight on: not a corner.
    if (a && b && ((a[0] === b[0] && b[0] === p[0]) || (a[1] === b[1] && b[1] === p[1]))) way.pop();
    way.push(p);
  }
  let d = `M${way[0]!.join(" ")}`;
  way.slice(1, -1).forEach(([x, y], i) => {
    const [[ax, ay], [bx, by]] = [way[i]!, way[i + 2]!];
    const r = Math.min(ROUND, (Math.abs(x - ax) + Math.abs(y - ay)) / 2, (Math.abs(bx - x) + Math.abs(by - y)) / 2);
    d += `L${x - Math.sign(x - ax) * r} ${y - Math.sign(y - ay) * r}Q${x} ${y} ${x + Math.sign(bx - x) * r} ${y + Math.sign(by - y) * r}`;
  });
  return `${d}L${way.at(-1)!.join(" ")}`;
}

/**
 * Places the main agent over its workers. Steps share the same columns, so that the aisle left of a column is free from top to
 * bottom: a wire runs there wherever a card stands in its way, and none crosses one.
 */
export function order(after: readonly (readonly number[])[], lead: number, width: number): Places {
  const steps = stepsOf(after);
  const lanes = lanesOf(after, steps);
  /** How many heights there are between a step and the next. */
  const many = (s: number) => Math.max(1, ...[...(lanes[s]?.values() ?? [])].map((n) => n + 1));
  const rows = Array.from({ length: Math.max(...steps) + 1 }, (_, s) => steps.flatMap((x, i) => (x === s ? [i] : [])));
  const fit = Math.max(1, Math.floor(width / (Math.min(width - AISLE, CARD.least) + AISLE)));
  const across = Math.min(fit, Math.max(...rows.map((r) => r.length)));
  const w = Math.min(Math.floor(width / across) - AISLE, CARD.most);
  const left = Math.round((width - across * (w + AISLE)) / 2) + AISLE;
  const leadWidth = Math.min(width, Math.ceil(lead));
  const middle = left + (across * (w + AISLE) - AISLE) / 2;
  const top = { x: Math.max(0, Math.round(middle - leadWidth / 2)), y: 1, w: leadWidth };
  const workers: Box[] = [];
  /** Whether nothing of its own step stands above it, or below. */
  const [first, last]: [boolean[], boolean[]] = [[], []];
  /** The height at which the wires into a step turn, and those out of the one before. */
  const bars: number[] = [];
  let y = top.y + LEAD;
  // Where a wire from further up runs beside the cards of a step, they stand in the columns; else in the middle.
  const bound = (s: number) => after.some((before, i) => steps[i]! >= s && before.some((d) => steps[d]! < s && steps[d]! + 1 < steps[i]!));
  for (const [s, row] of rows.entries()) {
    bars.push(y + DROP / 2);
    y += DROP + (s ? many(s - 1) - 1 : 0) * LANE;
    const free = Math.max(0, across - row.length) / 2;
    const from = bound(s) ? Math.floor(free) : free;
    row.forEach((i, n) => {
      const line = Math.floor(n / across);
      workers[i] = { x: Math.round(left + ((n % across) + from) * (w + AISLE)), y: y + line * (CARD.high + ROW), w };
      [first[i], last[i]] = [line === 0, n + across >= row.length];
    });
    y += Math.ceil(row.length / across) * (CARD.high + ROW) - ROW;
  }
  const mid = (b: Box) => Math.round(b.x + b.w / 2);
  const aisle = (b: Box) => b.x - AISLE / 2;
  const wire = (from: number, to: number): Wire => {
    const b = workers[to]!;
    const step = steps[to]!;
    // Out of the one before: down from its middle, or beside it when another stands below.
    const a = workers[from];
    const [out, bar]: [Point[], number] = !a
      ? [[[Math.round(middle), top.y + LEAD]], bars[0]!]
      : last[from]
        ? [[[mid(a) + (many(steps[from]!) > 1 ? BESIDE : 0), a.y + CARD.high]], bars[steps[from]! + 1]!]
        : [
            [
              [a.x, a.y + CARD.high - TAP],
              [aisle(a), a.y + CARD.high - TAP],
            ],
            bars[steps[from]! + 1]!,
          ];
    const start = out.at(-1)![0];
    const at = bar + (lanes[steps[from]!]?.get(from) ?? 0) * LANE;
    const direct = first[to] && step === (a ? steps[from]! + 1 : 0);
    const into: Point[] = direct
      ? [
          [mid(b), at],
          [mid(b), b.y],
        ]
      : [
          [aisle(b), at],
          [aisle(b), b.y + TAP],
          [b.x, b.y + TAP],
        ];
    return { from, to, d: bent([...out, [start, at], ...into]) };
  };
  const wires = after.flatMap((before, i) => {
    const known = before.filter((d) => workers[d] && steps[d]! < steps[i]!);
    return known.length ? known.map((d) => wire(d, i)) : [wire(-1, i)];
  });
  return { lead: top, workers, wires, height: y + 1 };
}
