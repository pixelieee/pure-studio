// The headings of a document in its margin: one tick each, which come out as a list under the pointer.
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { useWords } from "../../context.ts";
import type { Head } from "./heads.ts";

/** Fewer headings need no list. */
const FEW = 3;
/** A heading this near to the top, in px, is the one that is read. */
const NEAR = 90;

/** Which heading is read in `box`, and how to get to one. `scrolled` and `arrived` are to hear of its scrolling and of its end. */
export function useReading(box: RefObject<HTMLElement | null>): {
  here: number;
  go: (i: number) => void;
  scrolled: () => void;
  arrived: () => void;
} {
  const [here, setHere] = useState(0);
  /** The one that is on its way to the top: near the end of a document it does not get there. */
  const chosen = useRef(-1);
  const drawn = () => [...box.current!.querySelectorAll<HTMLElement>(":scope .prose > [data-level]")];
  /** The last heading at the top or above it. */
  const read = () => {
    const top = box.current!.getBoundingClientRect().top + NEAR;
    const last = drawn().findLastIndex((h) => h.getBoundingClientRect().top < top);
    setHere(Math.max(0, last));
  };
  return {
    here,
    go(i) {
      chosen.current = i;
      setHere(i);
      drawn()[i]?.scrollIntoView({ block: "start", behavior: "smooth" });
    },
    scrolled: () => chosen.current < 0 && read(),
    // The way may have ended elsewhere: the reader took over, or the document was out of sight meanwhile.
    arrived() {
      const at = drawn()[chosen.current]?.getBoundingClientRect();
      const { top, bottom } = box.current!.getBoundingClientRect();
      if (at && (at.bottom < top || at.top > bottom)) read();
      chosen.current = -1;
    },
  };
}

export function Outline({ heads, here: at, go }: { heads: readonly Head[]; here: number; go: (i: number) => void }): ReactNode {
  const { t } = useWords();
  const list = useRef<HTMLDivElement>(null);
  /** It may have come up under a pointer that rests: that one does not ask for the list. */
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    if (awake) return;
    const moves = (e: PointerEvent) => (e.movementX || e.movementY) && setAwake(true);
    addEventListener("pointermove", moves);
    return () => removeEventListener("pointermove", moves);
  }, [awake]);
  const here = Math.min(at, heads.length - 1);
  // The list opens where one is.
  useEffect(() => {
    const at = list.current?.children[here] as HTMLElement | undefined;
    if (at) list.current!.scrollTop = at.offsetTop - list.current!.clientHeight / 2;
  }, [here]);
  if (heads.length < FEW) return null;
  return (
    <nav className={awake ? "outline is-awake" : "outline"} aria-label={t("目录")}>
      <div className="ticks" aria-hidden="true">
        {heads.map((h, i) => (
          <i key={i} data-level={h.level} className={i === here ? "is-here" : undefined} />
        ))}
      </div>
      <div className="heads scroll" ref={list}>
        {heads.map((h, i) => (
          <button key={i} type="button" data-level={h.level} aria-current={i === here} title={h.words} onClick={() => go(i)}>
            {h.words}
          </button>
        ))}
      </div>
    </nav>
  );
}
