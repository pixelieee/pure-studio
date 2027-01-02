// The commands that the agent of a task has in the background: what pure says of them, and what the user does with them.
import type { AgentLine, BackgroundCommand } from "../../../shared/protocol.ts";
import { langOf, translator } from "../../words.ts";
import { ask } from "../agents/calls.ts";
import { reason, state, type Task } from "../state.ts";

/** The commands of a task after these lines, oldest first. Pure. */
export function heard(before: readonly BackgroundCommand[], lines: readonly AgentLine[]): readonly BackgroundCommand[] {
  let now = before;
  for (const l of lines) {
    if (l.kind !== "reply" || l.type !== "background_command" || typeof l.body.id !== "string") continue;
    const it = l.body as unknown as BackgroundCommand;
    const at = now.findIndex((c) => c.id === it.id);
    now = at < 0 ? [...now, it] : now.with(at, it);
  }
  return now;
}

/** The process is gone, and what ran in its background with it. Pure. */
export const cutShort = (commands: readonly BackgroundCommand[], time: number): readonly BackgroundCommand[] =>
  commands.some((c) => !c.endedAt) ? commands.map((c) => (c.endedAt ? c : { ...c, endedAt: time, exitCode: null })) : commands;

/** So many commands in its background a task waits for: it does not wait for a service. */
export const awaited = (t: Task): number => (t.commands ?? []).filter((c) => !c.endedAt && !c.service).length;

/** What the user reads of it: what it is for, or else the command itself. */
export const callOf = (c: BackgroundCommand): string => c.description || c.command;

/** Have the command that a task waits for go on in the background; the agent goes on at once. Throws with the agent's words. */
export async function moveOn(task: Task): Promise<void> {
  await ask(task.id, { type: "move_to_background" }).catch((e) => {
    const why = reason(e);
    throw new Error(why.startsWith("unknown type") ? translator(langOf(state.boot))("这个版本的 pure 还不支持转到后台") : why);
  });
}

/** Stop one. Throws with the agent's words. */
export async function stopCommand(task: Task, id: string): Promise<void> {
  await ask(task.id, { type: "stop_background_command", id }).catch((e) => {
    throw new Error(reason(e));
  });
}
