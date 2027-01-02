// A conversation as the window shows it, built from the agent's lines. Pure functions: no React, and the time
// comes with the lines; only what the user does here happens now.

import type { Changes, FileChange } from "../../shared/bridge.ts";
import { pageTool } from "../../shared/browser.ts";
import { computerTool } from "../../shared/computer.ts";
import type { OwnAsk } from "../../shared/own-asks.ts";
import type { AgentEvent, AgentLine, Question, Ways } from "../../shared/protocol.ts";
import { exact } from "../parts/exact.ts";
import { changeOf, type Row } from "../review/diff.ts";
import { type Todo, todosOf } from "./after/plan-items.ts";
import { drawnBy, type Named, withNames } from "./labels/board-label.ts";
import { type Deed, deedOf, learned, readable, type Told, UNTOLD } from "./labels/browser-label.ts";
import * as onComputer from "./labels/computer-label.ts";
import { type Aside, putDown, saying, takenIn, wordsOf } from "./notes/side-questions.ts";
import { picturesIn } from "./pictures/pictures.ts";
import { keptOf, shellResult } from "./steps/shell-result.ts";
import { besideOf, type Step } from "./steps/step.ts";
import { type Writes, writeOn } from "./steps/streaming-call.ts";
import { ranFor, timed } from "./steps/working-time.ts";

export type { Step };

export type Item =
  /**
   * `reply`: what was answered at once, when it was sent while a task ran (null: not yet, `saying` is what there is of it); `aside` is its number. `side`:
   * a side question, which the agent does not know of. `unsent`: the agent was gone before it took the message in.
   */
  | {
      kind: "user";
      id: number;
      pictures?: string[];
      text: string;
      aside?: number;
      reply?: string | null;
      saying?: string;
      missed?: true;
      side?: true;
      unsent?: true;
      /** To a worker, which ended without reading it. */
      unread?: true;
      /** The main agent wrote it to a worker, in Markdown; not the user. */
      told?: true;
      /** The workers its work was shared among. */
      team?: Mate[];
      /** The agent's checklist, under the last message of the task it is for. */
      todos?: Todo[];
    }
  | { kind: "text"; id: number; text: string }
  /** What the model thought. `took` is 0 while it still thinks. */
  | { kind: "thought"; id: number; of?: string; text: string; began: number; took: number }
  | { kind: "steps"; id: number; of?: string; steps: Step[] }
  | { kind: "note"; id: number; tone: "plain" | "bad"; note: Note; detail: string /** A new try that came through. */; over?: true }
  /** `at`: when, in ms; a conversation opened again does not say. */
  /** The conversation was made shorter: how long it was, in tokens. */
  | { kind: "packed"; id: number; before: number }
  /** What the user wrote to a worker, which ended without reading it. */
  | { kind: "unread"; id: number; worker: string; texts: string[] }
  | { kind: "end"; id: number; at: number; took: number; edited: boolean; files?: Touched[]; more?: number };

/** What a turn did to a file, as its end tells it. */
export type Touched = Pick<FileChange, "path" | "added" | "removed">;

/** A worker as the conversation keeps it: when it ran, on the agent's clock, and how it ended. `ended` is 0 while it works. */
export interface Mate {
  name: string;
  state: "queued" | "working" | "done" | "failed" | "stopped";
  /** 0 before it has started. */
  began: number;
  ended: number;
}

/** What was said, what came of it, and how it ended. */
export interface Turn {
  id: number;
  user?: Extract<Item, { kind: "user" }>;
  /** The agent's words, thoughts and steps, in their order. */
  items: Item[];
  notes: Item[];
  end?: Extract<Item, { kind: "end" }>;
  /** What came after its end, without a message. */
  after: Item[];
}

export type Note = "failed" | "retry" | "interrupted" | "limit" | "cut" | "refused" | "ended" | "unstarted";

