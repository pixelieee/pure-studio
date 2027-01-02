// What is on screen beside the conversation: the pane and its tabs, the search, the settings, and the way back and forward.
import type { BackgroundCommand } from "../../shared/protocol.ts";
import { busy as atWork, received, sending } from "../crew/swarm.ts";
import { forgetPlace } from "../pane/kept.ts";
import { beside, drop, frontTab, idOf, type Kind, lastOf, move, NO_TABS, put, type Tab, type Tabs, tabOf } from "../pane/tabs.ts";
import { fold, look } from "../pane/tree.ts";
import { callOf } from "./commands.ts";
import { checkTests, finding, firstMark, marks } from "./marks.ts";
import { interrupt } from "./messages.ts";
import { ask } from "./processes.ts";
import { save } from "./settings.ts";
import {
  atHand,
  CLEARED,
  change,
  front,
  type Page,
  type Pane,
  reason,
  type State,
  set,
  state,
  type Task,
  taskOf,
  withPanes,
} from "./state.ts";
import { endTab, newTask, show, suggest } from "./tasks.ts";
import { type Place, step } from "./trail.ts";
import { webTab } from "./web.ts";

/** Whether a task works in a project, so that its files are not to be touched. */
export const busy = (s: State, project: string): boolean => s.tasks.some((t) => t.project === project && t.thread.running);

/** Read the changes of a project again, after the user wrote to it. */
export async function reread(project: string): Promise<void> {
  const again = state.tasks.filter((t) => t.project === project && t.files);
  const task = atHand(state);
  await Promise.all([
    ...(task?.project === project && state.review ? [load(task, wanted)] : []),
    ...again.map(async ({ id }) => {
      const first = await firstMark(id);
      if (!first) return;
      const { files, more = 0 } = await window.studio.changes(project, first);
      change(id, (t) => ({ ...t, files, more }));
    }),
  ]);
}

/** Count what a task has changed so far. After a turn that is known; while it works nobody asks but who looks. */
export async function count({ id, project }: Task): Promise<void> {
  const first = await firstMark(id);
  if (!first) return;
  const seen = await window.studio.changes(project, first).catch(() => null);
  // A turn that has ended in the meantime has counted for itself.
  if (seen && taskOf(id)?.thread.running) change(id, (t) => ({ ...t, files: seen.files, more: seen.more ?? 0 }));
}

/** Open the changes. */
export async function review(of?: Pane["of"]): Promise<void> {
  const task = inView();
  if (!task) return;
  if (state.after?.trouble) set({ after: { ...state.after, trouble: undefined } });
  if (of) change(task.id, (t) => ({ ...t, sees: of }));
  putTab(task, { kind: "changes" });
  await load(task, of);
}

/**
 * The changes come into view: with their tab, unless opening it reads them already, or again from behind another one.
 * Then they are read in any case, as what is under way may have begun before the last change.
 */
export function readChanges(task: Task, again: boolean): void {
  if (again || reading !== task.id) void load(task);
}

/** Read the changes that are in view again, as they were chosen. */
export function readAgain(): void {
  const task = inView();
  if (task) void load(task, wanted);
}

/** The changes to show: those chosen, or else the ones of the task as soon as they are known. */
function ofTask({ sees, files, notes }: Task): Pane["of"] {
  if (sees !== "begun") return sees ?? (files ? "task" : "all");
  // A comment that is not sent yet keeps its line in sight.
  return files?.length && !notes?.length ? "task" : "all";
}

/** The task whose changes are being read. */
let reading = "";

/** Which changes were asked for last. Git may answer an earlier question later. */
export let wanted: Pane["of"] = "all";

let loads = 0;

const isSame = (a: Pane, b: Pane): boolean =>
  a.of === b.of &&
  a.more === b.more &&
  a.bare === b.bare &&
  a.trouble === b.trouble &&
  a.files.length === b.files.length &&
  a.files.every(({ id, path, committed }, i) => {
    const other = b.files[i]!;
    return id === other.id && path === other.path && committed === other.committed;
  });

