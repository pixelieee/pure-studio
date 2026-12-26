// How Chromium's numbers and keys are called in the window: why a page did not open, and which keys were pressed.
import type { PageFailure } from "../shared/bridge.ts";

/** Why a page did not open, by Chromium's net error. Undefined when it was only stopped, or went elsewhere. */
export function failureOf(code: number): PageFailure | undefined {
  if (code === -3 || code === 0) return undefined;
  if (code === -102 || code === -324) return "refused";
  if (code === -105 || code === -137) return "unknown";
  if (code === -106) return "offline";
  if (code === -118 || code === -7) return "slow";
  if (code <= -200 && code > -300) return "unsafe";
  return "other";
}

/** A key as the window's own table writes it (ui/keys.ts): "Ctrl+Shift+Tab". */
export function keyOf(e: { key: string; code: string; control: boolean; meta: boolean; alt: boolean; shift: boolean }): string {
  const arrows: Record<string, string> = { ArrowLeft: "←", ArrowRight: "→" };
  // An input method gives this key another name; its place is the same.
  const key = e.code === "Backquote" ? "`" : (arrows[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key));
  return [(e.control || e.meta) && "Ctrl", e.alt && "Alt", e.shift && "Shift", key].filter(Boolean).join("+");
}
