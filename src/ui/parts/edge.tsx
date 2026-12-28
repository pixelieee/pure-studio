// The edge between two parts of the window, which can be dragged to make one of them wider.
import { type KeyboardEvent, type PointerEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef } from "react";

/** How far an arrow key moves it, in px. */
const STEP = 10;

/**
 * Stands between the two parts, in the row that holds them. Everything that `parts` selects gets the width as its style
 * variable `--wide`: while the edge is held only their styles change, and React draws nothing. On the whole page the
 * variable would cost a long conversation 50 ms a frame.
 *
 * `grows`: the way to drag for more. `most` is asked anew each time, since a small window has room for less; `size`,
 * the width that is remembered, does not change with that. `done` gets the new one when the edge is let go. A double
 * click leads back to the `usual` width.
 */
export function Edge({
  parts,
  name,
  grows,
  size,
  least,
  most,
  usual,
  done,
}: {
  parts: string;
  name: string;
  grows: "right" | "left";
  size: number;
  least: number;
  most: () => number;
  usual: number;
  done: (size: number) => void;
}): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  /** The width on screen. */
  const now = useRef(size);
  /** While it is held: where, and how wide the part was. */
  const held = useRef<{ x: number; from: number } | null>(null);
  /** An arrow key moved it and is still down. */
  const typed = useRef(false);
  const limits = useRef({ least, most });
  limits.current = { least, most };
  const put = useCallback(
    (width: number) => {
      const { least, most } = limits.current;
      now.current = Math.round(Math.max(least, Math.min(width, most())));
      for (const part of document.querySelectorAll<HTMLElement>(parts)) part.style.setProperty("--wide", `${now.current}px`);
      if (box.current) box.current.ariaValueNow = `${now.current}`;
    },
    [parts],
  );
  useLayoutEffect(() => put(size), [put, size]);
  useEffect(() => {
    const fit = () => put(size);
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, [put, size]);

  const hold = (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    held.current = { x: e.clientX, from: now.current };
  };
  const drag = (e: PointerEvent) => {
    if (held.current) put(held.current.from + (e.clientX - held.current.x) * (grows === "right" ? 1 : -1));
  };
  const letGo = () => {
    if (held.current && held.current.from !== now.current) done(now.current);
    held.current = null;
  };
  const reset = () => {
    const from = now.current;
    put(usual);
    const [seconds, easing] = ["--glide", "--spring"].map((v) => getComputedStyle(document.documentElement).getPropertyValue(v));
    for (const part of document.querySelectorAll(parts))
      part.animate({ "--wide": [`${from}px`, `${now.current}px`] }, { duration: Number.parseFloat(seconds!) * 1000, easing: easing! });
    done(usual);
  };
  const press = (e: KeyboardEvent) => {
    const { key } = e;
    const more = grows === "right" ? "ArrowRight" : "ArrowLeft";
    if (key === "Home") put(0);
    else if (key === "End") put(Number.POSITIVE_INFINITY);
    else if (key === "ArrowLeft" || key === "ArrowRight") put(now.current + (key === more ? STEP : -STEP));
    else return;
    e.preventDefault();
    typed.current = true;
  };
  const release = () => {
    if (typed.current) done(now.current);
    typed.current = false;
  };
  return (
    <div
      ref={box}
      className="edge"
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={name}
      aria-valuenow={size}
      aria-valuemin={least}
      aria-valuemax={Math.max(least, most())}
      onPointerDown={hold}
      onPointerMove={drag}
      onLostPointerCapture={letGo}
      // What is being written keeps the keyboard, and no text gets marked.
      onMouseDown={(e) => e.preventDefault()}
      onDoubleClick={reset}
      onKeyDown={press}
      onKeyUp={release}
    />
  );
}
