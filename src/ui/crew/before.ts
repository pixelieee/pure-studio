// The workers of a conversation that is opened again: what the agent kept of each, turned into the lines that it sent while
// they worked, so that they are drawn and read as they were then. Pure functions.
import type { AgentEvent, AgentLine } from "../../shared/protocol.ts";

/** A worker as the agent lists it (`workers`). None of these is at work: the process has only just begun. */
export interface Kept {
  name: string;
  role: string;
  title?: string;
  after?: string[];
  worktree?: string;
  state: "queued" | "working" | "done" | "stopped" | "failed";
  /** In ms since 1970; 0 or not there when it is not known. */
  began: number;
  ended?: number;
}

const LEAD = "agent";
const line = (agent: string, time: number, event: AgentEvent): AgentLine => ({ kind: "event", agent, time, event });
const REASON = { done: "end_turn", failed: "error" } as const;

const startOf = ({ name, role, title, after, worktree, began }: Kept): AgentLine =>
  line(`${LEAD}/${name}`, began, {
    type: "subagent_start",
    path: `${LEAD}/${name}`,
    role,
    ...(title && { title }),
    ...(after && { after }),
    ...(worktree && { worktree }),
  });

const endOf = ({ name, state, began, ended }: Kept): AgentLine =>
  line(`${LEAD}/${name}`, ended || began, {
    type: "subagent_end",
    path: `${LEAD}/${name}`,
    stopReason: state === "done" || state === "failed" ? REASON[state] : "interrupted",
  });

/** The conversation's own lines, with the beginning and end of each worker where the main agent called for it. */
export function withWorkers(events: readonly AgentEvent[], kept: readonly Kept[]): AgentLine[] {
  const left = new Map(kept.map((w) => [w.name, w]));
  return events.flatMap((event) => {
    const lines = [line(LEAD, 0, event)];
    const name =
      event.type === "tool_call" && event.name === "agent" && typeof event.input.name === "string" ? event.input.name.toLowerCase() : "";
    const worker = left.get(name);
    left.delete(name);
    return worker ? [...lines, startOf(worker), endOf(worker)] : lines;
  });
}

/** Those the main agent called for last, after one message of the user, and that message. All of them when it does not say. */
export function lastOf(events: readonly AgentEvent[], kept: readonly Kept[]): { asked?: AgentEvent; workers: Kept[] } {
  let asked: AgentEvent | undefined;
  let found: { asked?: AgentEvent; names: Set<string> } = { names: new Set() };
  for (const e of events) {
    if (e.type === "user" && !e.steer) asked = e;
    if (e.type !== "tool_call" || e.name !== "agent" || typeof e.input.name !== "string") continue;
    if (found.asked !== asked) found = { ...(asked && { asked }), names: new Set() };
    found.names.add(e.input.name.toLowerCase());
  }
  const workers = kept.filter((w) => found.names.has(w.name));
  return workers.length ? { ...(found.asked && { asked: found.asked }), workers } : { workers: [...kept] };
}

/** When each thing happened was not kept, so they share the time that it worked. */
function spread(w: Kept, did: readonly AgentEvent[]): { at: number; lines: AgentLine[] }[] {
  const each = Math.max(0, (w.ended || w.began) - w.began) / (did.length + 1);
  return did.map((e, i) => {
    const at = Math.round(w.began + each * (i + 1));
    return { at, lines: [line(`${LEAD}/${w.name}`, at, e)] };
  });
}

/** What each of them did, `did` by its name, in the order in which it happened as far as that is known. */
export function linesOf(kept: readonly Kept[], did: ReadonlyMap<string, readonly AgentEvent[]>, asked?: AgentEvent): AgentLine[] {
  const parts = kept.flatMap((w) => [
    { at: w.began, lines: [startOf(w)] },
    ...spread(w, did.get(w.name) ?? []),
    { at: w.ended || w.began, lines: [endOf(w)] },
  ]);
  const inOrder = parts.sort((a, b) => a.at - b.at).flatMap((p) => p.lines);
  return asked ? [line(LEAD, 0, asked), ...inOrder] : inOrder;
}
