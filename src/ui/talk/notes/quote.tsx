// Quoting: select words in the conversation, press the button beside them, and say there what they are about. Both
// wait above the message box, and go out with the next message (see quote-text.ts).
import { type KeyboardEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { isBoard, shownOf } from "../../../shared/picked.ts";
import { useWords } from "../../context.ts";
import { Icon, IconButton } from "../../parts/icons.tsx";
import { NotesSaid } from "../../review/comments.tsx";
import { notesIn } from "../../review/notes.ts";
import { now } from "../../state/state.ts";
import { quote, requote, unquote } from "../../state/tasks/messages.ts";
import { REMARK, Remark } from "./comment-box.tsx";
import { partsOf, type Quote } from "./quote-text.ts";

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

/** A comment written anew where it stands. It is taken when one goes on elsewhere. */
function Words({ was, done }: { was: string; done: (words: string) => void }): ReactNode {
  const { t } = useWords();
  const [words, setWords] = useState(was);
  /** A key has ended it: that it is left then says nothing new. */
  const over = useRef(false);
  const key = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key !== "Escape" && (e.key !== "Enter" || e.shiftKey)) return;
    e.preventDefault();
    e.stopPropagation();
    over.current = true;
    done(e.key === "Escape" ? was : words.trim());
    toMessage();
  };
  return (
    <textarea
      className="words"
      ref={(box) => {
        if (!box || box.dataset.on) return;
        box.dataset.on = "1";
        box.focus({ preventScroll: true });
        box.setSelectionRange(box.value.length, box.value.length);
      }}
      rows={1}
      aria-label={t("评论")}
      placeholder={t("添加评论")}
      value={words}
      onChange={(e) => setWords(e.target.value)}
      onKeyDown={key}
      onBlur={() => over.current || done(words.trim())}
    />
  );
}

/** The quotes of the message being written, each with its comment, or a button for one: what can be written shows. */
export function Quotes({ quotes }: { quotes: readonly Quote[] }): ReactNode {
  const { t } = useWords();
  const [open, setOpen] = useState(-1);
  if (quotes.every((q) => isBoard(q.text))) return null;
  return (
    <div className="quotes">
      {quotes.map((q, i) =>
        isBoard(q.text) ? null : (
          <div key={i}>
            {q.picture ? <img src={q.picture} alt="" /> : <Icon name="quote" size={15} />}
            <span className="cut" title={q.text}>
              {shownOf(q.text)}
            </span>
            {open === i ? (
              <Words
                was={q.words}
                done={(words) => {
                  requote(i, words);
                  setOpen(-1);
                }}
              />
            ) : (
              <button
                type="button"
                className={q.words ? "words" : "words none"}
                title={t(q.words ? "修改评论" : "添加评论")}
                onClick={() => setOpen(i)}
              >
                <Icon name="pen" size={13} />
                <span>{q.words || t("添加评论")}</span>
              </button>
            )}
            <IconButton
              name="x"
              size={13}
              label={t("移除引用")}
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

/** How high the card is, with its distance, in px. */
const ROOM = REMARK.height + 16;

/**
 * What appears beside a selection made inside `within`, which is the box it is placed in: a button, then the field.
 * `from`: the file whose words they are, which the quote then names.
 */
export function Quoting({ within, from }: { within: RefObject<HTMLElement | null>; from?: string }): ReactNode {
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
      const words = selection?.toString().trim().slice(0, MOST) ?? "";
      // A comment goes to the task with its next message; a worker has no such thing.
      const { open: task, worker } = now();
      if (!task || worker || !box || !words || !selection!.rangeCount) return setPicked(null);
      const range = selection!.getRangeAt(0).cloneRange();
      const text = from ? `${from}:\n${words}` : words;
      setPicked(box.contains(range.commonAncestorContainer) ? { task, range, text, writing: null } : null);
    };
    const gone = () => !writing() && getSelection()?.isCollapsed && setPicked(null);
    // The button goes when the words move; the field moves along with them.
    const scrolled = () => (writing() ? moved((n) => n + 1) : setPicked(null));
    // An empty field is given up by a press elsewhere, one with words is not.
    const pressed = (e: PointerEvent) => {
      if (writing() && !writing()!.words.trim() && !(e.target as Element).closest?.(".remark")) setPicked(null);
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
  }, [within, from]);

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
    const half = Math.min(REMARK.width, frame.width - 32) / 2;
    const left = Math.min(Math.max(x, half + 16), frame.width - half - 16);
    const below = bottom + ROOM < frame.height;
    const end = () => {
      setPicked(null);
      toMessage();
    };
    return (
      <Remark
        about={picked.text}
        style={{
          left: left - half,
          width: half * 2,
          ...(below ? { top: keep(bottom + 8, ROOM) } : { bottom: keep(frame.height - top + 8, ROOM) }),
        }}
        writes={(said) => {
          picked.writing!.words = said;
        }}
        done={(said) => {
          quote(picked.task, { text: picked.text, words: said });
          end();
        }}
        leave={end}
      />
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
      <Icon name="pen" size={14} />
      {t("评论")}
    </button>
  );
}
