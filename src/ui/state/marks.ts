// Where the files of a project stood when a task began, and when its last turn began.
import { set, state } from "./state.ts";

/** The project before a task's first message, and before its latest one. */
export const marks = new Map<string, { first: Promise<string>; latest: Promise<string> }>();

/** Remember the project before a message goes out. It does not wait: the model needs longer than git. */
export function mark({ id, project }: { id: string; project: string }): void {
  if (state.after?.project === project && !state.after.working) set({ after: null });
  const latest = window.studio.mark(project).catch(() => "");
  marks.set(id, { first: marks.get(id)?.first ?? latest, latest });
}

/** The mark that the changes of a task count from, or "". */
export const firstMark = async (id: string): Promise<string> => (await marks.get(id)?.first) ?? "";