/** Something only the user can decide; the task waits. */
export type Ask =
  | {
      kind: "approve";
      id: string;
      agent: string;
      tool: string;
      what: string;
      permission: string;
      reason: string;
      always: string;
      change: Row[];
      /** What else the call is given, by name: nothing of it is kept from the user. */
      rest: [name: string, value: string][];
      /** What it would do in a web page of the task. */
      deed?: Deed;
      /** How the agent of another maker may be allowed it. */
      ways?: Ways;
    }
  | { kind: "question"; id: string; agent: string; questions: Question[] }
  /** Asked by the app itself, and answered to it. */
  | { kind: "own"; id: string; agent: string; about: OwnAsk };

export interface Thread {
  /** The folder that the paths in it are in, where that is not the project: a worker's own copy of it. */
  copy?: string;
  items: Item[];
  asks: Ask[];
  /** Sent, not taken in by the agent yet. */
  queued: Waiting[];
  /** Sent while the task runs, not taken in yet, answered at once. */
  asides: Aside[];
  running: boolean;
  /** What each agent knows of the web pages of the task. */
  pages: Readonly<Record<string, Told>>;
  /** What the agent of the task knows of the windows of desktop programs. */
  programs: onComputer.Shown;
  /** What the pages on the board are called. */
  onBoard: Named;
  /** When the running task began (the agent's clock), and whether it changed files. */
  began: number;
  edited: boolean;
  /** Since when all of it waits for an answer of the user, 0 while it works (see steps/working-time.ts). */
  held: number;
  /** The user has stopped what runs, also when the agent has not told of its beginning yet. */
  halted?: boolean;
  /** Nothing is left to do but wait for what runs beside it: a message that comes now is taken in at once. */
  waits?: boolean;
  /** The call that its agent is writing at this moment. */
  writes?: Writes;
  next: number;
}

/** Whether the user has stopped what still runs. */
export const halting = (t: Thread): boolean => t.running && !!t.halted;

/** The user stops what runs. */
export const halt = (t: Thread): Thread => ({ ...t, halted: true });

/** A message on its way to the agent. */
export interface Waiting {
  /** A turn begins with it: the agent takes it in first, whatever comes after. */
  begins?: true;
  /** The task is being stopped for it. */
  now?: true;
  /** It is kept in the window until the task is over: the agent has not heard of it. */
  held?: true;
  text: string;
  pictures: readonly string[];
}

export const EMPTY: Thread = {
  items: [],
  asks: [],
  queued: [],
  asides: [],
  running: false,
  pages: {},
  programs: onComputer.UNSHOWN,
  onBoard: {},
  began: 0,
  edited: false,
  held: 0,
  next: 1,
};

/** The most of a tool's output kept for the fold: its end, where commands say how they went. */
const OUTPUT = 8000;
/** The most of one thought that is kept. */
const THOUGHT = 40_000;
const LEAD = "agent";
/** Tools that change files. */
const WRITES = ["write", "edit", "delete", "move"];

const textOf = (c: string | { type: string; text?: string }[]): string =>
  typeof c === "string" ? c : c.map((b) => (b.type === "text" ? (b.text ?? "") : "")).join("");

/** What a call works on, in a few words, from the input fields pure's tools and MCP tools use. */
export function whatOf(input: Record<string, unknown>, tool = ""): string {
  // What is to be forgotten comes without a new text.
  if (tool === "remember" && typeof (input.text ?? input.replaces) === "string") return String(input.text ?? input.replaces);
  // A search is known by what it looks for, not by where.
  if (["grep", "glob"].includes(tool) && typeof input.pattern === "string" && input.pattern) return input.pattern;
  // And a command by its words, whatever else it is given.
  if (tool === "shell" && typeof input.command === "string" && input.command) return input.command;
  for (const k of ["path", "file_path", "command", "pattern", "query", "url", "name", "to", "task", "prompt"])
    if (typeof input[k] === "string" && input[k]) return input[k];
  return "";
}

/** Longer than this, or on several lines, the words for a command are no title. */
const TITLE = 160;

