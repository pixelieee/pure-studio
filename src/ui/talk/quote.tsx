// Quoting: select words in the conversation, press the button beside them, and say there what they are about. Both
// wait above the message box, and go out with the next message (see quotes.ts).
import { type KeyboardEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { shownOf } from "../../shared/picked.ts";
import { useWords } from "../context.ts";
import { Icon, IconButton } from "../parts/icons.tsx";
import { NotesSaid } from "../review/comments.tsx";
import { notesIn } from "../review/notes.ts";
import { quote, requote, unquote } from "../state/messages.ts";
import { now } from "../state/state.ts";
import { partsOf, type Quote } from "./quotes.ts";

/** The most of a selection that is quoted. */
const MOST = 4000;

/** What the user said: what they quoted small, their words below it. */
export function Said({ message }: { message: string }): ReactNode {
  const notes = notesIn(message);
  if (notes) return <NotesSaid notes={notes} />;
  return partsOf(message).map((p, i) => (
    <span key={i} className={p.quoted ? "quoted" : "said-below"}>
      {p.quoted ? shownOf(p.text) : p.text}
    </span>
  ));
}

const toMessage = () => document.getElementById("message")?.focus();

interface Field {
  was: Quote;
  /** Gets its words, "" for none. */
  done: (words: string) => void;
  /** Ends it without a change. */
  leave: () => void;
  /** In the message box: it is written where it will stand, and taken when one goes on elsewhere. */
  inPlace?: boolean;
}

/** The field of a comment. */
function Words({ was, done, leave, inPlace }: Field): ReactNode {
  const { t } = useWords();
  const [words, setWords] = useState(was.words);
  /** A key has ended it: that it is left then says nothing new. */
  const over = useRef(false);
  const key = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key !== "Escape" && (e.key !== "Enter" || e.shiftKey)) return;
    over.current = true;
    if (e.key === "Escape") leave();
    else done(words.trim());
    if (inPlace) toMessage();
    e.preventDefault();
    e.stopPropagation();
  };
  const field = (
    <textarea
      className={inPlace ? "words" : undefined}
      onBlur={() => inPlace && !over.current && done(words.trim())}
      ref={(box) => {
        if (!box || box.dataset.on) return;
        box.dataset.on = "1";
        box.focus({ preventScroll: true });
        box.setSelectionRange(box.value.length, box.value.length);
      }}
      rows={1}
      aria-label={t("评论")}
      value={words}
      onChange={(e) => {
        setWords(e.target.value);
        was.words = e.target.value;
      }}
      onKeyDown={key}
    />
  );
  if (inPlace) return field;
  return (
    <div className="comment writing">
      {field}
      <button type="button" className="main" onClick={() => done(words.trim())}>
        {t("添加")}
      </button>
    </div>
  );
}

/** The quotes of the message being written, each with its comment; a click opens the comment again. */
export function Quotes({ quotes }: { quotes: readonly Quote[] }): ReactNode {
  const { t } = useWords();
  const [open, setOpen] = useState(-1);
  if (quotes.every((q) => q.picture)) return null;
  return (
    <div className="quotes">
      {quotes.map((q, i) =>
        q.picture ? null : (
          <div key={i}>
            <span className="quoted" title={q.text}>
              {shownOf(q.text)}
            </span>
            {open === i ? (
              <Words
                was={{ ...q }}
                inPlace
                done={(words) => {
                  requote(i, words);
                  setOpen(-1);
                }}
                leave={() => setOpen(-1)}
              />
            ) : (
              <button type="button" className={q.words ? "words" : "words none"} onClick={() => setOpen(i)}>
                {q.words || t("写评论")}
              </button>
            )}
            <IconButton
              name="x"
              size={13}
              label={t("去掉引用")}
              onClick={() => {
                setOpen(-1);
                unquote(i);
              }}
            />
          </div>
        ),
      )}
    </div>
  );
}

/** Words that were selected: where they are, and once the button was pressed, the comment on them. */
interface Picked {
  task: string;
  range: Range;
  text: string;
  /** Null while there is only the button. */
  writing: Quote | null;
}

/** How high the field is at least, with its distance, in px. */
const ROOM = 64;
const WIDTH = 340;

