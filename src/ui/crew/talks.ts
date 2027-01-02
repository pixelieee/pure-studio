// The conversation of each worker, built from its own lines the way the main agent's is. Pure functions: no React, no
// clock.
import type { AgentEvent, AgentLine } from "../../shared/protocol.ts";
import { apply, EMPTY, ended, type Thread } from "../talk/thread.ts";
import { busy, type Swarm, within } from "./swarm.ts";

/** By the name of the worker, the latest to start last. */
export type Talks = Readonly<Record<string, Thread>>;

/** The most steps kept of one worker, and the most workers kept. */
const STEPS = 400;
const WORKERS = 40;
const LEAD = "agent";

/** Without its oldest steps once there are too many. What it was told stays. */
function short(t: Thread): Thread {
  let over = t.items.reduce((n, i) => n + (i.kind === "steps" ? i.steps.length : 0), 0) - STEPS;
  if (over <= 0) return t;
  const items = t.items.flatMap((i) => {
    if (over <= 0 || i.kind === "user") return [i];
    if (i.kind !== "steps") return [];
    const steps = i.steps.slice(over);
    over -= i.steps.length - steps.length;
    return steps.length ? [{ ...i, steps }] : [];
  });
  return { ...t, items };
}

const line = (event: AgentEvent, time: number): AgentLine => ({ kind: "event", agent: LEAD, time, event });

/** A worker that was cut off does not say so itself. */
const cut = (t: Thread, time: number, why = "interrupted", error = ""): Thread =>
  t.running
    ? apply(t, [
        line(
          error ? { type: "failure", message: error } : { type: "done", stopReason: why, usage: { inputTokens: 0, outputTokens: 0 } },
          time,
        ),
      ])
    : t;

/** What it was told, marked as the main agent's words unless the user sent them. */
function told(t: Thread, e: AgentEvent, sent: Swarm["mine"], name: string): Thread {
  const last = t.items.at(-1);
  if (e.type !== "user" || last?.kind !== "user" || within(sent, name, last.text).all) return t;
  return { ...t, items: [...t.items.slice(0, -1), { ...last, told: true }] };
}

/** What the user wrote to it that it has ended without reading. */
const notRead = (t: Thread, texts: readonly string[]): Thread => ({
  ...t,
  items: [...t.items, ...texts.map((text, i) => ({ kind: "user" as const, id: t.next + i, text, unread: true as const }))],
  next: t.next + texts.length,
});

/** The conversations after these lines. `sent`: what the user wrote to workers. What a worker's own sub-agents ask belongs to it; their steps are theirs. */
export function overhear(before: Talks, lines: readonly AgentLine[], sent: Swarm["mine"] = []): Talks {
  let talks = before;
  for (const l of lines) {
    if (l.kind !== "event") continue;
    const { event: e, time } = l;
    if (l.agent === LEAD) {
      if (e.type === "done" || e.type === "failure") talks = silenced(talks, time);
      continue;
    }
    const [, name = "", ...rest] = l.agent.split("/");
    const mine = !rest.length;
    if (e.type === "subagent_start") {
      if (!mine || e.path !== l.agent) continue;
      const { [name]: known = EMPTY, ...others } = talks;
      const now = e.worktree ? { ...known, copy: e.worktree } : known;
      talks = Object.fromEntries([...Object.entries(others).slice(1 - WORKERS), [name, now]]);
      continue;
    }
    const known = talks[name];
    if (!known) continue;
    const next =
      e.type === "subagent_end"
        ? mine && e.path === l.agent
          ? notRead(cut(known, time, e.stopReason, e.error), e.unread ?? [])
          : known
        : told(short(apply(known, [{ ...l, agent: [LEAD, ...rest].join("/") }])), e, mine ? sent : [], name);
    if (next !== known) talks = { ...talks, [name]: next };
  }
  return talks;
}

/** The main agent ended, or its process did: whoever still worked ended with it. */
export function silenced(talks: Talks, time: number): Talks {
  if (!Object.values(talks).some((t) => t.running)) return talks;
  return Object.fromEntries(Object.entries(talks).map(([name, t]) => [name, cut(t, time)]));
}

/** The copy of the project that an agent works in, where it is a worker with one of its own, or a sub-agent of such a worker. */
export const copyOf = (talks: Talks | undefined, agent: string): string | undefined => talks?.[agent.split("/")[1] ?? ""]?.copy;

/** The conversation of one worker, with what the user sent it that it has not read, or ended without reading. */
export function talkOf(talks: Talks, swarm: Swarm, name: string): Thread | undefined {
  const talk = talks[name];
  const texts = swarm.mine.filter((m) => m.worker === name).map((m) => m.text);
  if (!talk || !texts.length) return talk;
  const works = swarm.workers.some((w) => w.name === name && busy(w));
  return works ? { ...talk, queued: texts.map((text) => ({ text, pictures: [] })) } : notRead(ended(talk, ""), texts);
}
