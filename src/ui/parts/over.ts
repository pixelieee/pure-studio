// What lies over a web page. A page is drawn by the system above all of the window, so it has to give way to it (pane/web.tsx),
// and is told of it by the event that menus and dialogs send by themselves.
import { useLayoutEffect } from "react";

/** Boxes over the window, whatever is below them; and small ones, which count where they meet the page. */
export const ALL_OVER = "dialog[open], .slim > .slide";
export const PART_OVER = ":popover-open, .copied p, main .gone, .remark";

/** For something that comes and goes over the window and is no menu and no dialog. */
export function useOver(on: boolean): void {
  // biome-ignore lint/correctness/useExhaustiveDependencies: said each time that it comes or goes
  useLayoutEffect(() => void document.dispatchEvent(new Event("toggle")), [on]);
}
