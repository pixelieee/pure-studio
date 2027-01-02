// The wheel over the board moves what is seen, and with Ctrl makes it larger or smaller. React hears the wheel without the right to stop
// the page from it.
import { type RefObject, useEffect, useRef } from "react";
import { byWheel, type View, zoomed } from "./view.ts";

/** What scrolls by itself. */
const OWN = ".board-tools, .page-head, .properties, .comment-list, .comment-card";

export function useWheel(box: RefObject<HTMLElement | null>, view: View, setView: (v: View) => void): void {
  const now = useRef({ view, setView });
  now.current = { view, setView };
  useEffect(() => {
    const el = box.current!;
    const wheel = (e: WheelEvent) => {
      if ((e.target as Element).closest(OWN)) return;
      e.preventDefault();
      const { view: was, setView } = now.current;
      const { left, top } = el.getBoundingClientRect();
      if (e.ctrlKey) return setView(zoomed(was, byWheel(e.deltaY), { x: e.clientX - left, y: e.clientY - top }));
      const [dx, dy] = e.shiftKey ? [e.deltaY, e.deltaX] : [e.deltaX, e.deltaY];
      setView({ ...was, x: was.x + dx / was.scale, y: was.y + dy / was.scale });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [box]);
}
