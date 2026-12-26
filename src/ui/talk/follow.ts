// Where the reader is in a conversation: it stays at the end while the conversation grows, until they scroll away.
import { type RefObject, useCallback, useEffect, useMemo, useRef } from "react";

/** Nearer to the end than this counts as being there. */
const NEAR = 60;
/** The way that is left gets smaller by two thirds in this time, in ms. */
const PACE = 90;

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface Follow {
  /** The reader is at the end, or on the way there. */
  pinned: () => boolean;
  /** To the end: at once, or moving over its last screen. */
  toEnd: (move: boolean) => void;
  /** Leaves the end, for a move that somebody else makes. */
  leave: () => void;
  /** The box was scrolled; how far its end is away. */
  scrolled: () => number;
}

export function useFollow(box: RefObject<HTMLDivElement | null>): Follow {
  const pinned = useRef(true);
  /** The frame that moves on; 0 while nothing moves. */
  const frame = useRef(0);
  const halt = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
  }, []);
  const left = useCallback(() => {
    const b = box.current;
    return b ? b.scrollHeight - b.scrollTop - b.clientHeight : 0;
  }, [box]);
  const toEnd = useCallback(
    (move: boolean) => {
      const b = box.current;
      if (!b) return;
      pinned.current = true;
      if (!move || calm() || document.hidden) {
        halt();
        b.scrollTop = b.scrollHeight;
        return;
      }
      if (frame.current) return; // the one under way goes to wherever the end is by then
      let last = performance.now();
      let at = Math.max(b.scrollTop, b.scrollHeight - 2 * b.clientHeight);
      const go = (now: number) => {
        const end = b.scrollHeight - b.clientHeight;
        at += (end - at) * (1 - Math.exp((last - now) / PACE));
        last = now;
        const there = end - at < 1;
        b.scrollTop = there ? end : at;
        frame.current = there ? 0 : requestAnimationFrame(go);
      };
      frame.current = requestAnimationFrame(go);
    },
    [box, halt],
  );
  useEffect(() => {
    const b = box.current;
    if (!b) return;
    // Who scrolls takes over; from there on only the place counts.
    const taken = () => {
      if (frame.current) pinned.current = left() < NEAR;
      halt();
    };
    const over = new AbortController();
    for (const kind of ["wheel", "pointerdown", "keydown", "touchmove"])
      b.addEventListener(kind, taken, { signal: over.signal, passive: true });
    // What opens above the message box takes its room from here.
    const watch = new ResizeObserver(() => {
      if (pinned.current && !frame.current) b.scrollTop = b.scrollHeight;
    });
    watch.observe(b);
    return () => {
      over.abort();
      watch.disconnect();
      halt();
    };
  }, [box, halt, left]);
  return useMemo(
    () => ({
      pinned: () => pinned.current,
      toEnd,
      leave: () => {
        halt();
        pinned.current = false;
      },
      scrolled: () => {
        if (frame.current) return 0;
        const far = left();
        pinned.current = far < NEAR;
        return far;
      },
    }),
    [toEnd, halt, left],
  );
}
