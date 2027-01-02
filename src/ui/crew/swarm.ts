// The workers of a task, built from the agent's lines: sub-agents, and the workers of a swarm. Pure functions: no
// React, no clock. A worker's words and calls are its own; the conversation (thread.ts) is the main agent's.
import type { AgentEvent, AgentLine } from "../../shared/protocol.ts";
import { wordsOf } from "../talk/notes/side-questions.ts";
import { type Writes, writeOn } from "../talk/steps/streaming-call.ts";
import { endOf, type Step, titleOf, whatOf } from "../talk/thread.ts";

/** "queued": it has not started, "waiting": for the user's answer. */
export type WorkerState = "queued" | "working" | "waiting" | "done" | "failed" | "stopped";

export interface Worker {
  name: string;
  /** What kind of agent it is, where the agent says so. */
  role: string;
  /** What the main agent calls its task, in a few words; "" when it said none. */
  title: string;
  /** Those whose work it builds on: it starts when they are done. */
  after: readonly string[];
  /** The folder of its own copy of the project, where it has one. */
  copy?: string;
  state: WorkerState;
  /** What it was last told to do. */
  task: string;
  /** What it did, the latest last. */
  steps: Step[];
  /** What it said since its last step. */
  said: string;
  /** The call that it is writing at this moment, with the end of its text only: every frame keeps it. */
  writes?: Writes;
  /** Requests of its own that wait for the user. */
  asks: string[];
  error: string;
  /** 0 before it has started. */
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
  /** It gave the worker its work, rather than adding to it. */
  task?: boolean;
  /** Not its words, but why it failed. */
  failed?: boolean;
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
  /** What the user said that the workers were started for. */
  goal: string;
  /** What the user said last. */
  asked: string;
  workers: Worker[];
  /** Workers the main agent has called for that have not started, by the call. */
  coming: Record<string, string>;
  messages: Message[];
  frames: Frame[];
  /** The user asked for something new since: the next worker begins a new picture. */
  over: boolean;
  /** What kind of agent each worker was started as, from the calls that start them. */
  roles: Record<string, string>;
  /** What the user sent to workers that have not read it yet. */
  mine: { worker: string; text: string }[];
}

export const ALONE: Swarm = {
  goal: "",
  asked: "",
  workers: [],
  coming: {},
  messages: [],
  frames: [],
  over: false,
  roles: {},
  mine: [],
};

const STEPS = 200;
const FRAMES = 600;
/** The most of a worker's last words that is kept. */
const SAID = 40_000;
const LEAD = "agent";

/** What a worker is to do, without what those before it said: the program puts that above it. */
const ownPart = (task: string) =>
  task.startsWith("Your task builds on the work of ") ? task.slice(task.lastIndexOf("\n\nYour task:\n") + 13) : task;

/** `agent/parser/explore#1` is part of what parser does. */
const nameOf = (path: string) => path.split("/")[1] ?? "";

const mend = (s: Swarm, name: string, f: (w: Worker) => Worker): Swarm => ({
  ...s,
  workers: s.workers.map((w) => (w.name === name ? f(w) : w)),
});
const tell = (s: Swarm, m: Omit<Message, "id">): Swarm =>
  m.text.trim() ? { ...s, messages: [...s.messages, { ...m, id: (s.messages.at(-1)?.id ?? 0) + 1, text: m.text.trim() }] } : s;

/** The user sends a worker a message: it is theirs when the worker reads it. */
export const sending = (s: Swarm, worker: string, text: string): Swarm => ({ ...s, mine: [...s.mine, { worker, text }] });

/** It read one of them, or did not get it. */
export function received(s: Swarm, worker: string, text: string): Swarm {
  const i = s.mine.findIndex((m) => m.worker === worker && m.text === text);
  return i < 0 ? s : { ...s, mine: s.mine.toSpliced(i, 1) };
}

/** Of what the user wrote to this worker, what is in its new task: it goes on with messages that it had not read. `all`: there is nothing else in it. */
export function within(sent: Swarm["mine"], worker: string, task: string): { texts: string[]; all: boolean } {
  const texts = sent.filter((m) => m.worker === worker && task.includes(m.text)).map((m) => m.text);
  return { texts, all: texts.length > 0 && !texts.reduce((rest, text) => rest.replace(text, () => ""), task).trim() };
}
const keep = (s: Swarm, time: number): Swarm => ({
  ...s,
  frames: [...s.frames, { time, workers: s.workers, messages: s.messages.length }].slice(-FRAMES),
});

/** The call for a worker was answered, or the worker is there. */
const come = (s: Swarm, gone: (call: string, name: string) => boolean): Swarm =>
  Object.entries(s.coming).some(([call, name]) => gone(call, name))
    ? { ...s, coming: Object.fromEntries(Object.entries(s.coming).filter(([call, name]) => !gone(call, name))) }
    : s;

/** Those of before are no longer news once a new one is called for. */
const afresh = (s: Swarm): Swarm => {
  const { asked, roles } = s;
  return s.over || !s.workers.length ? { ...ALONE, coming: s.over ? {} : s.coming, goal: asked, asked, roles } : s;
};

type Begins = Extract<AgentEvent, { type: "subagent_start" | "subagent_queued" }>;

