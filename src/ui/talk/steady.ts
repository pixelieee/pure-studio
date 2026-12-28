// Text that a model writes comes in bursts. Here it goes on at an even pace: what has come is let out over a few frames,
// the faster the more there is of it, so that it is never far behind.
import { useEffect, useRef, useState } from "react";

/** What is held back gets smaller by two thirds in this time, in ms. */
const PACE = 130;
/** More than this did not come word by word: it is there at once. */
const BULK = 2000;
/** The least time between two looks, in ms: every other frame is even enough, and half the work. */
const STEP = 28;

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden;

/** How much of a text of this length shows after `dt` ms, where `shown` did before. Pure. */
export const onward = (shown: number, length: number, dt: number): number =>
  Math.min(length, shown + Math.max(1, Math.round((length - shown) * (1 - Math.exp(-dt / PACE)))));

/** The part of `text` that shows by now. `live`: more of it comes. What is held back when it ends still comes out evenly. */
export function useSteady(text: string, live: boolean): string {
  const [shown, setShown] = useState(text.length);
  const target = useRef(text.length);
  const began = useRef(live);
  if (live) began.current = true;
  target.current = text.length;
  const at = !began.current || text.length < shown || text.length - shown > BULK || calm() ? text.length : shown;
  if (at !== shown) setShown(at);
  const behind = at < text.length;
  useEffect(() => {
    if (!behind) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function go(now) {
      if (now - last >= STEP) {
        const dt = now - last;
        last = now;
        setShown((n) => onward(n, target.current, dt));
      }
      frame = requestAnimationFrame(go);
    });
    return () => cancelAnimationFrame(frame);
  }, [behind]);
  // Not between the two halves of a sign.
  const end = at < text.length && /[\ud800-\udbff]/.test(text[at - 1] ?? "") ? at - 1 : at;
  return text.slice(0, end);
}
