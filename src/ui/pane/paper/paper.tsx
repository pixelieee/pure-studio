// A Markdown file as a document to read: its text in a column, and its headings in the margin.
import { type ReactNode, useLayoutEffect, useMemo, useRef } from "react";
import { Nearby, type Place } from "../../talk/prose/nearby.tsx";
import { Prose } from "../../talk/prose/prose.tsx";
import { headsOf, slugOf } from "./heads.ts";
import { Outline, useReading } from "./outline.tsx";
import { type Spot, spotIn, toSpot } from "./spot.ts";

/** `place`: where the file is, for what it leads to. `spot`: where one is in the document, however it is shown. */
export function Paper({ text, place, spot }: { text: string; place: Omit<Place, "goTo">; spot: { current: Spot | null } }): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const heads = useMemo(() => headsOf(text), [text]);
  const { here, go, scrolled, arrived } = useReading(box);
  const { project, copy, folder } = place;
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
  useLayoutEffect(() => {
    const list = box.current!;
    toSpot(list, spot.current);
    return () => {
      spot.current = spotIn(list);
    };
  }, [spot]);
  return (
    <>
      <Outline heads={heads} here={here} go={go} />
      <div className="files paper scroll" ref={box} tabIndex={-1} onScroll={scrolled} onScrollEnd={arrived}>
        <Nearby value={near}>
          <Prose text={text} />
        </Nearby>
      </div>
    </>
  );
}
