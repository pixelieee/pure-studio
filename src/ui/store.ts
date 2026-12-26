// The window's state and everything that changes it. Components read it with useStore and call these functions.
import { useSyncExternalStore } from "react";
import { type Boot, type Bridge, type FileChange, type Settings, SIZES, type TaskNews } from "../shared/bridge.ts";
import type { Config, ConfigPatch } from "../shared/config.ts";
import type {
  AgentEvent,
  AgentLine,
  AgentState,
  Effort,
  Mode,
  ModelEntry,
  ProviderEntry,
  SessionMeta,
  SkillEntry,
} from "../shared/protocol.ts";
import { asked, leftOver, replied, unanswered } from "./asides.ts";
import { allCommitted, type Hint, hintFor } from "./hints.ts";
import type { Note } from "./notes.ts";
import { noticeOf } from "./notices.ts";
import { forAgent, MOST, picturesOf } from "./pictures.ts";
import { withQuotes } from "./quotes.ts";
import { ALONE, follow, halted, received, type Swarm, sending } from "./swarm.ts";
import { type Ask, answered, apply, changed, EMPTY, ended, sent, type Thread } from "./thread.ts";
import { fullness, type Packed } from "./tokens.ts";
import { follow as followed, type Place, step, type Trail } from "./trail.ts";
import { fold, look, type Tree, UNOPENED } from "./tree.ts";
import { langOf, translator, type Word } from "./words.ts";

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
  swarm: Swarm;
  state: AgentState | null;
  /** Its process runs. */
  live: boolean;
  /** It finished while another task was in front. */
  unread: boolean;
  draft: string;
  /** Words of the conversation that go out with the next message. */
  quotes: string[];
  /** Pictures that go out with it, as data URLs. */
  pictures: string[];
  /** What it changed since it was opened here; null where that can't be told. */
  files: FileChange[] | null;
  /** The tab of the pane that was used last with it. */
  tab?: Tab;
  /** What the pane shows of the project's files. */
  tree: Tree;
  /** Its conversation is being summarized, to make room. */
  packing?: boolean;
  /** What the last summary left. */
  packed?: Packed;
  /** The key, the model or the conversation was changed since it failed. */
  mended?: boolean;
  /** Comments on lines of its changes, until they are sent. */
  notes?: Note[];
  /** What to propose at its end; once in its life. */
  hint?: Hint;
}

/** What the pane beside a task can show. */
export type Tab = "changes" | "files" | "terminal" | "crew";

/** The changes in the pane: what this task changed, or everything that is not committed. */
export interface Pane {
  of: "task" | "all";
  files: FileChange[];
}

export type Page = "general" | "keys" | "archived" | "models" | "access" | "conversation" | "instructions" | "skills" | "servers" | "hooks";

/** What came of the last thing the user did with the changes of a project. */
export interface After {
  project: string;
  /** What is still being done. */
  working?: Word;
  /** The branch of a commit, or with `loose` the commit itself. */
  committed?: { branch: string; loose?: true };
  /** An undo that can still be taken back, and how many files it was. */
  undone?: { back: string; count: number };
  /** `output`: what git or a hook said, line by line. */
  trouble?: { word: Word; detail?: string; output?: string } | undefined;
}

export interface State {
  boot: Boot | null;
  tasks: Task[];
  /** The task in front, or null for the new-task page. */
  open: string | null;
  /** The saved session that is on its way to the front; "" when none is. */
  opening: string;
  /** The project the next task starts in. */
  project: string | null;
  /** Saved sessions by project, newest first. */
  saved: Record<string, SessionMeta[]>;
  /** The task whose name is being changed. */
  naming: string;
  draft: string;
  pictures: string[];
  /** What the next new task starts with, as its waiting process says. Null with an agent that can't tell. */
  fresh: AgentState | null;
  /** Whether a first process has answered, or cannot. */
  asked: boolean;
  /** Every model that can be chosen; null until a menu asked for them. */
  models: ModelEntry[] | null;
  /** The model services, for the settings page; null until it asked for them. */
  providers: ProviderEntry[] | null;
  /** The agent's own settings, for the settings page; null with an agent that cannot tell them. */
  config: Config | null;
  /** The file that they are in; "" while that is not known. */
  configFile: string;
  /** Why the last thing the user asked for did not happen. */
  trouble: string;
  side: boolean;
  /** The settings page shown instead of a task, or null. */
  settings: Page | null;
  /** The row of that page that was searched for, until it is on screen. */
  sought: string;
  /** The tab of the pane beside the task in front; null while the pane is closed. */
  tab: Tab | null;
  /** The changes as last read; null before that. */
  review: Pane | null;
  /** The workers of the task in front are shown beside it; "" shows them all, a name one of them. */
  crew: string | null;
  /** The search box is open. */
  finding: boolean;
  /** Where the user has been, for going back and forward. */
  trail: Trail;
  /** The session archived a moment ago, while that can be taken back at once. */
  gone: { session: string; title: string } | null;
  /** The skills of one place (see `placeOf`), as last read. */
  skills: { of: string; list: SkillEntry[] } | null;
  /** This pure can summarize a conversation when it is asked to. */
  packs: boolean;
  after: After | null;
}

