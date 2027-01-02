// How Chromium's numbers and keys are called in the window: why a page did not open, and which keys were pressed.
import type { PageAct, PageFailure } from "../../shared/bridge.ts";
import { chordOf, type KeyPress } from "../../shared/keys.ts";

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

/** The chord of a key press as Electron tells it. */
export const keyOf = ({ control, ...e }: Omit<KeyPress, "ctrl"> & { control: boolean }, mac = process.platform === "darwin"): string =>
  chordOf({ ...e, ctrl: control }, mac);

/** What a browser's own keys do in a page. */
export const PAGE_KEYS: Record<string, PageAct> = {
  "Ctrl+R": "reload",
  F5: "reload",
  ...(process.platform === "darwin" ? { "Ctrl+[": "back", "Ctrl+]": "forward" } : { "Alt+←": "back", "Alt+→": "forward" }),
};