/** What a command is for, where the agent says so, with what can't be seen written out. */
export function titleOf(tool: string, { description }: Record<string, unknown>): string {
  const title = tool === "shell" && typeof description === "string" ? exact(description.trim()) : "";
  return title.length > TITLE || title.includes("\n") ? "" : title;
}

/** The input fields that neither `whatOf` nor the lines of a change show. A tool of an MCP server shows all of them. */
function restOf(tool: string, input: Record<string, unknown>): [string, string][] {
  if (changeOf(tool, input).length) return [];
  const what = tool.startsWith("mcp__") ? "" : whatOf(input, tool);
  return Object.entries(input)
    .filter(([, v]) => v !== undefined && !(what && v === what))
    .map(([k, v]) => [k, typeof v === "string" ? v : inJson(v)]);
}

/** A short value on one line, a long one spread out. */
const inJson = (v: unknown): string => {
  const line = JSON.stringify(v) ?? "";
  return line.length > 60 ? JSON.stringify(v, null, 2) : line;
};

/** An item before it has its number. A plain Omit would lose the union. */
type NewItem = Item extends infer I ? (I extends Item ? Omit<I, "id"> : never) : never;
const add = (t: Thread, item: NewItem): Thread => ({ ...t, items: [...t.items, { ...item, id: t.next } as Item], next: t.next + 1 });
const last = (t: Thread) => t.items[t.items.length - 1];
const swapLast = (t: Thread, item: Item): Thread => ({ ...t, items: [...t.items.slice(0, -1), item] });

/** The thread with one step changed; the step may be in any of the last items, calls run side by side. */
function step(t: Thread, id: string, change: (s: Step) => Step): Thread {
  const at = t.items.findLastIndex((i) => i.kind === "steps" && i.steps.some((s) => s.id === id));
  const item = t.items[at];
  if (item?.kind !== "steps") return t;
  const items = [...t.items];
  items[at] = { ...item, steps: item.steps.map((s) => (s.id === id ? change(s) : s)) };
  return { ...t, items };
}

/** How a worker ended: anything but its own end cut it short. */
export const endOf = (stopReason: string): "done" | "failed" | "stopped" =>
  stopReason === "end_turn" ? "done" : stopReason === "error" ? "failed" : "stopped";

/** The thread with other workers under the last thing the user said. */
function team(t: Thread, f: (mates: Mate[]) => Mate[]): Thread {
  const at = t.items.findLastIndex((i) => i.kind === "user");
  const item = t.items[at];
  return item?.kind === "user" ? { ...t, items: t.items.with(at, { ...item, team: f(item.team ?? []) }) } : t;
}

/** The thread with a checklist under the last thing the user said, and there only: a task that goes on with another message has one. */
function planned(t: Thread, todos: Todo[]): Thread {
  const at = t.items.findLastIndex((i) => i.kind === "user");
  const from = t.items.findLastIndex((i) => i.kind === "end");
  const items = t.items.map((i, n) => {
    if (i.kind !== "user" || n < from) return i;
    if (n === at) return { ...i, todos };
    const { todos: _, ...rest } = i;
    return i.todos ? rest : i;
  });
  return { ...t, items };
}

/** The step of the checklist that is under way: what is thought and done now belongs to it. */
function under({ items }: Thread): { of?: string } {
  const { todos } = items.findLast((i) => i.kind === "user") ?? {};
  const of = todos?.find((s) => s.status === "active")?.text;
  return of ? { of } : {};
}

/** The words for how a task stopped, when it did not simply finish. */
const STOPS: Record<string, Note> = {
  interrupted: "interrupted",
  max_turns: "limit",
  max_tokens: "cut",
  timeout: "limit",
  refusal: "refused",
  blocked: "refused",
};

/** The next word or step ends a thought. */
function thoughtOver(t: Thread, time: number): Thread {
  const end = last(t);
  return end?.kind === "thought" && !end.took ? swapLast(t, { ...end, took: Math.max(1, time - end.began) }) : t;
}

