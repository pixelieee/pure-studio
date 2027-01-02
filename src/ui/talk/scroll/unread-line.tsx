// The line above what came while nobody looked: the reader goes on from there.
import { type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from "react";
import { useWords } from "../../context.ts";
import { hasPlace } from "../../pane/kept.ts";
import type { Item } from "../thread.ts";

/** How far each conversation was seen: the number that its next item was to have. */
const read = new Map<string, number>();

/**
 * From which item on all is news, by its number; 0 when nothing is. It stays while the reader is there, until they say
 * something themselves (`said` grows). Away is also who has the window out of sight.
 */
export function useNews(name: string, next: number, said: number): number {
  const [from, setFrom] = useState(0);
  const now = useRef(next);
  now.current = next;
  useLayoutEffect(() => {
    const leave = () => read.set(name, now.current);
    const come = () => {
      const left = read.get(name);
      if (left !== undefined) setFrom(left < now.current ? left : 0);
    };
    const turned = () => (document.hidden ? leave() : come());
    come();
    document.addEventListener("visibilitychange", turned);
    return () => {
      document.removeEventListener("visibilitychange", turned);
      leave();
    };
  }, [name]);
  const [before, setBefore] = useState(said);
  if (before !== said) {
    setBefore(said);
    setFrom(0);
  }
  return from;
}

/** Whether an item is the agent's and came after that. */
export const isNews = (i: Item, from: number): boolean => i.id >= from && i.kind !== "user" && i.kind !== "end";

/** Who was at the end comes back to where the news begin, or to their message if all of its answer is new, if they are longer than what is seen at once. */
export function useBegin(box: RefObject<HTMLElement | null>, place: string, from: number, leave: () => void): void {
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each time that somebody comes back
  useLayoutEffect(() => {
    const line =
      from && !hasPlace(place) && (box.current!.querySelector(".news-line") ?? box.current!.querySelector("[data-news]")?.closest(".item"));
    if (!line || line.getBoundingClientRect().top >= box.current!.getBoundingClientRect().top) return;
    leave();
    line.scrollIntoView({ block: "start" });
  }, [from]);
}

export function NewsLine(): ReactNode {
  const { t } = useWords();
  return (
    <div className="news-line">
      <span>{t("新内容")}</span>
    </div>
  );
}