export async function load(task: Task, chosen?: Pane["of"]): Promise<void> {
  const { id, project } = task;
  const found = chosen ? undefined : finding(id);
  if (found) {
    reading = id;
    await found;
    return load(taskOf(id) ?? task);
  }
  const of = chosen ?? ofTask(task);
  wanted = of;
  reading = id;
  const mine = ++loads;
  const here = () => atHand(state)?.id === id;
  // What the last turn told is there at once, until git has answered.
  if (!state.review && of === "task" && task.files && here()) set({ review: { of, files: task.files } });
  const since = of === "task" ? await marks.get(id)?.first : undefined;
  try {
    const [seen] = await Promise.all([window.studio.changes(project, since), checkTests(taskOf(id) ?? task)]);
    const now = { of, ...seen };
    // What is as it was is not drawn again.
    if (mine === loads && here() && !(state.review && isSame(state.review, now))) set({ review: now });
  } catch (e) {
    if (mine === loads && here()) set({ review: { of, files: [], trouble: reason(e) } });
  }
  if (mine === loads) reading = "";
  void suggest(id); // a commit in the pane reads the changes again
}

/** The pane beside a task. */
export const paneOf = (task: Task): Tabs => task.pane ?? NO_TABS;

export const setPane = (id: string, f: (tabs: Tabs) => Tabs): void => change(id, (t) => ({ ...t, pane: f(paneOf(t)) }));
export const putTab = (task: Task, tab: Tab): void => setPane(task.id, (p) => put(p, tab));

/** What the pane is beside, while it can be seen. */
export const inView = (): Task | undefined => atHand(state);

/** What the user looks at in the pane; none while the pane is closed or empty. */
export function tabInFront(s: State): Tab | undefined {
  const pane = atHand(s)?.pane;
  return pane?.open ? frontTab(pane) : undefined;
}

let terminals = 0;

/** Bring what a pane can show to the front. A terminal or a web page is the one used last, or with `another` a new one. */
export function openTab(kind: Exclude<Kind, "file" | "command">, another = false): void {
  const task = inView();
  if (!task) return;
  const there = another ? undefined : lastOf(paneOf(task), kind);
  if (kind === "changes") void review();
  else if (there) putTab(task, there);
  else putTab(task, kind === "terminal" ? terminal() : kind === "web" ? webTab() : { kind });
  if (kind === "files" || kind === "terminal") set({ seek: true });
}

function terminal(): Tab {
  const { shells = [], settings } = state.boot ?? {};
  const shell = (shells.find((s) => s.id === settings?.shell) ?? shells[0])?.name ?? "";
  return { kind: "terminal", id: `terminal ${++terminals}`, shell: shell.replace(/^Windows /, ""), runs: "", since: 0 };
}

/** `walks`: the keyboard only passes along the row, and stays in it. */
export function turnTab(id: string, walks = false): void {
  const task = inView();
  const tab = task && tabOf(paneOf(task), id);
  if (!tab) return;
  if (id !== paneOf(task).used[0] || !paneOf(task).open) putTab(task, tab);
  if (tab.kind === "terminal" && !walks) set({ seek: true });
}

/** Go to the tab before or after the one in front, round the ends of the row. */
export function stepTab(by: 1 | -1): void {
  const task = inView();
  if (task?.pane?.open) turnTab(beside(task.pane, by));
}

/** Close tabs, by what is asked of their ids. A terminal ends with what runs in it. */
export function closeTabs(gone: (id: string) => boolean): void {
  const task = inView();
  if (!task) return;
  for (const tab of paneOf(task).row) if (gone(idOf(tab))) endTab(tab);
  setPane(task.id, (p) => drop(p, gone));
}

/** Close the tab in front, or the pane when it has none. */
export function closeTab(): void {
  const tab = tabInFront(state);
  if (tab) closeTabs((id) => id === idOf(tab));
  else closePane();
}

export const moveTab = (task: string, id: string, to: number): void => setPane(task, (p) => move(p, id, to));

/** A shell says what runs in it. */
export function runs(id: string, what: string): void {
  const task = withPanes(state).find((t) => t.pane && tabOf(t.pane, id));
  const tab = task && tabOf(task.pane!, id);
  if (tab?.kind === "terminal" && tab.runs !== what)
    setPane(task!.id, (p) => ({ ...p, row: p.row.map((t) => (t === tab ? { ...tab, runs: what, since: Date.now() } : t)) }));
}

export function closePane(): void {
  const task = inView();
  reading = ""; // what is under way may be out of date when it opens again
  if (task?.pane) setPane(task.id, (p) => ({ ...p, open: false }));
}

/** Show the changes, whatever the pane shows; when it shows them, close it. */
export function toggleChanges(): void {
  if (tabInFront(state)?.kind === "changes") closePane();
  else if (inView()) void review();
}

