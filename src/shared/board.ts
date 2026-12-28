// The board of a conversation: what is drawn on it, as plain data that a person moves about and an agent reads and writes.
// Pure functions. Places and sizes are px of the board, whatever the zoom.

export interface Point {
  x: number;
  y: number;
}
/** Where an arrow ends: at a shape, and then it goes with it, or somewhere on the board. */
export type End = { on: string } | Point;

/** `text`: what stands in it, on it or at it. */
export type Shape =
  | { id: string; kind: "box"; x: number; y: number; w: number; h: number; text: string }
  | { id: string; kind: "text"; x: number; y: number; text: string }
  /** A remark, on a slip of paper. */
  | { id: string; kind: "note"; x: number; y: number; text: string }
  | { id: string; kind: "arrow"; from: End; to: End; text: string }
  /** What a screen of a program looks like: a whole page of HTML, `text` its name. */
  | { id: string; kind: "page"; x: number; y: number; w: number; h: number; text: string; html: string }
  /** Drawn by hand. */
  | { id: string; kind: "pen"; points: Point[] };

/** In the order they are drawn: the last one is on top. */
export type Board = readonly Shape[];

export interface Box extends Point {
  w: number;
  h: number;
}

export const LEAST = { w: 40, h: 32 };
export const USUAL = { w: 160, h: 72 };
/** Of a page, whose size was left out: a window on a computer. */
export const SCREEN = { w: 1280, h: 800 };
export const NOTE = 180;
/** One line of text, and what is between text and the edge of what it stands in. */
export const LINE = 20;
export const INSET = 12;
/** Between a page and what it is put beside. */
const APART = 120;
/** Between an arrow and the shape that it ends at. */
const GAP = 5;

/** How wide a text is, in px. The window measures it; without one it is guessed. */
export type Measure = (text: string) => number;
const WIDE = /[\u1100-\u11ff\u2e80-\ua4cf\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]/;
export const guess: Measure = (text) => [...text].reduce((n, c) => n + (WIDE.test(c) ? 14 : 7.5), 0);

/** The lines of a text in a width: broken between words, and anywhere in Chinese or in a word that is too long. */
export function linesOf(text: string, width: number, measure: Measure = guess): string[] {
  return text.split("\n").flatMap((whole) => {
    const lines: string[] = [];
    let line = "";
    for (const part of whole.match(/\s+|[^\s\u2e80-\uffef]+|[\u2e80-\uffef]/gu) ?? []) {
      if (measure(line + part) <= width) line += part;
      else if (!part.trim()) line += " ";
      else {
        if (line.trim()) lines.push(line.trimEnd());
        line = "";
        for (const c of part) {
          if (line && measure(line + c) > width) {
            lines.push(line);
            line = "";
          }
          line += c;
        }
      }
    }
    return [...lines, line.trimEnd()];
  });
}

/** The room that a shape takes; null for an arrow whose ends are gone. */
export function roomOf(board: Board, s: Shape, measure: Measure = guess): Box | null {
  switch (s.kind) {
    case "box":
      return { x: s.x, y: s.y, w: s.w, h: Math.max(s.h, linesOf(s.text, s.w - 2 * INSET, measure).length * LINE + INSET) };
    case "page":
      return { x: s.x, y: s.y, w: s.w, h: s.h };
    case "text": {
      const lines = s.text.split("\n");
      return { x: s.x, y: s.y, w: Math.max(8, ...lines.map(measure)), h: lines.length * LINE };
    }
    case "note":
      return { x: s.x, y: s.y, w: NOTE, h: linesOf(s.text, NOTE - 2 * INSET, measure).length * LINE + 2 * INSET };
    case "pen":
      return around(s.points);
    case "arrow": {
      const way = wayOf(board, s, measure);
      return way && around(way);
    }
  }
}

