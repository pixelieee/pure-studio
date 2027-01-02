// The comments on lines of the changes: the user's, and those of an agent that read them.
import { atHand, change, now } from "../state/state.ts";
import type { Line, Note } from "./notes.ts";

let count = 0;
/** What is being written, by comment. Not in the state: a long diff would be drawn again at every key. */
const drafts = new Map<number, string>();
export const draftOf = (note: Note): string => drafts.get(note.id) ?? note.words;
export const keepDraft = (id: number, words: string): void => void drafts.set(id, words);

/** Begin a comment on a line of the changes in the pane. One that is still empty elsewhere gives way to it. */
export function openNote(line: Line): void {
  const task = atHand(now());
  if (!task) return;
  const note = { ...line, id: ++count, words: "", open: true };
  const others = (task.notes ?? []).map((n) => (n.open && !draftOf(n).trim() ? { ...n, leaving: true as const } : n));
  change(task.id, (t) => ({ ...t, notes: [...others, note] }));
}

/** Comments of an agent that read the changes. The user may change or delete them as their own. */
export const addNotes = (task: string, found: (Line & { words: string })[]): void =>
  change(task, (t) => ({
    ...t,
    notes: [...(t.notes ?? []), ...found.map((f) => ({ ...f, id: ++count, open: false, found: true as const }))],
  }));

/** Leave aside all that it found. */
export const ignoreFound = (task: string): void => change(task, (t) => ({ ...t, notes: t.notes?.filter((n) => !n.found) }));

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
