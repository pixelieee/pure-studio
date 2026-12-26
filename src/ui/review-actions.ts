// What the user does with the changes in the pane.
import type { Undone } from "../shared/bridge.ts";
import { inOrder, type Line, messageOf, type Note } from "./notes.ts";
import { type After, busy, change, firstMark, front, now, type Pane, reason, reread, say, set, type Task } from "./store.ts";
import type { Word } from "./words.ts";

let count = 0;
/** What is being written, by comment. Not in the state: a long diff would be drawn again at every key. */
const drafts = new Map<number, string>();
export const draftOf = (note: Note): string => drafts.get(note.id) ?? note.words;
export const keepDraft = (id: number, words: string): void => void drafts.set(id, words);

/** Begin a comment on a line of the task in front. One that is still empty elsewhere gives way to it. */
export function openNote(line: Line): void {
  const task = front(now());
  if (!task) return;
  const note = { ...line, id: ++count, words: "", open: true };
  const others = (task.notes ?? []).map((n) => (n.open && !draftOf(n).trim() ? { ...n, leaving: true as const } : n));
  change(task.id, (t) => ({ ...t, notes: [...others, note] }));
}

const setNote = (task: string, id: number, patch: Partial<Note>): void =>
  change(task, (t) => ({ ...t, notes: (t.notes ?? []).map((n) => (n.id === id ? { ...n, ...patch } : n)) }));

export const reopenNote = (task: string, id: number): void => setNote(task, id, { open: true });
/** It is written: these are its words. */
export function keepNote(task: string, id: number, words: string): void {
  drafts.delete(id);
  setNote(task, id, { words, open: false });
}
export function dropNote(task: string, id: number): void {
  drafts.delete(id);
  change(task, (t) => ({ ...t, notes: (t.notes ?? []).filter((n) => n.id !== id) }));
}

/** Send the comments of the task in front as one message. One that is still being written stays. */
export async function sendNotes(): Promise<void> {
  const state = now();
  const task = front(state);
  const notes = task?.notes ?? [];
  const ready = inOrder(notes, state.review?.files ?? []);
  if (!task || !ready.length) return;
  await say(task, messageOf(ready), [], { notes: notes.filter((n) => n.open) }, { notes });
}

/** What the user is told when an undo, or taking it back, did not happen. */
function troubleOf(said: Exclude<Undone, { kind: "done" }>, stale: Word): NonNullable<After["trouble"]> {
  switch (said.kind) {
    case "stale":
      return { word: stale };
    case "merging":
      return { word: "合并还没有完成，现在不能撤销" };
    case "uncommitted":
      return { word: "还没有提交过，没有可以恢复的版本" };
    case "blocked":
      return { word: "不能在这里撤销", detail: said.path };
    case "failed":
      return said.copies
        ? { word: "没有全部恢复，原来的文件在这里", detail: said.copies }
        : { word: "没有成功，文件都没有动", detail: said.why };
  }
}

/** Do something with the files of the project in front, tell how it went, and read the changes again. */
async function deal(stale: Word, work: (task: Task) => Promise<Undone>, done: (task: Task, back: string) => After | null): Promise<void> {
  const state = now();
  const task = front(state);
  if (!task || state.after?.working) return;
  const { project } = task;
  if (busy(state, project)) return set({ after: { project, trouble: { word: "任务还在运行，现在不能动文件" } } });
  set({ after: { project, working: true } });
  const said = await work(task).catch((e): Undone => ({ kind: "failed", why: reason(e) }));
  // First what is true now, then what is said about it.
  await reread(project);
  set({ after: said.kind === "done" ? done(task, said.back) : { project, trouble: troubleOf(said, stale) } });
}

/** Put files back: exactly the changes that were shown. */
export const undoFiles = ({ files, of }: Pane): Promise<void> =>
  deal(
    "文件刚刚又变了，现在是最新的改动",
    async ({ id, project }) => {
      const since = of === "task" ? await firstMark(id) : undefined;
      if (since === "") return { kind: "stale" };
      return window.studio.undo(
        project,
        files.map((f) => ({ path: f.path, id: f.id })),
        since,
      );
    },
    ({ project }, back) => ({ project, undone: { back, count: new Set(files.map((f) => f.path)).size } }),
  );

/** Take the last undo back. */
export async function takeBack(): Promise<void> {
  const undone = now().after?.undone;
  if (undone)
    await deal(
      "文件又改过了，不能恢复",
      ({ project }) => window.studio.takeBack(project, undone.back),
      () => null,
    );
}
