// The tasks and projects of the sidebar: open, name, pin, put away and bring back.
import type { Proposal } from "../../../shared/bridge.ts";
import type { AgentEvent, AgentState, SessionMeta } from "../../../shared/protocol.ts";
import type { TaskUsage } from "../../../shared/usage.ts";
import { fullness } from "../../compose/tokens.ts";
import { type Kept, lastOf, linesOf, withWorkers } from "../../crew/before.ts";
import { ALONE, follow } from "../../crew/swarm.ts";
import { overhear } from "../../crew/talks.ts";
import type { Tab } from "../../pane/tabs.ts";
import { UNOPENED } from "../../pane/tree.ts";
import { plainName } from "../../parts/exact.ts";
import { stopLook } from "../../review/second-look.ts";
import { allCommitted, hintFor } from "../../talk/after/next-step.ts";
import { apply, EMPTY } from "../../talk/thread.ts";
import { ask, nextId, stateOf } from "../agents/calls.ts";
import { atHand, awake, bringUp, closedHere, list, measure, nameless, recent, settle, spare, takeFor, warm } from "../agents/processes.ts";
import { save } from "../settings.ts";
import { CLEARED, change, type Past, reason, restful, type State, set, state, type Task, taskOf } from "../state.ts";
import { forget, offerProject, offerTask } from "../undo.ts";
import { draftOf } from "./drafts.ts";
import { usedAt } from "./last-used.ts";
import { firstMark, markAgain, marks } from "./marks.ts";
import { paneBefore } from "./panes.ts";
import { withTimes } from "./times.ts";

/** Ask the agent for a short name: once when the task is saved, and again after its first turn if that failed. The user's own name stays. */
export async function christen(id: string): Promise<void> {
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
    const task = taskOf(id);
    // It gets none any more. The words of the user are better than what they are about, which stands before them.
    // The agent is asked what it has: the state known here may be from before the message.
    const its = tries === 1 ? await stateOf(id).catch(() => null) : null;
    if (task && its?.title?.startsWith(">")) await ask(id, { type: "rename", title: task.title }).catch(() => {});
    if (!task?.thread.running) await christen(id); // its first turn is over already
  }
}

/** Propose to put a task away or to go on in a new one, when there is a reason and it was not proposed before. */
export async function suggest(id: string): Promise<void> {
  const allowed = (task = taskOf(id)): task is Task => {
    const { hinted = [] } = state.boot?.settings ?? {};
    return !!task?.state?.session && !task.hint && !hinted.includes(task.state.session) && restful(task);
  };
  const before = taskOf(id);
  const wanted = state.boot?.settings.hints;
  if (!wanted || !allowed(before)) return;
  // Nothing is asked of git for a task that changed nothing.
  const first = wanted.tidy && before.files?.length ? await firstMark(id) : "";
  const ask = (since?: string) =>
    window.studio.changes(before.project, since).then(
      (seen) => seen.files,
      () => null,
    );
  // What it changed is read again: undone is not committed.
  const [mine, open] = first ? await Promise.all([ask(first), ask()]) : [null, null];
  const task = taskOf(id); // it may have gone on meanwhile
  if (!allowed(task)) return;
  const committed = !!open && allCommitted(mine, open);
  const hint = hintFor(task.thread, { committed, percent: wanted.long ? (fullness(task.state, task.packed)?.percent ?? 0) : 0 });
  if (!hint) return;
  change(id, (t) => ({ ...t, hint }));
  save({ hinted: [...state.boot!.settings.hinted, task.state!.session!] });
}

/** So often a kind of line is closed before it asks whether to go on with that kind. */
const ENOUGH = 2;

const dropHints = (which: (t: Task) => boolean): void =>
  set({
    tasks: state.tasks.map((t) => {
      if (!t.hint || !which(t)) return t;
      const { hint: _, ...rest } = t;
      return rest;
    }),
  });

/** The user closed the line of a task: this one goes, and one that was closed often asks before it does. */
export function waveHint({ id, hint }: Task): void {
  if (!hint) return;
  const { waved } = state.boot!.settings;
  const times = hint.asks ? 0 : waved[hint.kind] + 1; // whoever closes the question wants to keep them
  save({ waved: { ...waved, [hint.kind]: times } });
  if (times < ENOUGH) dropHints((t) => t.id === id);
  else change(id, (t) => ({ ...t, hint: { ...hint, asks: true } }));
}

/** No more lines of this kind, in any task. The settings bring them back. */
export function noHints(kind: Proposal): void {
  const { hints, waved } = state.boot!.settings;
  save({ hints: { ...hints, [kind]: false }, waved: { ...waved, [kind]: 0 } });
  dropHints((t) => t.hint?.kind === kind);
}

