// The comments on the board of each task: what the window does to them is seen at once and told to the main process, which keeps them,
// and what the agent answers comes from there.
import { after, type Comment, type CommentDeed } from "../../shared/comments.ts";
import { change, reason, set, state, type Task, withPanes } from "./state.ts";

const NONE: readonly Comment[] = [];

export const commentsOf = (task: Task): readonly Comment[] => task.comments ?? NONE;

const put = (id: string, deeds: readonly CommentDeed[]): void =>
  change(id, (t) => {
    const comments = deeds.reduce(after, commentsOf(t));
    return comments === t.comments ? t : { ...t, comments };
  });

const fails = (e: unknown): void => set({ trouble: reason(e) });

/** Do this to the comments of a task. One that has not begun has no agent and no name yet: they are kept once it has. */
export function comment(id: string, ...deeds: CommentDeed[]): void {
  put(id, deeds);
  const task = withPanes(state).find((t) => t.id === id);
  if (task?.thread.items.length) window.studio.changeComments(id, task.state?.session ?? null, deeds).catch(fails);
}

/** What was said before the task began goes to where it is kept. What is there already stays as it is. */
export function keepComments(id: string): void {
  const task = withPanes(state).find((t) => t.id === id);
  if (!task?.comments?.length) return;
  const deeds = task.comments.map((c): CommentDeed => ({ does: "add", comment: c }));
  window.studio.changeComments(id, task.state?.session ?? null, deeds).catch(fails);
}

/** The agent has answered. Before they were read there is nothing to add to: the answer is in what will be read. */
export function onComments({ task, deeds }: { task: string; deeds: readonly CommentDeed[] }): void {
  if (withPanes(state).find((t) => t.id === task)?.comments) put(task, deeds);
}

export async function loadComments(task: Task): Promise<void> {
  if (task.comments || !task.thread.items.length) return;
  const now = await window.studio.readComments(task.id, task.state?.session ?? null).catch(fails);
  if (!now) return;
  // One may have been written meanwhile.
  change(task.id, (t) => ({ ...t, comments: [...now, ...commentsOf(t).filter((c) => !now.some((n) => n.id === c.id))] }));
}
