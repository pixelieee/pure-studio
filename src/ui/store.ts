// The window's state and everything that changes it. Components read it with useStore and call these functions.
import { useSyncExternalStore } from "react";
import type { Boot, Bridge, FileChange, Settings, TaskNews } from "../shared/bridge.ts";
import type { AgentEvent, AgentLine, AgentState, Effort, Mode, ModelEntry, SessionMeta } from "../shared/protocol.ts";
import { type Ask, answered, apply, EMPTY, ended, sent, type Thread } from "./thread.ts";

declare global {
  interface Window {
    studio: Bridge;
  }
}

export interface Task {
  id: string;
  project: string;
  /** The first message, until the session has a name. */
  title: string;
  thread: Thread;
  state: AgentState | null;
  /** Its process runs. */
  live: boolean;
  /** It finished while another task was in front. */
  unread: boolean;
  draft: string;
}

export interface State {
  boot: Boot | null;
  tasks: Task[];
  /** The task in front, or null for the new-task page. */
  open: string | null;
  /** The project the next task starts in. */
  project: string | null;
  /** Saved sessions by project, newest first. */
  saved: Record<string, SessionMeta[]>;
  draft: string;
  /** What the next new task starts with, as its waiting process says. Null with an agent that can't tell. */
  fresh: AgentState | null;
  /** Every model that can be chosen; null until a menu asked for them. */
  models: ModelEntry[] | null;
  /** Why the last thing the user asked for did not happen. */
  trouble: string;
  side: boolean;
  settings: boolean;
  review: FileChange[] | null;
}

let state: State = {
  boot: null,
  tasks: [],
  open: null,
  project: null,
  saved: {},
  draft: "",
  fresh: null,
  models: null,
  trouble: "",
  side: true,
  settings: false,
  review: null,
};
const listeners = new Set<() => void>();
const set = (change: Partial<State>) => {
  state = { ...state, ...change };
  for (const l of listeners) l();
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useStore = (): State => useSyncExternalStore(subscribe, () => state);

const change = (id: string, f: (t: Task) => Task) => set({ tasks: state.tasks.map((t) => (t.id === id ? f(t) : t)) });
export const front = (s: State): Task | undefined => s.tasks.find((t) => t.id === s.open);
const taskOf = (id: string) => state.tasks.find((t) => t.id === id);

/** A process with no conversation yet, kept so the first message does not wait for a start, and to list sessions. */
let spare: { id: string; project: string } | null = null;
let count = 0;

async function warm(project: string): Promise<void> {
  if (spare?.project === project) return;
  const old = spare;
  const mine = { id: `t${++count}`, project };
  spare = mine;
  if (old) void window.studio.stop(old.id);
  set({ fresh: null });
  await window.studio.start(mine.id, project);
  void list(mine.id, project);
  try {
    const fresh = await stateOf(mine.id);
    if (spare === mine) set({ fresh });
  } catch {}
}

/** An agent from before `sessions` answers with an error; the sidebar then shows this window's tasks only. */
async function list(id: string, project: string): Promise<void> {
  try {
    const { sessions } = await window.studio.ask(id, { type: "sessions" });
    if (Array.isArray(sessions)) set({ saved: { ...state.saved, [project]: sessions as SessionMeta[] } });
  } catch {}
}

export async function begin(): Promise<void> {
  window.studio.onNews(onNews);
  const boot = await window.studio.boot();
  const project = boot.settings.projects[0] ?? null;
  set({ boot, project });
  if (project && !boot.problem) await warm(project);
}

function onNews(news: TaskNews[]): void {
  for (const n of news) {
    if (n.task === spare?.id && n.ended !== undefined) spare = null;
    const before = taskOf(n.task);
    if (!before) continue;
    change(n.task, (t) => {
      const thread = apply(t.thread, n.lines);
      const finished = t.thread.running && !thread.running;
      return {
        ...t,
        thread: n.ended === undefined ? thread : ended(thread, n.ended),
        live: n.ended === undefined && t.live,
        unread: t.unread || (finished && state.open !== t.id),
      };
    });
    const after = taskOf(n.task)!;
    if (before.thread.running && !after.thread.running) {
      if (state.review && state.open === n.task) void review();
      if (after.live) void refresh(n.task).then(() => list(n.task, after.project));
    }
  }
}

const stateOf = async (id: string) => (await window.studio.ask(id, { type: "state" })) as unknown as AgentState;

async function refresh(id: string): Promise<void> {
  try {
    const s = await stateOf(id);
    change(id, (t) => ({ ...t, state: s, title: s.title || t.title }));
  } catch {}
}

export async function addProject(): Promise<void> {
  const dir = await window.studio.pickProject();
  if (!dir || !state.boot) return;
  const projects = [...new Set([dir, ...state.boot.settings.projects])];
  set({ boot: { ...state.boot, settings: { ...state.boot.settings, projects } } });
  newTask(dir);
}

export function save(patch: Partial<Settings>): void {
  if (!state.boot) return;
  const settings = { ...state.boot.settings, ...patch };
  set({ boot: { ...state.boot, settings } });
  void window.studio.save(settings);
}

export function newTask(project = state.project): void {
  set({ open: null, project, settings: false, review: null });
  if (project && !state.boot?.problem) void warm(project);
}

export function show(id: string): void {
  set({ open: id, settings: false, review: null });
  change(id, (t) => ({ ...t, unread: false }));
}

/** Go on with a saved session: a process of its own, and the conversation it saved. */
export async function openSaved(meta: SessionMeta, project: string): Promise<void> {
  const known = state.tasks.find((t) => t.state?.session === meta.id);
  if (known) return show(known.id);
  const id = `t${++count}`;
  await window.studio.start(id, project);
  try {
    const { events, state: s } = (await window.studio.ask(id, { type: "open", id: meta.id })) as unknown as {
      events: AgentEvent[];
      state: AgentState;
    };
    const lines = events.map((event): AgentLine => ({ kind: "event", agent: "agent", time: 0, event }));
    const thread = { ...apply(EMPTY, lines), running: false };
    set({ tasks: [...state.tasks, { id, project, title: meta.title, thread, state: s, live: true, unread: false, draft: "" }] });
    show(id);
  } catch (e) {
    set({ trouble: reason(e) });
    void window.studio.stop(id);
  }
}

export const type = (text: string): void => {
  if (state.open) change(state.open, (t) => ({ ...t, draft: text }));
  else set({ draft: text });
};

/** Send what is typed: to the task in front, or as the first message of a new one. */
export async function submit(): Promise<void> {
  const now = front(state);
  const text = (now ? now.draft : state.draft).trim();
  if (!text) return;
  set({ trouble: "" });
  if (now) {
    change(now.id, (t) => ({ ...t, draft: "", thread: sent(t.thread, text) }));
    if (!now.live) await revive(now);
    return window.studio.send(now.id, { type: "prompt", content: text });
  }
  const project = state.project;
  if (!project) return;
  if (spare?.project !== project) await warm(project);
  const id = spare!.id;
  const { fresh } = state;
  spare = null;
  const title = text.replace(/\s+/g, " ").slice(0, 80);
  set({
    draft: "",
    open: id,
    tasks: [...state.tasks, { id, project, title, thread: sent(EMPTY, text), state: fresh, live: true, unread: false, draft: "" }],
  });
  window.studio.send(id, { type: "prompt", content: text });
}

/** Start the process of a task again after it ended, with its saved conversation. */
async function revive(task: Task): Promise<void> {
  await window.studio.start(task.id, task.project);
  change(task.id, (t) => ({ ...t, live: true }));
  if (task.state?.session) await window.studio.ask(task.id, { type: "open", id: task.state.session }).catch(() => {});
}

/** The words of an error from the main process, without the name of the call that Electron puts before them. */
const reason = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '\w+': (Error: )?/, "");

