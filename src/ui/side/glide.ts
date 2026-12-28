// Rows that find a new place in the sidebar glide there, and those that come up in another part of it fade in.
import { type RefObject, useLayoutEffect, useRef } from "react";

const PACE: KeyframeAnimationOptions = { duration: 200, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" };

/** What moves, by name (`data-glide`): where it stands and in which part. Places count from the top of the list. */
function placesIn(box: HTMLElement): Map<string, { at: Element; top: number; part: Element | null }> {
  const all = [...box.querySelectorAll<HTMLElement>("[data-glide]")];
  return new Map(all.map((at) => [at.dataset.glide!, { at, top: at.offsetTop, part: at.closest("section") }]));
}

/** `order` names the places of all rows; a change of it moves them. */
export function useGlide(ref: RefObject<HTMLElement | null>, order: string): void {
  const last = useRef(order);
  const before = useRef<ReturnType<typeof placesIn> | null>(null);
  // Read here, while the page still shows the old order.
  if (last.current !== order) {
    last.current = order;
    before.current = ref.current && placesIn(ref.current);
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: it runs when the order changes
  useLayoutEffect(() => {
    const old = before.current;
    before.current = null;
    const box = ref.current;
    if (!old || !box || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const [name, { at, top, part }] of placesIn(box)) {
      if (top + 34 < box.scrollTop || top > box.scrollTop + box.clientHeight) continue;
      const was = old.get(name);
      if (was && was.part === part) {
        if (was.top !== top) at.animate({ transform: [`translateY(${was.top - top}px)`, "none"] }, PACE);
      } else at.animate({ opacity: [0, 1] }, PACE);
    }
  }, [order]);
}
