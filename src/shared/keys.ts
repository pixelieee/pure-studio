// Keys by the names that the window gives them, the same in both processes. A chord is written "Ctrl+Shift+D": on a Mac
// "Ctrl" is the command key and "Control" is ⌃, so that one table serves both.

/** A key press, however an event of the browser or of Electron calls its parts. */
export interface KeyPress {
  key: string;
  code: string;
  ctrl: boolean;
  meta: boolean;
  alt: boolean;
  shift: boolean;
}

/** Keys whose name on the keyboard is another one in the event. */
const NAMES: Record<string, string> = {
  Escape: "Esc",
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  " ": "Space",
  "=": "+",
  "-": "−",
};
/** What is printed on a key, for when what it types is something else. */
const PLACES: Record<string, string> = {
  Backquote: "`",
  Backslash: "\\",
  BracketLeft: "[",
  BracketRight: "]",
  Comma: ",",
  Equal: "+",
  Minus: "−",
  Period: ".",
  Quote: "'",
  Semicolon: ";",
  Slash: "/",
};
const HELD = ["Control", "Shift", "Alt", "Meta", "AltGraph"];

function nameOf({ key, code, alt, shift }: KeyPress): string {
  if (code === "Backquote") return "`"; // a dead key in many languages, and in an input method
  const place = /^(?:Key|Digit)([A-Z0-9])$/.exec(code)?.[1] ?? PLACES[code];
  if (/^[a-z]$/i.test(key) && !alt) return key.toUpperCase();
  // Shift and ⌥ type another sign, and an input method hides which key it was.
  const hidden = alt || shift || key === "Process" || key === "Dead" || (key.length === 1 && key > "~");
  if (hidden && place && !(key.length > 1 && key !== "Process" && key !== "Dead")) return place;
  return NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key);
}

/** The chord of a key press; "" while only keys are down that wait for another. */
export function chordOf(e: KeyPress, mac: boolean): string {
  if (HELD.includes(e.key)) return "";
  const main = mac ? e.meta : e.ctrl;
  const other = mac ? e.ctrl && "Control" : e.meta && "Win";
  return [main && "Ctrl", other, e.alt && "Alt", e.shift && "Shift", nameOf(e)].filter(Boolean).join("+");
}

/** The keys of a chord one by one. The last one may itself be "+". */
export const partsOf = (chord: string): string[] => (chord ? chord.split(/(?<=[^+])\+(?=.)/) : []);
