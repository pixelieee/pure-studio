// The processes of the agent: one for each task in use, one kept ready for the next, and rest for those not in front. Also what they answer when asked: their state, their numbers, the saved conversations.
import type { AgentState, SessionMeta } from "../../shared/protocol.ts";
import { plainName } from "../parts/exact.ts";
import { follow } from "./chosen.ts";
import { CLEARED, change, hasCommand, reason, restful, set, state, type Task, taskOf } from "./state.ts";

/**
 * A process with no conversation yet, kept so the first message does not wait for a start, and to list sessions.
 * Before there is a project it runs in the app's own folder, to be given a key.
 */
export let spare: Ready | null = null;

export interface Ready {
  id: string;
  project: string;
  /** Throws when it could not be started. */
  started: Promise<void>;
  /** What it says of itself first; null when it says nothing. */
  first: Promise<AgentState | null>;
}

let count = 0;

export const nextId = (): string => `t${++count}`;

export async function warm(project: string): Promise<void> {
  follow();
  if (spare?.project === project) return;
  const old = spare;
  const id = nextId();
  const started = window.studio.start(id, project);
  const mine: Ready = { id, project, started, first: started.then(() => beginning(id)).catch(() => null) };
  spare = mine;
  if (old) void window.studio.stop(old.id);
  // What was remembered in another project can't be undone from this one.
  const { gone } = state;
  set({ fresh: null, ...(gone?.kind === "memory" && gone.project !== project && { gone: null }) });
  try {
    await mine.started;
  } catch {
    return lost(mine.id); // who wants to send something tries again, and is told
  }
  if (project) void list(mine.id, project);
  for (const p of state.boot?.settings.projects ?? []) if (p !== project && !state.saved[p]) void list(mine.id, p, true);
  const fresh = await mine.first;
  if (fresh && spare === mine) set({ fresh });
  void probe(mine.id);
  set({ asked: true });
}

/** A new process, with what the user lets every new task do. This goes out before anything they send. */
async function beginning(id: string): Promise<AgentState> {
  const mode = state.boot?.settings.mode ?? "ask";
  return mode === "ask" ? stateOf(id) : ask(id, { type: "set", mode }).catch(() => stateOf(id));
}

/** Whether this pure knows `compact`: one with no conversation has nothing to summarize, and says so when it does. */
async function probe(id: string): Promise<void> {
  if (state.packs || taskOf(id)) return;
  const why = await window.studio.ask(id, { type: "compact" }).then(() => "", reason);
  if (why === "nothing to compact yet") set({ packs: true });
}

/** Sessions of tasks that this window had open and put away. */
export const closedHere = new Set<string>();

/** What pure has saved in a project; null when it can't say, as one from before `sessions`, or the agent of another maker. */
async function own(id: string, project: string, elsewhere: boolean): Promise<SessionMeta[] | null> {
  try {
    const { sessions, cwd } = await window.studio.ask(id, { type: "sessions", ...(elsewhere && { cwd: project }) });
    // Without `cwd` in its answer it can only list its own project.
    return Array.isArray(sessions) && (cwd || !elsewhere) ? sessions : null;
  } catch {
    return null;
  }
}

/** Read the saved conversations of a project. When nobody can say, the sidebar shows this window's tasks only. */
export async function list(id: string, project: string, elsewhere = false): Promise<void> {
  const [mine, theirs] = await Promise.all([own(id, project, elsewhere), window.studio.guestTasks(project).catch(() => [])]);
  if (!mine && !theirs.length) return;
  const before = state.saved[project] ?? [];
  const now = [...(mine ?? before.filter((s) => !s.agent)), ...theirs].map((s) => ({ ...s, title: plainName(s.title) }));
  // A list may be from before this window closed a task: without it, or with an earlier name.
  const closed = before.filter((s) => closedHere.has(s.id) && !now.some((n) => n.id === s.id && n.updated > s.updated));
  const others = now.filter((n) => !closed.some((s) => s.id === n.id));
  set({ saved: { ...state.saved, [project]: [...closed, ...others].sort((a, b) => b.updated - a.updated) } });
}

/** Tasks at rest whose process stays, besides the one in front; each takes about 90 MB. */
const KEPT = 2;

/** The tasks by when they were last in front, the latest first. */
export let recent: string[] = [];

/** Processes we asked to end, until they have. */
export const resting = new Map<string, Promise<void>>();

/** Tasks that ran when a key or an extension was changed: their process has the old one until it starts again. */
export const outdated = new Set<string>();

/** Processes on their way back. */
const waking = new Map<string, Promise<void>>();

/** End the processes of tasks that rest and are saved, but for the last few. */
export function settle(): void {
  // One that can't open a conversation again keeps its process.
  const idle = recent
    .map(taskOf)
    .filter((t) => t?.live && t.id !== state.open && restful(t) && !hasCommand(t) && t.state?.guest?.reopens !== false) as Task[];
  idle.slice(KEPT).forEach(rest);
}

export function rest({ id }: Task): void {
  change(id, (t) => ({ ...t, live: false }));
  resting.set(id, window.studio.stop(id));
}

/** Something was changed that a process reads when it starts: each task takes it in with its next message. */
export function renew(): void {
  for (const t of state.tasks)
    if (t.guest) continue;
    else if (t.live && restful(t) && !hasCommand(t)) rest(t);
    else if (t.live) outdated.add(t.id);
}

