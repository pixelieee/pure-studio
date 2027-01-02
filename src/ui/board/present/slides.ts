// Which pages are shown one after the other, and which key leads where. Pure functions.
import type { Box } from "../../../shared/board.ts";
import { inRows } from "../view.ts";

/** The pages that go with this one: all of its size, as they are read on the board. So an app's screens on the same board are not among the slides of a talk. */
export function slidesWith<T extends Box & { id: string }>(pages: readonly T[], id: string): T[] {
  const one = pages.find((p) => p.id === id);
  return one ? inRows(pages.filter((p) => p.w === one.w && p.h === one.h)) : [];
}

/** Where a key leads from the slide `at` of `count`; undefined when it leads nowhere. */
export function turnedTo(key: string, at: number, count: number): number | undefined {
  const to = {
    ArrowRight: at + 1,
    ArrowDown: at + 1,
    PageDown: at + 1,
    " ": at + 1,
    Enter: at + 1,
    ArrowLeft: at - 1,
    ArrowUp: at - 1,
    PageUp: at - 1,
    Backspace: at - 1,
    Home: 0,
    End: count - 1,
  }[key];
  return to === undefined || to === at || to < 0 || to >= count ? undefined : to;
}

/** As large as there is room, in the middle: larger than it is, too. */
export function filling(page: { w: number; h: number }, w: number, h: number): { scale: number; x: number; y: number } {
  const scale = Math.min(w / page.w, h / page.h);
  return { scale, x: (w - page.w * scale) / 2, y: (h - page.h * scale) / 2 };
}

/** How long it has gone on, as 3:07 or 1:02:45. */
export function timeOf(ms: number): string {
  const all = Math.floor(ms / 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  const [h, m, s] = [Math.floor(all / 3600), Math.floor(all / 60) % 60, all % 60];
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}
