// What went wrong with a task, told from the words of the model service, and what the user can do about it. Pure.
// Only what the words say: a failure that is not known here keeps its own text.
import { type Trouble, troubleIn } from "../../../shared/guests.ts";
import type { ProviderCheck } from "../../../shared/protocol.ts";
import type { T, Word } from "../../words.ts";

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
  none: { says: "尚未接入模型服务", remedies: ["key"], stuck: true },
  gone: { says: "选中的模型服务无法使用", remedies: ["key", "model"], stuck: true },
  key: { says: "密钥无效或没有权限", remedies: ["key", "model"], stuck: true },
  forbidden: { says: "模型服务拒绝了这次请求", remedies: ["go-on", "key", "model"] },
  quota: { says: "模型服务的额度或余额不足", remedies: ["go-on", "key", "model"] },
  many: { says: "请求过于频繁，请稍后再试", remedies: ["go-on", "model"] },
  busy: { says: "模型服务繁忙", remedies: ["go-on", "model"] },
  service: { says: "模型服务出错", remedies: ["go-on", "model"] },
  offline: { says: "无法连接模型服务", remedies: ["go-on"] },
  silent: { says: "模型服务响应超时", remedies: ["go-on", "model"] },
  broken: { says: "回复中途连接断开", remedies: ["go-on"] },
  long: { says: "对话超出了这个模型的上下文长度", remedies: ["compact", "new-task", "model"], stuck: true },
  model: { says: "无法使用这个模型", remedies: ["model"], stuck: true },
  request: { says: "模型服务不接受这次请求", remedies: ["go-on", "model"] },
} as const satisfies Record<string, Cause>;

/** Words that tell the cause whatever the status is, or where there is none. The first that fits counts. */
const WORDS: [RegExp, keyof typeof CAUSES][] = [
  [/no provider is set up: ./i, "gone"],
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

/** What is said of a new try: why it was needed, and how many there were. pure's words: "retrying (2/11) after 503 busy", or only why. */
export function retryIn(detail: string, over: boolean, t: T, lang: "zh" | "en"): string {
  const [, attempt, why] = /^retrying \((\d+)\/\d+\) after (.*)$/s.exec(detail) ?? [];
  const tries = Number(attempt ?? 2) - 1;
  const cause = causeOf(why ?? detail);
  const says = cause === CAUSES.many ? t("请求过于频繁") : cause ? t(cause.says) : t("请求模型服务失败");
  const more = tries > 1;
  if (lang === "zh") return `${says}，${over ? (more ? `已重试 ${tries} 次` : "已重试") : more ? `正在第 ${tries} 次重试` : "正在重试"}`;
  return `${says}. ${over ? (more ? `Tried again ${tries} times` : "Tried again") : more ? `Trying again, attempt ${tries}` : "Trying again"}`;
}

/** The same in one line, or the original words where the cause is not known. */
export const failureIn = (message: string, t: T): string => {
  const cause = causeOf(message);
  return cause ? t(cause.says) : message;
};

const TROUBLES: Record<Trouble, Word> = {
  signIn: "还没有登录",
  reopen: "它无法继续以前的对话",
  gone: "该 agent 中已没有这个对话",
  missing: "没有找到这个程序",
  asks: "它在这里不能设为手动批准",
};

/** What the agent of another maker lacks, in our words, or the message as it is. `beside`: the name that stands there already. */
export function toldPlainly(message: string, t: T, beside = ""): string {
  const trouble = troubleIn(message);
  if (!trouble) return message;
  const says = t(TROUBLES[trouble.what]);
  return trouble.name === beside ? says : `${trouble.name}: ${says}`;
}

/** What came of asking a service, in a few words; the ones that are no failure are not here. */
export const CHECKS: Partial<Record<ProviderCheck["result"], { says: Word; field?: "key" | "baseURL" }>> = {
  no_key: { says: "未设置" },
  key_refused: { says: "密钥无效，请检查是否复制完整", field: "key" },
  wrong_address: { says: "无法连接这个地址，请检查地址和网络", field: "baseURL" },
  no_connection: { says: "无法连接，请检查网络" },
  timed_out: { says: "模型服务响应超时" },
  failed: { says: "模型服务出错" },
};

/** Why a key or an address was not taken, and which field it is about. Null for what is not known here. */
export function refusalOf(message: string, own: boolean): { says: Word; field?: "key" | "baseURL" } | null {
  const cause = causeOf(message);
  if (!cause) return null;
  if (/\b404\b/.test(message) && own) return { says: "这个地址没有可用的接口，请检查地址", field: "baseURL" };
  if (cause === CAUSES.key) return { says: "密钥无效，请检查是否复制完整", field: "key" };
  if (cause === CAUSES.offline)
    return own ? { says: "无法连接这个地址，请检查地址和网络", field: "baseURL" } : { says: "无法连接，请检查网络" };
  return { says: cause.says };
}

/** What to offer. `mended`: the key, the model or the conversation was changed since, so that going on may work now. */
export function remediesFor(cause: Cause | null, { mended, packs }: { mended: boolean; packs: boolean }): Remedy[] {
  const all: readonly Remedy[] = cause?.remedies ?? ["go-on", "model"];
  const rest = all.filter((r) => r !== "go-on" && (r !== "compact" || packs));
  return all.includes("go-on") || mended ? ["go-on", ...rest] : rest;
}