let state: State = {
  boot: null,
  tasks: [],
  open: null,
  opening: "",
  project: null,
  saved: {},
  naming: "",
  pictures: [],
  draft: "",
  fresh: null,
  asked: false,
  models: null,
  providers: null,
  config: null,
  configFile: "",
  trouble: "",
  side: true,
  settings: null,
  sought: "",
  tab: null,
  review: null,
  crew: null,
  finding: false,
  trail: { past: [], here: { open: null, project: null, settings: null }, next: [] },
  gone: null,
  skills: null,
  packs: false,
  after: null,
};
/** No pane, and nothing left of what it showed. */
const CLOSED = { tab: null, review: null, crew: null } as const;
const listeners = new Set<() => void>();
export const set = (change: Partial<State>): void => {
  state = { ...state, ...change };
  const { open, project, settings } = state;
  state.trail = followed(state.trail, { open, project, settings });
  for (const l of listeners) l();
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
/** The state at this moment, for what is not drawn. */
export const now = (): State => state;
export const useStore = (): State => useSyncExternalStore(subscribe, () => state);

export const change = (id: string, f: (t: Task) => Task) => set({ tasks: state.tasks.map((t) => (t.id === id ? f(t) : t)) });
export const front = (s: State): Task | undefined => s.tasks.find((t) => t.id === s.open);
/** The project of the task in front. Its reader is drawn again only when that is another one. */
export const useProject = (): string | undefined => useSyncExternalStore(subscribe, () => front(state)?.project);
const taskOf = (id: string) => state.tasks.find((t) => t.id === id);

/**
 * A process with no conversation yet, kept so the first message does not wait for a start, and to list sessions.
 * Before there is a project it runs in the app's own folder, to be given a key.
 */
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
  if (project) void list(mine.id, project);
  for (const p of state.boot?.settings.projects ?? []) if (p !== project && !state.saved[p]) void list(mine.id, p, true);
  try {
    const fresh = await beginning(mine.id);
    if (spare === mine) set({ fresh });
  } catch {}
  void probe(mine.id);
  set({ asked: true });
}

/** A new process, with what the user lets every new task do. This goes out before anything they send. */
async function beginning(id: string): Promise<AgentState> {
  const mode = state.boot?.settings.mode ?? "ask";
  return mode === "ask" ? stateOf(id) : ask(id, { type: "set", mode }).catch(() => stateOf(id));
}

/** Draw everything one size larger or smaller. */
export function resize(by: 1 | -1): void {
  const size = SIZES[SIZES.indexOf(state.boot?.settings.size ?? 1) + by];
  if (size) save({ size });
}

/** What new tasks may do unasked; the one that is being written follows. */
export function setDefaultMode(mode: Mode): void {
  save({ mode });
  if (spare)
    void ask(spare.id, { type: "set", mode }).then(
      (fresh) => set({ fresh }),
      () => {},
    );
}

/** Whether this pure knows `compact`: one with no conversation has nothing to summarize, and says so when it does. */
async function probe(id: string): Promise<void> {
  if (state.packs || taskOf(id)) return;
  const why = await window.studio.ask(id, { type: "compact" }).then(() => "", reason);
  if (why === "nothing to compact yet") set({ packs: true });
}

/** Sessions of tasks that this window had open and put away. */
const closedHere = new Set<string>();

/** An agent from before `sessions` answers with an error; the sidebar then shows this window's tasks only. */
async function list(id: string, project: string, elsewhere = false): Promise<void> {
  try {
    const { sessions, cwd } = await window.studio.ask(id, { type: "sessions", ...(elsewhere && { cwd: project }) });
    // Without `cwd` in its answer it can only list its own project.
    if (!Array.isArray(sessions) || (!cwd && elsewhere)) return;
    const now = sessions as SessionMeta[];
    // A list may be from before this window closed a task: without it, or with an earlier name.
    const closed = (state.saved[project] ?? []).filter(
      (s) => closedHere.has(s.id) && !now.some((n) => n.id === s.id && n.updated > s.updated),
    );
    const others = now.filter((n) => !closed.some((s) => s.id === n.id));
    set({ saved: { ...state.saved, [project]: [...closed, ...others].sort((a, b) => b.updated - a.updated) } });
  } catch {}
}

export async function begin(): Promise<void> {
  window.studio.onNews(onNews);
  window.studio.onCalled((task) => taskOf(task) && show(task));
  const boot = await window.studio.boot();
  const project = boot.settings.projects[0] ?? null;
  set({ boot, project });
  if (!boot.problem) await warm(project ?? "");
}

