// Ctrl+F: the box at the top of a conversation, or of a file in the pane, that finds words in it, one place after the
// other.
import { type ReactNode, type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useWords } from "../../context.ts";
import { Icon, IconButton } from "../../parts/icons.tsx";
import { set } from "../../state/state.ts";
import { closeWithin } from "../../state/view.ts";
import { isFolded, lineOf, unfold } from "../steps/collapsible.tsx";
import { bring, markHere, placesOf, unmark } from "./find-highlight.ts";

/** What is folded opens for the first place only when the typing rests for so long, in ms: not for every letter. */
const REST = 250;

const parentOf = (place: Range): Element => place.startContainer.parentElement!;

/** The first place that is on screen or below it, or else the last one above. */
function firstFrom(box: Element, places: readonly Range[]): number {
  const { top } = box.getBoundingClientRect();
  const next = places.findIndex((p) => {
    const own = p.getBoundingClientRect();
    return (own.height ? own : lineOf(parentOf(p)).getBoundingClientRect()).bottom > top;
  });
  return next < 0 ? places.length - 1 : next;
}

/** `box` scrolls what is looked through. `words`: the text as it is looked for. `leave`: the reader leaves the end. */
export function Within({
  box,
  label,
  text,
  words,
  leave,
}: {
  box: RefObject<HTMLElement | null>;
  label: string;
  text: string;
  words: string;
  leave?: () => void;
}): ReactNode {
  const { t } = useWords();
  const field = useRef<HTMLInputElement>(null);
  const places = useRef<Range[]>([]);
  /** Which of them is shown. */
  const now = useRef(0);
  /** It opens first: at once, or when the typing rests. Then it is brought into view. */
  const due = useRef(false);
  /** It has not been shown yet: the typing goes on, or the words are those of the last time and nothing moves for them. */
  const waits = useRef(false);
  const typed = useRef(false);
  /** Enter came before the words in the field were looked for: their first place is shown as soon as it is found. */
  const asked = useRef(false);
  const [tally, setTally] = useState("");
  useLayoutEffect(() => {
    field.current!.focus();
    field.current!.select();
    return unmark;
  }, []);
  const show = useCallback(() => {
    waits.current = false;
    const place = places.current[now.current];
    if (!place) return;
    leave?.();
    due.current = isFolded(parentOf(place));
    if (due.current) unfold(parentOf(place));
    else bring(box.current!, place);
  }, [box, leave]);
  /** Find them all. `first`: for other words, so another one is shown. */
  const look = useCallback(
    (first: boolean) => {
      const found = words ? placesOf(box.current!, words) : [];
      places.current = found;
      now.current = Math.max(0, first ? firstFrom(box.current!, found) : Math.min(now.current, found.length - 1));
      const here = found[now.current];
      if (here) markHere(found, here);
      else unmark();
      setTally(here ? `${now.current + 1}/${found.length}` : "");
      return here;
    },
    [box, words],
  );
  useEffect(() => {
    due.current = false;
    const here = look(true);
    let rest: ReturnType<typeof setTimeout> | undefined;
    waits.current = !!here && !asked.current && (!typed.current || isFolded(parentOf(here)));
    asked.current = false;
    if (!waits.current) show();
    else if (typed.current) rest = setTimeout(() => waits.current && show(), REST);
    // What is said meanwhile comes after them, and what opens has been counted: so the one that is shown keeps its number.
    let frame = 0;
    const watch = new MutationObserver(() => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        look(false);
        if (due.current) show();
      });
    });
    if (words) watch.observe(box.current!, { childList: true, characterData: true, subtree: true });
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
      clearTimeout(rest);
    };
  }, [words, box, look, show]);
  const go = (by: number) => {
    // What was found belongs to the words before these.
    asked.current = field.current!.value.trim().toLowerCase() !== words;
    if (asked.current) return;
    const of = places.current.length;
    if (!of) return;
    // Who does not wait for the first one is led to it, not past it.
    if (!waits.current) now.current = (now.current + by + of) % of;
    look(false);
    show();
  };
  return (
    <div className="within" role="search">
      <Icon name="find" size={14} />
      <input
        id="within"
        ref={field}
        aria-label={label}
        value={text}
        onChange={(e) => {
          typed.current = true;
          asked.current = false;
          set({ wanted: e.target.value });
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter") go(e.shiftKey ? -1 : 1);
          if (e.key !== "Escape") return;
          e.stopPropagation(); // it would stop the task
          closeWithin();
        }}
      />
      <span className="tally" aria-live="polite">
        {words && (tally || t("没有结果"))}
      </span>
      <IconButton name="up" size={14} label={t("上一处（Shift+Enter）")} off={!tally} onClick={() => go(-1)} />
      <IconButton name="arrowDown" size={14} label={t("下一处（Enter）")} off={!tally} onClick={() => go(1)} />
      <IconButton name="x" size={14} label={t("关闭")} onClick={closeWithin} />
    </div>
  );
}
