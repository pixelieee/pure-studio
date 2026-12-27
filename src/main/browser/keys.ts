// Keys and clicks as Chromium's debugging protocol takes them. Pure.

const NAMED: Record<string, [code: number, text?: string]> = {
  Enter: [13, "\r"],
  Tab: [9],
  Escape: [27],
  Backspace: [8],
  Delete: [46],
  Space: [32, " "],
  ArrowUp: [38],
  ArrowDown: [40],
  ArrowLeft: [37],
  ArrowRight: [39],
  Home: [36],
  End: [35],
  PageUp: [33],
  PageDown: [34],
};
const HELD: Record<string, number> = { Alt: 1, Control: 2, Ctrl: 2, Meta: 4, Shift: 8 };

export interface Key {
  /** The two events, down and up. */
  events: Record<string, unknown>[];
  /** Whether it writes something into a field. */
  writes: boolean;
}

/**
 * "Enter", "a", "Control+a", "Shift+Tab". Throws for what is no key, and for those of the clipboard: what is in it is the
 * user's, and has nothing to do with the page.
 */
export function keyFor(text: string): Key {
  const parts = text === "+" ? ["+"] : text.split("+").map((p) => p.trim());
  const name = parts.pop() ?? "";
  const modifiers = parts.reduce((sum, p) => sum | (Object.hasOwn(HELD, p) ? HELD[p]! : Number.NaN), 0);
  if (parts.some((p) => !Object.hasOwn(HELD, p)) || !(Object.hasOwn(NAMED, name) || [...name].length === 1))
    throw new Error(
      `No key ${JSON.stringify(text.slice(0, 40))}. Give one character, or one of ${Object.keys(NAMED).join(", ")}; with Control+, Shift+ or Alt+ before it.`,
    );
  const command = (modifiers & ~HELD.Shift!) !== 0;
  if (command && /^[cvx]$/i.test(name)) throw new Error("The clipboard is the user's: it can't be used here.");
  const [code = 0, says] = NAMED[name] ?? [
    /^[a-z\d]$/i.test(name) ? name.toUpperCase().charCodeAt(0) : 0,
    modifiers & HELD.Shift! ? name.toUpperCase() : name,
  ];
  const place = NAMED[name] ? name : /^[a-z]$/i.test(name) ? `Key${name.toUpperCase()}` : /^\d$/.test(name) ? `Digit${name}` : "";
  const typed = command ? undefined : says;
  const both = {
    modifiers,
    key: name === "Space" ? " " : NAMED[name] ? name : (says ?? name),
    code: place,
    windowsVirtualKeyCode: code,
    nativeVirtualKeyCode: code,
  };
  const down = {
    ...both,
    type: typed ? "keyDown" : "rawKeyDown",
    ...(typed && { text: typed, unmodifiedText: typed }),
    // A Mac does not take the keys alone for this.
    ...(command && /^a$/i.test(name) && { commands: ["selectAll"] }),
  };
  return { events: [down, { ...both, type: "keyUp" }], writes: !!typed && name !== "Enter" };
}

/** A click with the left button, in the pixels of the page. */
export const clickAt = (x: number, y: number): Record<string, unknown>[] => [
  { type: "mouseMoved", x, y, button: "none", buttons: 0 },
  { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 },
  { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 },
];
