// The word of the logo on the new-task page, at the surface of the water. Its shape is the one in assets/icon.svg.
import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";

export const SHAPE =
  "M214.99 431.4L215.01 409.68L175.02 409.66L175.11 634.83L214.21 634.76L214.27 573.81C217.79 577.1 221.2 580.52 225.03 583.47C242.01 596.53 263.25 601.28 284.36 598.88C316.62 595.23 344.6 573.66 357.45 543.97C361.69 534.19 363.84 523.97 365.03 513.41C365.85 506.18 366.33 499.02 365.7 491.76C362.37 453.09 334.81 418.27 296.86 408.64C273.82 402.79 247.99 406.11 228.28 419.79C223.4 423.18 219.26 427.3 214.99 431.4zM853.42 540.14C842.04 535.42 830.27 531.55 818.77 527.15C815.19 534.76 811.58 542.05 805.76 548.27C784.08 571.46 746.45 573.31 723.34 551.16C717.41 545.48 713.51 538.61 709.46 531.6L743.06 521.08L784.17 506.65L854.91 485.25C853.26 479.45 851.76 473.57 849.55 467.94C838.05 438.61 812.88 416.35 782.01 409.5C736.71 399.46 691.21 424.17 672.6 466.09C668.12 476.19 664.57 487.57 664.31 498.7C664.07 508.47 664.81 518.3 666.58 527.91C668.46 538.06 673.96 549.37 679.49 558.01C702.03 593.21 740.95 609.38 782.04 601.53C810.75 596.04 839.52 574.68 850.87 547.38L853.42 540.14zM605.52 429.51L605.38 410.08L566.09 410.13L566.08 598.44L606.04 598.35L605.99 527.16C606 514.94 604.84 492.55 607.29 480.8C611.55 460.37 628.86 447.93 649.45 448.16C654.94 448.22 660.13 449.66 665.44 450.84L666.14 411.75C661.9 410.7 657.89 409.43 653.53 408.95C632.62 406.64 619.27 415.23 605.52 429.51zM380.42 410.05L380.44 475.5C380.46 492.81 379.94 510.27 381.91 527.48C382.89 536 385.56 544.73 388.92 552.6C417.64 619.96 514.66 620.1 539.23 549.74C541.57 543.05 543.6 535.89 544.29 528.82C545.88 512.47 545.4 495.91 545.4 479.5L545.41 410.1L504.17 410.08L504.16 475.5L504.15 501.84C503.67 523.28 503.03 548.48 480.21 558.72C474.57 561.25 468.7 562.34 462.53 562.16C454.96 561.92 447.41 559.62 441.07 555.44C421.72 542.68 421.61 518.2 421.25 497.5L421.24 473.5L421.32 409.86L380.42 410.05zM262.99 442.53C295.4 439.23 324.15 463.36 326.59 495.82C329.01 527.96 308.54 557.19 275.97 561.47C268.81 562.41 261.72 561.59 254.77 559.78C230.58 553.47 215.14 532.61 212.35 508.2C208.64 475.77 229.81 445.92 262.99 442.53zM807.46 466.75L704.07 498.97C705.5 490.4 707 482.28 710.91 474.41C724.61 446.78 759.27 433.94 787.2 448.28C795.71 452.65 801.64 459.41 807.46 466.75z";

/** The part of the logo around the word. Its middle is the surface of the water. */
export const VIEW = { x: 170, y: 392, width: 684, height: 240 };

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
