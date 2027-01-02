// When a waiting message goes out. One that is not to wait for the step under way: the step is stopped, and the task goes
// on with the message. One that waits for the end of the task: after that, one at a time, each as a task of its own, or as soon
// as the task itself only waits, which can take long.
import { forAgent } from "../../talk/pictures/pictures.ts";
import { cameToEnd, halting, letGo, type Waiting } from "../../talk/thread.ts";
import { change, taskOf } from "../state.ts";
import { arrived, say } from "./messages.ts";

/** By task, what goes out as soon as it has stopped. */
const next = new Map<string, Waiting>();

/** Stop what a task does now. What was said into it goes out after that, as one message: an agent of ours lets go of
 * what it has not taken in when it is stopped. Another maker's goes on with what is queued by itself. */
export function sendNow(id: string): void {
  const task = taskOf(id);
  if (!task || next.has(id)) return;
  if (!task.thread.running) {
    sendHeld(id);
    return;
  }
  if (task.guest) {
    window.studio.send(id, { type: "interrupt" });
    return;
  }
  const { thread } = task;
  const asides = thread.asides.filter((a) => !a.side && !a.missed);
  // The one that the turn begins with is taken in before the stop, and would be said twice.
  const first = thread.queued.filter((q) => q.begins);
  const all = [...thread.queued.filter((q) => !q.begins), ...asides];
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
  change(id, (t) => ({
    ...t,
    thread: { ...t.thread, asides: t.thread.asides.filter((a) => !asides.includes(a)), queued: [...first, one] },
  }));
  // Not before the message that it began with. The commands in its background go on, with the one it waits for.
  void arrived(id).then(() => {
    if (taskOf(id)?.thread.running) window.studio.send(id, { type: "interrupt", keep: true });
    else stoppedFor(id);
  });
}

/** The task only waits for what runs beside it: what was kept until its end goes into it, in order. */
export function handIn(id: string): void {
  const { thread } = taskOf(id) ?? {};
  const kept = thread?.waits && !halting(thread) ? thread.queued.filter((q) => q.held) : [];
  if (!kept.length) return;
  change(id, (t) => ({ ...t, thread: letGo(t.thread) }));
  for (const { text, pictures } of kept) window.studio.send(id, { type: "prompt", content: text, ...forAgent(pictures) });
}

/** The first message that was kept until now goes out. */
function sendHeld(id: string): void {
  const one = taskOf(id)?.thread.queued.find((q) => q.held);
  if (one) release(id, one);
}

/** The task has stopped: what it was stopped for goes out, or the next that waited for its end. After a failure or a stop
 * by the user that one stays, until they send it. */
export function stoppedFor(id: string): void {
  const one = next.get(id);
  next.delete(id);
  const task = taskOf(id);
  if (!task) return;
  if (one) release(id, one);
  else if (cameToEnd(task.thread)) sendHeld(id);
}

function release(id: string, one: Waiting): void {
  change(id, (t) => ({ ...t, thread: { ...t.thread, queued: t.thread.queued.filter((q) => q !== one) } }));
  void say(taskOf(id)!, one.text, one.pictures);
}
