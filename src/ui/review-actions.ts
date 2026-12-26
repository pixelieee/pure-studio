// What the user does with the changes in the pane.
import { inOrder, type Line, messageOf, type Note } from "./notes.ts";
import { change, front, now, say } from "./store.ts";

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
