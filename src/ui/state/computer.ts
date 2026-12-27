// The desktop programs that agents use, as the main process tells of them.
import type { ComputerNews } from "../../shared/computer.ts";
import { called } from "../talk/thread.ts";
import { change } from "./state.ts";

export function onComputer({ task, now }: ComputerNews): void {
  if (now?.name) change(task, (t) => ({ ...t, thread: called(t.thread, now.program, now.name!) }));
}