/** Change how the task in front works, or the next one when none is. */
export async function configure(patch: { model?: string; effort?: Effort; mode?: Mode }): Promise<void> {
  const id = state.open ?? spare?.id;
  if (!id) return;
  set({ trouble: "" });
  try {
    const next = (await window.studio.ask(id, { type: "set", ...patch })) as unknown as AgentState;
    if (taskOf(id)) change(id, (t) => ({ ...t, state: next }));
    else set({ fresh: next });
  } catch (e) {
    set({ trouble: reason(e) });
  }
}

export async function loadModels(): Promise<void> {
  const id = state.open ?? spare?.id;
  if (!id) return;
  try {
    const { models } = await window.studio.ask(id, { type: "models" });
    if (Array.isArray(models)) set({ models: models as ModelEntry[] });
  } catch (e) {
    set({ trouble: reason(e) });
  }
}

export const interrupt = (): void => {
  if (state.open) window.studio.send(state.open, { type: "interrupt" });
};

export function approve(task: string, ask: Ask, allow: boolean): void {
  window.studio.send(task, { type: "approve", id: ask.id, allow });
  change(task, (t) => ({ ...t, thread: answered(t.thread, ask.id) }));
}

/** Answers per question, or null to let the agent decide. */
export function answer(task: string, ask: Ask, answers: string[][] | null): void {
  window.studio.send(task, { type: "answer", id: ask.id, ...(answers ? { answers } : {}) });
  change(task, (t) => ({ ...t, thread: answered(t.thread, ask.id) }));
}

export async function review(): Promise<void> {
  const project = front(state)?.project;
  if (project) set({ review: await window.studio.changes(project) });
}

export const closeReview = (): void => set({ review: null });
export const toggleSide = (): void => set({ side: !state.side });
export const toggleSettings = (): void => set({ settings: !state.settings, review: null });
