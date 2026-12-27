// What a conversation would remember, and what the agent remembered by itself. Pure.
import type { Memory, Suggestion } from "../../shared/config.ts";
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

/** What the agent changed by itself, when the last turn did it: the words, and what became of them. */
export function changedBy(texts: readonly string[], saved: Memory["saved"]): { n: number; text: string; how: Word } | undefined {
  const line = saved?.added ?? saved?.removed;
  if (!saved || !line) return undefined;
  const { text } = saidIn(line.line);
  if (!texts.some((t) => oneLine(t).endsWith(oneLine(text)))) return undefined;
  return { n: saved.n, text, how: !saved.added ? "已忘掉" : saved.removed ? "已改记" : "已记住" };
}