function onEvent(earlier: Thread, e: AgentEvent, agent: string, time: number): Thread {
  const known = earlier.pages[agent] ?? UNTOLD;
  const more = e.type === "tool_result" && pageTool(e.name) ? learned(known, textOf(e.output), picturesIn(e.output)[0]) : known;
  if (agent === LEAD && e.type === "waiting") return { ...earlier, waits: earlier.running };
  const tried = last(earlier);
  if (agent === LEAD && e.type !== "retry" && tried?.kind === "note" && tried.note === "retry" && !tried.over)
    return onEvent(swapLast(earlier, { ...tried, over: true }), e, agent, time);
  if (agent === LEAD && earlier.waits) return onEvent({ ...earlier, waits: false }, e, agent, time);
  if (agent === LEAD && earlier.writes && e.type !== "call_writing") {
    const { writes: _, ...rest } = earlier;
    return onEvent(rest, e, agent, time);
  }
  const before = more === known ? earlier : { ...earlier, pages: { ...earlier.pages, [agent]: more } };
  const t = agent === LEAD && e.type !== "thinking" ? thoughtOver(before, time) : before;
  // Workers and sub-agents: the window shows what they ask; their own steps belong to the swarm view.
  if (e.type === "approval_request") {
    const deed = deedOf(e.name, e.input, known);
    return {
      ...t,
      // One that is asked again says more than before.
      asks: [
        ...t.asks.filter((a) => a.id !== e.id),
        {
          kind: "approve",
          id: e.id,
          agent,
          tool: e.name,
          what: whatOf(e.input, e.name),
          permission: e.permission,
          reason: e.reason ?? "",
          always: e.always ?? "",
          change: changeOf(e.name, e.input),
          rest: restOf(e.name, e.input),
          ...(deed && { deed }),
          ...(e.ways && { ways: e.ways }),
        },
      ],
    };
  }
  if (e.type === "question_request") return { ...t, asks: [...t.asks, { kind: "question", id: e.id, agent, questions: e.questions }] };
  if (e.type === "approval") {
    const asks = t.asks.filter((a) => a.id !== e.id);
    return e.allow ? { ...t, asks } : { ...step(t, e.id, (s) => ({ ...s, refused: true })), asks };
  }
  // Only the workers of the main agent itself; theirs are part of what they do.
  if ((e.type === "subagent_start" || e.type === "subagent_queued") && e.path === agent && agent.split("/").length === 2) {
    const queued = e.type === "subagent_queued";
    const mate: Mate = { name: agent.slice(LEAD.length + 1), state: queued ? "queued" : "working", began: queued ? 0 : time, ended: 0 };
    // One that waited keeps its place in the list.
    return team(t, (mates) => {
      const at = mates.findIndex((m) => m.name === mate.name && m.state === "queued");
      return at < 0 ? [...mates.filter((m) => m.name !== mate.name), mate] : mates.with(at, mate);
    });
  }
  if (e.type === "subagent_end" && e.path === agent) {
    if (e.unread?.length) {
      const { unread, ...end } = e;
      const noted = add(t, { kind: "unread", worker: agent.slice(LEAD.length + 1), texts: unread });
      return onEvent(noted, end, agent, time);
    }
    const state = endOf(e.stopReason);
    // It stays with the message it was called for, whatever the user has said since.
    const its = (m: Mate) => `${LEAD}/${m.name}` === agent && !m.ended;
    const at = t.items.findLastIndex((i) => i.kind === "user" && i.team?.some(its));
    const item = t.items[at];
    if (item?.kind !== "user" || !item.team) return t;
    const mates = item.team.map((m) => (its(m) ? { ...m, state, ended: time } : m));
    return { ...t, items: t.items.with(at, { ...item, team: mates }) };
  }
  if (agent !== LEAD) return t;
  const end = last(t);
  switch (e.type) {
    case "user": {
      const fresh = e.steer ? {} : { began: time, edited: false };
      const text = wordsOf(e.content);
      if (text === null) return { ...t, ...(t.running ? {} : fresh), running: true };
      const pictures = picturesIn(e.content);
      const at = t.queued.findIndex((q) => q.text === text && !q.held);
      const queued = at < 0 ? t.queued : t.queued.toSpliced(at, 1);
      const [rest, reply] = at < 0 ? takenIn(t, text) : [t, {}];
      const before = t.items.findLast((i) => i.kind === "user");
      const next = add(
        { ...rest, ...fresh, queued, running: true },
        { kind: "user", text, ...(pictures.length && { pictures }), ...reply },
      );
      // Said into a running task: its list goes along.
      return e.steer && before?.todos ? planned(next, before.todos) : next;
    }
    case "thinking":
      if (!e.delta) return t;
      return end?.kind === "thought" && !end.took
        ? swapLast(t, { ...end, text: (end.text + e.delta).slice(-THOUGHT) })
        : add(t, { kind: "thought", text: e.delta, began: time, took: 0, ...under(t) });
    case "text":
      return end?.kind === "text" ? swapLast(t, { ...end, text: end.text + e.delta }) : add(t, { kind: "text", text: e.delta });
    case "call_writing":
      return { ...t, writes: writeOn(t.writes, e.index, e.name, e.delta) };
    case "call_written": {
      // Only the list: it is there to be seen while a long call after it is still being written.
      const todos = e.name === "checklist" ? todosOf(e.input) : null;
      return todos ? planned(t, todos) : t;
    }
    case "tool_call": {
      const todos = e.name === "checklist" ? todosOf(e.input) : null;
      // Not a step of the work; words after it begin a new paragraph.
      if (todos) return planned(end?.kind === "text" ? swapLast(t, { ...end, text: `${end.text.trimEnd()}\n\n` }) : t, todos);
      const rows = changeOf(e.name, e.input);
      const deed = deedOf(e.name, e.input, known);
      const use = onComputer.workOf(e.name, e.input, t.programs);
      const onBoard = withNames(t.onBoard, e.name, e.input);
      const drawn = drawnBy(e.name, e.input, onBoard);
      const title = titleOf(e.name, e.input);
      const s: Step = {
        id: e.id,
        tool: e.name,
        what: use ? use.program : whatOf(e.input, e.name) || besideOf(t.items, e.name, e.input),
        state: "running",
        output: "",
        began: time,
        took: 0,
        ...(title && { title }),
        ...(rows.length && { change: rows }),
        ...(deed && { deed }),
        ...(use && { use }),
        ...(drawn && { drawn }),
      };
      const at = under(t);
      return end?.kind === "steps" && end.of === at.of
        ? swapLast({ ...t, onBoard }, { ...end, steps: [...end.steps, s] })
        : add({ ...t, onBoard }, { kind: "steps", steps: [s], ...at });
    }
    case "tool_change": {
      const rows = changeOf(e.name, e.input);
      return step(t, e.id, ({ change: _, ...s }) => ({
        ...s,
        tool: e.name,
        what: whatOf(e.input, e.name),
        ...(rows.length && { change: rows }),
      }));
    }
    case "compaction":
      return e.ok ? add(t, { kind: "packed", before: e.tokensBefore }) : t;
    case "tool_output":
      return step(t, e.id, (s) => ({ ...s, output: (s.output + e.delta).slice(-OUTPUT) }));
    case "tool_result": {
      const pictures = picturesIn(e.output);
      const all = textOf(e.output);
      const uses = computerTool(e.name);
      const text = uses ? onComputer.readable(all) : readable(all);
      const told = e.name === "shell" && !e.isError ? shellResult(text) : null;
      const stopped =
        told?.killed === "interrupted" || (e.isError && /^(?:Cancelled: the user interrupted\.|interrupted)$/.test(text.trim()));
      const done = step(t, e.id, (s) => ({
        ...s,
        state: stopped ? "stopped" : e.isError ? "failed" : "done",
        output: (told?.output ?? text).slice(-OUTPUT),
        ...(told && keptOf(told)),
        took: ranFor(t, s.began, time),
        ...(pictures.length && { pictures }),
      }));
      // A command that failed may still have changed something, but one that was refused has not run.
      const refused = t.items.some((i) => i.kind === "steps" && i.steps.some((s) => s.id === e.id && s.refused));
      const edited = t.edited || (!refused && (e.name === "shell" || (!e.isError && WRITES.includes(e.name))));
      const programs = uses ? onComputer.shown(t.programs, all) : t.programs;
      return { ...done, edited, programs, asks: done.asks.filter((a) => a.id !== e.id) };
    }
    case "retry":
      // One line for all tries until one comes through: the last says how many there were.
      return end?.kind === "note" && end.note === "retry" && !end.over
        ? swapLast(t, { ...end, detail: e.reason })
        : add(t, { kind: "note", tone: "plain", note: "retry", detail: e.reason });
    case "failure":
      return stop(add(t, { kind: "note", tone: "bad", note: "failed", detail: e.message }), time);
    case "done": {
      const why = STOPS[e.stopReason];
      const noted = why ? add(t, { kind: "note", tone: "plain", note: why, detail: "" }) : t;
      return stop(add(noted, { kind: "end", at: time, took: ranFor(t, t.began, time), edited: t.edited }), time);
    }
    default:
      return t; // types newer than this window
  }
}

