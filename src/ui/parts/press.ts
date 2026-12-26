// Which key was pressed, by the names that the interface shows for keys.

/** Keys whose name on the keyboard is another one in the event. */
const NAMES: Record<string, string> = {
  Esc: "escape",
  "←": "arrowleft",
  "→": "arrowright",
  "↑": "arrowup",
  "↓": "arrowdown",
  "+": "=",
  "−": "-",
};

/** "Ctrl" also answers to the command key of a Mac; "1–9" is any of these. */
export const pressed = (e: KeyboardEvent, keys: readonly string[]): boolean => {
  const key = keys.at(-1)!;
  const now = e.key.toLowerCase();
  return (
    // An input method gives this key another name; its place is the same.
    (key === "`" ? e.code === "Backquote" : key === "1–9" ? /^[1-9]$/.test(now) : (NAMES[key] ?? key.toLowerCase()) === now) &&
    (e.ctrlKey || e.metaKey) === keys.includes("Ctrl") &&
    e.shiftKey === keys.includes("Shift") &&
    e.altKey === keys.includes("Alt")
  );
};
