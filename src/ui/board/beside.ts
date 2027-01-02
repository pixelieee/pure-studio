// A page makes room for the card with its tweaks: who sets something wants to see all of the page meanwhile. What was seen before comes
// back afterwards, unless the user has moved the board.
import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { glide } from "./glide.ts";
import type { Page } from "./pick.ts";
import { across, fitted, inWindow, type View } from "./view.ts";

/** Left of the card a page that is looked at by itself has to be so wide, in px; else it goes below. */
const LEAST = 300;
const GAP = 8;

/** The page whose tweaks are set. `alone`: it is looked at by itself. */
export function useRoomBeside(p: {
  page: Page | undefined;
  alone: boolean;
  box: RefObject<HTMLElement | null>;
  view: View | null;
  setView: (v: View) => void;
}): void {
  const { page, alone, box } = p;
  const id = page?.id;
  const now = useRef({ ...p, busy: () => false });
  useLayoutEffect(() => {
    now.current = { ...p, busy: () => false };
  });
  useEffect(() => {
    const el = box.current!;
    const card = el.querySelector<HTMLElement>(".properties");
    const { page, view } = now.current;
    if (!id || !page || !card || !view) return;
    /** Where it is to go; null where the card is in nobody's way. */
    const way = (): View | null => {
      const { page, view } = now.current;
      if (!page || !view || !el.clientWidth) return null;
      const [w, h] = [el.clientWidth, el.clientHeight];
      const [left, under] = [card.offsetLeft - GAP, card.offsetTop + card.offsetHeight + GAP];
      const wide = across(page, w, h);
      if (alone) return left >= LEAST ? across(page, left, h) : { ...wide, y: page.y - under / wide.scale };
      if (inWindow(view, { x: page.x + page.w, y: page.y }).x <= left) return null;
      const [beside, below] = [fitted(page, left, h), fitted(page, w, h - under)];
      return beside.scale >= below.scale ? beside : { ...below, y: below.y - under / below.scale };
    };
    const size = () => [el.clientWidth, el.clientHeight].join();
    const was = { view, size: size() };
    let to: View | null = null;
    let end = () => {};
    const go = () => {
      end();
      const next = way();
      if (!next) return;
      to = next;
      end = glide(() => now.current, next);
    };
    go();
    let seen = size();
    let later = 0;
    const watch = new ResizeObserver(() => {
      if (size() === seen) return;
      seen = size();
      // The board fits its view to the new size first (shown.ts, alone/alone.ts).
      cancelAnimationFrame(later);
      later = requestAnimationFrame(go);
    });
    watch.observe(el);
    return () => {
      end();
      cancelAnimationFrame(later);
      watch.disconnect();
      const { view: is, page: other, alone: still } = now.current;
      // Nothing was moved, or the user looks elsewhere by now.
      if (!to || other || still !== alone || !is || Math.abs(is.scale - to.scale) > 1e-6 || Math.abs(is.x - to.x) > 1e-6) return;
      if (alone) glide(() => now.current, across(page, el.clientWidth, el.clientHeight));
      else if (size() === was.size) glide(() => now.current, was.view);
    };
  }, [id, alone, box]);
}
