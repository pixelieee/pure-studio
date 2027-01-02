// The one line that may stand at the end of a task: it can be put away, or the next thing had better be a new one. Pure.
import type { FileChange, Proposal } from "../../../shared/bridge.ts";
import type { Thread } from "../thread.ts";

export interface Hint {
  kind: Proposal;
  /** The end of the turn that it stands under. It is gone when something follows. */
  end: number;
  /** Its line was closed again and again: it asks whether to go on with this kind. */
  asks?: true;
}

/** From how much of the context on a conversation is long, in percent. */
export const LONG = 75;

/** Null while the task works or waits, and when it did not come to its own end. */
export function hintFor(thread: Thread, { committed, percent }: { committed: boolean; percent: number }): Hint | null {
  const { items, running, asks } = thread;
  const end = items.at(-1);
  if (running || asks.length || end?.kind !== "end" || items.at(-2)?.kind === "note") return null;
  const kind = committed ? "tidy" : percent >= LONG ? "long" : null;
  return kind && { kind, end: end.id };
}

/** Whether nothing of what a task changed is left among the changes that are not committed. */
export function allCommitted(mine: readonly FileChange[] | null, open: readonly FileChange[]): boolean {
  const left = new Set(open.map((f) => f.path));
  return !!mine?.length && !mine.some((f) => left.has(f.path));
}
