// What the app itself asks before an agent goes on. It waits among the other questions of the task.
import { shortOf } from "../../shared/address.ts";
import type { OwnAsk, OwnAskNews, TypedLogin } from "../../shared/own-asks.ts";
import { nameIn } from "../talk/labels/program-name.ts";
import { answered, called, denied, waits } from "../talk/thread.ts";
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
  const named = ask.kind !== "tab" && ask.kind !== "login" && ask.name;
  change(news.task, (t) => ({ ...t, thread: waits(named ? called(t.thread, ask.program, named) : t.thread, ask) }));
  const t = translator(langOf(state.boot));
  window.studio.notify(news.task, "waiting", `${t("待你确认")} · ${task.title}`, aboutOf(ask, t));
}

function aboutOf(ask: OwnAsk, t: ReturnType<typeof translator>): string {
  if (ask.kind === "tab") return ask.title || ask.url;
  if (ask.kind === "login") return shortOf(ask.site);
  return nameIn(ask.program, t, ask.name);
}

/** Yes or no. `why` tells the agent why not; `chosen`: which of several things the yes is for. */
export function answerOwn(task: string, ask: OwnAsk, allow: boolean, why?: string, chosen?: string): void {
  window.studio.answerAsk(ask.id, allow, why, chosen);
  change(task, (t) => ({ ...t, thread: allow ? answered(t.thread, ask.id) : denied(t.thread, ask) }));
}

/** What the user typed goes to the page; without it they sign in there by hand. The window keeps none of it. */
export function signIn(task: string, ask: OwnAsk, typed?: TypedLogin): void {
  if (typed) window.studio.typeLogin(ask.id, typed);
  else window.studio.signInAlone(ask.id);
  change(task, (t) => ({ ...t, thread: answered(t.thread, ask.id) }));
}
