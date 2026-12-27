// Where the window was when it was last used, in a file of its own: it opens there again.
import fs from "node:fs";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
/** The window as it is when it does not fill the screen, and whether it did. */
export interface Place extends Box {
  full: boolean;
}

/** The conversation alone fits in it (see `fitSide` in ui/state/view.ts). */
export const LEAST = { width: 480, height: 480 };
const USUAL = { width: 1280, height: 820 };
/** So much of the title bar has to be on a screen, or nobody could take the window there. */
const HOLD = { width: 120, height: 24 };

/** The part of a line that both cover. */
const shared = (a: number, long: number, b: number, wide: number): number => Math.min(a + long, b + wide) - Math.max(a, b);

/**
 * Where to open: at the old place, as far as its screen is still there and as large; else in the middle of the main
 * one. `screens` are the parts of the screens that windows may cover, the main one first.
 */
export function placeOn(screens: readonly [Box, ...Box[]], old: Place | null): Box {
  const on =
    old &&
    screens.find((s) => shared(old.x, old.width, s.x, s.width) >= HOLD.width && shared(old.y, HOLD.height, s.y, s.height) >= HOLD.height);
  const screen = on ?? screens[0];
  const size = old ?? USUAL;
  const width = Math.max(LEAST.width, Math.min(size.width, screen.width));
  const height = Math.max(LEAST.height, Math.min(size.height, screen.height));
  if (on && old) return { x: old.x, y: old.y, width, height };
  return {
    x: Math.round(screen.x + Math.max(0, screen.width - width) / 2),
    y: Math.round(screen.y + Math.max(0, screen.height - height) / 2),
    width,
    height,
  };
}

/** Null where there is no file yet, or a damaged one. */
export function readPlace(file: string): Place | null {
  try {
    const { x, y, width, height, full } = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
    const box = { x, y, width, height } as Box;
    return Object.values(box).every(Number.isInteger) ? { ...box, full: full === true } : null;
  } catch {
    return null;
  }
}

export const writePlace = (file: string, place: Place): void => fs.writeFileSync(file, JSON.stringify(place));