/** As `renew`, and the process that waits for the next task begins anew too: it was told of this when it started. */
export function renewAll(): void {
  renew();
  if (!spare) return;
  const { id, project } = spare;
  spare = null;
  void window.studio.stop(id);
  void warm(project);
}

export function bringUp(id: string, worker = ""): void {
  recent = [id, ...recent.filter((r) => r !== id)];
  set({ open: id, worker, opening: "", settings: null, ...CLEARED });
  settle();
}

export const ask = async (id: string, message: Record<string, unknown>) => (await window.studio.ask(id, message)) as unknown as AgentState;

export const stateOf = (id: string) => ask(id, { type: "state" });

/** New tasks that still go by their first message, with the times a name may yet be asked for. */
export const nameless = new Map<string, number>();

export async function refresh(id: string): Promise<void> {
  try {
    const s = await stateOf(id);
    // Before it has a name the agent calls it by its whole first message, also by what is quoted there.
    change(id, (t) => ({ ...t, state: sized(t.state, s), title: nameless.has(id) ? t.title : plainName(s.title) || t.title }));
    if (s.contextWindow === null) void measure(id);
  } catch {}
}

/** A process that read no model lists yet does not know the size of the window; it is the one we knew for the same model. */
export const sized = (before: AgentState | null, now: AgentState): AgentState =>
  now.contextWindow === null && before?.model === now.model && before.provider === now.provider
    ? { ...now, contextWindow: before.contextWindow }
    : now;

/** Tasks whose numbers are being read; true when they changed again meanwhile. */
const measuring = new Map<string, boolean>();

/** Tasks that were asked for the model lists, once each: these tell the size of the window. */
const listed = new Set<string>();

/** Read what the conversation has used, one request at a time however fast the steps come. */
export async function measure(id: string): Promise<void> {
  if (!taskOf(id)) return;
  if (measuring.has(id)) return void measuring.set(id, true);
  do {
    measuring.set(id, false);
    try {
      const s = await stateOf(id);
      change(id, (t) => ({ ...t, state: t.state && { ...sized(t.state, s), title: t.state.title } }));
      if (s.stats?.context && !taskOf(id)?.state?.contextWindow && !listed.has(id)) {
        listed.add(id);
        await window.studio.ask(id, { type: "models" });
        measuring.set(id, true);
      }
    } catch {}
  } while (measuring.get(id));
  measuring.delete(id);
}

/** Make sure that a task has its process, with its saved conversation and the choices made for it. */
export function awake(task: Task): Promise<void> {
  if (task.live && !task.thread.running && !hasCommand(task) && outdated.delete(task.id)) rest(task);
  else if (task.live) return Promise.resolve();
  const revive = async () => {
    await resting.get(task.id);
    await window.studio.start(task.id, task.project, false, task.guest?.id);
    const s = task.state;
    // It never had a process.
    if (!s) {
      const fresh = await (task.guest ? stateOf(task.id) : beginning(task.id));
      change(task.id, (t) => ({ ...t, state: fresh }));
    }
    // One that died before it took in the first message has saved nothing: the task begins again.
    const saved = task.thread.items.some((i) => i.kind === "user" && !i.unsent);
    if (s?.session && saved) await ask(task.id, { type: "open", id: s.session });
    if (s) {
      // Without a service it takes the one that is chosen now.
      const chosen = s.provider && s.model ? { model: `${s.provider}/${s.model}`, effort: s.effort } : null;
      const swarm = s.swarm ? { swarm: true } : {}; // opening a conversation turned it off
      // A mode of its own that the window has no word for can't be set again: it begins with asking.
      const mode = s.guest && !s.guest.modes.includes(s.mode) ? {} : { mode: s.mode };
      const now = await ask(task.id, { type: "set", ...chosen, ...mode, ...swarm });
      if (!saved || !chosen) change(task.id, (t) => ({ ...t, state: sized(t.state, now) }));
    }
    change(task.id, (t) => ({ ...t, live: true }));
  };
  const waiting = waking.get(task.id) ?? revive().finally(() => waking.delete(task.id));
  waking.set(task.id, waiting);
  return waiting;
}

/** The process kept ready, for a new task. The caller warms the next. */
export function take(): Ready {
  const mine = ready();
  lost(mine.id);
  return mine;
}

/** The user points at a saved conversation of `project`: the process waits there. The page of a new task keeps the one it has. */
export function expect(project: string): void {
  if (state.open && spare?.project !== project) void warm(project);
}

/** The waiting process for a saved conversation of `project`, which then need not start one; null when none waits there. */
export async function takeFor(project: string): Promise<string | null> {
  if (spare?.project !== project) return null;
  const mine = spare;
  lost(mine.id);
  try {
    await mine.started;
    await mine.first;
    // It was told what a new task may do; an old one asks.
    if ((state.boot?.settings.mode ?? "ask") !== "ask") await ask(mine.id, { type: "set", mode: "ask" });
    return mine.id;
  } catch {
    void window.studio.stop(mine.id);
    return null;
  }
}

function ready(): Ready {
  const project = state.project ?? "";
  if (spare?.project !== project) void warm(project);
  return spare!;
}

/** A process is gone, or belongs to a task now. */
export const lost = (id: string): void => {
  if (spare?.id === id) spare = null;
};

/** The process that waits for the next task, for what concerns no task in particular. */
export async function atHand(): Promise<string> {
  const { id, started } = ready();
  await started;
  return id;
}

/** Ask what concerns no task in particular. */
export const askAgent = async (message: Record<string, unknown>): Promise<Record<string, unknown>> =>
  window.studio.ask(await atHand(), message);
