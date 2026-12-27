// The board of each task: what is on it, the steps back and forward, and keeping it with the conversation.
import type { Board } from "../../shared/board.ts";
import { change, reason, set, state, type Task, withPanes } from "./state.ts";

export interface Drawn {
  now: Board;
  past: readonly Board[];
  next: readonly Board[];
}
const EMPTY: Drawn = { now: [], past: [], next: [] };
/** Steps back. */
const MOST = 100;
/** So long, in ms, nothing changes before it is written down. */
const REST = 400;

export const drawnOf = (task: Task): Drawn => task.board ?? EMPTY;

const timers = new Map<string, ReturnType<typeof setTimeout>>();

function put(id: string, f: (d: Drawn) => Drawn): void {
  change(id, (t) => ({ ...t, board: f(drawnOf(t)) }));
  clearTimeout(timers.get(id));
  timers.set(id, setTimeout(keep, REST, id));
}

/** A task that has not begun has no conversation yet: its board is kept with the first change after that. */
function keep(id: string): void {
  timers.delete(id);
  const task = withPanes(state).find((t) => t.id === id);
  const session = task?.state?.session;
  if (task?.board && session && task.thread.items.length)
    window.studio.keepBoard(session, task.board.now).catch((e) => set({ trouble: reason(e) }));
}

/** Another board. `goes`: it goes on with the step before, as a shape does that is still dragged. */
export const draw = (id: string, f: (board: Board) => Board, goes = false): void =>
  put(id, (d) => {
    const now = f(d.now);
    if (now === d.now) return d;
    return goes ? { ...d, now } : { now, past: [...d.past.slice(1 - MOST), d.now], next: [] };
  });

export const back = (id: string): void =>
  put(id, (d) => (d.past.length ? { now: d.past.at(-1)!, past: d.past.slice(0, -1), next: [d.now, ...d.next] } : d));

export const again = (id: string): void =>
  put(id, (d) => (d.next.length ? { now: d.next[0]!, past: [...d.past, d.now], next: d.next.slice(1) } : d));

/** What was drawn before the window was closed. */
export async function loadBoard(task: Task): Promise<void> {
  const session = task.state?.session;
  if (task.board || !session) return;
  const now = await window.studio.readBoard(session).catch(() => []);
  change(task.id, (t) => (t.board ? t : { ...t, board: { ...EMPTY, now } }));
}
