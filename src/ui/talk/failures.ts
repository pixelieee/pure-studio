// What went wrong with a task, told from the words of the model service, and what the user can do about it. Pure.
// Only what the words say: a failure that is not known here keeps its own text.
import type { Word } from "../words.ts";

/** `go-on`: the agent goes on from what it has. */
export type Remedy = "go-on" | "key" | "model" | "compact" | "new-task";

export interface Cause {
  says: Word;
  /** What may help, the likeliest first. */
  remedies: readonly Remedy[];
  /** Going on fails again until the user changed something. */
  stuck?: true;
}

const CAUSES = {
  none: { says: "还没有接入模型服务", remedies: ["key"], stuck: true },
  key: { says: "模型服务没有接受密钥", remedies: ["key", "model"], stuck: true },
  forbidden: { says: "模型服务拒绝了这次请求", remedies: ["go-on", "key", "model"] },
  quota: { says: "模型服务的额度或余额不够了", remedies: ["go-on", "key", "model"] },
  many: { says: "请求太多，模型服务要我们等一等", remedies: ["go-on", "model"] },
  busy: { says: "模型服务现在太忙", remedies: ["go-on", "model"] },
  service: { says: "模型服务出错了", remedies: ["go-on", "model"] },
  offline: { says: "连不上模型服务", remedies: ["go-on"] },
  silent: { says: "模型服务太久没有回应", remedies: ["go-on", "model"] },
  broken: { says: "回答到一半，连接断了", remedies: ["go-on"] },
  long: { says: "对话太长，这个模型装不下了", remedies: ["compact", "new-task", "model"], stuck: true },
  model: { says: "用不了这个模型", remedies: ["model"], stuck: true },
  request: { says: "模型服务不接受这次请求", remedies: ["go-on", "model"] },
} as const satisfies Record<string, Cause>;

/** Words that tell the cause whatever the status is, or where there is none. The first that fits counts. */
const WORDS: [RegExp, keyof typeof CAUSES][] = [
  [/no provider is set up/i, "none"],
  [/insufficient[_ ]quota|exceeded your current quota|credit balance is too low|insufficient (?:balance|credits)/i, "quota"],
  [/rate[ _-]?limit|too many requests/i, "many"],
  [/no longer fits|context_length_exceeded|maximum context|prompt is too long|input (?:is )?too long/i, "long"],
  [/overloaded/i, "busy"],
  [/cannot connect|^connection error|ECONNREFUSED|ENOTFOUND|EAI_AGAIN/i, "offline"],
  [/the stream stalled|no answer \(|timed out/i, "silent"],
  [/the stream broke off|stream ended before|ECONNRESET/i, "broken"],
];

/** Null for what is not known here. */
export function causeOf(message: string): Cause | null {
  // "openai: 401 …", "401 {…}", "API error 401: …": a number elsewhere in the text is no status.
  const status = Number(/^(?:[\w.-]+: |API error )?([45]\d\d)\b/.exec(message)?.[1] ?? 0);
  if (status === 401) return CAUSES.key;
  const told = WORDS.find(([words]) => words.test(message));
  if (told) return CAUSES[told[1]];
  if (status === 402) return CAUSES.quota;
  if (status === 403) return CAUSES.forbidden;
  if (status === 404 && /model/i.test(message)) return CAUSES.model;
  if (status === 408 || status === 504) return CAUSES.silent;
  if (status === 429) return CAUSES.many;
  if (status === 503 || status === 529) return CAUSES.busy;
  if (status >= 500) return CAUSES.service;
  return status ? CAUSES.request : null;
}

/** What to offer. `mended`: the key, the model or the conversation was changed since, so that going on may work now. */
export function remediesFor(cause: Cause | null, { mended, packs }: { mended: boolean; packs: boolean }): Remedy[] {
  const all: readonly Remedy[] = cause?.remedies ?? ["go-on", "model"];
  const rest = all.filter((r) => r !== "go-on" && (r !== "compact" || packs));
  return all.includes("go-on") || mended ? ["go-on", ...rest] : rest;
}
