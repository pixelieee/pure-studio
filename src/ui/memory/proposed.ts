// What a conversation would remember, and what the agent remembered by itself. Pure.
import type { MadeChange, Suggestion } from "../../shared/config.ts";
import type { Item } from "../talk/thread.ts";
import type { Word } from "../words.ts";
import { saidIn } from "./lines.ts";

/** The texts that the last turn was to remember, or to forget. */
export function proposed(items: readonly Item[]): string[] {
  const before = items.findLastIndex((i, at) => i.kind === "end" && at < items.length - 1);
  return items
    .slice(before + 1)
    .flatMap((i) => (i.kind === "steps" ? i.steps.filter((s) => s.tool === "remember").map((s) => s.what) : []));
}

const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();

/** Those that still wait for the user. The agent also names one that it suggested in an earlier conversation. */
export function waitingOf(texts: readonly string[], all: readonly Suggestion[]): Suggestion[] {
  const mine = new Set(texts.map(oneLine));
  return all.filter((s) => mine.has(oneLine(s.text)));
}

/** One change that the agent made by itself: the words, and what became of them. */
export interface Kept {
  n: number;
  text: string;
  how: Word;
}

const wordsOf = ({ added, removed }: MadeChange): string => saidIn((added ?? removed)?.line ?? "").text;

/** What the agent changed by itself in the last turn. A text that an earlier turn had too goes for its latest change. */
export function changedBy(texts: readonly string[], saved: readonly MadeChange[] = []): Kept[] {
  const mine = new Set(texts.map((t) => saved.findLast((c) => wordsOf(c) && oneLine(t).endsWith(oneLine(wordsOf(c))))));
  return saved
    .filter((c) => mine.has(c))
    .map((c) => ({ n: c.n, text: wordsOf(c), how: !c.added ? "已删除记忆" : c.removed ? "已更新记忆" : "已记住" }));
}
