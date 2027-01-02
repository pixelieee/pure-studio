// The headings of a Markdown document, and how a link names one.
import { blocks, type Inline } from "../../talk/prose/markdown.ts";

export interface Head {
  /** 1 for the largest of this document, 3 at most. */
  level: number;
  words: string;
}

const wordsOf = (parts: readonly Inline[]): string =>
  parts.map((p) => ("parts" in p ? wordsOf(p.parts) : p.kind === "br" ? " " : p.text)).join("");

/** The headings of a document, in their order. */
export function headsOf(text: string): Head[] {
  const all = blocks(text).filter((b) => b.kind === "h");
  const top = Math.min(...all.map((h) => h.level));
  return all.map((h) => ({ level: Math.min(h.level - top + 1, 3), words: wordsOf(h.parts).trim() }));
}

/** A heading as a link of the same document names it. */
export const slugOf = (words: string): string =>
  words
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "")
    .replace(/\s/g, "-");
