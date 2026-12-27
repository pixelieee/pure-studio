// What the user does with the changes in the pane.
import type { AboutCommit, Committed, FileChange, Shown, Undone } from "../../shared/bridge.ts";
import { firstMark } from "../state/marks.ts";
import { begin, say } from "../state/messages.ts";
import { type After, atHand, change, now, type Pane, reason, set, type Task } from "../state/state.ts";
import { busy, makeWay, reread } from "../state/view.ts";
import type { Word } from "../words.ts";
import { gitSays } from "./git-says.ts";
import { inOrder, type Line, messageOf, type Note } from "./notes.ts";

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

/** Send the comments as one message, on the page of a new task as its first. One that is still being written stays. */
export async function sendNotes(): Promise<void> {
  const state = now();
  const task = atHand(state);
  const notes = task?.notes ?? [];
  const ready = inOrder(notes, state.review?.files ?? []);
  if (!task || !ready.length) return;
  makeWay();
  const left = { notes: notes.filter((n) => n.open) };
  // What is written on the page of a new task goes along with the task.
  const { draft, pictures } = state;
  const sent = state.open
    ? say(task, messageOf(ready), [], left)
    : begin(messageOf(ready), [], { ...left, draft, pictures }, { draft: "", pictures: [] });
  document.getElementById("message")?.focus(); // the button is gone
  await sent;
}

/** What the user is told when an undo, or taking it back, did not happen. */
function troubleOf(said: Exclude<Undone, { kind: "done" }>, stale: Word): NonNullable<After["trouble"]> {
  switch (said.kind) {
    case "stale":
      return { word: stale };
    case "merging":
      return { word: "合并尚未完成，无法撤销" };
    case "uncommitted":
      return { word: "仓库还没有提交，无法撤销" };
    case "blocked":
      return { word: "无法在这里撤销", detail: said.path };
    case "failed":
      return said.copies
        ? { word: "部分文件未能恢复，原文件保存在", detail: said.copies }
        : { word: "操作失败，文件未改动", detail: gitSays(said.why) };
  }
}

/** What the user is told when a commit was not made. */
function refusalOf(said: Exclude<Committed, { kind: "done" }>): NonNullable<After["trouble"]> {
  switch (said.kind) {
    case "stale":
      return { word: "文件刚有更新，已显示最新改动" };
    case "merging":
      return { word: "合并尚未完成，无法提交" };
    case "busy":
      return { word: "仓库正被另一个 git 进程使用，请稍后再试" };
    case "nobody":
      return {
        word: "git 尚未设置用户名和邮箱",
        output: 'git config --global user.name "…"\ngit config --global user.email "…"',
      };
    case "blocked":
      return { word: "无法在这里提交", detail: said.path };
    case "hook":
      return { word: "提交前检查未通过", output: said.why };
    case "failed":
      return { word: "提交失败", output: gitSays(said.why) };
  }
}

/** Do something with the files of the project in front, tell how it went, and read the changes again. */
async function deal(working: Word, work: (task: Task) => Promise<Omit<After, "project">>): Promise<void> {
  const state = now();
  const task = atHand(state);
  if (!task || state.after?.working) return;
  const { project } = task;
  if (busy(state, project)) return set({ after: { project, trouble: { word: "任务进行中，暂时无法修改文件" } } });
  set({ after: { project, working } });
  const after = await work(task);
  // First what is true now, then what is said about it.
  await reread(project).catch(() => {});
  set({ after: { project, ...after } });
}

const failed = (e: unknown): { kind: "failed"; why: string } => ({ kind: "failed", why: reason(e) });
const shownOf = (files: FileChange[]): Shown[] => files.map((f) => ({ path: f.path, id: f.id }));
/** What the changes in view count from: a mark, or nothing for the last commit. "" when the mark is gone. */
const sinceOf = async (task: Task, of: Pane["of"]): Promise<string | undefined> => (of === "task" ? firstMark(task.id) : undefined);

/** Put files back: exactly the changes that were shown. */
export const undoFiles = ({ files, of }: Pane): Promise<void> =>
  deal("正在撤销", async (task) => {
    const since = await sinceOf(task, of);
    const said: Undone = since === "" ? { kind: "stale" } : await window.studio.undo(task.project, shownOf(files), since).catch(failed);
    if (said.kind !== "done") return { trouble: troubleOf(said, "文件刚有更新，已显示最新改动") };
    return { undone: { back: said.back, count: new Set(files.map((f) => f.path)).size } };
  });

/** Take the last undo back. */
export async function takeBack(): Promise<void> {
  const undone = now().after?.undone;
  if (!undone) return;
  await deal("正在恢复", async ({ project }) => {
    const said: Undone = await window.studio.takeBack(project, undone.back).catch(failed);
    return said.kind === "done" ? {} : { trouble: troubleOf(said, "文件已再次修改，无法恢复") };
  });
}

/** What went wrong before is read, and over. */
export function calm(): void {
  const { after } = now();
  if (after?.trouble) set({ after: { ...after, trouble: undefined } });
}

/** Messages of commits that are not made yet, by project. */
const messages = new Map<string, string>();
export const messageFor = (project: string): string => messages.get(project) ?? "";
export const keepMessage = (project: string, words: string): void => void messages.set(project, words);

/** Where a commit of these changes goes, or null when that can't be told: then the reason is said. */
export async function askCommit(task: Task, { files, of }: Pane): Promise<AboutCommit | null> {
  const { project } = task;
  try {
    const paths = files.map((f) => f.path);
    return await window.studio.aboutCommit(project, paths, (await sinceOf(task, of)) || undefined);
  } catch (e) {
    set({ after: { project, trouble: refusalOf(failed(e)) } });
    return null;
  }
}

/** Commit exactly the changes that were shown. Whether there is a commit now. */
export async function commitFiles({ files, of }: Pane, words: string): Promise<boolean> {
  let done = false;
  await deal("正在提交", async (task) => {
    const { project } = task;
    const since = await sinceOf(task, of);
    const said: Committed =
      since === "" ? { kind: "stale" } : await window.studio.commit(project, shownOf(files), words, since).catch(failed);
    if (said.kind !== "done") return { trouble: refusalOf(said) };
    done = true;
    messages.delete(project);
    return { committed: { branch: said.branch, ...(said.loose ? { loose: said.loose } : {}) } };
  });
  return done;
}
