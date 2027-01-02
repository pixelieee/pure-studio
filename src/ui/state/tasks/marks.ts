// Where the files of a project stood when a task began, and when its last turn began. Where it began is kept with the
// conversation, so that the next window can tell too what the task has changed.
import { change, now, set, state, subscribe, type Task } from "../state.ts";

const PREFIX = "mark ";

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

/** The marks that the storage has, or soon will. */
const kept = new Map<string, Promise<string>>();

/** From now on it is kept where each task began. */
export function keepMarks(): void {
  subscribe(() => {
    for (const { id, state } of now().tasks) {
      const first = marks.get(id)?.first;
      if (!first || !state?.session || kept.get(state.session) === first) continue;
      const key = PREFIX + state.session;
      kept.set(state.session, first);
      void first.then((tree) => tree && localStorage.setItem(key, tree));
    }
  });
}

/** Tasks of which it is being found out what they have changed, in an earlier window. */
const asked = new Map<string, Promise<void>>();
/** Settles once that is known of this one; undefined when nothing is under way. */
export const finding = (id: string): Promise<void> | undefined => asked.get(id);

/** A saved conversation is open again: what it has changed counts from where it began, unless that is too long ago. */
export function markAgain(task: { id: string; project: string }, session: string): void {
  const tree = localStorage.getItem(PREFIX + session);
  if (tree)
    asked.set(
      task.id,
      countFrom(task, session, tree).finally(() => asked.delete(task.id)),
    );
}

async function countFrom({ id, project }: { id: string; project: string }, session: string, tree: string): Promise<void> {
  const first = Promise.resolve(tree);
  kept.set(session, first);
  marks.set(id, { first, latest: first });
  const seen = await window.studio.changes(project, tree).catch(() => null);
  if (seen) return change(id, (t) => (t.files || t.thread.running ? t : { ...t, files: seen.files, more: seen.more ?? 0 }));
  // A message may have gone out meanwhile, with a mark of its own.
  const { latest } = marks.get(id) ?? {};
  if (latest && latest !== first) marks.set(id, { first: latest, latest });
  else marks.delete(id);
}