/** Nothing runs any more: open steps ended with it, and nobody waits for an answer. */
function stop(t: Thread, time: number): Thread {
  const items = t.items.map((i) => {
    if (i.kind === "user" && i.team?.some((m) => !m.ended))
      return { ...i, team: i.team.map((m) => (m.ended ? m : { ...m, state: "stopped" as const, ended: time || m.began })) };
    return i.kind === "steps" && i.steps.some((s) => s.state === "running")
      ? { ...i, steps: i.steps.map((s) => (s.state === "running" ? { ...s, state: "stopped" as const } : s)) }
      : i;
  });
  return putDown({ ...t, items, asks: [], running: false, halted: false, waits: false, held: 0 });
}

/** The thread after these lines. A failed task also prints a bare `error` line, which `failure` has already told. */
export function apply(t: Thread, lines: readonly AgentLine[]): Thread {
  let next = t;
  for (const l of lines) {
    if (l.kind === "event") next = timed(next, onEvent(next, l.event, l.agent, l.time), l.time);
    // The number of the request is that of the message, below zero (see `interject`).
    else if (l.type === "aside_text") next = saying(next, -(l.req ?? 0), String(l.body.delta ?? ""));
    else if (l.type === "error" && next.running && last(next)?.kind !== "note")
      next = stop(add(untaken(next), { kind: "note", tone: "bad", note: "failed", detail: String(l.body.message ?? "") }), 0);
  }
  return next;
}

