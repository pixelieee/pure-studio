// What a conversation would remember. Pure.
import type { Suggestion } from "../../shared/config.ts";
import type { Item } from "../talk/thread.ts";

/** The texts that the last turn suggested to remember. */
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