export function around(points: readonly Point[]): Box {
  const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** The room of all of them; null for an empty board. */
export function roomOfAll(board: Board, measure: Measure = guess): Box | null {
  const rooms = board.flatMap((s) => roomOf(board, s, measure) ?? []);
  return rooms.length ? around(rooms.flatMap((r) => [r, { x: r.x + r.w, y: r.y + r.h }])) : null;
}

/** Where a new page goes: beside or below what is there, over nothing, and so that all of it stays about as high as wide. */
export function placeFor(board: Board, w: number, h: number): Point {
  const rooms = board.flatMap((s) => (s.kind === "arrow" ? [] : (roomOf(board, s) ?? [])));
  const all = roomOfAll(board);
  if (!all || !rooms.length) return { x: 0, y: 0 };
  const free = ({ x, y }: Point) =>
    rooms.every((r) => x >= r.x + r.w + APART || r.x >= x + w + APART || y >= r.y + r.h + APART || r.y >= y + h + APART);
  const large = ({ x, y }: Point) =>
    Math.max(Math.max(all.x + all.w, x + w) - Math.min(all.x, x), Math.max(all.y + all.h, y + h) - Math.min(all.y, y));
  return rooms
    .flatMap((r) => [
      { x: r.x + r.w + APART, y: r.y },
      { x: r.x, y: r.y + r.h + APART },
    ])
    .concat({ x: all.x + all.w + APART, y: all.y })
    .filter(free)
    .reduce((a, b) => (large(b) < large(a) ? b : a));
}

const middle = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** Where the line from the middle of a box to a point leaves it, with a gap. */
function edge(b: Box, to: Point): Point {
  const m = middle(b);
  const [dx, dy] = [to.x - m.x, to.y - m.y];
  if (!dx && !dy) return m;
  const by = Math.min((b.w / 2 + GAP) / Math.abs(dx || 1e-9), (b.h / 2 + GAP) / Math.abs(dy || 1e-9));
  return by >= 1 ? m : { x: m.x + dx * by, y: m.y + dy * by };
}

/** The two ends of an arrow, at the edges of what it joins; null when that is gone. */
export function wayOf(board: Board, a: Extract<Shape, { kind: "arrow" }>, measure: Measure = guess): [Point, Point] | null {
  const boxOf = (e: End): Box | null => {
    if (!("on" in e)) return { ...e, w: 0, h: 0 };
    const s = board.find((o) => o.id === e.on);
    return s && s.kind !== "arrow" ? roomOf(board, s, measure) : null;
  };
  const [from, to] = [boxOf(a.from), boxOf(a.to)];
  if (!from || !to) return null;
  return [from.w || from.h ? edge(from, middle(to)) : middle(from), to.w || to.h ? edge(to, middle(from)) : middle(to)];
}

const near = (p: Point, a: Point, b: Point): number => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};

/** The uppermost shape at a point, within `reach`. */
export function shapeAt(board: Board, p: Point, reach: number, measure: Measure = guess): Shape | undefined {
  return board.findLast((s) => {
    if (s.kind === "arrow" || s.kind === "pen") {
      const way = s.kind === "pen" ? s.points : wayOf(board, s, measure);
      return !!way?.some((q, i) => near(p, way[i - 1] ?? q, q) <= reach);
    }
    const r = roomOf(board, s, measure)!;
    return p.x >= r.x - reach && p.x <= r.x + r.w + reach && p.y >= r.y - reach && p.y <= r.y + r.h + reach;
  });
}

const shifted = <T extends Point>(p: T, dx: number, dy: number): T => ({ ...p, x: p.x + dx, y: p.y + dy });

/** Shapes at another place. An arrow between two shapes goes where they are, and only a loose end moves by itself. */
export const moved = (board: Board, ids: ReadonlySet<string>, dx: number, dy: number): Board =>
  board.map((s) => {
    if (!ids.has(s.id)) return s;
    if (s.kind === "pen") return { ...s, points: s.points.map((p) => shifted(p, dx, dy)) };
    if (s.kind !== "arrow") return shifted(s, dx, dy);
    const end = (e: End) => ("on" in e ? e : shifted(e, dx, dy));
    return { ...s, from: end(s.from), to: end(s.to) };
  });

