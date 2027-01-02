// What is done with several shapes at once: they are copied, put in a group, locked, and laid over or under the others. Pure
// functions of the board.
import { type Board, type Box, LEAST, moved, type Point, roomOf, roomOfAll, type Shape, wayOf } from "../../shared/board.ts";
import { begunAt, own } from "../../shared/program.ts";
import { measure } from "./shapes.tsx";

/** So far from the one it was copied from, in px of the board: a shape overlaps it, a page does not. */
const ASIDE = 20;
const APART = 120;

type Ids = ReadonlySet<string>;

/** A box or a page drawn larger or smaller: one corner of it stays, and the one across from it is at `to`. */
export function resized<S extends Box>(s: S, fixed: Point, to: Point): S {
  const [w, h] = [Math.max(LEAST.w, Math.abs(to.x - fixed.x)), Math.max(LEAST.h, Math.abs(to.y - fixed.y))];
  return { ...s, x: to.x < fixed.x ? fixed.x - w : fixed.x, y: to.y < fixed.y ? fixed.y - h : fixed.y, w, h };
}

/** Together with the others of their groups. */
export function grown(board: Board, ids: Iterable<string>): Set<string> {
  const all = new Set(ids);
  const groups = new Set(board.flatMap((s) => (all.has(s.id) && s.group ? [s.group] : [])));
  for (const s of board) if (s.group && groups.has(s.group)) all.add(s.id);
  return all;
}

/** Those of them that can be moved and changed. */
export const loose = (board: Board, ids: Ids): Set<string> => new Set(board.flatMap((s) => (ids.has(s.id) && !s.locked ? [s.id] : [])));

/** What lies wholly in a frame, each with its group. What is locked is not taken along. */
export const within = (board: Board, { x, y, w, h }: Box): Set<string> =>
  grown(
    board,
    board.flatMap((s) => {
      const r = s.locked ? null : roomOf(board, s, measure);
      return r && r.x >= x && r.y >= y && r.x + r.w <= x + w && r.y + r.h <= y + h ? [s.id] : [];
    }),
  );

/** These shapes by themselves, with the arrows between them. An arrow that ends at another one ends there in the open. */
export function copied(board: Board, ids: Ids): Shape[] {
  return board.flatMap((s): Shape[] => {
    const { locked: _, ...is } = s;
    if (is.kind !== "arrow") return ids.has(s.id) ? [is] : [];
    const inside = [is.from, is.to].map((e) => "on" in e && ids.has(e.on));
    if (inside.every(Boolean)) return [is];
    const way = ids.has(s.id) && wayOf(board, is, measure);
    return way ? [{ ...is, from: inside[0] ? is.from : way[0], to: inside[1] ? is.to : way[1] }] : [];
  });
}

/** A name that is free, made from another one: "home" gives "home-2". */
function freeId(taken: Ids, id: string): string {
  const stem = id.replace(/-\d+$/, "").slice(0, 34);
  let n = 2;
  while (taken.has(`${stem}-${n}`)) n++;
  return `${stem}-${n}`;
}

function freeName(taken: Ids, name: string): string {
  const stem = name.replace(/ \(\d+\)$/, "");
  if (!stem || !taken.has(name)) return name;
  let n = 2;
  while (taken.has(`${stem} (${n})`)) n++;
  return `${stem} (${n})`;
}

/** Where the copies go. `at`: with their middle there. `sight`: what is seen of the board; copies of what is not there go to its middle.
 *  Otherwise beside where they come from. */