/** `folder`: one that was dropped here; without it the user is asked for one. */
export async function addProject(folder?: File): Promise<void> {
  const dir = await (folder ? window.studio.dropProject(folder) : window.studio.pickProject());
  if (!dir || !state.boot) return;
  const projects = [...new Set([dir, ...state.boot.settings.projects])];
  set({ boot: { ...state.boot, settings: { ...state.boot.settings, projects } } });
  newTask(dir);
}

/** Whether the folder of such a conversation is still there. */
export const stillThere = async (used: TaskUsage, days: number): Promise<boolean> =>
  !!(await window.studio.adoptTask(await atHand(), used.id, days, true));

/** Open a conversation from a folder that is no project yet: the folder becomes one. False when it is not there any more. */
export async function openElsewhere(used: TaskUsage, days: number): Promise<boolean> {
  const agent = await atHand();
  const dir = await window.studio.adoptTask(agent, used.id, days);
  if (!dir || !state.boot) return false;
  const projects = [...new Set([dir, ...state.boot.settings.projects])];
  set({ boot: { ...state.boot, settings: { ...state.boot.settings, projects } } });
  await list(agent, dir, true);
  const meta = state.saved[dir]?.find((s) => s.id === used.id);
  await openSaved(meta ?? { id: used.id, cwd: dir, title: used.title, model: "", updated: 0 }, dir);
  return true;
}

/** The next window starts where the work is now. */
const workIn = (project: string): void => {
  if (state.boot && state.boot.settings.last !== project) save({ last: project });
};

export function newTask(project = state.project): void {
  set({ open: null, opening: "", project, settings: null, ...CLEARED });
  if (!project) return;
  workIn(project);
  if (!state.boot?.problem) void warm(project);
}

/** `worker`: the one whose conversation is shown instead of the task's own. */
export function show(id: string, worker = ""): void {
  bringUp(id, worker);
  change(id, (t) => ({ ...t, unread: false }));
  workIn(taskOf(id)!.project);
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
    change(id, (t) => ({ ...t, state: s, title: plainName(s.title) || title }));
    void list(id, task.project);
  } catch (e) {
    change(id, (t) => ({ ...t, title: task.title }));
    set({ trouble: reason(e) });
  }
}

const setArchived = (f: (ids: string[]) => string[]) => save({ archived: f(state.boot?.settings.archived ?? []) });

/** End what runs in a tab, as it goes. */
export function endTab(tab: Tab): void {
  if (tab.kind === "terminal") window.studio.closeShell(tab.id);
  else if (tab.kind === "web") window.studio.actPage(tab.id, "close");
}

/** End what a task of this window has going, before it leaves the window. */
function end(task: Task): void {
  if (task.live) void window.studio.stop(task.id);
  stopLook(task);
  for (const tab of task.pane?.row ?? []) endTab(tab);
  marks.delete(task.id);
}

/** Put a session out of sight. The search still finds it, and opening it brings it back. */
export function archive(session: string, title: string): void {
  const task = state.tasks.find((t) => t.state?.session === session);
  if (task && !restful(task)) return;
  setArchived((ids) => [...ids.filter((i) => i !== session), session]);
  offerTask(session, title);
  if (!task) return;
  end(task);
  closedHere.add(session);
  // Its last list may be older than its last message.
  const listed = state.saved[task.project]?.find((s) => s.id === session);
  const updated = usedAt(task.thread, listed) ?? Date.now();
  const agent = task.guest && { agent: task.guest.id };
  const meta = { id: session, cwd: task.project, title, model: `${task.state?.provider}/${task.state?.model}`, updated, ...agent };
  const others = (state.saved[task.project] ?? []).filter((s) => s.id !== session);
  set({ tasks: state.tasks.filter((t) => t !== task), saved: { ...state.saved, [task.project]: [meta, ...others] } });
  if (state.open === task.id) newTask(task.project);
}

/** Stand a session above the projects, or put it back among them. */
export function pin(session: string, on: boolean): void {
  const others = (state.boot?.settings.pinned ?? []).filter((i) => i !== session);
  save({ pinned: on ? [session, ...others] : others });
}

/** Fold the tasks of a project away in the sidebar, or show them again. */
export function fold(path: string): void {
  const folded = state.boot?.settings.folded ?? [];
  save({ folded: folded.includes(path) ? folded.filter((p) => p !== path) : [...folded, path] });
}

/** Whether a project can be removed: nothing runs in it. */
export const idle = (s: State, project: string): boolean => !s.tasks.some((t) => t.project === project && t.thread.running);

/** Take a project off the list, and its tasks out of the window. Its files and its saved tasks stay as they are. */
export function removeProject(path: string): void {
  if (!state.boot || !idle(state, path)) return;
  const mine = state.tasks.filter((t) => t.project === path);
  mine.forEach(end);
  state.desks.filter((d) => d.project === path).forEach(end);
  const { projects: before, folded } = state.boot.settings;
  const projects = before.filter((p) => p !== path);
  const { [path]: read, ...saved } = state.saved;
  const next = state.project === path ? (projects[0] ?? null) : state.project;
  const inFront = mine.some((t) => t.id === state.open);
  const others = (t: Task) => t.project !== path;
  set({ tasks: state.tasks.filter(others), desks: state.desks.filter(others), saved, project: next });
  save({ projects, folded: folded.filter((p) => p !== path) });
  offerProject({ path, at: before.indexOf(path), folded: folded.includes(path), saved: read });
  if (inFront) newTask(next);
  else if (spare?.project === path) void warm(next ?? "");
}

