// What was copied on a board. The clipboard of the system gets its words, for other programs; the shapes stay here, and come
// back for as long as those words are still what is on it.
import type { Shape } from "../../shared/board.ts";
import { copyAndSay } from "../parts/copied.tsx";

/** Shapes, a part of a page as HTML, or words from anywhere. */
export type Clip = { shapes: readonly Shape[] } | { part: string } | { text: string };

let kept: { clip: Clip; text: string } | null = null;

const plain = (text: string) => text.replace(/\r\n/g, "\n");

export function copy(clip: Clip, text: string): void {
  kept = { clip, text };
  void copyAndSay(text);
}

/** What a paste brings that has this text; null where there is nothing for a board. */
export function pasted(text: string): Clip | null {
  if (kept && plain(text) === plain(kept.text)) return kept.clip;
  return text.trim() ? { text: plain(text).trim() } : null;
}