function onNews(news: TaskNews[]): void {
  for (const n of news) {
    if (n.task === spare?.id && n.ended !== undefined) spare = null;
    const before = taskOf(n.task);
    if (!before) continue;
    // We ended it ourselves; it may be running again by now.
    const ending = resting.has(n.task) && resting.delete(n.task) ? undefined : n.ended;
    change(n.task, (t) => {
      const thread = apply(t.thread, n.lines);
      const finished = t.thread.running && !thread.running;
      return {
        ...t,
        thread: ending === undefined ? thread : ended(thread, ending),
        swarm: ending === undefined ? follow(t.swarm, n.lines) : halted(follow(t.swarm, n.lines), Date.now()),
        live: ending === undefined && t.live,
        unread: t.unread || (finished && state.open !== t.id),
      };
    });
    // What was mended before this failure did not help.
    if (before.thread.running && !taskOf(n.task)!.thread.running) change(n.task, (t) => ({ ...t, mended: outdated.has(t.id) }));
    const after = taskOf(n.task)!;
    // A step ends with its result, and the numbers are those of the request before it.
    if (after.live && n.lines.some((l) => l.kind === "event" && l.agent === "agent" && l.event.type === "tool_result"))
      void measure(n.task);
    const notice = noticeOf(before.thread, after.thread);
    const t = translator(langOf(state.boot));
    if (notice)
      window.studio.notify(n.task, notice.about, `${t(notice.what)} · ${after.title}`, notice.says ? t(notice.says) : notice.detail);
    // Its first message is in, so it is saved.
    if (after.live && n.lines.some((l) => l.kind === "event" && l.event.type === "user")) {
      // Known at once: should the process die now, the conversation can still be opened.
      const known = after.state?.session ? Promise.resolve() : refresh(n.task);
      void known.then(() => christen(n.task));
    }
    if (before.thread.running && !after.thread.running) {
      const told = tell(n.task);
      if (after.live) {
        void refresh(n.task).then(() => {
          void told.then(() => suggest(n.task));
          void christen(n.task).then(() => list(n.task, after.project));
          settle();
        });
      }
    }
  }
}

/** New tasks that still go by their first message, with the times a name may yet be asked for. */
const nameless = new Map<string, number>();

/** Ask the agent for a short name: once when the task is saved, and again after its first turn if that failed. The user's own name stays. */
async function christen(id: string): Promise<void> {
  const tries = nameless.get(id);
  const session = taskOf(id)?.state?.session;
  if (!tries || !session) return;
  nameless.set(id, 0); // not twice at a time
  try {
    const { title } = (await window.studio.ask(id, { type: "name" })) as { title?: unknown };
    if (nameless.has(id) && typeof title === "string" && title) change(id, (t) => ({ ...t, title }));
    nameless.delete(id);
  } catch {
    // An older pure, or a model that gave none: the first message stays.
    if (!nameless.has(id)) return;
    nameless.set(id, tries - 1);
    if (!taskOf(id)?.thread.running) await christen(id); // its first turn is over already
  }
}

/** The project before a task's first message, and before its latest one. */
const marks = new Map<string, { first: Promise<string>; latest: Promise<string> }>();

/** Remember the project before a message goes out. It does not wait: the model needs longer than git. */
function mark({ id, project }: { id: string; project: string }): void {
  if (state.after?.project === project && !state.after.working) set({ after: null });
  const latest = window.studio.mark(project).catch(() => "");
  marks.set(id, { first: marks.get(id)?.first ?? latest, latest });
}

/** The mark that the changes of a task count from, or "". */
export const firstMark = async (id: string): Promise<string> => (await marks.get(id)?.first) ?? "";

/** Whether a task works in a project, so that its files are not to be touched. */
export const busy = (s: State, project: string): boolean => s.tasks.some((t) => t.project === project && t.thread.running);

/** Read the changes of a project again, after the user wrote to it. */
export async function reread(project: string): Promise<void> {
  const again = state.tasks.filter((t) => t.project === project && t.files);
  const task = front(state);
  await Promise.all([
    ...(task?.project === project && state.review ? [load(task, wanted)] : []),
    ...again.map(async ({ id }) => {
      const first = await firstMark(id);
      if (!first) return;
      const files = await window.studio.changes(project, first);
      change(id, (t) => ({ ...t, files }));
    }),
  ]);
}

/** Say at the end of a turn what it changed. */
async function tell(id: string): Promise<void> {
  const task = taskOf(id);
  const mine = marks.get(id);
  if (!task || !mine) return;
  const [first, latest] = await Promise.all([mine.first, mine.latest]);
  if (!first || !latest) return;
  const end = task.thread.items.findLast((i) => i.kind === "end");
  let [last, files]: FileChange[][] = [[], []];
  try {
    last = await window.studio.changes(task.project, latest);
    files = first === latest ? last : await window.studio.changes(task.project, first);
  } catch {
    return; // the folder is gone, or git gave up on it: the turn ends without a list
  }
  change(id, (t) => ({ ...t, files, thread: end && last.length ? changed(t.thread, end.id, last) : t.thread }));
  if (state.review && state.open === id) await load(task, wanted);
}

/** Propose to put a task away or to go on in a new one, when there is a reason and it was not proposed before. */
export async function suggest(id: string): Promise<void> {
  const allowed = (task = taskOf(id)): task is Task => {
    const { hints = false, hinted = [] } = state.boot?.settings ?? {};
    return !!task?.state?.session && hints && !task.hint && !hinted.includes(task.state.session) && restful(task);
  };
  const before = taskOf(id);
  if (!allowed(before)) return;
  // Nothing is asked of git for a task that changed nothing.
  const open = before.files?.length ? await window.studio.changes(before.project).catch(() => null) : null;
  const task = taskOf(id); // it may have gone on meanwhile
  if (!allowed(task)) return;
  const committed = !!open && allCommitted(task.files, open);
  const hint = hintFor(task.thread, { committed, percent: fullness(task.state, task.packed)?.percent ?? 0 });
  if (!hint) return;
  change(id, (t) => ({ ...t, hint }));
  save({ hinted: [...state.boot!.settings.hinted, task.state!.session!] });
}

