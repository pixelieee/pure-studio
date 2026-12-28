// Where things stand in the drawing of a swarm whose workers all work side by side (order.ts: when some build on others).
// Pure functions.

export interface Box {
  x: number;
  y: number;
  w: number;
}
/** From one to another, by their places; -1 is the main agent. `d`: the way. */
export interface Wire {
  from: number;
  to: number;
  d: string;
}
export interface Places {
  lead: Box;
  workers: Box[];
  wires: Wire[];
  height: number;
}

/** How high the main agent is, and how high, narrow and wide the card of a worker may be. */
const LEAD = 32;
export const CARD = { high: 86, least: 220, most: 340 };
/** Between two rows. */
const ROW = 14;
const GAP = 12;
const AISLE = 18;
/** So far below the top of a card its wire arrives: beside the name. */
const TAP = 20;
const DROP = 32;
/** Of the corners of a wire. */
const ROUND = 7;

/**
 * Places the main agent over its `count` workers, `width` pixels wide. `lead` is what the main agent needs for its name.
 * All workers are equally wide. In one row each wire goes straight to its worker; in several, the wires run down the
 * aisle left of each column, so none crosses a card.
 */
export function place(count: number, lead: number, width: number): Places {
  const want = Math.min(width, CARD.least);
  const one = count * (want + GAP) - GAP <= width;
  const cols = one ? count : Math.max(1, Math.min(Math.floor(width / (want + AISLE)), Math.ceil(count / 2)));
  // As many rows as needed, filled evenly: four are two and two, not three and one.
  const across = Math.ceil(count / Math.ceil(count / cols));
  const gap = one ? GAP : AISLE;
  const room = one ? Math.floor((width + GAP) / count) - GAP : Math.floor(width / across) - AISLE;
  const w = Math.min(room, CARD.most);
  const wide = across * (w + gap) - (one ? gap : 0);
  const left = Math.round((width - wide) / 2) + (one ? 0 : gap);
  const leadWidth = Math.min(width, Math.ceil(lead));
  // Over the middle of its workers.
  const middle = left + (across * (w + gap) - gap) / 2;
  const top = { x: Math.max(0, Math.round(middle - leadWidth / 2)), y: 1, w: leadWidth };
  const first = top.y + LEAD + DROP;
  const workers = Array.from({ length: count }, (_, i) => ({
    x: left + (i % across) * (w + gap),
    y: first + Math.floor(i / across) * (CARD.high + ROW),
    w,
  }));
  const [mx, my] = [Math.round(middle), top.y + LEAD];
  const bar = my + DROP / 2;
  const wires = workers.map((b, i) => {
    const x = Math.round(one ? b.x + b.w / 2 : b.x - AISLE / 2);
    // Down, across and down, with round corners; right under the main agent, straight.
    const r = Math.min(ROUND, Math.abs(x - mx) / 2);
    const to = Math.sign(x - mx);
    const down = `M${mx} ${my}V${bar - r}Q${mx} ${bar} ${mx + to * r} ${bar}H${x - to * r}Q${x} ${bar} ${x} ${bar + r}`;
    if (one) return { from: -1, to: i, d: `${down}V${first}` };
    const y = b.y + TAP;
    return { from: -1, to: i, d: `${down}V${y - ROUND}Q${x} ${y} ${x + ROUND} ${y}H${b.x}` };
  });
  return { lead: top, workers, wires, height: (workers.at(-1)?.y ?? top.y) + CARD.high + 1 };
}
