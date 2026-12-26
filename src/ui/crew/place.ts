// Where things stand in the drawing of a swarm. Pure functions.

export interface Box {
  x: number;
  y: number;
  w: number;
}
export interface Places {
  lead: Box;
  workers: Box[];
  /** From the main agent to each worker. */
  wires: string[];
  height: number;
}

/** The height of a node. */
export const NODE = 32;
const LEAST = 96;
const MOST = 190;
const GAP = 12;
const AISLE = 18;
const ROW = 8;
const DROP = 32;
/** Of the corners of a wire. */
const ROUND = 7;

/**
 * Places the main agent over its workers, `width` pixels wide. `needs` is what the node of each worker needs for its
 * name, `lead` what that of the main agent does. All workers are equally wide: most names fit, and all that there is room for. In one row each wire goes
 * straight to its worker; in several, the wires run down the aisle left of each column, so none crosses a node.
 */
export function place(needs: readonly number[], lead: number, width: number): Places {
  const count = needs.length;
  const widths = needs.map((n) => Math.min(MOST, Math.max(LEAST, Math.ceil(n)))).sort((a, b) => a - b);
  // One long name among many is cut; it does not make all the others wide.
  const want = Math.min(width, widths[Math.floor(count * 0.8)] ?? LEAST);
  const one = count * (want + GAP) - GAP <= width;
  const cols = one ? count : Math.max(1, Math.min(Math.floor(width / (want + AISLE)), Math.ceil(count / 2)));
  // As many rows as needed, filled evenly: four are two and two, not three and one.
  const across = Math.ceil(count / Math.ceil(count / cols));
  const gap = one ? GAP : AISLE;
  const room = one ? Math.floor((width + GAP) / count) - GAP : Math.floor(width / across) - AISLE;
  const w = Math.min(room, Math.max(want, widths.findLast((n) => n <= room) ?? 0));
  const wide = across * (w + gap) - (one ? gap : 0);
  const left = Math.round((width - wide) / 2) + (one ? 0 : gap);
  const leadWidth = Math.min(width, Math.ceil(lead));
  // Over the middle of its workers.
  const middle = left + (across * (w + gap) - gap) / 2;
  const top = { x: Math.max(0, Math.round(middle - leadWidth / 2)), y: 1, w: leadWidth };
  const first = top.y + NODE + DROP;
  const workers = needs.map((_, i) => ({
    x: left + (i % across) * (w + gap),
    y: first + Math.floor(i / across) * (NODE + ROW),
    w,
  }));
  const [mx, my] = [Math.round(middle), top.y + NODE];
  const bar = my + DROP / 2;
  const wires = workers.map((b) => {
    const x = Math.round(one ? b.x + b.w / 2 : b.x - AISLE / 2);
    // Down, across and down, with round corners; right under the main agent, straight.
    const r = Math.min(ROUND, Math.abs(x - mx) / 2);
    const to = Math.sign(x - mx);
    const down = `M${mx} ${my}V${bar - r}Q${mx} ${bar} ${mx + to * r} ${bar}H${x - to * r}Q${x} ${bar} ${x} ${bar + r}`;
    if (one) return `${down}V${first}`;
    const y = b.y + NODE / 2;
    return `${down}V${y - ROUND}Q${x} ${y} ${x + ROUND} ${y}H${b.x}`;
  });
  return { lead: top, workers, wires, height: (workers.at(-1)?.y ?? top.y) + NODE + 1 };
}
