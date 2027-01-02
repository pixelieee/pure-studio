// Where one is in a document: the same words stay at the same height when it is read, and then edited.

/** The block at the top, and how many px of it are above that. */
export interface Spot {
  block: number;
  past: number;
}

const blocksIn = (list: HTMLElement): HTMLCollection | undefined => list.querySelector(".prose")?.children;
const topOf = (e: Element): number => e.getBoundingClientRect().top;

/** Null at the very top, and while nothing of it is to be seen. */
export function spotIn(list: HTMLElement): Spot | null {
  const all = blocksIn(list);
  if (!all?.length || !list.scrollTop) return null;
  const top = topOf(list);
  const block = Math.max(
    0,
    [...all].findLastIndex((b) => topOf(b) <= top),
  );
  return { block, past: top - topOf(all[block]!) };
}

export function toSpot(list: HTMLElement, spot: Spot | null): void {
  const it = spot && blocksIn(list)?.[spot.block];
  if (it) list.scrollTop += topOf(it) - topOf(list) + spot.past;
}
