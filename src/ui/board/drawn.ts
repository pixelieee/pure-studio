// Tells who measures the parts of a page that it is drawn now, or drawn otherwise: that happens in a frame, and React does not hear of it.
import { useSyncExternalStore } from "react";

let times = 0;
const hear = new Set<() => void>();

/** A page on the board has been drawn, or has changed where it is drawn. */
export function redrawn(): void {
  times++;
  for (const f of hear) f();
}

const listen = (f: () => void): (() => void) => {
  hear.add(f);
  return () => hear.delete(f);
};

/** The component is drawn again each time a page is. */
export const useDrawn = (): number => useSyncExternalStore(listen, () => times);