/** Open the pane as it was left, or close it. The first time it opens with what the task has to show, if anything. */
export function togglePane(): void {
  const task = inView();
  if (!task) return;
  if (paneOf(task).open) closePane();
  else if (!task.pane && task.swarm.workers.length) openTab("crew");
  else if (!task.pane && task.files?.length) openTab("changes");
  else {
    const tab = frontTab(paneOf(task));
    setPane(task.id, (p) => ({ ...p, open: true }));
    set({ seek: !tab || tab.kind === "terminal" });
    // It may still be on its way out, and is then not drawn anew.
    if (tab?.kind === "changes") void load(task);
  }
}

/** Give the pane the whole width, or let the conversation have its part again. */
export function toggleWide(): void {
  const task = inView();
  if (task) setPane(task.id, (p) => ({ ...p, wide: !p.wide }));
}

/** What was opened has taken the keyboard, or the user has put it elsewhere meanwhile. */
export const seekTaken = (): void => {
  if (state.seek) set({ seek: false });
};

/** Read a file of the project in a tab of its own, by its path there. `copy`: a worker's copy of the project, to read it in that. */
export function openFile(path: string, copy?: string): void {
  const task = inView();
  if (!task) return;
  if (!copy) change(task.id, (t) => ({ ...t, tree: look(t.tree, path) }));
  putTab(task, { kind: "file", path, ...(copy && { copy }) });
}

/** Show what a command in the background prints. */
export function openCommand(c: BackgroundCommand): void {
  const task = inView();
  if (task) putTab(task, { kind: "command", id: c.id, name: callOf(c) });
}

/** So wide, in px, the pane has room for the tree beside a file; as in css/files.css. */
const ROOM = 640;

/** The tree beside a file: shown or not. Without the room for it the pane takes more. */
export function toggleTree(): void {
  const pane = document.querySelector<HTMLElement>(".review");
  const fits = (pane?.offsetWidth ?? 0) >= ROOM;
  set({ beside: fits ? !state.beside : true });
  if (!fits && !inView()?.pane?.wide) toggleWide();
}

/** Show where a file is among the others. */
export function showInTree(path: string): void {
  const task = inView();
  if (!task) return;
  change(task.id, (t) => ({ ...t, tree: look(t.tree, path) }));
  forgetPlace(`${task.id} files`);
  putTab(task, { kind: "files" });
}

export const foldFolder = (id: string, folder: string): void => change(id, (t) => ({ ...t, tree: fold(t.tree, folder) }));

export const find = (): void => set({ finding: true });

export const closeFind = (): void => set({ finding: false });

/** The conversation on screen, by the task and its worker. */
const talkInView = (): string => (state.worker ? `${state.open}/${state.worker}` : (state.open ?? ""));

/** The name of a tab in the whole window, for what is kept of it. */
export const placeIn = (task: Task, tab: Tab): string => `${task.id} ${idOf(tab)}`;

/** The file that the pane shows, or "". */
function fileInView(): string {
  const task = inView();
  const tab = task?.pane?.open && frontTab(task.pane);
  return tab && tab.kind === "file" ? placeIn(task, tab) : "";
}

/** Whether the user is at something in the pane: by the keyboard, or by the last click in a text. */
function atPane(): boolean {
  const { activeElement: at, body } = document;
  const place = at && at !== body ? at : getSelection()?.anchorNode;
  return !!(place instanceof Element ? place : place?.parentElement)?.closest(".review");
}

/** Whether the box that finds words is open in what is on screen. */
export const isWithin = (): boolean => !!state.within && [talkInView(), fileInView()].includes(state.within);

/** Look for words: in the file in the pane, when the user is at it or sees nothing else, or in the conversation. */
export function findWithin(): void {
  const file = fileInView();
  const inFile = file && (atPane() || paneOver() || inView()?.pane?.wide);
  if (!inFile) uncover();
  const within = inFile ? file : talkInView();
  if (state.within === within) (document.getElementById("within") as HTMLInputElement | null)?.select();
  else set({ within });
}

/** The keyboard goes back to the file, or else to the message box. */
export function closeWithin(): void {
  const file = document.getElementById("within")?.closest(".reads")?.querySelector<HTMLElement>(".scroll");
  set({ within: "" });
  if (file) file.focus();
  else toMessage();
}

/** In a window or a page of this width, in px, the pane has no room beside the conversation (see css/pane.css). */
const NARROW = { window: 1000, page: 800 };