export function noHints(): void {
  save({ hints: false });
  set({ tasks: state.tasks.map(({ hint: _, ...t }) => t) });
}

/** Tasks at rest whose process stays, besides the one in front; each takes about 90 MB. */
const KEPT = 2;
/** The tasks by when they were last in front, the latest first. */
let recent: string[] = [];
/** Processes we asked to end, until they have. */
const resting = new Map<string, Promise<void>>();
/** Tasks that ran when a key was changed: their process has the old one until it starts again. */
const outdated = new Set<string>();
/** Processes on their way back. */
const waking = new Map<string, Promise<void>>();

/** End the processes of tasks that rest and are saved, but for the last few. */
function settle(): void {
  const idle = recent.map(taskOf).filter((t) => t?.live && t.id !== state.open && restful(t)) as Task[];
  idle.slice(KEPT).forEach(rest);
}

function rest({ id }: Task): void {
  change(id, (t) => ({ ...t, live: false }));
  resting.set(id, window.studio.stop(id));
}

function bringUp(id: string): void {
  recent = [id, ...recent.filter((r) => r !== id)];
  set({ open: id, opening: "", settings: null, ...CLOSED });
  settle();
}

const ask = async (id: string, message: Record<string, unknown>) => (await window.studio.ask(id, message)) as unknown as AgentState;
const stateOf = (id: string) => ask(id, { type: "state" });

async function refresh(id: string): Promise<void> {
  try {
    const s = await stateOf(id);
    change(id, (t) => ({ ...t, state: sized(t.state, s), title: s.title || t.title }));
    if (s.contextWindow === null) void measure(id);
  } catch {}
}

/** A process that read no model lists yet does not know the size of the window; it is the one we knew for the same model. */
const sized = (before: AgentState | null, now: AgentState): AgentState =>
  now.contextWindow === null && before?.model === now.model && before.provider === now.provider
    ? { ...now, contextWindow: before.contextWindow }
    : now;

/** Tasks whose numbers are being read; true when they changed again meanwhile. */
const measuring = new Map<string, boolean>();
/** Tasks that were asked for the model lists, once each: these tell the size of the window. */
const listed = new Set<string>();

