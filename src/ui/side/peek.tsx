// What a row has no room for, beside it while the pointer rests there: the whole name, the project, how it stands.
import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Icon } from "../parts/icons.tsx";

/** How long the pointer rests before the first card, and how soon after one the next comes at once. */
const REST_MS = 500;
const WARM_MS = 400;
let lastGone = Number.NEGATIVE_INFINITY;

/** The card of one row. Spread `on` on the row and render `card` in it. */
export function usePeek(title: string, project: string, stands: string): { on: object; card: ReactNode } {
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const timer = useRef(0);
  /** It had its turn since the pointer came: one that was closed by a click stays closed. */
  const had = useRef(false);
  const close = () => {
    clearTimeout(timer.current);
    if (at) lastGone = performance.now();
    setAt(null);
  };
  const rest = (row: HTMLElement) => {
    if (had.current) return;
    had.current = true;
    const show = () => {
      const box = row.getBoundingClientRect();
      setAt({ left: box.right + 8, top: Math.min(box.top, innerHeight - 110) });
    };
    clearTimeout(timer.current);
    timer.current = window.setTimeout(show, performance.now() - lastGone < WARM_MS ? 0 : REST_MS);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  const shown = !!at;
  useEffect(() => {
    if (!shown) return;
    // Who types looks elsewhere.
    const typed = () => setAt(null);
    addEventListener("keydown", typed, true);
    return () => removeEventListener("keydown", typed, true);
  }, [shown]);
  return {
    on: {
      onPointerEnter: (e: PointerEvent<HTMLElement>) => {
        had.current = false;
        rest(e.currentTarget);
      },
      // A row that took the place of another one under the pointer is not told that it came.
      onPointerMove: (e: PointerEvent<HTMLElement>) => rest(e.currentTarget),
      onPointerLeave: () => {
        had.current = false;
        close();
      },
      onPointerDown: close,
      onWheel: close,
    },
    card: at && (
      <div ref={(el) => el?.showPopover()} popover="manual" className="peek" style={at}>
        <b>{title}</b>
        <span>
          <Icon name="folder" size={13} />
          <span className="cut">{project}</span>
          {stands && <span>{stands}</span>}
        </span>
      </div>
    ),
  };
}