/** Whether the page is too narrow for the pane and the conversation. Measured, as what is drawn may be a frame behind. */
export const isNarrow = (): boolean => innerWidth <= NARROW.window || document.querySelector("main")!.offsetWidth < NARROW.page;

/** Whether the pane lies over the conversation. */
export const paneOver = (): boolean => !!inView()?.pane?.open && isNarrow();

/** A message goes out: where the pane is only over the conversation for lack of room, it makes way. */
export function makeWay(): void {
  if (paneOver()) closePane();
}

/** Bring the conversation out from behind the pane, as something in it is to be seen. */
export function uncover(): void {
  if (paneOver()) closePane();
  else if (inView()?.pane?.wide) toggleWide();
}

/** The keyboard goes to the message box, out from behind a pane that has the whole width. */
export function toMessage(): void {
  const hidden = !!inView()?.pane?.wide && !isNarrow();
  if (hidden) toggleWide();
  const focus = () => document.getElementById("message")?.focus();
  // It can take the keyboard once it is drawn.
  if (hidden) setTimeout(focus);
  else focus();
}

/** Show the conversation of a worker in the place of the task's own, or without a name that one again. */
export function openWorker(task: string, name = ""): void {
  if (name && !taskOf(task)?.talks?.[name]) return;
  if (state.open !== task || state.settings) show(task, name);
  else if (state.worker !== name) set({ worker: name });
  uncover();
}

/** What the user is writing to a worker. */
export const aim = (task: string, name: string, text: string): void => change(task, (t) => ({ ...t, aimed: { ...t.aimed, [name]: text } }));

/** Stop what is in front: the worker, or the task with all of them. */
export function halt(): void {
  const task = front(state);
  if (!state.worker) return void (task?.thread.running && interrupt());
  if (task?.swarm.workers.some((w) => w.name === state.worker && atWork(w)))
    void stopWorker(task.id, state.worker).catch((e: Error) => set({ trouble: e.message }));
}

/** Send a worker a message while it works. Throws with the agent's words, and what was written is there again. */
export async function tellWorker(task: string, name: string, content: string): Promise<void> {
  uncover();
  change(task, (t) => ({ ...t, swarm: sending(t.swarm, name, content) }));
  aim(task, name, "");
  try {
    await ask(task, { type: "steer_worker", name, content });
  } catch (e) {
    change(task, (t) => ({ ...t, swarm: received(t.swarm, name, content) }));
    if (!taskOf(task)?.aimed?.[name]) aim(task, name, content);
    throw new Error(reason(e));
  }
}

/** Stop a worker; done once its process has ended. Throws with the agent's words. */
export async function stopWorker(task: string, name: string): Promise<void> {
  await ask(task, { type: "stop_worker", name }).catch((e) => {
    throw new Error(reason(e));
  });
}

/** Where there is no room beside the conversation, the sidebar comes over it, and what the user has chosen stays as it is. */
export function toggleSide(): void {
  if (state.slim) {
    set({ aside: !state.aside });
    // The keyboard goes with it, and back to the message.
    const to = state.aside ? ".slim nav [aria-current], .slim nav button" : "#message";
    requestAnimationFrame(() => document.querySelector<HTMLElement>(to)?.focus());
  } else save({ sideOpen: !state.boot?.settings.sideOpen });
}

/** A window narrower than this, in px, has room for the conversation only. */
const SLIM = 720;

/** The window has another width. */
export function fitSide(): void {
  const slim = innerWidth < SLIM;
  if (slim !== state.slim) set({ slim, aside: false });
}

const there = ({ open, worker, project }: Place): boolean =>
  open ? !!taskOf(open) && (!worker || !!taskOf(open)!.talks?.[worker]) : !!project && !!state.boot?.settings.projects.includes(project);

/** Whether there is a step to take that way. */
export const canGo = (s: State, way: "back" | "forward"): boolean => !!step(s.trail, way, there);

/** Go back to what filled the window before, or forward again. */
export function go(way: "back" | "forward"): void {
  const trail = step(state.trail, way, there);
  if (!trail) return;
  const { open, worker, project } = trail.here;
  set({ ...trail.here, settings: null, trail, ...CLEARED });
  if (open) show(open, worker);
  else newTask(project);
}

/** `row`: the one to lead to. */
export const openSettings = (page: Page = "general", row = ""): void => set({ settings: page, sought: row, aside: false });

/** The row that was searched for is on screen. */
export const sought = (): void => set({ sought: "" });

export const leaveSettings = (): void => set({ settings: null });