/** Read what the conversation has used, one request at a time however fast the steps come. */
async function measure(id: string): Promise<void> {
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

/** Summarize the conversation of a task, to make room in its context. */
export async function compact(id: string): Promise<void> {
  const task = taskOf(id);
  if (!task || !restful(task)) return;
  change(id, (t) => ({ ...t, packing: true }));
  set({ trouble: "" });
  try {
    await awake(task);
    const { after, state: s } = (await window.studio.ask(id, { type: "compact" })) as unknown as { after: number; state: AgentState };
    change(id, (t) => ({
      ...t,
      state: sized(t.state, s),
      ...(Number.isFinite(after) && { packed: { context: s.stats.context, after } }),
      mended: true,
    }));
  } catch (e) {
    set({ trouble: reason(e) });
  }
  change(id, (t) => ({ ...t, packing: false }));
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
  set({ open: null, opening: "", project, settings: null, ...CLOSED });
  if (project && !state.boot?.problem) void warm(project);
}

export function show(id: string): void {
  bringUp(id);
  change(id, (t) => ({ ...t, unread: false }));
}

/** Give a task another name, in the agent's own list too. */
export async function rename(id: string, name: string): Promise<void> {
  const task = taskOf(id);
  const title = name.replace(/\s+/g, " ").trim();
  if (!task || !title || title === task.title) return;
  nameless.delete(id);
  change(id, (t) => ({ ...t, title }));
  set({ trouble: "" });
  try {
    await awake(task);
    const s = await ask(id, { type: "rename", title });
    change(id, (t) => ({ ...t, state: s, title: s.title || title }));
    void list(id, task.project);
  } catch (e) {
    change(id, (t) => ({ ...t, title: task.title }));
    set({ trouble: reason(e) });
  }
}

/** Whether a task can be put away: it is saved, and nothing goes on in it. */
export const restful = (t: Task): boolean => !!t.state?.session && !t.thread.running && !t.packing;

const setArchived = (f: (ids: string[]) => string[]) => save({ archived: f(state.boot?.settings.archived ?? []) });

/** End what a task of this window has going, before it leaves the window. */
function end(task: Task): void {
  if (task.live) void window.studio.stop(task.id);
  window.studio.closeShell(task.id);
  marks.delete(task.id);
}

/** Put a session out of sight. The search still finds it, and opening it brings it back. */
export function archive(session: string, title: string): void {
  const task = state.tasks.find((t) => t.state?.session === session);
  if (task && !restful(task)) return;
  setArchived((ids) => [...ids.filter((i) => i !== session), session]);
  const gone = { session, title };
  set({ gone });
  setTimeout(() => state.gone === gone && set({ gone: null }), 8000);
  if (!task) return;
  end(task);
  closedHere.add(session);
  // Its last list may be older than its last message.
  const meta = { id: session, cwd: task.project, title, model: `${task.state?.provider}/${task.state?.model}`, updated: Date.now() };
  const others = (state.saved[task.project] ?? []).filter((s) => s.id !== session);
  set({ tasks: state.tasks.filter((t) => t !== task), saved: { ...state.saved, [task.project]: [meta, ...others] } });
  if (state.open === task.id) newTask(task.project);
}

/** Stand a session above the projects, or put it back among them. */
export function pin(session: string, on: boolean): void {
  const others = (state.boot?.settings.pinned ?? []).filter((i) => i !== session);
  save({ pinned: on ? [session, ...others] : others });
}

/** Whether a project can be removed: nothing runs in it. */
export const idle = (s: State, project: string): boolean => !s.tasks.some((t) => t.project === project && t.thread.running);

/** Take a project off the list, and its tasks out of the window. Its files and its saved tasks stay as they are. */
export function removeProject(path: string): void {
  if (!state.boot || !idle(state, path)) return;
  const mine = state.tasks.filter((t) => t.project === path);
  mine.forEach(end);
  const projects = state.boot.settings.projects.filter((p) => p !== path);
  const { [path]: _, ...saved } = state.saved;
  const next = state.project === path ? (projects[0] ?? null) : state.project;
  const inFront = mine.some((t) => t.id === state.open);
  set({ tasks: state.tasks.filter((t) => t.project !== path), saved, project: next });
  save({ projects });
  if (inFront) newTask(next);
  else if (spare?.project === path) void warm(next ?? "");
}

export const unread = (id: string): void => change(id, (t) => ({ ...t, unread: true }));

/** Let the user give a task another name, in the title bar; without an id, the one in front. */
export function startNaming(id?: string): void {
  if (id && state.open !== id) show(id);
  if (state.open) set({ naming: state.open });
}
export const doneNaming = (): void => set({ naming: "" });

export function bringBack(session: string): void {
  setArchived((ids) => ids.filter((i) => i !== session));
  set({ gone: null });
}

/** Go on with a saved session: a process of its own, and the conversation it saved. */
export async function openSaved(meta: SessionMeta, project: string): Promise<void> {
  const known = state.tasks.find((t) => t.state?.session === meta.id);
  if (known) return show(known.id);
  if (state.opening === meta.id) return;
  if (state.boot?.settings.archived.includes(meta.id)) bringBack(meta.id);
  const id = `t${++count}`;
  // A long one takes a moment: show at once that it comes.
  set({ opening: meta.id, open: null, settings: null, trouble: "", ...CLOSED });
  try {
    await window.studio.start(id, project);
    const { events, state: opened } = (await window.studio.ask(id, { type: "open", id: meta.id })) as unknown as {
      events: AgentEvent[];
      state: AgentState;
    };
    // It goes on with the model it had, where that still works.
    const same = meta.model === `${opened.provider}/${opened.model}`;
    const s = same ? opened : await ask(id, { type: "set", model: meta.model }).catch(() => opened);
    const lines = events.map((event): AgentLine => ({ kind: "event", agent: "agent", time: 0, event }));
    const thread = { ...apply(EMPTY, lines), running: false };
    // The user went elsewhere, and may have come back this way meanwhile.
    const wanted = state.opening === meta.id;
    if (state.tasks.some((t) => t.state?.session === meta.id)) return void window.studio.stop(id);
    set({
      tasks: [
        ...state.tasks,
        {
          id,
          project,
          title: meta.title,
          thread,
          swarm: ALONE,
          state: s,
          live: true,
          unread: false,
          draft: "",
          quotes: [],
          pictures: [],
          files: null,
          tree: UNOPENED,
        },
      ],
    });
    void measure(id);
    if (wanted) return show(id);
    recent.push(id);
    settle();
  } catch (e) {
    void window.studio.stop(id);
    if (state.opening !== meta.id) return;
    newTask(project);
    set({ trouble: reason(e) });
  }
}

export const type = (text: string): void => {
  if (state.open) change(state.open, (t) => ({ ...t, draft: text }));
  else set({ draft: text });
};

/** Take words of the task in front into its next message, once each. */
export const quote = (text: string): void => {
  if (state.open) change(state.open, (t) => ({ ...t, quotes: [...t.quotes.filter((q) => q !== text), text] }));
};
export const unquote = (i: number): void => {
  if (state.open) change(state.open, (t) => ({ ...t, quotes: t.quotes.toSpliced(i, 1) }));
};

/** Add pictures to the next message, of the task in front or of the new one; what is too many stays out. */
export async function addPictures(files: Iterable<File>): Promise<void> {
  const { open } = state;
  const more = await picturesOf(files);
  setPictures(open, (p) => [...p, ...more].slice(0, MOST));
}
export const dropPicture = (i: number): void => setPictures(state.open, (p) => p.toSpliced(i, 1));

function setPictures(id: string | null, f: (p: string[]) => string[]): void {
  if (id) change(id, (t) => ({ ...t, pictures: f(t.pictures) }));
  else set({ pictures: f(state.pictures) });
}

/** Send what is typed: to the task in front, or as the first message of a new one. */
export async function submit(): Promise<void> {
  const now = front(state);
  if (now && /^\/btw(\s|$)/.test(now.draft)) return askBeside(now);
  const words = (now ? now.draft : state.draft).trim();
  const quotes = now?.quotes ?? [];
  const text = withQuotes(quotes, words);
  const pictures = now ? now.pictures : state.pictures;
  if (!text && !pictures.length) return;
  if (now) {
    const { draft, quotes } = now;
    return say(now, text, pictures, { draft: "", quotes: [], pictures: [] }, { draft, quotes, pictures: now.pictures });
  }
  set({ trouble: "" });
  const project = state.project;
  if (!project) return;
  if (spare?.project !== project) await warm(project);
  const id = spare!.id;
  mark({ id, project });
  nameless.set(id, 2);
  const { fresh } = state;
  spare = null;
  const title = text.replace(/\s+/g, " ").slice(0, 80) || "…";
  set({
    draft: "",
    pictures: [],
    tasks: [
      ...state.tasks,
      {
        id,
        project,
        title,
        thread: sent(EMPTY, text),
        swarm: ALONE,
        state: fresh,
        live: true,
        unread: false,
        draft: "",
        quotes: [],
        pictures: [],
        files: null,
        tree: UNOPENED,
      },
    ],
  });
  bringUp(id);
  window.studio.send(id, { type: "prompt", content: text, ...forAgent(pictures) });
}

/** Say something to a task, whether it runs or not. `gone`: the task without what is sent; `back`: with it again, when that failed. */
export async function say(task: Task, text: string, pictures: readonly string[], gone: Partial<Task>, back: Partial<Task>): Promise<void> {
  set({ trouble: "" });
  if (task.thread.running && !silent && state.boot?.settings.meanwhile !== "queue") return interject(task, text, pictures, gone);
  if (!task.thread.running) mark(task);
  change(task.id, (t) => ({ ...t, ...gone, thread: sent(t.thread, text) }));
  try {
    await awake(task);
    window.studio.send(task.id, { type: "prompt", content: text, ...forAgent(pictures) });
  } catch (e) {
    change(task.id, (t) => ({ ...t, ...back, thread: ended(t.thread, reason(e)) }));
  }
}

/**
 * Let a task that failed go on. What the user said and every finished step are in its conversation already, so that
 * sending the message again would say it twice: the agent is told to continue. What is being typed stays.
 */
export async function goOn(id: string): Promise<void> {
  const task = taskOf(id);
  if (task && restful(task)) await say(task, translator(langOf(state.boot))("继续"), [], {}, {});
}

/** This agent is from before `aside`: a message sent while it works waits its turn. */
let silent = false;
let asideCount = 0;

/** Send a message while a task runs: it is answered at once, and the task gets it too. */
async function interject(task: Task, text: string, pictures: readonly string[], gone: Partial<Task>): Promise<void> {
  const mine = ++asideCount;
  change(task.id, (t) => ({ ...t, ...gone, thread: asked(t.thread, mine, text) }));
  try {
    await awake(task);
    const reply = await window.studio.ask(task.id, { type: "aside", content: text, steer: true, ...forAgent(pictures) });
    // Stopped before the task got it: said and answered all the same.
    const take = reply.steered === false ? leftOver : replied;
    change(task.id, (t) => ({ ...t, thread: take(t.thread, mine, String(reply.text ?? "")) }));
  } catch (e) {
    const why = reason(e);
    const old = why.startsWith("unknown type");
    if (old) silent = true;
    const { thread } = taskOf(task.id) ?? {};
    if (!thread) return;
    // Without an answer the task has the message all the same, unless there was no task or no such request.
    const waits = thread.asides.some((a) => a.id === mine);
    const again = waits && (old || why === "nothing is running");
    if (again && !thread.running) mark(task);
    change(task.id, (t) => {
      const rest = unanswered(t.thread, mine);
      return { ...t, thread: waits ? sent(rest, text) : rest };
    });
    if (again) window.studio.send(task.id, { type: "prompt", content: text, ...forAgent(pictures) });
  }
}

/** Ask about the conversation without adding to it, while the task works or rests. */
async function askBeside(task: Task): Promise<void> {
  const { draft, quotes, pictures } = task;
  const words = draft.slice("/btw".length).trim();
  if (!words) return;
  const mine = ++asideCount;
  const text = withQuotes(quotes, words);
  change(task.id, (t) => ({ ...t, draft: "", quotes: [], pictures: [], thread: asked(t.thread, mine, text, true) }));
  try {
    await awake(task);
    const reply = await window.studio.ask(task.id, { type: "aside", content: text, ...forAgent(pictures) });
    if (typeof reply.text !== "string" || !reply.text) throw new Error(translator(langOf(state.boot))("没有回答"));
    const answer = reply.text;
    change(task.id, (t) => ({ ...t, thread: replied(t.thread, mine, answer) }));
  } catch (e) {
    // To be asked again, unless something else is being written by now.
    change(task.id, (t) => ({
      ...t,
      thread: unanswered(t.thread, mine),
      ...(!t.draft && !t.quotes.length && !t.pictures.length && { draft, quotes, pictures }),
    }));
    set({ trouble: reason(e) });
  }
}

/** Make sure that a task has its process, with its saved conversation and the choices made for it. */
function awake(task: Task): Promise<void> {
  if (task.live && !task.thread.running && outdated.delete(task.id)) rest(task);
  else if (task.live) return Promise.resolve();
  const revive = async () => {
    await resting.get(task.id);
    await window.studio.start(task.id, task.project);
    const s = task.state;
    if (s?.session) {
      await ask(task.id, { type: "open", id: s.session });
      const swarm = s.swarm ? { swarm: true } : {}; // opening a conversation turned it off
      if (s.provider && s.model)
        await ask(task.id, { type: "set", model: `${s.provider}/${s.model}`, effort: s.effort, mode: s.mode, ...swarm });
    }
    change(task.id, (t) => ({ ...t, live: true }));
  };
  const waiting = waking.get(task.id) ?? revive().finally(() => waking.delete(task.id));
  waking.set(task.id, waiting);
  return waiting;
}

/** The words of an error from the main process, without the name of the call that Electron puts before them. */
export const reason = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '\w+': (Error: )?/, "");

