// What the app itself asks before an agent goes on in a page. It waits among the other questions of the task.
import type { PageNews } from "../../shared/bridge.ts";
import { answered } from "../talk/thread.ts";
import { langOf, translator } from "../words.ts";
import { noticeOf } from "./notices.ts";
import { change, state, taskOf } from "./state.ts";

/** A question has come, or nobody waits for its answer any more. */
export function onPageAsk(news: PageNews & { kind: "ask" | "askOver" }): void {
  const { task: id, id: ask } = news;
  const before = taskOf(id);
  if (news.kind === "askOver") {
    if (before) change(id, (t) => ({ ...t, thread: answered(t.thread, ask) }));
    return;
  }
  // Nobody could answer it.
  if (!before) {
    window.studio.answerPage(ask, null);
    return;
  }
  change(id, ({ thread, ...t }) => ({
    ...t,
    thread: { ...thread, asks: [...thread.asks, { kind: "page", id: ask, agent: "agent", question: news.question }] },
  }));
  const after = taskOf(id)!;
  const notice = noticeOf(before.thread, after.thread);
  if (notice) window.studio.notify(id, notice.about, `${translator(langOf(state.boot))(notice.what)} · ${after.title}`, notice.detail);
}

export function answerPage(task: string, id: string, answer: string | null): void {
  window.studio.answerPage(id, answer);
  change(task, (t) => ({ ...t, thread: answered(t.thread, id) }));
}
