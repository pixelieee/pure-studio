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
  const leave = () => {
    clearTimeout(timer.current);
    if (at) lastGone = performance.now();
    setAt(null);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return {
    on: {
      onPointerEnter: (e: PointerEvent<HTMLElement>) => {
        const row = e.currentTarget;
        const show = () => {
          const box = row.getBoundingClientRect();
          setAt({ left: box.right + 8, top: Math.min(box.top, innerHeight - 110) });
        };
        clearTimeout(timer.current);
        timer.current = window.setTimeout(show, performance.now() - lastGone < WARM_MS ? 0 : REST_MS);
      },
      onPointerLeave: leave,
      onPointerDown: leave,
      onWheel: leave,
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
