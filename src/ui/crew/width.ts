// How large a part of the page is, for what is laid out by it.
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

/** The most height in px it had inside since the window has its size: what covers a part of it for a while changes nothing. */
export function useTall(box: RefObject<HTMLElement | null>): number {
  const [tall, setTall] = useState(0);
  useLayoutEffect(() => {
    const has = () => {
      const { paddingTop, paddingBottom } = getComputedStyle(box.current!);
      return Math.max(0, box.current!.clientHeight - Number.parseFloat(paddingTop) - Number.parseFloat(paddingBottom));
    };
    const look = () => setTall((was) => Math.max(was, has()));
    const again = () => setTall(has());
    look();
    const watch = new ResizeObserver(look);
    watch.observe(box.current!);
    window.addEventListener("resize", again);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", again);
    };
  }, [box]);
  return tall;
}