/** Change how the task in front works, or the next one when none is. */
export async function configure(patch: { model?: string; effort?: Effort; mode?: Mode; swarm?: boolean }): Promise<void> {
  const task = front(state);
  const id = task?.id ?? spare?.id;
  if (!id) return;
  set({ trouble: "" });
  try {
    if (task) await awake(task);
    const next = await ask(id, { type: "set", ...patch });
    if (taskOf(id)) change(id, (t) => ({ ...t, state: sized(t.state, next), mended: t.mended || !!patch.model }));
    else set({ fresh: next });
    if (next.contextWindow === null) void measure(id);
  } catch (e) {
    set({ trouble: reason(e) });
  }
}

export async function loadModels(): Promise<void> {
  const task = front(state);
  const id = task?.id ?? spare?.id;
  if (!id) return;
  try {
    if (task) await awake(task);
    const { models } = await window.studio.ask(id, { type: "models" });
    if (Array.isArray(models)) set({ models: models as ModelEntry[] });
  } catch (e) {
    set({ trouble: reason(e) });
  }
}

/** What the message box writes to: a task, or a project for the next one. */
export const placeOf = (s: State): string => s.open ?? s.project ?? "";

/** Read the skills of the process that the message box writes to. A pure that has no such request has none. */
export async function loadSkills(): Promise<void> {
  const of = placeOf(state);
  const task = front(state);
  const id = task?.id ?? spare?.id;
  if (!id) return;
  try {
    if (task) await awake(task);
    const { skills } = await window.studio.ask(id, { type: "skills" });
    if (!Array.isArray(skills)) return;
    const list = (skills as SkillEntry[]).filter((k) => typeof k?.name === "string" && typeof k.description === "string");
    set({ skills: { of, list } });
  } catch {}
}

