// A message that is not to wait for the step under way: the step is stopped, and the task goes on with the message.
import type { Waiting } from "../talk/thread.ts";
import { say } from "./messages.ts";
import { change, taskOf } from "./state.ts";

/** By task, what goes out as soon as it has stopped. */
const next = new Map<string, Waiting>();

/** Stop what a task does now. What was said into it goes out after that, as one message: an agent of ours lets go of
 * what it has not taken in when it is stopped. Another maker's goes on with what is queued by itself. */
export function sendNow(id: string): void {
  const task = taskOf(id);
  if (!task?.thread.running || next.has(id)) return;
  if (task.guest) {
    window.studio.send(id, { type: "interrupt" });
    return;
  }
  const { thread } = task;
  const asides = thread.asides.filter((a) => !a.side && !a.missed);
  const all = [...thread.queued, ...asides];
  if (!all.length) return;
  const one: Waiting = {
    text: all
      .map((m) => m.text)
      .filter(Boolean)
      .join("\n\n"),
    pictures: all.flatMap((m) => m.pictures ?? []),
    now: true,
  };
  next.set(id, one);
  // An answer that is still on its way finds no message any more, and is let go.
  change(id, (t) => ({ ...t, thread: { ...t.thread, asides: t.thread.asides.filter((a) => !asides.includes(a)), queued: [one] } }));
  window.studio.send(id, { type: "interrupt" });
}

/** The task has stopped: what it was stopped for goes out. */
export function stoppedFor(id: string): void {
  const one = next.get(id);
  if (!next.delete(id) || !one || !taskOf(id)) return;
  change(id, (t) => ({ ...t, thread: { ...t.thread, queued: t.thread.queued.filter((q) => q !== one) } }));
  void say(taskOf(id)!, one.text, one.pictures);
}
