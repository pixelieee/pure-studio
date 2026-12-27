// When the user is told about a task while they look elsewhere: it waits for them, or it is over.
import type { Notice } from "../../shared/bridge.ts";
import { causeOf } from "../talk/failures.ts";
import type { Ask, Item, Thread } from "../talk/thread.ts";
import type { Word } from "../words.ts";

/** What to say about a task after news of it, or null. `detail` is in the agent's words; `says` is ours for it. */
export function noticeOf(before: Thread, after: Thread): { about: Notice; what: Word; detail: string; says?: Word } | null {
  const ask = after.asks.at(-1);
  if (ask && !before.asks.some((a) => a.id === ask.id))
    return {
      about: "waiting",
      what: "待你确认",
      detail: wants(ask),
    };
  if (!before.running || after.running) return null;
  const since = after.items.slice(before.items.length ? before.items.length - 1 : 0);
  const failed = since.find((i): i is Extract<Item, { kind: "note" }> => i.kind === "note" && i.tone === "bad");
  if (failed) {
    const cause = failed.note === "failed" ? causeOf(failed.detail) : null;
    return { about: "over", what: "出错了", detail: failed.detail, ...(cause && { says: cause.says }) };
  }
  // The user stopped it: they know.
  if (since.some((i) => i.kind === "note" && i.note === "interrupted")) return null;
  const said = after.items.findLast((i) => i.kind === "text");
  return { about: "over", what: "已完成", detail: said?.kind === "text" ? plain(said.text) : "" };
}

function wants(ask: Ask): string {
  if (ask.kind === "approve") return ask.what || ask.tool;
  return ask.kind === "question" ? (ask.questions[0]?.question ?? "") : ask.question.title || ask.question.url;
}

/** The first line of an answer, without its marks. */
const plain = (text: string): string =>
  (text.split("\n").find((l) => /[\p{L}\p{N}]/u.test(l) && !l.startsWith("```")) ?? "").replace(/^[#>\-*\s]+|[*`]/g, "").trim();
