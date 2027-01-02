// A Markdown file as a document to read: its text in a column, and its headings in the margin, one tick each, which come out as a
// list under the pointer.
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useWords } from "../../context.ts";
import { Nearby, type Place } from "../../talk/prose/nearby.tsx";
import { Prose } from "../../talk/prose/prose.tsx";
import { type Head, headsOf, slugOf } from "./heads.ts";

/** Fewer headings need no list. */
const FEW = 3;
/** A heading this near to the top, in px, is the one that is read. */
const NEAR = 90;

/** `place`: where the file is, for what it leads to. */
export function Paper({ text, place }: { text: string; place: Omit<Place, "goTo"> }): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const heads = useMemo(() => headsOf(text), [text]);
  const [here, setHere] = useState(0);
  /** The one that is on its way to the top: near the end of a document it does not get there. */
  const chosen = useRef(-1);
  const { project, copy, folder } = place;
  const drawn = () => [...box.current!.querySelectorAll<HTMLElement>(":scope > .prose > [data-level]")];
  const go = (i: number) => {
    chosen.current = i;
    setHere(i);
    drawn()[i]?.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const does = useRef({ go, heads });
  does.current = { go, heads };
  const near = useMemo<Place>(
    () => ({
      project,
      copy,
      folder,
      goTo: (slug) => {
        const i = does.current.heads.findIndex((h) => slugOf(h.words) === slug);
        if (i >= 0) does.current.go(i);
      },
    }),
    [project, copy, folder],
  );
  /** The last heading at the top or above it. */
  const read = () => {
    const top = box.current!.getBoundingClientRect().top + NEAR;
    setHere(
      Math.max(
        0,
        drawn().findLastIndex((h) => h.getBoundingClientRect().top < top),
      ),
    );
  };
  const scrolled = () => chosen.current < 0 && read();
  // The way may have ended elsewhere: the reader took over, or the document was out of sight meanwhile.
  const arrived = () => {
    const at = drawn()[chosen.current]?.getBoundingClientRect();
    const { top, bottom } = box.current!.getBoundingClientRect();
    if (at && (at.bottom < top || at.top > bottom)) read();
    chosen.current = -1;
  };
  return (
    <>
      {heads.length >= FEW && <Outline heads={heads} here={Math.min(here, heads.length - 1)} go={go} />}
      <div className="files paper scroll" ref={box} tabIndex={-1} onScroll={scrolled} onScrollEnd={arrived}>
        <Nearby value={near}>
          <Prose text={text} />
        </Nearby>
      </div>
    </>
  );
}

function Outline({ heads, here, go }: { heads: readonly Head[]; here: number; go: (i: number) => void }): ReactNode {
  const { t } = useWords();
  const list = useRef<HTMLDivElement>(null);
  // The list opens where one is.
  useEffect(() => {
    const at = list.current?.children[here] as HTMLElement | undefined;
    if (at) list.current!.scrollTop = at.offsetTop - list.current!.clientHeight / 2;
  }, [here]);
  return (
    <nav className="outline" aria-label={t("目录")}>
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