/** What still waited stays in the conversation, as what the agent never got. */
const untaken = (t: Thread): Thread =>
  t.queued.reduce<Thread>(
    (thread, { text, pictures }) => add(thread, { kind: "user", text, ...(pictures.length && { pictures: [...pictures] }), unsent: true }),
    { ...t, queued: [] },
  );

/** The thread once its process is gone, or could not be started. `why` is empty when it was asked to stop. */
export function ended(t: Thread, why: string, note: "ended" | "unstarted" = "ended"): Thread {
  const asides = t.asides.flatMap((a) => (!a.side ? [{ ...a, missed: true as const }] : a.reply === null ? [] : [a]));
  const rest = untaken({ ...t, asides });
  // Its end is told once, although both the process and the message that waited for it report it.
  const before = last(rest);
  if (before?.kind === "note" && (before.note === "ended" || before.note === "unstarted")) return stop(rest, 0);
  return stop(why ? add(rest, { kind: "note", tone: "bad", note, detail: why }) : rest, 0);
}

/** Stopped before the message went out: it stays, as one that the agent never got. */
export const takenBack = (t: Thread): Thread => add(ended(t, ""), { kind: "note", tone: "plain", note: "interrupted", detail: "" });

/** What was kept in the window goes out after all. */
export const letGo = (t: Thread): Thread => ({ ...t, queued: t.queued.map(({ held: _, ...q }) => q) });

