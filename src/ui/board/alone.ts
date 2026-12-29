// A page without interaction that is looked at by itself: the board shows it as wide as there is room, so that all that can be
// done with a page on the board can be done with it there, and shows what it showed before when that is over.
import { type RefObject, useLayoutEffect, useRef } from "react";
import type { Page } from "./pick.ts";
import { across, type View } from "./view.ts";

export function useAlone(
  page: Page | undefined,
  box: RefObject<HTMLElement | null>,
  view: View | null,
  setView: (v: View | null) => void,
): void {
  const now = useRef({ page, view, setView });
  now.current = { page, view, setView };
  const id = page?.id;
  useLayoutEffect(() => {
    if (!id) return;
    const was = now.current.view;
    const el = box.current!;
    const look = () => now.current.page && el.clientWidth && now.current.setView(across(now.current.page, el.clientWidth));
    look();
    let width = el.clientWidth;
    const watch = new ResizeObserver(() => {
      if (el.clientWidth !== width) look();
      width = el.clientWidth;
    });
    watch.observe(el);
    return () => {
      watch.disconnect();
      now.current.setView(was);
    };
  }, [id, box]);
}
