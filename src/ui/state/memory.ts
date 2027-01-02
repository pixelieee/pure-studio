// What pure remembers for all projects and for one, as it last said. The files are pure's: they are changed only by asking it.
import type { Memory } from "../../shared/config.ts";
import { langOf, translator, type Word } from "../words.ts";
import { askAgent, awake } from "./agents/processes.ts";
import { reason, set, state, type Task } from "./state.ts";

/**
 * Ask a process that runs in the project: the one that waits for the next task, or the one of a task there. `of`: the task
 * whose process is meant, for what only that one knows.
 */
async function tell(project: string, message: Record<string, unknown>, of?: string): Promise<Memory> {
  const ask = async () => {
    if (of) return window.studio.ask(of, message);
    if (project === state.project) return askAgent(message);
    const task = state.tasks.find((t) => t.project === project);
    if (!task) throw new Error(`nothing runs in ${project}`);
    await awake(task);
    return window.studio.ask(task.id, message);
  };
  const memory = (await ask()) as unknown as Memory;
  set({ memory: { ...state.memory, [project]: memory } });
  return memory;
}

/** Read it anew. Why it could not be read, or "". */
export const loadMemory = (project: string): Promise<string> => tell(project, { type: "memory" }).then(() => "", reason);

/** What is remembered, as the process of a task says it: only that one knows what its agent changed by itself. */
export const memoryOf = (task: Task): Promise<Memory> => tell(task.project, { type: "memory" }, task.id);

/** Why pure did not write a line down, where the user can do something about it. */
const REFUSED: [RegExp, Word][] = [
  [/ is full\./, "记忆已满，请先移除不再需要的内容。"],
  [/ says that already/, "已有相同的记忆。"],
  [/ or another secret,/, "看起来是密钥或密码，不能记。"],
  [/ characters; one fact/, "内容过长，每条只记一件事。"],
];
const refusal = (why: string): string => {
  const known = REFUSED.find(([said]) => said.test(why))?.[1];
  return known ? translator(langOf(state.boot))(known) : why;
};

/** What came of a change: what is remembered now, or why it was refused. */
export type Changed = { now: Memory } | { refused: string };

export async function changeMemory(project: string, message: Record<string, unknown>, of?: string): Promise<Changed> {
  try {
    return { now: await tell(project, message, of) };
  } catch (e) {
    void loadMemory(project); // it may have been about something that is gone meanwhile
    return { refused: refusal(reason(e)) };
  }
}
