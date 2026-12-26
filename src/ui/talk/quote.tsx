// Quoting: select words in the conversation, and a button beside them puts them above the message box. They go out at
// the head of the message as a Markdown quote, so the model and a reopened task have them too.
import { type ReactNode, type RefObject, useEffect, useState } from "react";
import { useWords } from "../context.ts";
import { Icon, IconButton } from "../parts/icons.tsx";
import { NotesSaid } from "../review/comments.tsx";
import { notesIn } from "../review/notes.ts";
import { quote } from "../state/messages.ts";
import { quotesOf } from "./quotes.ts";

/** The most of a selection that is quoted. */
const MOST = 4000;

/** What the user said: their quotes small above their words. */
export function Said({ message }: { message: string }): ReactNode {
  const notes = notesIn(message);
  if (notes) return <NotesSaid notes={notes} />;
  const { quotes, text } = quotesOf(message);
  return (
    <>
      {quotes.map((q, i) => (
        <span key={i} className="quoted">
          {q}
        </span>
      ))}
      {text}
    </>
  );
}

/** The quotes of the message being written. */
export function Quotes({ quotes, drop }: { quotes: readonly string[]; drop: (i: number) => void }): ReactNode {
  const { t } = useWords();
  if (!quotes.length) return null;
  return (
    <div className="quotes">
      {quotes.map((q, i) => (
        <div key={i} title={q}>
          <span className="cut">{q}</span>
          <IconButton name="x" size={13} label={t("去掉引用")} onClick={() => drop(i)} />
        </div>
      ))}
    </div>
  );
}

/** The button beside a selection made inside `within`, which is the box it is placed in. */
export function QuoteButton({ within }: { within: RefObject<HTMLElement | null> }): ReactNode {
  const { t } = useWords();
  const [at, setAt] = useState<{ x: number; y: number; text: string } | null>(null);
  useEffect(() => {
    const look = () => {
      const box = within.current;
      const picked = getSelection();
      const text = picked?.toString().trim().slice(0, MOST) ?? "";
      if (!box || !text || !picked!.rangeCount || !box.contains(picked!.getRangeAt(0).commonAncestorContainer)) return setAt(null);
      const words = picked!.getRangeAt(0).getBoundingClientRect();
      const frame = box.getBoundingClientRect();
      // Above the first line, or below the last where there is no room.
      const y = words.top - frame.top > 48 ? words.top - frame.top - 40 : words.bottom - frame.top + 8;
      setAt({
        x: Math.min(Math.max(words.left - frame.left + words.width / 2, 50), frame.width - 50),
        y: Math.min(y, frame.height - 44),
        text,
      });
    };
    const gone = () => getSelection()?.isCollapsed && setAt(null);
    const hide = () => setAt(null);
    const box = within.current;
    // Once the selection is made, not while it grows.
    document.addEventListener("pointerup", look);
    document.addEventListener("keyup", look);
    document.addEventListener("selectionchange", gone);
    box?.addEventListener("scroll", hide, true);
    return () => {
      document.removeEventListener("pointerup", look);
      document.removeEventListener("keyup", look);
      document.removeEventListener("selectionchange", gone);
      box?.removeEventListener("scroll", hide, true);
    };
  }, [within]);
  if (!at) return null;
  return (
    <button
      type="button"
      className="quote"
      style={{ left: at.x, top: at.y }}
      // The press would clear the selection before the click.
      onPointerDown={(e) => e.preventDefault()}
      onClick={() => {
        quote(at.text);
        getSelection()?.removeAllRanges();
        setAt(null);
        document.getElementById("message")?.focus();
      }}
    >
      <Icon name="quote" size={14} />
      {t("引用")}
    </button>
  );
}