export const setUnread = (id: string, unread: boolean): void => change(id, (t) => ({ ...t, unread }));

/** Let the user give a task another name, in the title bar; without an id, the one in front. */
export function startNaming(id?: string): void {
  if (id && state.open !== id) show(id);
  if (state.open) set({ naming: state.open });
}

export const doneNaming = (): void => set({ naming: "" });

export function bringBack(session: string): void {
  setArchived((ids) => ids.filter((i) => i !== session));
  forget(session);
}

/** Read what the workers of a conversation did before it was opened again, once somebody looks at them: that can be much. */
export async function recall(id: string): Promise<void> {
  const past = taskOf(id)?.past;
  if (!past) return;
  change(id, ({ past: _, ...t }) => t);
  const did = new Map<string, AgentEvent[]>();
  for (const { name } of past.all) {
    // One whose conversation can't be read is drawn without it.
    const told = await window.studio.ask(id, { type: "open_worker", name }).catch(() => null);
    if (told) did.set(name, told.events as AgentEvent[]);
  }
  const { swarm, talks } = drawn(past, did);
  // The user may have gone on meanwhile, and new ones work.
  const same = (t: Task) => t.swarm === past.swarm;
  change(id, (t) => ({ ...t, talks: { ...talks, ...(same(t) ? {} : t.talks) }, ...(same(t) && { swarm }) }));
}

/** The workers as they were drawn, with what they did as far as it is read. */
const drawn = ({ asked, last, all }: Pick<Past, "asked" | "last" | "all">, did: ReadonlyMap<string, AgentEvent[]>) => ({
  swarm: follow(ALONE, linesOf(last, did, asked)),
  talks: overhear({}, linesOf(all, did)),
});

function pastOf(events: AgentEvent[], kept: Kept[]): Pick<Task, "past" | "swarm" | "talks"> {
  if (!kept.length) return { swarm: ALONE };
  const { asked, workers } = lastOf(events, kept);
  const past = { asked, last: workers, all: kept };
  const now = drawn(past, new Map());
  return { ...now, past: { ...past, swarm: now.swarm } };
}

/** Go on with a saved session: a process of its own, and the conversation it saved. */
export async function openSaved(meta: SessionMeta, project: string): Promise<void> {
  const known = state.tasks.find((t) => t.state?.session === meta.id);
  if (known) return show(known.id);
  if (state.opening === meta.id) return;
  if (state.boot?.settings.archived.includes(meta.id)) bringBack(meta.id);
  // A long one takes a moment: show at once that it comes.
  set({ opening: meta.id, open: null, settings: null, trouble: "", ...CLEARED });
  const waiting = meta.agent ? null : await takeFor(project);
  const id = waiting ?? nextId();
  try {
    if (!waiting) await window.studio.start(id, project, false, meta.agent);
    const { events, state: opened } = (await window.studio.ask(id, { type: "open", id: meta.id })) as unknown as {
      events: AgentEvent[];
      state: AgentState;
    };
    // It goes on with the model it had, where that still works. The agent of another maker sees to that itself.
    const same = !!meta.agent || meta.model === `${opened.provider}/${opened.model}`;
    const s = same ? opened : await ask(id, { type: "set", model: meta.model }).catch(() => opened);
    // An agent that has no swarm, or an older one, does not know the question.
    const kept = await window.studio.ask(id, { type: "workers" }).then(
      (r) => (r.workers as Kept[] | undefined) ?? [],
      () => [],
    );
    const thread = withTimes({ ...apply(EMPTY, withWorkers(events, kept)), running: false }, meta.id, meta.updated);
    // The user went elsewhere, and may have come back this way meanwhile.
    const wanted = state.opening === meta.id;
    if (state.tasks.some((t) => t.state?.session === meta.id)) return void window.studio.stop(id);
    const pane = paneBefore(meta.id);
    set({
      tasks: [
        ...state.tasks,
        {
          id,
          project,
          guest: opened.guest && { id: opened.guest.id, name: opened.guest.name },
          title: meta.title,
          thread,
          ...pastOf(events, kept),
          state: s,
          live: true,
          unread: false,
          draft: draftOf(meta.id),
          quotes: [],
          pictures: [],
          files: null,
          ...(pane && { pane }),
          tree: UNOPENED,
        },
      ],
    });
    markAgain({ id, project }, meta.id);
    void measure(id);
    // Who opens one often opens the next: that finds a process waiting too.
    if (!meta.agent) void warm(project);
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
