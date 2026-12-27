// Where the reader is in a conversation: it stays at the end while the conversation grows, until they scroll away.
import { createContext, type RefObject, useCallback, useEffect, useMemo, useRef } from "react";

/** Nearer to the end than this counts as being there. */
const NEAR = 60;
/** About how long a way takes, in ms. */
const PACE = 170;

/**
 * One frame on the way to `end`, as a door closes that is held: the speed changes by degrees, also when the end moves on
 * meanwhile, and it never goes past it. `speed` in px per ms. Pure.
 */
export function glide(at: number, speed: number, end: number, dt: number): { at: number; speed: number } {
  const pull = 2 / PACE;
  const way = at - end;
  const push = (speed + pull * way) * dt;
  const fade = Math.exp(-pull * dt);
  return { at: end + (way + push) * fade, speed: (speed - pull * push) * fade };
}

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** For what the reader unfolds in a conversation: to be told as soon as it has its new height. */
export const Unfolded = createContext<() => void>(() => {});

export interface Follow {
  /** The reader is at the end, or on the way there. */
  pinned: () => boolean;
  /** To the end: at once, or moving over its last screen. */
  toEnd: (move: boolean) => void;
  /** Leaves the end, for a move that somebody else makes. */
  leave: () => void;
  /** The reader made something larger or smaller: their place is kept, and is the end only if it still is. How far that is away. */
  unfolded: () => number;
  /** The box was scrolled; how far its end is away. Only a way back up leaves the end: what is said may have grown since. */
  scrolled: () => number;
}

export function useFollow(box: RefObject<HTMLDivElement | null>): Follow {
  const pinned = useRef(true);
  /** The frame that moves on; 0 while nothing moves. */
  const frame = useRef(0);
  /** Where the box was brought to last, by us or by the reader. */
  const stood = useRef(0);
  /** The reader pressed something in the conversation: what opens there grows below their pointer, and nothing moves. */
  const pressed = useRef(false);
  /** Whether it was last brought to the end by moving: words that are being written go on growing after they came. */
  const moves = useRef(false);
  /** `data-glides`: what stands at the end stays at its place meanwhile (css/motion.css). */
  const halt = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    box.current?.removeAttribute("data-glides");
  }, [box]);
  const left = useCallback(() => {
    const b = box.current;
    return b ? b.scrollHeight - b.scrollTop - b.clientHeight : 0;
  }, [box]);
  /** Its scroll is told a little later, and the reader may have moved by then: so the place is noted at once. */
  const bring = useCallback((b: HTMLDivElement, to: number) => {
    b.scrollTop = to;
    stood.current = b.scrollTop;
  }, []);
  const toEnd = useCallback(
    (move: boolean) => {
      const b = box.current;
      if (!b) return;
      moves.current = move;
      pinned.current = true;
      pressed.current = false;
      if (!move || calm() || document.hidden) {
        halt();
        bring(b, b.scrollHeight);
        return;
      }
      if (frame.current) return; // the one under way goes to wherever the end is by then
      let last = performance.now();
      let on = { at: Math.max(b.scrollTop, b.scrollHeight - 2 * b.clientHeight), speed: 0 };
      const go = (now: number) => {
        const end = b.scrollHeight - b.clientHeight;
        on = glide(on.at, on.speed, end, Math.max(0, now - last));
        last = now;
        const there = end - on.at < 0.5 && on.speed < 0.02;
        bring(b, there ? end : on.at);
        if (there) halt();
        else frame.current = requestAnimationFrame(go);
      };
      b.setAttribute("data-glides", "");
      frame.current = requestAnimationFrame(go);
    },
    [box, halt, bring],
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
    for (const kind of ["pointerdown", "keydown"])
      b.addEventListener(kind, () => (pressed.current = true), { signal: over.signal, passive: true });
    // What opens above the message box takes its room from here; what is said gets its real height when it comes into
    // view, and pictures when they are there.
    const watch = new ResizeObserver((sizes) => {
      if (pressed.current && sizes.every((s) => s.target !== b)) return;
      if (!pinned.current || frame.current) return;
      if (moves.current && sizes.every((s) => s.target !== b)) toEnd(true);
      else bring(b, b.scrollHeight);
    });
    watch.observe(b);
    if (b.firstElementChild) watch.observe(b.firstElementChild);
    return () => {
      over.abort();
      watch.disconnect();
      halt();
    };
  }, [box, halt, left, bring, toEnd]);
  return useMemo(
    () => ({
      pinned: () => pinned.current,
      toEnd,
      leave: () => {
        halt();
        pinned.current = false;
      },
      unfolded: () => {
        halt();
        const far = left();
        pinned.current = far < NEAR;
        return far;
      },
      scrolled: () => {
        const b = box.current;
        const top = b ? b.scrollTop : 0;
        const back = top < stood.current;
        stood.current = top;
        if (frame.current) return 0;
        const far = left();
        if (far >= NEAR && pinned.current && !back && !pressed.current) return 0; // it grew; the watch goes on to its end
        pinned.current = far < NEAR;
        return far;
      },
    }),
    [box, toEnd, halt, left],
  );
}