/** The process that waits for the next task, for what concerns no task in particular. */
async function atHand(): Promise<string> {
  const project = state.project ?? "";
  if (spare?.project !== project) await warm(project);
  return spare!.id;
}

/** Ask what concerns no task in particular. */
export const askAgent = async (message: Record<string, unknown>): Promise<Record<string, unknown>> =>
  window.studio.ask(await atHand(), message);

/** The project that the settings speak about, and where the next task starts. */
export function aim(project: string): void {
  set({ project });
  void warm(project);
}

export async function loadConfig(): Promise<void> {
  try {
    const { settings, file } = await askAgent({ type: "settings" });
    set({ config: settings as Config, configFile: typeof file === "string" ? file : "" });
  } catch {
    set({ config: null, configFile: "" });
  }
}

/** Change the agent's own settings. It checks them, and says why when it refuses. */
export async function saveConfig(settings: ConfigPatch): Promise<void> {
  set({ trouble: "" });
  try {
    set({ config: (await askAgent({ type: "save_settings", settings })).settings as Config });
  } catch (e) {
    set({ trouble: reason(e) });
    return;
  }
  // The process that waits for the next task began with the old ones.
  if (typeof settings.effort === "string") await askAgent({ type: "set", effort: settings.effort }).then(fresh, () => {});
}
const fresh = (state: unknown): void => set({ fresh: state as AgentState });

/** The model that new tasks start with. */
export async function setNextModel({ provider, id }: ModelEntry): Promise<void> {
  await saveConfig({ provider, model: id });
  await askAgent({ type: "set", model: `${provider}/${id}` }).then(fresh, () => {});
}

export async function loadProviders(): Promise<void> {
  try {
    const { providers } = await window.studio.ask(await atHand(), { type: "providers" });
    if (Array.isArray(providers)) set({ providers: providers as ProviderEntry[] });
  } catch {}
}

export async function modelsOf(provider: string): Promise<ModelEntry[]> {
  const { models } = await window.studio.ask(await atHand(), { type: "models" });
  return Array.isArray(models) ? (models as ModelEntry[]).filter((m) => m.provider === provider) : [];
}

/** Set a service up and use it from now on. False: it is set up, but a model has to be chosen first. */
export async function setUp(service: { provider: string; key?: string; api?: string; baseURL?: string; model?: string }): Promise<boolean> {
  const id = await atHand();
  const fresh = await ask(id, { type: "setup", ...service, save: true }).catch(async (e) => {
    // It may have come half way, such as in use but not saved: show what is.
    set({ fresh: await stateOf(id).catch(() => state.fresh), models: null });
    await loadProviders();
    throw e;
  });
  set({ fresh, models: null });
  await loadProviders();
  // The other processes still have the old key; they read the new one when they start again.
  for (const t of state.tasks)
    if (t.live && restful(t)) rest(t);
    else if (t.live) outdated.add(t.id);
  set({ tasks: state.tasks.map((t) => ({ ...t, mended: true })) });
  return fresh.provider === service.provider;
}

