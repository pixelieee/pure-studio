// The word on the new-task page, at the surface of the water.
import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { SHAPE, VIEW } from "./word-shape.ts";

const Word = (): ReactNode => (
  <svg className="word" viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`} aria-hidden="true">
    <linearGradient id="surface" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="1024">
      <stop offset="0.5" stopColor="var(--above)" />
      <stop offset="0.5" stopColor="var(--glint)" />
      <stop offset="0.503" stopColor="var(--glint)" />
      <stop offset="0.503" stopColor="var(--below)" />
      <stop offset="0.617" stopColor="var(--deep)" />
    </linearGradient>
    <path fill="url(#surface)" fillRule="evenodd" d={SHAPE} />
  </svg>
);

/** How much room there is under the word, in px. */
const UNDER = 20;

/** The word goes up as the box below it grows, and out where it has no room any more. */
function giveWay(water: HTMLElement): () => void {
  const page = water.parentElement!,
    word = water.querySelector(".word")!;
  const place = () => {
    const box = page.getBoundingClientRect(),
      below = page.querySelector(".unready") ?? page.querySelector(".frame")!;
    const middle = Number.parseFloat(getComputedStyle(word).top),
      half = word.getBoundingClientRect().height / 2;
    const up = Math.max(0, Math.ceil(middle + half + UNDER - (below.getBoundingClientRect().top - box.top)));
    water.style.translate = `0 ${-up}px`;
    water.style.opacity = middle - half - up < 0 ? "0" : "";
  };
  const sizes = new ResizeObserver(place);
  for (const one of [page, ...page.querySelectorAll(".frame, .unready")]) sizes.observe(one);
  return () => sizes.disconnect();
}

/** The word in still water, and over it the same in water that moves, unless the user wants nothing to move. */
export function Sea(): ReactNode {
  const canvas = useRef<HTMLCanvasElement>(null);
  const water = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => giveWay(water.current!), []);
  useEffect(() => {
    const less = matchMedia("(prefers-reduced-motion: reduce)");
    if (less.matches) return;
    const c = canvas.current!;
    let stop = () => {};
    let left = false;
    void import("./sea.ts").then(({ startSea }) => {
      if (!left) stop = startSea(c, c.parentElement!.querySelector(".word")!);
    });
    return () => {
      left = true;
      stop();
    };
  }, []);
  return (
    <div ref={water} className="water">
      <Word />
      <canvas ref={canvas} className="sea" hidden />
    </div>
  );
}
