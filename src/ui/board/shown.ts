// What the agent draws is seen: when some of it lies out of sight, the board moves until all of it is there.
import { type RefObject, useEffect, useRef } from "react";
import { type Board, roomOf, roomOfAll } from "../../shared/board.ts";
import { measure } from "./shapes.tsx";
import { between, fitted, inSight, type View } from "./view.ts";

/** How long the way there takes, in ms. */
const WAY = 260;
/** What was shown already: who then looks elsewhere on the board is left there. */
const shown = new WeakSet<readonly string[]>();

/** `drew`: what the agent drew last. `busy`: the user has a shape in hand, or writes; then nothing moves. */
export function useShown(p: {
  on: boolean;
  drew: readonly string[] | undefined;
  board: Board;
  box: RefObject<HTMLElement | null>;
  /** Null: nothing was seen yet, and it is seen whole when it comes. */
  view: View | null;
  setView: (v: View) => void;
  busy: () => boolean;
}): void {
  const { on, drew, box } = p;
  const now = useRef(p);
  now.current = p;
  useEffect(() => {
    const { board, view, setView, busy } = now.current;
    if (!on || !drew || shown.has(drew) || busy()) return;
    shown.add(drew);
    const { clientWidth: w, clientHeight: h } = box.current!;
    const rooms = board.flatMap((s) => (drew.includes(s.id) ? (roomOf(board, s, measure) ?? []) : []));
    const all = roomOfAll(board, measure);
    if (!view || !w || !all || rooms.every((r) => inSight(view, r, w, h))) return;
    const to = fitted(all, w, h);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setView(to);
    const began = performance.now();
    const ours = new Set([view]);
    let next = requestAnimationFrame(function step(time) {
      // The user took hold of the board, or turned the wheel: it is theirs.
      if (now.current.busy() || !ours.has(now.current.view!)) return;
      const t = Math.min(1, Math.max(0, (time - began) / WAY));
      const v = between(view, to, 1 - (1 - t) ** 3);
      ours.add(v);
      setView(v);
      if (t < 1) next = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(next);
  }, [on, drew, box]);
  // More room, or less: who saw the whole board goes on seeing it whole. A part that was looked at stays.
  useEffect(() => {
    const el = box.current!;
    let was = { w: el.clientWidth, h: el.clientHeight };
    const watch = new ResizeObserver(() => {
      const { board, view, setView } = now.current;
      const is = { w: el.clientWidth, h: el.clientHeight };
      const all = roomOfAll(board, measure);
      if (!is.w || (is.w === was.w && is.h === was.h)) return;
      if (all && view && was.w && inSight(view, all, was.w, was.h)) setView(fitted(all, is.w, is.h));
      was = is;
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [box]);
}
