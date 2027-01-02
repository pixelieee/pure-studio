// Which slide is shown now, and what leads to another one.
import { type KeyboardEvent, useState } from "react";
import type { Page } from "../pick.ts";
import { turnedTo } from "./slides.ts";

export interface Turns {
  slides: readonly Page[];
  at: number;
  page: Page | undefined;
  /** To the slide at this place; nowhere without one. */
  go: (to: number | undefined) => void;
  turn: (key: string) => void;
  over: () => void;
  onKey: (e: KeyboardEvent) => void;
}

/** `slides`: in their order. `first`: the one to begin with. `end`: with the one that was shown last. */
export function useTurns(slides: readonly Page[], first: string, end: (last: string) => void): Turns {
  const [id, setId] = useState(first);
  // One that the agent takes away meanwhile is followed by the first.
  const at = Math.max(
    0,
    slides.findIndex((s) => s.id === id),
  );
  const page = slides[at];
  const go = (to: number | undefined) => to !== undefined && setId(slides[to]!.id);
  const turn = (key: string) => go(turnedTo(key, at, slides.length));
  const over = () => end(page?.id ?? first);
  const onKey = (e: KeyboardEvent) => {
    // None of them is for the board, or for the window.
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // A button that has the keyboard keeps the keys that press it.
    if ((e.key === " " || e.key === "Enter") && (e.target as Element).closest("button")) return;
    e.preventDefault();
    if (e.key === "Escape") over();
    else turn(e.key);
  };
  return { slides, at, page, go, turn, over, onKey };
}
