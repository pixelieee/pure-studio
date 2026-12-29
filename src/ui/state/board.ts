// The board of each task: what is on it, the steps back and forward, and keeping it with the conversation.
import { type Board, type BoardChange, changed } from "../../shared/board.ts";
import { followed } from "../../shared/program.ts";
import { put as inFront, putAside, tabOf } from "../pane/tabs.ts";
import { change, reason, set, state, type Task, taskOf, withPanes } from "./state.ts";
import { inView, openTab, paneOf, setPane } from "./view.ts";

export interface Drawn {
  now: Board;
  past: readonly Board[];
  next: readonly Board[];
  /** What the agent drew last, by the ids; another array each time. */
  drew?: readonly string[];
  /** The pages that the user clicked on in the conversation; another array each time. */
  asked?: readonly string[];
  /** How often the user has sketched something: the agent is to see that. A page it can read itself. */
  mine?: number;
}
const EMPTY: Drawn = { now: [], past: [], next: [] };
/** Steps back. */
const MOST = 100;
/** So long, in ms, nothing changes before it is written down. */
const REST = 400;

export const drawnOf = (task: Task): Drawn => task.board ?? EMPTY;

const timers = new Map<string, ReturnType<typeof setTimeout>>();

function put(id: string, f: (d: Drawn) => Drawn): void {
  change(id, (t) => {
    const was = drawnOf(t);
    const is = f(was);
    return { ...t, board: sketched(is.now, was.now) ? { ...is, mine: (was.mine ?? 0) + 1 } : is };
  });
  clearTimeout(timers.get(id));
  timers.set(id, setTimeout(keep, REST, id));
}

/** A task that has not begun has no agent to read its board: it is kept as soon as it has one. */
export function keep(id: string): void {
  timers.delete(id);
  const task = withPanes(state).find((t) => t.id === id);
  if (task?.board && task.thread.items.length)
    window.studio.keepBoard(id, task.state?.session ?? null, task.board.now).catch((e) => set({ trouble: reason(e) }));
}

const sketched = (a: Board, b: Board): boolean => {
  const [is, was] = [a, b].map((all) => all.filter((s) => s.kind !== "page"));
  return is!.length !== was!.length || is!.some((s, i) => s !== was![i]);
};

/** Another board. `goes`: it goes on with the step before, as a shape does that is still dragged. */
export const draw = (id: string, f: (board: Board) => Board, goes = false): void =>
  put(id, (d) => {
    const now = followed(f(d.now));
    if (now === d.now) return d;
    return goes ? { ...d, now } : { ...d, now, past: [...d.past.slice(1 - MOST), d.now], next: [] };
  });

export const back = (id: string): void =>
  put(id, (d) => (d.past.length ? { ...d, now: d.past.at(-1)!, past: d.past.slice(0, -1), next: [d.now, ...d.next] } : d));

export const again = (id: string): void =>
  put(id, (d) => (d.next.length ? { ...d, now: d.next[0]!, past: [...d.past, d.now], next: d.next.slice(1) } : d));

/** The agent has drawn: one step, which the user can take back. The first time the board comes into view, but over nothing. */
export function onBoard({ task: id, change: news }: { task: string; change: BoardChange }): void {
  const task = taskOf(id);
  if (!task) return;
  if (task.board) draw(id, (board) => changed(board, news));
  const { mine } = drawnOf(task);
  change(id, (t) => (t.board ? { ...t, board: { ...t.board, mine, drew: news.put.map((s) => s.id) } } : t));
  const pane = paneOf(task);
  if (tabOf(pane, "board")) return;
  setPane(id, (p) => (p.open && p.row.length ? putAside(p, { kind: "board" }) : inFront(p, { kind: "board" })));
}

const taken = new Map<string, number>();

/** Whether the user has sketched since this was asked last. */
export function takeSketch(id: string): boolean {
  const { mine = 0 } = drawnOf(withPanes(state).find((t) => t.id === id)!);
  const news = mine !== (taken.get(id) ?? 0);
  taken.set(id, mine);
  return news;
}

/** What was drawn before the window was closed. */
export async function loadBoard(task: Task): Promise<void> {
  if (task.board || !task.thread.items.length) return;
  const now = await window.studio.readBoard(task.id, task.state?.session ?? null).catch((e) => void set({ trouble: reason(e) }));
  if (!now) return;
  change(task.id, (t) => (t.board ? t : { ...t, board: { ...EMPTY, now } }));
}

/** The board of the task in view comes to the front, and with the names of pages it goes to those. */
export function openBoard(pages: readonly string[] = []): void {
  openTab("board");
  const task = inView();
  const asked = task?.board?.now.flatMap((s) => (s.kind === "page" && pages.includes(s.text) ? [s.id] : []));
  if (task && asked?.length) change(task.id, (t) => (t.board ? { ...t, board: { ...t.board, asked } } : t));
}

/** These shapes come into sight. */
export const show = (id: string, drew: readonly string[]): void => change(id, (t) => (t.board ? { ...t, board: { ...t.board, drew } } : t));