/** The message waits in the window until the task is over. */
export const keptBack = (t: Thread, text: string, pictures: readonly string[]): Thread => ({
  ...t,
  queued: [...t.queued, { text, pictures, held: true }],
});

/** The last turn came to its own end: it did not fail, and nobody and no limit stopped it. */
export const cameToEnd = ({ items, running }: Thread): boolean => !running && items.at(-1)?.kind === "end" && items.at(-2)?.kind !== "note";

/** The message goes out: it shows as waiting until the agent takes it in. */
export const sent = (t: Thread, text: string, pictures: readonly string[] = []): Thread => ({
  ...t,
  queued: text || pictures.length ? [...t.queued, { text, pictures, ...(!t.running && { begins: true }) }] : t.queued,
  running: true,
});

/**
 * What the agent was gone too early to take in, and the conversation without it, so that it can go out again: the last,
 * or what `note` tells the end of.
 */
export function unsent(t: Thread, note = t.items.at(-1)): (Waiting & { rest: Thread }) | null {
  const at = note?.kind === "note" ? t.items.indexOf(note) : -1;
  const end = at < 0 ? t.items.length : at;
  const from = t.items.findLastIndex((item, i) => i < end && !(item.kind === "user" && item.unsent)) + 1;
  const lost = t.items.slice(from, end) as Extract<Item, { kind: "user" }>[];
  if (!lost.length) return null;
  return {
    text: lost.map((m) => m.text).join("\n\n"),
    pictures: lost.flatMap((m) => m.pictures ?? []),
    rest: { ...t, items: t.items.toSpliced(from, end - from + 1) },
  };
}

/** The app has something to ask. */
export const waits = (t: Thread, about: OwnAsk, now = Date.now()): Thread =>
  timed(t, { ...t, asks: [...t.asks, { kind: "own", id: about.id, agent: LEAD, about }] }, now);

/** A program has told what it is called: the steps in it go by that. */
export function called(t: Thread, program: string, name: string): Thread {
  const programs = onComputer.withName(t.programs, program, name);
  if (programs === t.programs) return t;
  const named = (s: Step): Step => (s.use ? { ...s, use: { ...s.use, names: programs.names } } : s);
  return { ...t, programs, items: t.items.map((i) => (i.kind === "steps" ? { ...i, steps: i.steps.map(named) } : i)) };
}

/** An answer goes out: its card leaves at once. */
export const answered = (t: Thread, id: string, now = Date.now()): Thread =>
  timed(t, { ...t, asks: t.asks.filter((a) => a.id !== id) }, now);

/** The user said no to what the app asked: the step that waited for it did not run, or not to its end. */
export function denied(t: Thread, { id, ...about }: OwnAsk): Thread {
  const waited = (s: Step) =>
    about.kind === "tab" || about.kind === "login" ? s.deed?.tab === about.page : !!s.use && onComputer.isIn(s.use, about.program);
  const steps = t.items.flatMap((i) => (i.kind === "steps" ? i.steps : []));
  const at = steps.findLast((s) => s.state === "running" && waited(s));
  return answered(at ? step(t, at.id, (s) => ({ ...s, refused: true })) : t, id);
}

/** The files a task changed, at its end. */
/** What the turn changed. `more`: new files that are not among them. */
export const changed = (t: Thread, end: number, { files, more }: Changes): Thread => ({
  ...t,
  items: t.items.map((i) => (i.id === end && i.kind === "end" ? { ...i, files, ...(more && { more }) } : i)),
});

/** The conversation by turns: each begins with something the user said. */
export function turns(items: readonly Item[]): Turn[] {
  const out: Turn[] = [];
  for (const item of items) {
    if (item.kind === "user" || !out.length) out.push({ id: item.id, items: [], notes: [], after: [] });
    const turn = out.at(-1)!;
    if (item.kind === "user") turn.user = item;
    else if (item.kind === "end") turn.end = item;
    else if (item.kind === "note" && item.note !== "retry") turn.notes.push(item);
    else (turn.end ? turn.after : turn.items).push(item);
  }
  return out;
}
