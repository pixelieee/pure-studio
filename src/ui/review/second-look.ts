// Another agent reads the changes, and what it finds becomes comments on their lines. It can read files and do nothing
// else, and its conversation is kept nowhere.
import type { FileChange, TaskNews } from "../../shared/bridge.ts";
import { nextId } from "../state/processes.ts";
import { atHand, change, now, type Pane, reason, type Task } from "../state/state.ts";
import { langOf, type Word } from "../words.ts";
import { type Finding, findingsIn, lineOf, questionOf } from "./findings.ts";
import { wordsOf } from "./notes.ts";
import { addNotes } from "./review-actions.ts";

/** What each of these agents reads, and what it has said since its last step. */
const looks = new Map<string, { task: string; files: FileChange[]; said: string }>();

/** Names these changes: any other has another name. */
export const nameOf = (files: readonly FileChange[]): string => files.map((f) => f.id).join(" ");

/** What was asked of the task, first and last. */
function askedOf(task: Task): string[] {
  const said = task.thread.items.flatMap((i) => (i.kind === "user" ? [wordsOf(i.text)] : []));
  return said.length > 1 ? [said[0]!, said.at(-1)!] : said;
}

/** Have the changes in the pane read, by the model of the task in front. */
export async function lookOver({ files, of }: Pane): Promise<void> {
  const state = now();
  const task = atHand(state);
  if (!task || task.look?.went === "reading") return;
  const id = nextId();
  looks.set(id, { task: task.id, files, said: "" });
  change(task.id, (t) => ({ ...t, look: { id, of: nameOf(files), files: files.length, went: "reading" } }));
  try {
    await window.studio.start(id, task.project, true);
    // Only pure can be held to reading: for the task of another agent it does so with its own model.
    const has = (!task.guest && task.state) || state.fresh;
    if (has?.provider && has.model) await window.studio.ask(id, { type: "set", model: `${has.provider}/${has.model}`, effort: has.effort });
    const content = questionOf(files, of === "task" ? askedOf(task) : [], langOf(state.boot));
    if (looks.has(id)) window.studio.send(id, { type: "prompt", content });
  } catch (e) {
    fail(id, reason(e));
  }
}

/** The process is not needed any more, and its look is told as gone this way. */
function over(id: string, look: Task["look"]): void {
  const mine = looks.get(id);
  if (!mine) return;
  looks.delete(id);
  void window.studio.stop(id);
  change(mine.task, (t) => (t.look?.id === id ? { ...t, look } : t));
}

function fail(id: string, detail: string, word: Word = "审查失败"): void {
  const look = looks.get(id);
  if (look) over(id, { id, of: nameOf(look.files), files: look.files.length, went: "failed", why: { word, detail } });
}

/** The user has seen enough, or the task is closed. */
export function stopLook(task: Task): void {
  if (task.look) over(task.look.id, undefined);
}

/** Which file it reads is seen meanwhile. */
function reads(id: string, input?: Record<string, unknown>): void {
  const path = typeof input?.path === "string" ? input.path.split(/[\\/]/).pop() : undefined;
  change(looks.get(id)!.task, (t) => (t.look?.id === id && t.look.reads !== path ? { ...t, look: { ...t.look, reads: path } } : t));
}

function finish(id: string, found: Finding[] | null): void {
  const { task, files } = looks.get(id)!;
  if (!found) fail(id, "", "审查没有给出结果");
  else over(id, found.length ? undefined : { id, of: nameOf(files), files: files.length, went: "clean" });
  addNotes(
    task,
    (found ?? []).map((f) => lineOf(f, files)),
  );
}

/** What such an agent says. True when the news are of one. */
export function readBy({ task: id, lines, ended }: TaskNews): boolean {
  if (!looks.has(id)) return false;
  for (const line of lines) {
    const look = looks.get(id);
    if (!look) break;
    if (line.kind === "reply") {
      if (line.type === "error") fail(id, String(line.body.message ?? ""));
      continue;
    }
    const { event } = line;
    if (event.type === "text") {
      look.said += event.delta;
      reads(id);
    } else if (event.type === "tool_call" || event.type === "retry") {
      look.said = "";
      reads(id, event.type === "tool_call" ? event.input : undefined);
    }
    if (event.type === "failure") fail(id, event.message);
    else if (event.type === "done") finish(id, event.stopReason === "end_turn" ? findingsIn(look.said) : null);
  }
  if (ended !== undefined) fail(id, ended);
  return true;
}