function start(before: Swarm, name: string, e: Begins, time: number): Swarm {
  const s = come(afresh(before), (_, n) => n === name);
  const fresh: Worker = {
    name,
    role: e.role || before.roles[name] || (/^(.+)#\d+$/.exec(name)?.[1] ?? ""),
    title: plain(e.title ?? "", name),
    after: e.after ?? [],
    ...(e.type === "subagent_start" && e.worktree && { copy: e.worktree }),
    state: e.type === "subagent_queued" ? "queued" : "working",
    task: "",
    steps: [],
    said: "",
    asks: [],
    error: "",
    began: e.type === "subagent_queued" ? 0 : time,
    ended: 0,
  };
  const again = s.workers.some((w) => w.name === name);
  return keep(again ? mend(s, name, (w) => ({ ...fresh, steps: w.steps })) : { ...s, workers: [...s.workers, fresh] }, time);
}

/** Without the name it begins with, which stands beside it. */
const plain = (title: string, name: string): string => {
  const rest = title.startsWith(name) ? /^\s*[:：—–-]\s*(\S.*)$/.exec(title.slice(name.length)) : null;
  return rest ? rest[1]! : title;
};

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
      if (e.type === "user") {
        const words = wordsOf(e.content);
        if (words) s = { ...s, asked: words };
        if (!e.steer && s.workers.length) s = { ...s, over: true };
      }
      if (e.type === "tool_call" && e.name === "agent" && typeof e.input.name === "string") {
        const { name, role } = e.input;
        if (typeof role === "string") s = { ...s, roles: { ...s.roles, [name]: role } };
        if (!s.over && !s.workers.some((w) => w.name === name)) s = { ...s, coming: { ...s.coming, [e.id]: name } };
      }
      if (e.type === "tool_result" && e.isError) s = come(s, (call) => call === e.id);
      if (e.type === "done" || e.type === "failure") s = halted(s, time);
      continue;
    }
    const name = nameOf(l.agent);
    const own = l.agent === `${LEAD}/${name}`;
    if (e.type === "subagent_start" || e.type === "subagent_queued") {
      if (own && e.path === l.agent) s = start(s, name, e, time);
      continue;
    }
    const w = s.workers.find((x) => x.name === name);
    if (!w) continue;
    if (own && e.type === "call_writing") {
      s = mend(s, name, (x) => {
        const now = writeOn(x.writes, e.index, e.name, e.delta);
        return { ...x, writes: { ...now, text: now.text.slice(-400) } };
      });
      continue;
    }
    if (own && w.writes) s = mend(s, name, ({ writes: _, ...x }) => x);
    switch (e.type) {
      case "user": {
        if (!own) break;
        const text = ownPart(typeof e.content === "string" ? e.content : (e.content.find((b) => b.type === "text")?.text ?? ""));
        if (e.steer) {
          const rest = received(s, name, text.trim());
          s = keep(tell(rest, { worker: name, way: "to", text, time, ...(rest !== s && { mine: true }) }), time);
        } else {
          const { texts, all } = within(s.mine, name, text);
          const read = texts.reduce((x, said) => received(x, name, said), s);
          const told = mend(read, name, (x) => ({ ...x, task: text }));
          s = keep(tell(told, { worker: name, way: "to", text, time, task: true, ...(all && { mine: true }) }), time);
        }
        break;
      }
      case "text":
        if (own) s = mend(s, name, (x) => ({ ...x, said: (x.said + e.delta).slice(-SAID) }));
        break;
      case "tool_call": {
        const title = titleOf(e.name, e.input);
        const about = { tool: e.name, what: whatOf(e.input), ...(title && { title }) };
        const step: Step = { id: e.id, ...about, state: "running", output: "", began: time, took: 0 };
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
        const state = endOf(e.stopReason);
        s = (e.unread ?? []).reduce((x, text) => received(x, name, text), s);
        s = mend(s, name, (x) => ({ ...closed(x, state, time), error: e.error ?? "" }));
        const failed = state === "failed" && !!e.error;
        s = keep(tell(s, { worker: name, way: "from", text: failed ? e.error! : w.said, time, ...(failed && { failed }) }), time);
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
  steps: w.steps.map((p) => (p.state === "running" ? { ...p, state: "stopped" } : p)),
});

export const busy = (w: Worker): boolean => w.state === "working" || w.state === "waiting";

/** At work, or to start by itself. */
export const open = (w: Worker): boolean => busy(w) || w.state === "queued";

/** So many still work, or will. */
export const atWork = (s: Swarm): number => s.workers.filter(open).length;

/** The main agent ended, or its process did: whoever still worked was stopped with it, and has not finished. */
export function halted(s: Swarm, time: number): Swarm {
  if (!s.workers.some(open)) return Object.keys(s.coming).length ? { ...s, coming: {} } : s;
  return keep({ ...s, coming: {}, workers: s.workers.map((w) => (open(w) ? closed(w, "stopped", time) : w)) }, time);
}

/** The swarm as it was at a frame. */
export const at = (s: Swarm, frame: Frame): Pick<Swarm, "workers" | "messages"> => ({
  workers: frame.workers,
  messages: s.messages.slice(0, frame.messages),
});
