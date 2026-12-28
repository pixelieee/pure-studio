// The desktop programs that agents use, as the main process tells of them.
import type { ComputerNews } from "../../shared/computer.ts";
import { called } from "../talk/thread.ts";
import { change } from "./state.ts";

export function onComputer({ task, now }: ComputerNews): void {
  if (now?.name) change(task, (t) => ({ ...t, thread: called(t.thread, now.program, now.name!) }));
  change(task, ({ uses: _, ...t }) => (now ? { ...t, uses: now } : t));
}

/** Stop a task that uses a program, at once: the main process lets go of the program before the agent hears of it. */
export const letGo = (task: string): void => window.studio.send(task, { type: "interrupt" });