/** Without these, and without the arrows that would end nowhere. */
export function without(board: Board, ids: ReadonlySet<string>): Board {
  const gone = (e: End) => "on" in e && ids.has(e.on);
  return board.filter((s) => !ids.has(s.id) && !(s.kind === "arrow" && (gone(s.from) || gone(s.to))));
}

/** A name for a new shape that says what it is: "box3". */
export function nextId(board: Board, kind: Shape["kind"]): string {
  const taken = new Set(board.map((s) => s.id));
  let n = 1;
  while (taken.has(`${kind}${n}`)) n++;
  return `${kind}${n}`;
}

const whole = (n: number): number => Math.round(n);

/** The board in words, a line for each shape. What is drawn by hand is told by its place only: the picture shows it. Of a page
 * the HTML is not told, only how long it is. */
export function toldOf(board: Board): string {
  const end = (e: End) => ("on" in e ? e.on : `(${whole(e.x)}, ${whole(e.y)})`);
  return board
    .map((s) => {
      const text = "text" in s && s.text ? ` ${JSON.stringify(s.text)}` : "";
      if (s.kind === "arrow") return `${s.id}: arrow ${end(s.from)} -> ${end(s.to)}${text}`;
      const r = roomOf(board, s)!;
      const html = s.kind === "page" ? `, ${s.html.length} characters of HTML` : "";
      return `${s.id}: ${s.kind}${text} at ${whole(r.x)}, ${whole(r.y)}, ${whole(r.w)}×${whole(r.h)}${html}`;
    })
    .join("\n");
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** Shapes of one board, points of one line, characters of one text, and px from the middle: more is no board. */
const MOST = { shapes: 2000, points: 5000, text: 5000, html: 200_000, far: 100_000 };

/** A shape from what a file or an agent gives; null for what is none. */
export function shapeFrom(v: unknown): Shape | null {
  if (!isObject(v) || typeof v.id !== "string" || !/^[\w-]{1,40}$/.test(v.id)) return null;
  const { id } = v;
  const text = typeof v.text === "string" ? v.text.slice(0, MOST.text) : "";
  const num = (n: unknown): n is number => typeof n === "number" && Math.abs(n) <= MOST.far;
  const point = (p: unknown): Point | null => (isObject(p) && num(p.x) && num(p.y) ? { x: p.x, y: p.y } : null);
  const end = (e: unknown): End | null => (isObject(e) && typeof e.on === "string" ? { on: e.on } : point(e));
  const at = point(v);
  switch (v.kind) {
    case "box":
      return at && num(v.w) && num(v.h) ? { id, kind: "box", ...at, w: Math.max(LEAST.w, v.w), h: Math.max(LEAST.h, v.h), text } : null;
    // Half a page is none: one that is too long is not cut.
    case "page":
      return at && num(v.w) && num(v.h) && typeof v.html === "string" && v.html.trim() && v.html.length <= MOST.html
        ? { id, kind: "page", ...at, w: Math.max(LEAST.w, v.w), h: Math.max(LEAST.h, v.h), text, html: v.html }
        : null;
    case "text":
    case "note":
      return at && { id, kind: v.kind, ...at, text };
    case "arrow": {
      const [from, to] = [end(v.from), end(v.to)];
      return from && to && { id, kind: "arrow", from, to, text };
    }
    case "pen": {
      const points = Array.isArray(v.points) ? v.points.slice(0, MOST.points).flatMap((p) => point(p) ?? []) : [];
      return points.length > 1 ? { id, kind: "pen", points } : null;
    }
    default:
      return null;
  }
}

/** A board from a file: what is no shape is left out, and so are arrows that end nowhere. */
export function boardFrom(v: unknown): Board {
  const all = Array.isArray(v) ? v.slice(0, MOST.shapes).flatMap((s) => shapeFrom(s) ?? []) : [];
  const once = [...new Map(all.map((s) => [s.id, s])).values()];
  return once.filter((s) => s.kind !== "arrow" || !!wayOf(once, s));
}

/** Shapes that are new or another than they were, and the names of those that go. */
export interface BoardChange {
  put: readonly Shape[];
  remove: readonly string[];
}

/** With a change: a shape that is there keeps its place in the order, and a new one is on top. */
export function changed(board: Board, { put, remove }: BoardChange): Board {
  const news = new Map(put.map((s) => [s.id, s]));
  const all = board.map((s) => {
    const other = news.get(s.id);
    news.delete(s.id);
    return other ?? s;
  });
  const next = [...all, ...news.values()];
  return remove.length ? without(next, new Set(remove)) : next;
}

/** A page with some of its HTML replaced. Each `old` has to be there once, so that nothing else changes. */
function replaced(html: string, edits: unknown): string {
  if (!Array.isArray(edits)) throw new Error('"replace" has to be a list of {old, new}.');
  return edits.reduce<string>((is, e) => {
    if (!isObject(e) || typeof e.old !== "string" || !e.old || typeof e.new !== "string")
      throw new Error('"replace" has to be a list of {old, new}.');
    const [before, after, more] = is.split(e.old);
    if (after === undefined || more !== undefined)
      throw new Error(
        `${JSON.stringify(e.old.slice(0, 80))} is ${after === undefined ? "not" : "more than once"} in the page. Read it with board_read.`,
      );
    return before + e.new + after;
  }, html);
}

/** The change that an agent asks for. What it leaves out of a shape that is there stays. Throws what is wrong, in words for it. */
export function changeFrom(board: Board, given: Record<string, unknown>): BoardChange {
  const list = (v: unknown, name: string): unknown[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v)) throw new Error(`"${name}" has to be a list.`);
    return v;
  };
  const remove = list(given.remove, "remove").map((id) => {
    if (!board.some((s) => s.id === id)) throw new Error(`There is no shape ${JSON.stringify(id)} on the board. Read it with board_read.`);
    return id as string;
  });
  const put: Shape[] = [];
  for (const v of list(given.shapes, "shapes")) {
    const said = isObject(v) ? v : {};
    const there = board.find((s) => s.id === said.id);
    const end = (e: unknown) => (typeof e === "string" ? { on: e } : e);
    const ends = { ...("from" in said && { from: end(said.from) }), ...("to" in said && { to: end(said.to) }) };
    const usual = there ? {} : said.kind === "box" ? USUAL : said.kind === "page" ? SCREEN : {};
    const all: Record<string, unknown> = { ...usual, ...there, ...said, ...ends };
    if (there?.kind === "page" && "replace" in said) all.html = replaced(there.html, said.replace);
    if (all.kind === "page") {
      if (typeof all.html === "string" && all.html.length > MOST.html)
        throw new Error(`A page holds ${MOST.html} characters of HTML at most.`);
      const [w, h] = [Number(all.w), Number(all.h)];
      if (all.x === undefined && all.y === undefined) Object.assign(all, placeFor(changed(board, { put, remove }), w, h));
    }
    const shape = shapeFrom(all);
    if (!shape || (there && there.kind !== shape.kind)) throw new Error(`This is no shape: ${JSON.stringify(v).slice(0, 200)}`);
    put.push(shape);
  }
  const next = changed(board, { put, remove });
  if (next.length > MOST.shapes) throw new Error(`A board holds ${MOST.shapes} shapes at most.`);
  for (const s of put)
    if (s.kind === "arrow" && !wayOf(next, s)) throw new Error(`The arrow ${s.id} has to join shapes that are on the board.`);
  return { put, remove };
}
