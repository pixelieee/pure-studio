// A line that comes at the end of a conversation which stands still: a reader at the end stays there, and one who is
// elsewhere is left alone.
import { type RefObject, useLayoutEffect } from "react";

export function useStay(line: RefObject<HTMLElement | null>, shown: boolean): void {
  useLayoutEffect(() => {
    const box = line.current?.closest(".talk");
    if (!shown || !box || !line.current) return;
    if (box.scrollHeight - box.scrollTop - box.clientHeight < line.current.offsetHeight + 60) box.scrollTop = box.scrollHeight;
  }, [line, shown]);
}
