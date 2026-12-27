// What the app itself asks before an agent goes on. It waits among the other questions of the task.
import type { OwnAskNews } from "../../shared/own-asks.ts";
import { answered, waits } from "../talk/thread.ts";
import { langOf, translator } from "../words.ts";
import { change, state, taskOf } from "./state.ts";

/** A question has come, or nobody waits for its answer any more. */
export function onAsk(news: OwnAskNews): void {
  const task = taskOf(news.task);
  if (news.kind === "settled") {
    if (task) change(news.task, (t) => ({ ...t, thread: answered(t.thread, news.id) }));
    return;
  }
  const { ask } = news;
  // Nobody could answer it.
  if (!task) {
    window.studio.answerAsk(ask.id, false);
    return;
  }
  change(news.task, (t) => ({ ...t, thread: waits(t.thread, ask) }));
  const t = translator(langOf(state.boot));
  window.studio.notify(news.task, "waiting", `${t("待你确认")} · ${task.title}`, ask.kind === "tab" ? ask.title || ask.url : ask.program);
}

export function answerOwn(task: string, ask: string, allow: boolean): void {
  window.studio.answerAsk(ask, allow);
  change(task, (t) => ({ ...t, thread: answered(t.thread, ask) }));
}
