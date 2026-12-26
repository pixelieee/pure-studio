// What is on screen beside the conversation: the pane and its tabs, the search, the settings, and the way back and forward.
import { received, sending } from "../crew/swarm.ts";
import { fold, look } from "../pane/tree.ts";
import { firstMark, marks } from "./marks.ts";
import { ask } from "./processes.ts";
import { CLOSED, change, front, type Page, type Pane, reason, type State, set, state, type Tab, type Task, taskOf } from "./state.ts";
import { newTask, show, suggest } from "./tasks.ts";
import { type Place, step } from "./trail.ts";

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

/** Open the changes. */
export async function review(of: Pane["of"] = front(state)?.files ? "task" : "all"): Promise<void> {
  const task = front(state);
  if (!task || state.settings) return;
  if (state.after?.trouble) set({ after: { ...state.after, trouble: undefined } });
  turnTo(task, "changes");
  await load(task, of);
}

/** Which changes were asked for last. Git may answer an earlier question later. */
export let wanted: Pane["of"] = "all";

let loads = 0;

export async function load({ id, project }: Task, of: Pane["of"]): Promise<void> {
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
