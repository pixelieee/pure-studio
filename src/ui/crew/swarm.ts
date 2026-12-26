// The workers of a task, built from the agent's lines: sub-agents, and the workers of a swarm. Pure functions: no
// React, no clock. A worker's words and calls are its own; the conversation (thread.ts) is the main agent's.
import type { AgentLine } from "../../shared/protocol.ts";
import { type Step, whatOf } from "../talk/thread.ts";

export type WorkerState = "working" | "waiting" | "done" | "failed" | "stopped";

export interface Worker {
  name: string;
  /** What kind of agent it is, where the agent says so. */
  role: string;
  state: WorkerState;
  /** What it was last told to do. */
  task: string;
  /** What it did, the latest last. */
  steps: Step[];
  /** What it said since its last step. */
  said: string;
  /** Requests of its own that wait for the user. */
  asks: string[];
  error: string;
  began: number;
  /** 0 while it works. */
  ended: number;
}

/** What went from the main agent or the user to a worker, or back. */
export interface Message {
  id: number;
  worker: string;
  way: "to" | "from";
  /** The user wrote it, not the main agent. */
  mine?: boolean;
  text: string;
  time: number;
}

/** The workers after something changed among them, for the replay. */
export interface Frame {
  time: number;
  workers: Worker[];
  /** How many of the messages had been sent. */
  messages: number;
}

export interface Swarm {
  workers: Worker[];
  messages: Message[];
  frames: Frame[];
  /** The user asked for something new since: the next worker begins a new picture. */
  over: boolean;
  /** What kind of agent each worker was started as, from the calls that start them. */
  roles: Record<string, string>;
  /** What the user sent to workers that have not read it yet. */
  mine: { worker: string; text: string }[];
}

export const ALONE: Swarm = { workers: [], messages: [], frames: [], over: false, roles: {}, mine: [] };

const STEPS = 200;
const FRAMES = 600;
/** The most of a worker's last words that is kept. */
const SAID = 40_000;
const LEAD = "agent";

/** `agent/parser/explore#1` is part of what parser does. */
const nameOf = (path: string) => path.split("/")[1] ?? "";

const mend = (s: Swarm, name: string, f: (w: Worker) => Worker): Swarm => ({
  ...s,
  workers: s.workers.map((w) => (w.name === name ? f(w) : w)),
});
const tell = (s: Swarm, worker: string, way: Message["way"], text: string, time: number, mine = false): Swarm =>
  text.trim()
    ? {
        ...s,
        messages: [...s.messages, { id: (s.messages.at(-1)?.id ?? 0) + 1, worker, way, ...(mine && { mine }), text: text.trim(), time }],
      }
    : s;

/** The user sends a worker a message: it is theirs when the worker reads it. */
export const sending = (s: Swarm, worker: string, text: string): Swarm => ({ ...s, mine: [...s.mine, { worker, text }] });

/** It read one of them, or did not get it. */
export function received(s: Swarm, worker: string, text: string): Swarm {
  const i = s.mine.findIndex((m) => m.worker === worker && m.text === text);
  return i < 0 ? s : { ...s, mine: s.mine.toSpliced(i, 1) };
}
const keep = (s: Swarm, time: number): Swarm => ({
  ...s,
  frames: [...s.frames, { time, workers: s.workers, messages: s.messages.length }].slice(-FRAMES),
});

