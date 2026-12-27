// Which chord was pressed, and how a chord is shown: in words, or with the signs of a Mac.
import { chordOf, partsOf } from "../../shared/keys.ts";

export const isMac = (): boolean => navigator.platform.startsWith("Mac");

export const chordIn = (e: KeyboardEvent): string =>
  chordOf({ key: e.key, code: e.code, ctrl: e.ctrlKey, meta: e.metaKey, alt: e.altKey, shift: e.shiftKey }, isMac());

const SIGNS: Record<string, string> = { Ctrl: "⌘", Control: "⌃", Alt: "⌥", Shift: "⇧", Enter: "↩", Tab: "⇥", Backspace: "⌫" };
/** The order in which a Mac writes the keys that are held. */
const ORDER = ["Control", "Alt", "Shift", "Ctrl"];

/** The keys of a chord as they are shown one by one. */
export function capsOf(chord: string): string[] {
  const parts = partsOf(chord);
  if (!isMac()) return parts;
  const rank = (part: string) => (ORDER.includes(part) ? ORDER.indexOf(part) : ORDER.length);
  return parts.sort((a, b) => rank(a) - rank(b)).map((p) => SIGNS[p] ?? p);
}

/** The same in one piece: "Ctrl+N", and "⌘N" on a Mac. */
export const textOf = (chord: string): string => capsOf(chord).join(isMac() ? "" : "+");
