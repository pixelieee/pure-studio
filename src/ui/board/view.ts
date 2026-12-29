// Which part of a board is seen, and how large. Pure functions.
import type { Box, Point } from "../../shared/board.ts";

/** What is at the upper left corner, and px of the window for one of the board. */
export interface View extends Point {
  scale: number;
}
/** The name of a page stands so far above it, in px of the window. */
export const NAMED = 24;
export const FIRST: View = { x: -40, y: -40, scale: 1 };
const [LEAST, MOST] = [0.1, 4];

export const onBoard = (v: View, p: Point): Point => ({ x: v.x + p.x / v.scale, y: v.y + p.y / v.scale });
export const inWindow = (v: View, p: Point): Point => ({ x: (p.x - v.x) * v.scale, y: (p.y - v.y) * v.scale });

/** Larger or smaller, while what is at `at` in the window stays there. */
export function zoomed(v: View, by: number, at: Point): View {
  const scale = Math.min(MOST, Math.max(LEAST, v.scale * by));
  const p = onBoard(v, at);
  return { x: p.x - at.x / scale, y: p.y - at.y / scale, scale };
}

/** One notch of a wheel. */
const NOTCH = 1.4;
/** How much a turn of the wheel with Ctrl, or two fingers, make larger. Chromium tells fingers that move apart to `n` times as
 *  a wheel of -100 ln n px, and the board follows them exactly; a wheel's own notch is many more px at once. */
export const byWheel = (px: number): number => Math.min(NOTCH, Math.max(1 / NOTCH, Math.exp(-px / 100)));

/** Whether all of the room is in sight. */
export function inSight(v: View, room: Box, w: number, h: number, foot = 72): boolean {
  const [a, b] = [inWindow(v, room), inWindow(v, { x: room.x + room.w, y: room.y + room.h })];
  return a.x >= 0 && a.y >= 0 && b.x <= w && b.y <= h - foot;
}

/** On the way from one view to another: `t` goes from 0 to 1. */
export const between = (a: View, b: View, t: number): View => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  scale: a.scale + (b.scale - a.scale) * t,
});

/** All of the room in sight, in the middle, and not larger than it is. `foot`: what the tools below take. */
export function fitted(room: Box, w: number, h: number, foot = 72, edge = 32): View {
  const scale = Math.max(LEAST, Math.min(1, (w - 2 * edge) / Math.max(1, room.w), (h - foot - 2 * edge) / Math.max(1, room.h)));
  return { x: room.x + room.w / 2 - w / 2 / scale, y: room.y + room.h / 2 - (h - foot) / 2 / scale, scale };
}

/** What stands above a page that is looked at by itself, in px of the window. */
const HEAD = 36;

/** One page as wide as there is room, not larger than it is, from its top on. */
export function across(room: Box, w: number, edge = 16): View {
  const scale = Math.max(LEAST, Math.min(1, (w - 2 * edge) / Math.max(1, room.w)));
  return { x: room.x + room.w / 2 - w / 2 / scale, y: room.y - (HEAD + edge) / scale, scale };
}
