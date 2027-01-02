// The headings of a Markdown document, and how a link names one.
import { blocks, type Inline } from "../../talk/prose/markdown.ts";

export interface Head {
  /** 1 for the largest of this document, 3 at most. */
  level: number;
  words: string;
}

/** What a line says, without its marks. */
export const wordsOf = (parts: readonly Inline[]): string =>
  parts.map((p) => ("parts" in p ? wordsOf(p.parts) : p.kind === "br" ? " " : p.text)).join("");

/** As they are listed: what is the largest here stands first. */
export function listed(all: readonly Head[]): Head[] {
  const top = Math.min(...all.map((h) => h.level));
  return all.map((h) => ({ level: Math.min(h.level - top + 1, 3), words: h.words.trim() }));
}

/** The headings of a document, in their order. */
export const headsOf = (text: string): Head[] =>
  listed(blocks(text).flatMap((b) => (b.kind === "h" ? { level: b.level, words: wordsOf(b.parts) } : [])));

/** A heading as a link of the same document names it. */
export const slugOf = (words: string): string =>
  words
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "")
    .replace(/\s/g, "-");
