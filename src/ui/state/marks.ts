// Where the files of a project stood when a task began, and when its last turn began.
import { change, set, state, type Task } from "./state.ts";

/** The project before a task's first message, and before its latest one. */
export const marks = new Map<string, { first: Promise<string>; latest: Promise<string> }>();

/** Longer than this, in ms, no message waits for git; then what the task changes may count from a little later. */
const PATIENCE = 4000;

/** What goes to the agent waits for this: were it faster than git, its first change would count as there before. */
const ready = new Map<string, Promise<unknown>>();
export const marked = async (id: string): Promise<void> => void (await ready.get(id));

/** Remember the project before a message goes out. `also`: what else the message waits for; it never throws. */
export function mark({ id, project }: { id: string; project: string }, also?: Promise<unknown>): void {
  if (state.after?.project === project && !state.after.working) set({ after: null });
  const latest = window.studio.mark(project).catch(() => "");
  ready.set(id, Promise.all([also, Promise.race([latest, new Promise((over) => setTimeout(over, PATIENCE))])]));
  marks.set(id, { first: marks.get(id)?.first ?? latest, latest });
}

/** Remember the project as the tests in this step left it: what they said is true of nothing else. */
export async function markTests({ id, project }: { id: string; project: string }, step: string): Promise<void> {
  const tree = await window.studio.mark(project).catch(() => "");
  change(id, (t) => ({ ...t, stood: { step, tree, same: !!tree } }));
}

/** Whether nothing has changed since the last tests of a task. */
export async function checkTests({ id, project, stood }: Pick<Task, "id" | "project" | "stood">): Promise<void> {
  if (!stood?.tree) return;
  const now = await window.studio.changes(project, stood.tree).catch(() => null);
  const same = !!now && !now.files.length && !now.more;
  change(id, (t) => (t.stood?.tree === stood.tree && t.stood.same !== same ? { ...t, stood: { ...t.stood, same } } : t));
}

/** The mark that the changes of a task count from, or "". */
export const firstMark = async (id: string): Promise<string> => (await marks.get(id)?.first) ?? "";
