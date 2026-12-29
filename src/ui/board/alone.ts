// A page without interaction that is looked at by itself: the board shows it as wide as there is room, so that all that can be
// done with a page on the board can be done with it there, and shows what it showed before when that is over.
import { type RefObject, useLayoutEffect, useRef } from "react";
import { type Board, roomOfAll } from "../../shared/board.ts";
import type { Page } from "./pick.ts";
import { measure } from "./shapes.tsx";
import { across, resized, type Size, type View } from "./view.ts";

export function useAlone(
  page: Page | undefined,
  box: RefObject<HTMLElement | null>,
  view: View | null,
  setView: (v: View | null) => void,
  board: Board,
): void {
  const now = useRef({ page, view, setView, board });
  now.current = { page, view, setView, board };
  const id = page?.id;
  /** What was seen before the first of them. */
  const before = useRef<{ view: View | null; size: Size } | null>(null);
  useLayoutEffect(() => {
    if (!id) return;
    const el = box.current!;
    const size = (): Size => ({ w: el.clientWidth, h: el.clientHeight });
    before.current ??= { view: now.current.view, size: size() };
    const look = () => now.current.page && el.clientWidth && now.current.setView(across(now.current.page, el.clientWidth, el.clientHeight));
    look();
    let was = [el.clientWidth, el.clientHeight].join();
    const watch = new ResizeObserver(() => {
      const is = [el.clientWidth, el.clientHeight].join();
      if (is !== was) look();
      was = is;
    });
    watch.observe(el);
    return () => {
      watch.disconnect();
      // Another one is turned to: what was seen before both comes back after that.
      if (now.current.page && now.current.page.id !== id) return;
      const { view, size: then } = before.current!;
      const all = roomOfAll(now.current.board, measure);
      before.current = null;
      const is = size();
      const same = !is.w || (is.w === then.w && is.h === then.h);
      now.current.setView(view && all && !same ? resized(view, all, then, is) : view);
    };
  }, [id, box]);
}