/** What appears beside a selection made inside `within`, which is the box it is placed in: a button, then the field. */
export function Quoting({ within }: { within: RefObject<HTMLElement | null> }): ReactNode {
  const { t } = useWords();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [, moved] = useState(0);
  const last = useRef<Picked | null>(null);
  last.current = picked;
  const place = useRef({ x: 0, top: 0, bottom: 0 });

  useEffect(() => {
    const box = within.current;
    const writing = () => last.current?.writing;
    const look = () => {
      if (writing()) return;
      const selection = getSelection();
      const text = selection?.toString().trim().slice(0, MOST) ?? "";
      // A comment goes to the task with its next message; a worker has no such thing.
      const { open: task, worker } = now();
      if (!task || worker || !box || !text || !selection!.rangeCount) return setPicked(null);
      const range = selection!.getRangeAt(0).cloneRange();
      setPicked(box.contains(range.commonAncestorContainer) ? { task, range, text, writing: null } : null);
    };
    const gone = () => !writing() && getSelection()?.isCollapsed && setPicked(null);
    // The button goes when the words move; the field moves along with them.
    const scrolled = () => (writing() ? moved((n) => n + 1) : setPicked(null));
    // An empty field is given up by a press elsewhere, one with words is not.
    const pressed = (e: PointerEvent) => {
      if (writing() && !writing()!.words.trim() && !(e.target as Element).closest?.(".beside")) setPicked(null);
    };
    // Once the selection is made, not while it grows.
    document.addEventListener("pointerup", look);
    document.addEventListener("keyup", look);
    document.addEventListener("selectionchange", gone);
    document.addEventListener("pointerdown", pressed, true);
    box?.addEventListener("scroll", scrolled, true);
    return () => {
      document.removeEventListener("pointerup", look);
      document.removeEventListener("keyup", look);
      document.removeEventListener("selectionchange", gone);
      document.removeEventListener("pointerdown", pressed, true);
      box?.removeEventListener("scroll", scrolled, true);
      // Another task comes to the front: what is half written waits with this one.
      const half = last.current?.writing;
      if (half?.words.trim()) quote(last.current!.task, { ...half, words: half.words.trim() });
    };
  }, [within]);

  // The field takes the selection away; the words stay marked.
  const range = picked?.writing ? picked.range : null;
  useEffect(() => {
    if (!range) return;
    CSS.highlights.set("quoting", new Highlight(range));
    return () => void CSS.highlights.delete("quoting");
  }, [range]);

  const box = within.current;
  if (!picked || !box) return null;
  const frame = box.getBoundingClientRect();
  const words = picked.range.getBoundingClientRect();
  // Drawn anew meanwhile, the words are gone from under the range: the place stays.
  if (words.width || words.height)
    place.current = { x: words.left - frame.left + words.width / 2, top: words.top - frame.top, bottom: words.bottom - frame.top };
  const { x, top, bottom } = place.current;
  const keep = (v: number, room: number) => Math.min(Math.max(v, 8), frame.height - room);

  if (picked.writing) {
    const half = Math.min(WIDTH, frame.width - 32) / 2;
    const left = Math.min(Math.max(x, half + 16), frame.width - half - 16);
    const below = bottom + ROOM < frame.height;
    const end = () => {
      setPicked(null);
      toMessage();
    };
    return (
      <div
        className="beside"
        style={{ left, width: half * 2, ...(below ? { top: keep(bottom + 8, ROOM) } : { bottom: keep(frame.height - top + 8, ROOM) }) }}
      >
        <Words
          was={picked.writing}
          done={(said) => {
            quote(picked.task, { text: picked.text, words: said });
            end();
          }}
          leave={end}
        />
      </div>
    );
  }
  return (
    <button
      type="button"
      className="quote"
      // Above the first line, or below the last where there is no room.
      style={{ left: Math.min(Math.max(x, 50), frame.width - 50), top: keep(top > 48 ? top - 40 : bottom + 8, 44) }}
      // The press would clear the selection before the click.
      onPointerDown={(e) => e.preventDefault()}
      onClick={() => setPicked({ ...picked, writing: { text: picked.text, words: "" } })}
    >
      <Icon name="quote" size={14} />
      {t("引用")}
    </button>
  );
}
