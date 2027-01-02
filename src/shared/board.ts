// The board of a conversation: what is drawn on it, as plain data that a person moves about and an agent reads and writes.
// Pure functions. Places and sizes are px of the board, whatever the zoom.
import { nameOf, shapesIn } from "./board-call.ts";
import { lackOf } from "./lacks.ts";
import { filesOf } from "./page-data.ts";
import { begunAt, followed, holderOf } from "./program.ts";
import { placesOf, type Tweak, tweaksFor, tweaksFrom, tweaksTold } from "./tweaks.ts";

export interface Point {
  x: number;
  y: number;
}
/** Where an arrow ends: at a shape, and then it goes with it, or somewhere on the board. */
export type End = { on: string } | Point;

/** Of any shape. `group`: those with the same name are taken hold of together. `locked`: by the user; nobody moves or changes it until
 *  the user unlocks it. */
interface Held {
  group?: string;
  locked?: true;
}

export type Shape = Drawn & Held;

/** `text`: what stands in it, on it or at it. */
type Drawn =
  | { id: string; kind: "box"; x: number; y: number; w: number; h: number; text: string }
  | { id: string; kind: "text"; x: number; y: number; text: string }
  /** A remark, on a slip of paper. */
  | { id: string; kind: "note"; x: number; y: number; text: string }
  | { id: string; kind: "arrow"; from: End; to: End; text: string }
  /** What a screen of a program looks like: a whole page of HTML, `text` its name. With `of` it shows the program of that page,
   *  begun at the screen `start`; its `html` and `tweaks` follow (program.ts). `notes`: what a speaker
   *  says to it. */
  | {
      id: string;
      kind: "page";
      x: number;
      y: number;
      w: number;
      h: number;
      text: string;
      html: string;
      of?: string;
      start?: string;
      tweaks?: readonly Tweak[];
      notes?: string;
    }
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

/** As wide as a row of pages gets: three of a computer's screens, or eight of a phone's. */
const ROW = 4200;
/** Between two rows. The name of a page keeps its size on the screen, so it takes more of the board the smaller that is drawn. */
const ROWS = 320;

/** Which page a new one belongs to, and on which side of it. */
export interface Next {
  to: string;
  side: "beside" | "below";
}

/** Where a new page goes, over nothing. Without a neighbour of its own: beside the last one, as words follow each other, or in
 *  a new row below everything. */