function start(before: Swarm, name: string, time: number): Swarm {
  const s = before.over ? { ...ALONE, roles: before.roles } : before;
  const fresh: Worker = {
    name,
    role: before.roles[name] ?? (/^(.+)#\d+$/.exec(name)?.[1] || ""),
    state: "working",
    task: "",
    steps: [],
    said: "",
    asks: [],
    error: "",
    began: time,
    ended: 0,
  };
  const again = s.workers.some((w) => w.name === name);
  return keep(again ? mend(s, name, (w) => ({ ...fresh, steps: w.steps })) : { ...s, workers: [...s.workers, fresh] }, time);
}

/** A worker's step ended, or an answer to its request came. */
const settle = (w: Worker, id: string): Worker => {
  const asks = w.asks.filter((a) => a !== id);
  return { ...w, asks, state: w.state === "waiting" && !asks.length ? "working" : w.state };
};

/** The swarm after these lines. */
export function follow(before: Swarm, lines: readonly AgentLine[]): Swarm {
  let s = before;
  for (const l of lines) {
    if (l.kind !== "event") continue;
    const { event: e, time } = l;
    if (l.agent === LEAD) {
      if (e.type === "user" && !e.steer && s.workers.length) s = { ...s, over: true };
      if (e.type === "tool_call" && e.name === "agent" && typeof e.input.name === "string" && typeof e.input.role === "string")
        s = { ...s, roles: { ...s.roles, [e.input.name]: e.input.role } };
      if (e.type === "done" || e.type === "failure") s = halted(s, time);
      continue;
    }
    const name = nameOf(l.agent);
    const own = l.agent === `${LEAD}/${name}`;
    if (e.type === "subagent_start") {
      if (own && e.path === l.agent) s = start(s, name, time);
      continue;
    }
    const w = s.workers.find((x) => x.name === name);
    if (!w) continue;
    switch (e.type) {
      case "user": {
        if (!own) break;
        const text = typeof e.content === "string" ? e.content : (e.content.find((b) => b.type === "text")?.text ?? "");
        if (e.steer) {
          const rest = received(s, name, text.trim());
          s = keep(tell(rest, name, "to", text, time, rest !== s), time);
        } else
          s = keep(
            tell(
              mend(s, name, (x) => ({ ...x, task: text })),
              name,
              "to",
              text,
              time,
            ),
            time,
          );
        break;
      }
      case "text":
        if (own) s = mend(s, name, (x) => ({ ...x, said: (x.said + e.delta).slice(-SAID) }));
        break;
      case "tool_call": {
        const step: Step = { id: e.id, tool: e.name, what: whatOf(e.input), state: "running", output: "" };
        s = mend(s, name, (x) => ({ ...x, said: own ? "" : x.said, steps: [...x.steps, step].slice(-STEPS) }));
        break;
      }
      case "tool_result":
        s = mend(s, name, (x) => ({
          ...settle(x, e.id),
          steps: x.steps.map((p) => (p.id === e.id ? { ...p, state: e.isError ? "failed" : "done" } : p)),
        }));
        break;
      case "approval_request":
      case "question_request":
        s = keep(
          mend(s, name, (x) => ({ ...x, state: "waiting", asks: [...x.asks, e.id] })),
          time,
        );
        break;
      case "approval":
        if (w.asks.includes(e.id))
          s = keep(
            mend(s, name, (x) => settle(x, e.id)),
            time,
          );
        break;
      case "subagent_end": {
        if (!own || e.path !== l.agent) break;
        // Anything but its own end cut it short.
        const state = e.stopReason === "end_turn" ? "done" : e.stopReason === "error" ? "failed" : "stopped";
        s = mend(s, name, (x) => ({ ...closed(x, state, time), error: e.error ?? "" }));
        s = keep(tell(s, name, "from", state === "failed" ? e.error || w.said : w.said, time), time);
        break;
      }
    }
  }
  return s;
}

const closed = (w: Worker, state: WorkerState, time: number): Worker => ({
  ...w,
  state,
  asks: [],
  ended: time || w.began,
  steps: w.steps.map((p) => (p.state === "running" ? { ...p, state: "failed" } : p)),
});

export const busy = (w: Worker): boolean => w.state === "working" || w.state === "waiting";

/** The main agent ended, or its process did: whoever still worked was stopped with it, and has not finished. */
export function halted(s: Swarm, time: number): Swarm {
  if (!s.workers.some(busy)) return s;
  return keep({ ...s, workers: s.workers.map((w) => (busy(w) ? closed(w, "stopped", time) : w)) }, time);
}

/** The swarm as it was at a frame. */
export const at = (s: Swarm, frame: Frame): Pick<Swarm, "workers" | "messages"> => ({
  workers: frame.workers,
  messages: s.messages.slice(0, frame.messages),
});

// ---------- where things stand in the picture ----------

export interface Box {
  x: number;
  y: number;
  w: number;
}
export interface Plan {
  lead: Box;
  cards: Box[];
  /** From the main agent to each worker. */
  wires: string[];
  height: number;
}

export const CARD = 54;
const LEAST = 134;
const MOST = 176;
const AISLE = 22;
const ROW = 14;
const DROP = 46;

/**
 * Places the main agent over its workers, `width` pixels wide. In one row each wire goes straight to its worker; in
 * several, the wires run down the aisle left of each column, so none crosses a card.
 */
export function plan(count: number, width: number): Plan {
  const fits = Math.max(1, Math.floor((width + AISLE) / (LEAST + AISLE)));
  const rows = Math.max(1, Math.ceil(count / fits));
  const cols = Math.max(1, Math.ceil(count / rows));
  const aisle = rows > 1 ? AISLE : 14;
  // In several rows the first column has an aisle too.
  const w = Math.min(MOST, Math.floor((width - aisle * (rows > 1 ? cols : cols - 1)) / cols));
  const wide = cols * w + (rows > 1 ? cols : cols - 1) * aisle;
  const left = Math.round((width - wide) / 2) + (rows > 1 ? aisle : 0);
  const lead: Box = { w: Math.min(MOST, width), x: Math.round((width - Math.min(MOST, width)) / 2), y: 2 };
  const top = lead.y + CARD + DROP;
  const cards = Array.from({ length: count }, (_, i) => ({
    x: left + (i % cols) * (w + aisle),
    y: top + Math.floor(i / cols) * (CARD + ROW),
    w,
  }));
  const [mx, my] = [lead.x + lead.w / 2, lead.y + CARD];
  const wires = cards.map((c) => {
    if (rows === 1) {
      const x = c.x + c.w / 2;
      return `M${mx} ${my}C${mx} ${my + DROP / 2} ${x} ${top - DROP / 2} ${x} ${top}`;
    }
    const [x, y] = [c.x - aisle / 2, c.y + CARD / 2];
    return `M${mx} ${my}C${mx} ${my + DROP / 2} ${x} ${top - DROP / 2} ${x} ${top}V${y - 7}Q${x} ${y} ${x + 7} ${y}H${c.x}`;
  });
  return { lead, cards, wires, height: (cards.at(-1)?.y ?? lead.y) + CARD + 4 };
}
