// How wide a part of the page is, for what is laid out by it.
import { type RefObject, useLayoutEffect, useState } from "react";

/** Its width in px, read again when it changes; 0 until it has been seen. Out of sight it keeps the last one. */
export function useWidth(box: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const look = () => setWidth((was) => Math.floor(box.current!.clientWidth) || was);
    look();
    const watch = new ResizeObserver(look);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, [box]);
  return width;
}