function wayFor(board: Board, clip: Board, { at, sight }: { at?: Point | undefined; sight?: Box | undefined }): Point {
  const room = roomOfAll(clip, measure)!;
  const to = (p: Point) => ({ x: p.x - room.x - room.w / 2, y: p.y - room.y - room.h / 2 });
  if (at) return to(at);
  const seen =
    !sight || (room.x < sight.x + sight.w && sight.x < room.x + room.w && room.y < sight.y + sight.h && sight.y < room.y + room.h);
  const by = seen ? { x: 0, y: 0 } : to({ x: sight.x + sight.w / 2, y: sight.y + sight.h / 2 });
  const rooms = board.flatMap((s) => (s.kind === "arrow" || s.kind === "pen" ? [] : (roomOf(board, s, measure) ?? [])));
  if (clip.some((s) => s.kind === "page")) {
    const over = () =>
      rooms.find(
        (r) => room.x + by.x < r.x + r.w && r.x < room.x + by.x + room.w && room.y + by.y < r.y + r.h && r.y < room.y + by.y + room.h,
      );
    for (let r = over(); r; r = over()) by.x = r.x + r.w + APART - room.x;
    return by;
  }
  const first = roomOf(clip, clip.find((s) => s.kind !== "arrow") ?? clip[0]!, measure)!;
  while (rooms.some((r) => Math.abs(r.x - first.x - by.x) < 1 && Math.abs(r.y - first.y - by.y) < 1))
    Object.assign(by, { x: by.x + ASIDE, y: by.y + ASIDE });
  return by.x || by.y || !seen ? by : { x: ASIDE, y: ASIDE };
}

/** The board with these shapes on top, under names of their own, and which they are. */
export function withCopies(
  board: Board,
  clip: readonly Shape[],
  where: { at?: Point | undefined; sight?: Box | undefined } = {},
): { board: Board; ids: string[] } {
  const taken = new Set(board.map((s) => s.id));
  const called = new Set(board.flatMap((s) => (s.kind === "page" ? [s.text] : [])));
  const groups = new Set(board.flatMap((s) => s.group ?? []));
  const names = new Map<string, string>();
  const others = new Map<string, string>();
  for (const s of clip) {
    const id = taken.has(s.id) ? freeId(taken, s.id) : s.id;
    taken.add(id);
    names.set(s.id, id);
    if (s.group && !others.has(s.group)) {
      const group = freeId(groups, s.group);
      groups.add(group);
      others.set(s.group, group);
    }
  }
  const by = wayFor(board, clip, where);
  const put = moved(clip, new Set(names.keys()), by.x, by.y).map((s): Shape => {
    const { group, ...rest } = s;
    const is = { ...rest, id: names.get(s.id)!, ...(group && { group: others.get(group)! }) } as Shape;
    if (is.kind === "arrow") {
      const end = (e: typeof is.from) => ("on" in e ? { on: names.get(e.on) ?? e.on } : e);
      return { ...is, from: end(is.from), to: end(is.to) };
    }
    if (is.kind !== "page") return is;
    const text = freeName(called, is.text);
    called.add(text);
    const page = { ...is, text };
    if (page.of === undefined) return page;
    const holder = names.get(page.of);
    if (holder) return { ...page, of: holder };
    // On another board the page of that name is another one.
    const there = board.find((o) => o.id === page.of);
    return there?.kind === "page" && begunAt(there.html, page.start ?? "") === page.html ? page : own(page, page.html);
  });
  return { board: [...board, ...put], ids: put.map((s) => s.id) };
}

const changedIn = (board: Board, ids: Ids, f: (s: Shape) => Shape): Board => board.map((s) => (ids.has(s.id) ? f(s) : s));

/** One group of them, whatever groups they were in. */
export function grouped(board: Board, ids: Ids): Board {
  const group = freeId(new Set(board.flatMap((s) => s.group ?? [])), "group");
  return changedIn(board, ids, (s) => ({ ...s, group }));
}

export const ungrouped = (board: Board, ids: Ids): Board => changedIn(board, ids, ({ group: _, ...s }) => s as Shape);

export const withLock = (board: Board, ids: Ids, on: boolean): Board =>
  changedIn(board, ids, ({ locked: _, ...s }) => (on ? { ...s, locked: true } : s) as Shape);

/** Over all the others, or under them. */
export function laid(board: Board, ids: Ids, where: "front" | "back"): Board {
  const [these, others] = [board.filter((s) => ids.has(s.id)), board.filter((s) => !ids.has(s.id))];
  return where === "front" ? [...others, ...these] : [...these, ...others];
}
