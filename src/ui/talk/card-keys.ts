// The keyboard on a card that is answered with yes or no: it goes to the yes, but never by accident.
import { type KeyboardEvent as KeyDown, type RefObject, useEffect, useRef, useState } from "react";
import { message, SETTLE_MS, unoccupied } from "./card.ts";

/** What the card does with a key that is pressed in it. `yes`: Ctrl+Enter was pressed, wherever the keyboard is. */
export function useCardKeys(card: RefObject<HTMLElement | null>, yes: () => void): (e: KeyDown<HTMLElement>) => void {
  const [born] = useState(() => performance.now());
  const latest = useRef(yes);
  latest.current = yes;
  // The keys go to the card, unless something is being written.
  useEffect(() => {
    if (unoccupied()) card.current?.querySelector<HTMLElement>(".once")?.focus();
  }, [card]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.repeat) latest.current();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  return (e) => {
    if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return;
    // The menu beside the button moves by its own keys.
    if ((e.target as HTMLElement).closest(".menu")) return;
    const rows = [...card.current!.querySelectorAll<HTMLElement>(".buttons > button, .buttons .split > button")];
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (step) {
      e.preventDefault();
      rows.at((rows.indexOf(document.activeElement as HTMLElement) + step) % rows.length)?.focus();
    } else if (e.key === "Enter" || e.key === " ") {
      if (e.repeat || performance.now() - born < SETTLE_MS) e.preventDefault();
    } else if (e.key.length === 1) message()?.focus(); // the user writes a message: the key goes there
  };
}
