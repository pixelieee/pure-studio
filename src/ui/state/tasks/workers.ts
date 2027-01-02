// What the user does with the workers of a task: looking at one, telling it something, stopping it.
import { busy as atWork, received, sending } from "../../crew/swarm.ts";
import { ask } from "../agents/calls.ts";
import { stopCompact } from "../settings.ts";
import { change, front, reason, set, state, taskOf } from "../state.ts";
import { uncover } from "../view.ts";
import { interrupt } from "./messages.ts";
import { show } from "./tasks.ts";

/** Show the conversation of a worker in the place of the task's own, or without a name that one again. */
export function openWorker(task: string, name = ""): void {
  if (name && !taskOf(task)?.talks?.[name]) return;
  if (state.open !== task || state.settings) show(task, name);
  else if (state.worker !== name) set({ worker: name });
  uncover();
}

/** What the user is writing to a worker. */
export const aim = (task: string, name: string, text: string): void => change(task, (t) => ({ ...t, aimed: { ...t.aimed, [name]: text } }));

/** Stop what is in front: the worker, or the task with all of them. */
export function halt(): void {
  const task = front(state);
  if (!state.worker) return void (task?.packing ? stopCompact(task.id) : task?.thread.running && interrupt());
  if (task?.swarm.workers.some((w) => w.name === state.worker && atWork(w)))
    void stopWorker(task.id, state.worker).catch((e: Error) => set({ trouble: e.message }));
}

/** Send a worker a message while it works. Throws with the agent's words, and what was written is there again. */
export async function tellWorker(task: string, name: string, content: string): Promise<void> {
  uncover();
  change(task, (t) => ({ ...t, swarm: sending(t.swarm, name, content) }));
  aim(task, name, "");
  try {
    await ask(task, { type: "steer_worker", name, content });
  } catch (e) {
    change(task, (t) => ({ ...t, swarm: received(t.swarm, name, content) }));
    if (!taskOf(task)?.aimed?.[name]) aim(task, name, content);
    throw new Error(reason(e));
  }
}

/** Stop a worker; done once its process has ended. Throws with the agent's words. */
export async function stopWorker(task: string, name: string): Promise<void> {
  await ask(task, { type: "stop_worker", name }).catch((e) => {
    throw new Error(reason(e));
  });
}
