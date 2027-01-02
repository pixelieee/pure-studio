// When a task was last used: one answer for the sidebar and for what is put away, so that it comes back to its place.
import type { SessionMeta } from "../../../shared/protocol.ts";
import type { Thread } from "../../talk/thread.ts";

/** The agent's list may be older than the last turn, or not have the task yet. Null when nothing says so. */
export function usedAt(thread: Thread | undefined, meta: SessionMeta | undefined): number | null {
  const end = thread?.items.findLast((i) => i.kind === "end");
  return Math.max(meta?.updated ?? 0, thread?.began ?? 0, end?.at ?? 0) || null;
}