export const interrupt = (): void => {
  if (state.open) window.studio.send(state.open, { type: "interrupt" });
};

/** Yes or no. `always` also allows what the ask's rule covers from now on; `reason` tells the agent why not. */
export function approve(task: string, ask: Ask, allow: boolean, more: { always?: true; reason?: string } = {}): void {
  window.studio.send(task, { type: "approve", id: ask.id, allow, ...more });
  change(task, (t) => ({ ...t, thread: answered(t.thread, ask.id) }));
  // Allowing all edits is a mode of its own: show it.
  if (more.always)
    void stateOf(task).then(
      (now) => change(task, (t) => ({ ...t, state: sized(t.state, now) })),
      () => {},
    );
}

/** Answers per question, or null to let the agent decide. */
export function answer(task: string, ask: Ask, answers: string[][] | null): void {
  window.studio.send(task, { type: "answer", id: ask.id, ...(answers ? { answers } : {}) });
  change(task, (t) => ({ ...t, thread: answered(t.thread, ask.id) }));
}

/** Open the changes. */
export async function review(of: Pane["of"] = front(state)?.files ? "task" : "all"): Promise<void> {
  const task = front(state);
  if (!task || state.settings) return;
  if (state.after?.trouble) set({ after: { ...state.after, trouble: undefined } });
  turnTo(task, "changes");
  await load(task, of);
}
/** Which changes were asked for last. Git may answer an earlier question later. */
let wanted: Pane["of"] = "all";
let loads = 0;
async function load({ id, project }: Task, of: Pane["of"]): Promise<void> {
  wanted = of;
  const mine = ++loads;
  const since = of === "task" ? await marks.get(id)?.first : undefined;
  try {
    const files = await window.studio.changes(project, since);
    if (mine === loads && state.open === id && !state.settings) set({ review: { of, files } });
  } catch (e) {
    if (mine === loads && state.open === id) set({ review: { of, files: [] }, trouble: reason(e) });
  }
  void suggest(id); // a commit in the pane reads the changes again
}

function turnTo(task: Task, tab: Tab, crew: string | null = null): void {
  change(task.id, (t) => ({ ...t, tab }));
  set({ tab, crew });
}
/** Open the pane beside the task in front: with this tab, or the one used last, or the workers where there are any. */
export function openTab(wanted?: Tab): void {
  const task = front(state);
  if (!task || state.settings) return;
  const crew = task.swarm.workers.length > 0;
  const last = wanted ?? task.tab ?? "crew";
  const tab = last === "crew" && !crew ? "changes" : last;
  if (tab === "changes") void review();
  else turnTo(task, tab, tab === "crew" ? "" : null);
}
export const closePane = (): void => set({ tab: null, crew: null });
export const togglePane = (): void => (state.tab ? closePane() : openTab());
/** Read a file of the project in the pane, by its path there; "" shows the tree. */
export function openFile(path: string): void {
  const task = front(state);
  if (!task) return;
  change(task.id, (t) => ({ ...t, tree: look(t.tree, path) }));
  openTab("files");
}
export const foldFolder = (id: string, folder: string): void => change(id, (t) => ({ ...t, tree: fold(t.tree, folder) }));

export const find = (): void => set({ finding: true });
export const closeFind = (): void => set({ finding: false });
/** Show the workers of a task beside it, or one of them by its name. */
export function openCrew(task: string, worker = ""): void {
  if (state.open !== task || state.settings) show(task);
  turnTo(taskOf(task)!, "crew", worker);
}
/** Send a worker a message while it works. Throws with the agent's words. */
export async function tellWorker(task: string, name: string, content: string): Promise<void> {
  change(task, (t) => ({ ...t, swarm: sending(t.swarm, name, content) }));
  try {
    await ask(task, { type: "steer_worker", name, content });
  } catch (e) {
    change(task, (t) => ({ ...t, swarm: received(t.swarm, name, content) }));
    throw new Error(reason(e));
  }
}
/** Stop a worker; done once its process has ended. Throws with the agent's words. */
export async function stopWorker(task: string, name: string): Promise<void> {
  await ask(task, { type: "stop_worker", name }).catch((e) => {
    throw new Error(reason(e));
  });
}
export const toggleSide = (): void => set({ side: !state.side });
const there = ({ open, project, settings }: Place): boolean =>
  !!settings || (open ? !!taskOf(open) : !!project && !!state.boot?.settings.projects.includes(project));
/** Whether there is a step to take that way. */
export const canGo = (s: State, way: "back" | "forward"): boolean => !!step(s.trail, way, there);
/** Go back to what filled the window before, or forward again. */
export function go(way: "back" | "forward"): void {
  const trail = step(state.trail, way, there);
  if (!trail) return;
  const { open, project, settings } = trail.here;
  set({ ...trail.here, trail, ...CLOSED });
  if (open && !settings) show(open);
  else if (!settings) newTask(project);
}
/** `row`: the one to lead to. */
export const openSettings = (page: Page = "general", row = ""): void => set({ settings: page, sought: row, opening: "", ...CLOSED });
/** The row that was searched for is on screen. */
export const sought = (): void => set({ sought: "" });
export const leaveSettings = (): void => set({ settings: null });
