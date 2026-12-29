// What the agent draws is seen: when some of it lies out of sight, the board moves until all of it is there.
import { type RefObject, useEffect, useRef } from "react";
import { type Board, roomOf, roomOfAll } from "../../shared/board.ts";
import { glide } from "./glide.ts";
import { measure } from "./shapes.tsx";
import { fitted, inSight, resized, type View } from "./view.ts";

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
  /** A page without interaction is looked at by itself. */
  alone: boolean;
}): void {
  const { on, drew, box } = p;
  const now = useRef(p);
  now.current = p;
  useEffect(() => {
    const { board, view, busy } = now.current;
    if (!on || !drew || shown.has(drew) || busy()) return;
    shown.add(drew);
    const { clientWidth: w, clientHeight: h } = box.current!;
    const rooms = board.flatMap((s) => (drew.includes(s.id) ? (roomOf(board, s, measure) ?? []) : []));
    const all = roomOfAll(board, measure);
    if (!view || !w || !all || rooms.every((r) => inSight(view, r, w, h))) return;
    return glide(() => now.current, fitted(all, w, h));
  }, [on, drew, box]);
  // More room, or less: who saw the whole board goes on seeing it whole. A part that was looked at stays in the middle.
  useEffect(() => {
    const el = box.current!;
    let was = { w: el.clientWidth, h: el.clientHeight };
    const watch = new ResizeObserver(() => {
      const { board, view, setView, alone } = now.current;
      const is = { w: el.clientWidth, h: el.clientHeight };
      const all = roomOfAll(board, measure);
      if (!is.w || (is.w === was.w && is.h === was.h)) return;
      // A page that is looked at by itself has a view of its own (alone.ts).
      if (all && view && was.w && !alone) setView(resized(view, all, was, is));
      was = is;
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [box]);
}
