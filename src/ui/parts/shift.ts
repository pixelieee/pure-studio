// The page makes room at a side: everything is laid out at once where it will stand, and glides there from where it
// stood. So no line breaks anew on the way, however long the conversation is.
import { type RefObject, useLayoutEffect, useRef } from "react";

/** What glides, as it stands in the page. */
const PARTS = ".desk > .front, .desk > .slide > .overview, main > .fresh";
const NAME = "shift";

const middle = (e: Element): number => {
  const { left, right } = e.getBoundingClientRect();
  return (left + right) / 2;
};

/** The left edge of the sheet that the page lies on, also while that one is on its way. */
const edgeOf = (page: HTMLElement): number =>
  page.getBoundingClientRect().left + (page.dataset.glides ? Number.parseFloat(getComputedStyle(page, "::before").left) : 0);

interface Places {
  edge: number;
  parts: Map<Element, number>;
}
const placesIn = (page: HTMLElement): Places => ({
  edge: edgeOf(page),
  parts: new Map([...page.querySelectorAll(PARTS)].map((e) => [e, middle(e)])),
});

/** `rooms` names what stands beside the page, `task` what it shows: another task is at its place at once. */
export function useShift(page: RefObject<HTMLElement | null>, rooms: string, task: string | null): void {
  const last = useRef({ rooms, task });
  const before = useRef<Places | null>(null);
  // Read here, while the page still shows how it was.
  if (last.current.rooms !== rooms || last.current.task !== task) {
    before.current = last.current.task === task && page.current ? placesIn(page.current) : null;
    last.current = { rooms, task };
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: it runs when the rooms change
  useLayoutEffect(() => {
    const old = before.current;
    before.current = null;
    const here = page.current;
    if (!old || !here || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const style = getComputedStyle(document.documentElement);
    const pace = {
      id: NAME,
      duration: Number.parseFloat(style.getPropertyValue("--glide")) * 1000,
      easing: style.getPropertyValue("--spring"),
    };
    for (const a of here.getAnimations({ subtree: true })) if (a.id === NAME) a.cancel();
    delete here.dataset.glides;
    for (const [part, was] of old.parts) {
      const by = part.isConnected ? was - middle(part) : 0;
      if (Math.abs(by) >= 1) part.animate({ transform: [`translateX(${by}px)`, "none"] }, pace);
    }
    const by = old.edge - edgeOf(here);
    if (Math.abs(by) < 1) return;
    here.dataset.glides = "1";
    const sheet = here.animate({ left: [`${by}px`, "0px"] }, { ...pace, pseudoElement: "::before" });
    // One that was cancelled has another in its place.
    sheet.onfinish = () => delete here.dataset.glides;
  }, [rooms]);
}
