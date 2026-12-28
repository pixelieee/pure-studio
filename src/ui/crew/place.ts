// Where things stand in the drawing of a swarm whose workers all work side by side: the main agent in the middle, the
// workers around it (order.ts: when some build on others). Pure functions.

/** The middle of a drop. */
export interface Spot {
  x: number;
  y: number;
}
/** From one to another, by their places; -1 is the main agent. `d`: the way. */
export interface Wire {
  from: number;
  to: number;
  d: string;
}
export interface Places {
  lead: Spot;
  workers: Spot[];
  wires: Wire[];
  /** How wide the words of a worker may be. */
  room: number;
  height: number;
  /** So many that their wires at rest would be a tangle. */
  many?: boolean;
}

/** How large the drops are, across, and how much stands below each: its name, and what it does. */
export const LEAD = { size: 92, below: 28 };
export const DROP = { size: 52, below: 42, least: 92, most: 156 };
/** Between two that stand side by side. */
const GAP = 6;
/** Between a drop and the end of a wire. */
const AIR = 7;
/** More than so many stand in rows: a ring of them would be mostly empty. */
const RING = 8;
/** Above the main agent. */
const LOOSE = 18;
/** Between two rows. */
const ROW = 12;

/** What a drop and its words cover. */
const cover = ({ x, y }: Spot, room: number, { size, below }: { size: number; below: number }) => ({
  l: x - room / 2,
  r: x + room / 2,
  t: y - size / 2,
  b: y + size / 2 + below,
});
type Cover = ReturnType<typeof cover>;
const apart = (a: Cover, b: Cover): boolean => a.r + GAP <= b.l || b.r + GAP <= a.l || a.b <= b.t || b.b <= a.t;

/** A way from one drop to another, a little bent; `bend` in shares of its length, to the left of it. */
export function arc(a: Spot, b: Spot, from: number, to: number, bend: number): string {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const long = Math.hypot(dx, dy) || 1;
  const mid = { x: a.x + dx / 2 + dy * bend, y: a.y + dy / 2 - dx * bend };
  /** On the edge of a drop, where the way leaves it. */
  const edge = (s: Spot, size: number) => {
    const [ex, ey] = [mid.x - s.x, mid.y - s.y];
    const by = Math.min(size / 2 + AIR, long / 2) / (Math.hypot(ex, ey) || 1);
    return `${Math.round(s.x + ex * by)} ${Math.round(s.y + ey * by)}`;
  };
  return `M${edge(a, from)}Q${Math.round(mid.x)} ${Math.round(mid.y)} ${edge(b, to)}`;
}

/** Bent to its own side, so that the drawing is the same left and right. */
const wiresTo = (lead: Spot, workers: readonly Spot[]): Wire[] =>
  workers.map((b, i) => ({ from: -1, to: i, d: arc(lead, b, LEAD.size, DROP.size, Math.sign(lead.x - b.x) * 0.14) }));

/** Places `count` workers around the main agent: in a ring, or in rows above and below it. `width`: what there is. */
export const place = (count: number, width: number): Places => (count > RING ? null : ring(count, width)) ?? rows(count, width);

/** As flat as they have room for; null when they have none. */
function ring(count: number, width: number): Places | null {
  const room = Math.min(DROP.most, Math.max(DROP.least, Math.floor(width / 3) - GAP));
  const wide = Math.min(Math.floor((width - room) / 2) - 2, (width > 640 ? 190 : 130) + count * 18);
  const first =
    count === 2 ? [Math.PI, Math.PI / 2] : count % 2 ? [Math.PI / 2, -Math.PI / 2] : [-Math.PI / 2 + Math.PI / count, -Math.PI / 2];
  const main = cover({ x: 0, y: 0 }, LEAD.size, LEAD);
  // Between the words of one above it and the main agent some of its wire is seen.
  const clear = { ...main, t: main.t - LOOSE };
  let best: { spots: Spot[]; high: number } | null = null;
  for (const start of first)
    for (let high = width > 640 ? 120 : 0; high < 640; high += 8) {
      const spots = Array.from({ length: count }, (_, i) => {
        const turn = start + (i / count) * 2 * Math.PI;
        return { x: Math.round(Math.cos(turn) * wide), y: Math.round(Math.sin(turn) * high) };
      });
      const all = [clear, ...spots.map((s) => cover(s, room, DROP))];
      if (!all.every((a, i) => all.slice(i + 1).every((b) => apart(a, b)))) continue;
      if (!best || high < best.high) best = { spots, high };
      break;
    }
  if (!best) return null;
  const covers = [clear, ...best.spots.map((s) => cover(s, room, DROP))];
  const top = Math.min(...covers.map((c) => c.t));
  const at = ({ x, y }: Spot): Spot => ({ x: Math.round(x + width / 2), y: y - top + AIR });
  const lead = at({ x: 0, y: 0 });
  const workers = best.spots.map(at);
  return {
    lead,
    workers,
    room,
    wires: wiresTo(lead, workers),
    height: Math.max(...covers.map((c) => c.b)) - top + AIR,
  };
}

/** Two stand beside the main agent where that saves a row, or costs none. */
function rows(count: number, width: number): Places {
  const across = Math.max(1, Math.floor(width / (DROP.least + GAP)));
  const lines = (n: number) => Math.ceil(n / across);
  const beside = across >= 3 && count > 3 && lines(count - 2) <= lines(count) ? 2 : 0;
  const rest = count - beside;
  const all = lines(rest);
  const above = Math.floor(all / 2);
  const each = Array.from({ length: all }, (_, i) => Math.floor(rest / all) + (i < rest % all ? 1 : 0));
  const room = Math.min(DROP.most, Math.floor(width / Math.max(...each, beside + 1)) - GAP);
  const workers: Spot[] = [];
  const lead = { x: Math.round(width / 2), y: 0 };
  let y = AIR;
  const centre = () => {
    y += LEAD.size / 2;
    lead.y = y;
    const far = Math.min(Math.floor((width - room) / 2) - 1, LEAD.size / 2 + room);
    if (beside) workers.push({ x: Math.round(lead.x - far), y }, { x: Math.round(lead.x + far), y });
    y += LEAD.size / 2 + LEAD.below + ROW;
  };
  for (const [i, n] of each.entries()) {
    if (i === above) centre();
    y += DROP.size / 2;
    for (let k = 0; k < n; k++) workers.push({ x: Math.round(width / 2 + (k - (n - 1) / 2) * (room + GAP)), y });
    y += DROP.size / 2 + DROP.below + ROW;
  }
  return { lead, workers, room, wires: wiresTo(lead, workers), height: y, many: true };
}

/** So small a drawing gets at the most; its words can still be read. */
const LEAST = 0.8;

/** `draw` at the largest scale at which it is no higher than `tall`; in full where nothing helps, or `tall` is 0. */
export function fitted(draw: (width: number) => Places, width: number, tall: number): { p: Places; scale: number } {
  for (let scale = 1; tall && scale >= LEAST; scale = Math.round((scale - 0.02) * 100) / 100) {
    const p = draw(Math.floor(width / scale));
    if (p.height * scale <= tall) return { p, scale };
  }
  return { p: draw(width), scale: 1 };
}
