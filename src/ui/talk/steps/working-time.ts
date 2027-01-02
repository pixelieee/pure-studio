// The time of a task is the time that its agents work: while all of them wait for an answer of the user it stands still.
import type { Step, Thread } from "../thread.ts";

/** Whether nothing goes on until the user has answered. Workers without a question of their own still work. */
function waits({ running, asks, items }: Thread): boolean {
  if (!running || !asks.length) return false;
  // By the name of the worker, "" for the main agent.
  const asking = new Set(asks.map((a) => a.agent.split("/")[1] ?? ""));
  const team = items.findLast((i) => i.kind === "user" && i.team);
  if (team?.kind === "user" && team.team?.some((m) => m.state === "working" && !asking.has(m.name))) return false;
  const end = items.at(-1);
  // The main agent itself waits for its workers where it has called one, or has said its last words.
  return (
    asking.has("") || end?.kind === "text" || (end?.kind === "steps" && end.steps.some((s) => s.state === "running" && s.tool === "agent"))
  );
}

/**
 * The thread after a change at `now`, in ms since 1970, with its clock stopped or going on. What the user took to answer is
 * left out by moving the beginning of the task, and of the steps that waited, by as much.
 */
export function timed(before: Thread, after: Thread, now: number): Thread {
  const since = before.held;
  const holds = waits(after);
  if (!now || holds === since > 0) return after;
  if (holds) return { ...after, held: now };
  const lost = Math.max(0, now - since);
  const later = (s: Step): Step => (s.state === "running" && s.began && s.began <= since ? { ...s, began: s.began + lost } : s);
  return {
    ...after,
    held: 0,
    // A task that has begun only now did not wait.
    began: after.began && after.began <= since ? after.began + lost : after.began,
    items: after.items.map((i) =>
      i.kind === "steps" && i.steps.some((s) => s.state === "running") ? { ...i, steps: i.steps.map(later) } : i,
    ),
  };
}

/** How long something of the thread that began at `began` has gone on, in ms; 0 where nothing says when. */
export const ranFor = ({ held }: Thread, began: number, now: number): number => (began && now ? Math.max(1, (held || now) - began) : 0);