export function placeFor(board: Board, w: number, h: number, next?: Next): Point {
  const all = roomOfAll(board);
  if (!all) return { x: 0, y: 0 };
  const rooms = board.flatMap((s) => (s.kind === "arrow" ? [] : (roomOf(board, s) ?? [])));
  const inTheWay = ({ x, y }: Point) => rooms.find((r) => x < r.x + r.w && r.x < x + w && y < r.y + r.h && r.y < y + h);
  const pages = board.filter((s) => s.kind === "page");
  const to = pages.find((p) => p.id === next?.to);
  if (to) {
    // Past what stands there already, on that side.
    const at = next!.side === "beside" ? { x: to.x + to.w + APART, y: to.y } : { x: to.x, y: to.y + to.h + ROWS };
    for (let r = inTheWay(at); r; r = inTheWay(at))
      if (next!.side === "beside") at.x = r.x + r.w + APART;
      else at.y = r.y + r.h + ROWS;
    return at;
  }
  const last = pages.at(-1);
  const left = pages.length ? Math.min(...pages.map((p) => p.x)) : all.x;
  const at = last && { x: last.x + last.w + APART, y: last.y };
  return at && !inTheWay(at) && at.x + w - left <= ROW ? at : { x: left, y: all.y + all.h + ROWS };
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

/** Whether a page is only a look: it has no script, no link to another page and no field, so a click in it does nothing. */
export const isStill = (html: string): boolean =>
  !/<(script|input|textarea|select|details)\b|\son[a-z]+\s*=|\shref\s*=\s*["']?#[\w-]/i.test(html);

/** The board in words, a line for each shape. What is drawn by hand is told by its place only: the picture shows it. Of a page
 * the HTML is not told, only how long it is. `byHand`: the pages to tell as changed by the user. */
export function toldOf(board: Board, byHand?: ReadonlySet<string>): string {
  const end = (e: End) => ("on" in e ? e.on : `(${whole(e.x)}, ${whole(e.y)})`);
  return board
    .map((s) => {
      const text = "text" in s && s.text ? ` ${JSON.stringify(s.text)}` : "";
      const locked = s.locked ? ", locked by the user" : "";
      if (s.kind === "arrow") return `${s.id}: arrow ${end(s.from)} -> ${end(s.to)}${text}${locked}`;
      const r = roomOf(board, s)!;
      const html =
        s.kind === "page"
          ? s.of !== undefined
            ? `, the program of ${s.of} begun at ${JSON.stringify(s.start)}`
            : `, ${s.html.length} characters of HTML${isStill(s.html) ? ", only a look: a click in it does nothing" : ""}${byHand?.has(s.id) ? ", changed by the user since you last saw it" : ""}${tweaksTold(s.html, s.tweaks)}${filesOf(
                s.html,
              )
                .map((f) => `, data from ${f}`)
                .join("")}`
          : "";
      const notes = s.kind === "page" && s.notes ? `, ${s.notes.length} characters of speaker notes` : "";
      return `${s.id}: ${s.kind}${text} at ${whole(r.x)}, ${whole(r.y)}, ${whole(r.w)}×${whole(r.h)}${html}${notes}${locked}`;
    })
    .join("\n");
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** Shapes of one board, points of one line, characters of one text, and px from the middle: more is no board. */
const MOST = { shapes: 2000, points: 5000, text: 5000, html: 200_000, far: 100_000 };

/** What a speaker says to one page, in characters: half an hour of talking. */
export const MOST_NOTES = 10_000;
/** The window in which an audience sees the slides, by the name it is opened with. */
export const STAGE = "stage";

const isId = (v: unknown): v is string => typeof v === "string" && /^[\w-]{1,40}$/.test(v);

/** A shape from what a file or an agent gives; null for what is none. */
export function shapeFrom(v: unknown): Shape | null {
  const s = isObject(v) && isId(v.id) ? drawnFrom(v, v.id) : null;
  return s && { ...s, ...(isId((v as Held).group) && { group: (v as Held).group }), ...((v as Held).locked === true && { locked: true }) };
}

function drawnFrom(v: Record<string, unknown>, id: string): Drawn | null {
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
        ? {
            ...{ id, kind: "page", ...at, w: Math.max(LEAST.w, v.w), h: Math.max(LEAST.h, v.h), text, html: v.html },
            ...(typeof v.of === "string" && { of: v.of, start: typeof v.start === "string" ? v.start.slice(0, 80) : "" }),
            ...(Array.isArray(v.tweaks) && v.tweaks.length && { tweaks: tweaksFrom(v.tweaks) }),
            ...(typeof v.notes === "string" && v.notes.trim() && { notes: v.notes.slice(0, MOST_NOTES) }),
          }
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
  /** What was left out of it, and why, in words for the agent. */
  amiss?: readonly string[];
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
  return followed(remove.length ? without(next, new Set(remove)) : next);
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

function loose(s: Shape): void {
  if (s.locked) throw new Error(`The user has locked ${s.id}: it stays as it is until they unlock it on the board.`);
}

/** The change that an agent asks for. What it leaves out of a shape that is there stays. `byHand`: the pages that the user has changed
 *  since the agent last saw them, which it can't write over as a whole. Throws what is wrong, in words for it. */
export function changeFrom(board: Board, given: Record<string, unknown>, byHand?: ReadonlySet<string>): BoardChange {
  const list = (v: unknown, name: string): unknown[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v)) throw new Error(`"${name}" has to be a list.`);
    return v;
  };
  const remove = list(given.remove, "remove").map((id) => {
    const there = board.find((s) => s.id === id);
    if (!there) throw new Error(`There is no shape ${JSON.stringify(id)} on the board. Read it with board_read.`);
    loose(there);
    return id as string;
  });
  const put: Shape[] = [];
  const amiss: string[] = [];
  const shapes = list(shapesIn(given), "shapes");
  // Not taken for done: a page that is written into the wrong place would be lost without a word.
  if (!shapes.length && !remove.length)
    throw new Error('Nothing was drawn: what is new or changed goes into the list "shapes", and ids to take away into "remove".');
  for (const v of shapes) {
    const said = isObject(v) ? v : {};
    // It may be in the list twice: what comes later goes on from what came before.
    const before = put.findIndex((s) => s.id === said.id);
    const there = put[before] ?? board.find((s) => s.id === said.id);
    if (there) loose(there);
    if (there && byHand?.has(there.id) && ("html" in said || "of" in said))
      throw new Error(
        `The user has changed the page ${there.id} by hand since you last saw it, and its whole html would undo that. Read it with board_read and page, or change it by "replace".`,
      );
    const end = (e: unknown) => (typeof e === "string" ? { on: e } : e);
    const ends = { ...("from" in said && { from: end(said.from) }), ...("to" in said && { to: end(said.to) }) };
    if (there && (said.kind ?? there.kind) !== there.kind)
      throw new Error(`"${there.id}" is a ${there.kind} and stays one. Another kind needs another id.`);
    const usual = there ? {} : said.kind === "box" ? USUAL : said.kind === "page" ? SCREEN : {};
    const all: Record<string, unknown> = { ...usual, ...there, ...said, ...ends };
    if (all.kind === "page") {
      if (typeof said.of === "string") {
        const is = changed(board, { put, remove });
        const of = is.find((s) => s.id === said.of);
        const holder = of?.kind === "page" ? holderOf(is, of) : undefined;
        if (!holder || holder.id === said.id)
          throw new Error('"of" has to be the id of another page on the board, the one that holds the program.');
        all.of = holder.id;
        // One program has one size: a phone's other screens are not a computer's.
        if (!there) Object.assign(all, { w: said.w ?? holder.w, h: said.h ?? holder.h });
        all.html = begunAt(holder.html, String(all.start ?? ""));
      } else if (there?.kind === "page" && there.of !== undefined) {
        if ("replace" in said) throw new Error(`${there.id} shows the program of ${there.of}: change it there.`);
        if ("html" in said) delete all.of;
      } else if (there?.kind === "page" && "replace" in said) all.html = replaced(there.html, said.replace);
      if (typeof all.html === "string" && all.html.length > MOST.html)
        throw new Error(`A page holds ${MOST.html} characters of HTML at most.`);
      if (typeof all.html === "string") {
        const fits = all.of !== undefined || !("tweaks" in said) ? null : tweaksFor(all.html, said.tweaks);
        if (fits) amiss.push(...fits.amiss.map((a) => `${said.id}, ${a}`));
        else if ("tweaks" in said) amiss.push(`${said.id} shows the program of ${all.of}: its tweaks belong there.`);
        // What is no longer in the page can't be set in it.
        const still = there?.kind === "page" ? there.tweaks?.filter((t) => placesOf(String(all.html), t).length) : undefined;
        all.tweaks = fits?.tweaks ?? still;
      }
      if (!there) all.text = nameOf(all);
      const [w, h] = [Number(all.w), Number(all.h)];
      // An agent says well what belongs together, and reckons distances badly.
      if (!there) {
        const is = changed(board, { put, remove });
        const side = said.below !== undefined ? "below" : said.beside !== undefined ? "beside" : undefined;
        const to = side && said[side];
        if (side && !is.some((s) => s.id === to && s.kind === "page"))
          throw new Error(`"${side}" has to be the id of a page on the board.`);
        Object.assign(all, placeFor(is, w, h, side && { to: String(to), side }));
      }
    }
    const shape = shapeFrom(all);
    if (!shape) throw new Error(lackOf(isObject(v) ? all : v));
    if (before < 0) put.push(shape);
    else put[before] = shape;
  }
  const next = changed(board, { put, remove });
  if (next.length > MOST.shapes) throw new Error(`A board holds ${MOST.shapes} shapes at most.`);
  for (const s of put)
    if (s.kind === "arrow" && !wayOf(next, s)) throw new Error(`The arrow ${s.id} has to join shapes that are on the board.`);
  return { put, remove, ...(amiss.length && { amiss }) };
}
