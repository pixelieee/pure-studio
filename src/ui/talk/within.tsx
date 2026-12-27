// Ctrl+F: the box at the top of a conversation that finds words in it, one place after the other.
import { type ReactNode, type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { Icon, IconButton } from "../parts/icons.tsx";
import { closeWithin } from "../state/view.ts";
import { bring, markHere, placesOf, unmark } from "./spot.ts";

/** `box` scrolls the conversation. `stamp` changes with what is said in it. `leave`: the reader leaves its end. */
export function Within({ box, stamp, leave }: { box: RefObject<HTMLElement | null>; stamp: unknown; leave: () => void }): ReactNode {
  const { t } = useWords();
  const field = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const places = useRef<Range[]>([]);
  /** Which of how many is shown, counted from 0. */
  const [at, setAt] = useState({ now: 0, of: 0 });
  useLayoutEffect(() => {
    field.current!.focus();
    return unmark;
  }, []);
  const to = useCallback(
    (now: number) => {
      const place = places.current[now];
      if (!place) return;
      leave();
      markHere(places.current, place);
      bring(box.current!, place);
    },
    [box, leave],
  );
  const typed = text.trim().toLowerCase();
  // For other words: the first place that is on screen or below it, or else the last one above.
  useEffect(() => {
    const top = box.current!.getBoundingClientRect().top;
    const found = typed ? placesOf(box.current!, typed) : [];
    places.current = found;
    const next = found.findIndex((p) => p.startContainer.parentElement!.getBoundingClientRect().bottom > top);
    const now = next < 0 ? Math.max(0, found.length - 1) : next;
    setAt({ now, of: found.length });
    if (found.length) to(now);
    else unmark();
  }, [typed, box, to]);
  // What is said meanwhile comes after them, so the one that is shown keeps its number.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when more is said
  useEffect(() => {
    if (!typed) return;
    const found = placesOf(box.current!, typed);
    if (found.length === places.current.length) return;
    places.current = found;
    setAt(({ now }) => {
      const kept = Math.min(now, Math.max(0, found.length - 1));
      if (found[kept]) markHere(found, found[kept]);
      return { now: kept, of: found.length };
    });
  }, [stamp]);
  const go = (by: number) => {
    if (!at.of) return;
    const now = (at.now + by + at.of) % at.of;
    setAt({ now, of: at.of });
    to(now);
  };
  return (
    <div className="within" role="search">
      <Icon name="find" size={14} />
      <input
        id="within"
        ref={field}
        aria-label={t("在对话中查找")}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter") go(e.shiftKey ? -1 : 1);
          if (e.key !== "Escape") return;
          e.stopPropagation(); // it would stop the task
          closeWithin();
        }}
      />
      <span className="tally" aria-live="polite">
        {typed && (at.of ? `${at.now + 1}/${at.of}` : t("没有结果"))}
      </span>
      <IconButton name="up" size={14} label={t("上一处（Shift+Enter）")} off={!at.of} onClick={() => go(-1)} />
      <IconButton name="arrowDown" size={14} label={t("下一处（Enter）")} off={!at.of} onClick={() => go(1)} />
      <IconButton name="x" size={14} label={t("关闭")} onClick={closeWithin} />
    </div>
  );
}
