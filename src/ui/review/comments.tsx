// Comments on lines of the changes. The line under the pointer, or under the keys, has a + in its margin; what is written
// stays below the line until all of it is sent.
import {
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useWords } from "../context.ts";
import { Icon, IconButton } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import { nearName } from "../parts/path.ts";
import type { Row } from "./diff.ts";
import { Lines } from "./lines.tsx";
import { type Line, type Note, place } from "./notes.ts";
import { draftOf, dropNote, keepDraft, keepNote, openNote, reopenNote } from "./review-actions.ts";

/** One comment: the field it is written in, or its words, which open the field again. */
function Comment({ note, task }: { note: Note; task: string }): ReactNode {
  const { t } = useWords();
  const [on, setOn] = useState(!note.open);
  // What is half written stays when the pane shows something else meanwhile.
  const [words, setWords] = useState(() => draftOf(note));
  const { id, open } = note;
  // A new one opens under its line.
  useEffect(() => setOn(true), []);
  const drop = useCallback(() => dropNote(task, id), [task, id]);
  /** It is over: with these words, or without any. The keys go on from the line. */
  const end = (box: Element, text: string) => {
    box.closest(".lines")?.querySelector<HTMLElement>(".mark-line")?.focus({ preventScroll: true });
    if (!text) return setOn(false);
    setWords(text);
    keepNote(task, id, text);
  };
  const key = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault();
      end(e.currentTarget, note.words);
    } else if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      end(e.currentTarget, words.trim());
    }
  };
  return (
    <Motion on={on && !note.leaving} kind="grow" gone={drop}>
      {open ? (
        <div className="comment drafting">
          <textarea
            ref={(box) => {
              // Behind the last word, not before the first.
              if (box && document.activeElement !== box) {
                box.focus({ preventScroll: true });
                box.setSelectionRange(box.value.length, box.value.length);
              }
            }}
            rows={1}
            aria-label={t("评论")}
            value={words}
            onChange={(e) => {
              setWords(e.target.value);
              keepDraft(id, e.target.value);
            }}
            onKeyDown={key}
          />
          <button type="button" className="main" disabled={!words.trim()} onClick={(e) => end(e.currentTarget, words.trim())}>
            {t("添加")}
          </button>
        </div>
      ) : (
        <div className={note.found ? "comment reviewed" : "comment"}>
          <button type="button" className="words" onClick={() => reopenNote(task, id)}>
            {words}
          </button>
          <IconButton name="x" size={13} label={t("删除评论")} onClick={(e) => end(e.currentTarget, "")} />
        </div>
      )}
    </Motion>
  );
}

const SIGN = { add: "+", del: "−", same: "" } as const;

/** Comments whose line is not in the changes any more, each with that line. */
export const Loose = ({ notes, task }: { notes: readonly Note[]; task: string }): ReactNode =>
  notes.map((n) => (
    <div key={n.id} className="loose">
      <div className="was cut">
        {SIGN[n.kind]} {n.text}
      </div>
      <Comment note={n} task={task} />
    </div>
  ));

/** The lines of one file that can be commented on. */
export function Commented({
  path,
  rows,
  notes,
  task,
}: {
  path: string;
  rows: readonly Row[];
  notes: readonly Note[];
  task: string;
}): ReactNode {
  const { t, lang } = useWords();
  const box = useRef<HTMLDivElement>(null);
  const { at, loose } = useMemo(() => place(notes, rows), [notes, rows]);
  const under = useMemo(
    () => new Map([...at].map(([i, here]) => [i, here.map((n) => <Comment key={n.id} note={n} task={task} />)])),
    [at, task],
  );
  // A long table is not drawn again for each line the pointer passes.
  const table = useMemo(() => <Lines rows={rows} path={path} under={under} />, [rows, path, under]);
  /** The line with the +, and whether it is seen. */
  const [mark, setMark] = useState<{ i: number; top: number; seen: boolean }>({ i: -1, top: 0, seen: false });
  /** The keys chose the line. What then moves below a pointer at rest chooses none, only the pointer itself does. */
  const keyed = useRef(false);
  const first = rows.findIndex((r) => r.kind !== "gap");
  const i = rows[mark.i] ? mark.i : first;
  const row = rows[i];
  const move = (to: number, seen: boolean) => {
    const line = box.current?.querySelector(`[data-at="${to}"]`);
    if (line) setMark({ i: to, top: line.getBoundingClientRect().top - box.current!.getBoundingClientRect().top, seen });
  };
  const key = (e: KeyboardEvent) => {
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    let to = i + step;
    while (rows[to]?.kind === "gap") to += step;
    if (!rows[to]) return;
    keyed.current = true;
    move(to, mark.seen);
    box.current?.querySelector(`[data-at="${to}"]`)?.scrollIntoView({ block: "nearest" });
  };
  const point = (e: PointerEvent) => {
    const line = (e.target as Element).closest<HTMLElement>("[data-at]");
    if (line) move(Number(line.dataset.at), true);
    else if (!(e.target as Element).closest(".mark-line")) setMark({ ...mark, seen: false });
  };
  return (
    <div
      ref={box}
      className="commented"
      onPointerOver={(e) => {
        if (!keyed.current) point(e);
      }}
      onPointerMove={(e) => {
        if (!keyed.current) return;
        keyed.current = false;
        point(e);
      }}
      onPointerLeave={() => setMark({ ...mark, seen: false })}
    >
      {row && row.kind !== "gap" && (
        <div className="margin">
          <button
            type="button"
            className={mark.seen ? "mark-line seen" : "mark-line"}
            style={{ top: mark.top }}
            aria-label={lang === "zh" ? `第 ${row.line} 行，${t("添加评论")}` : `Line ${row.line}, write a comment`}
            title={t("添加评论")}
            onFocus={(e: FocusEvent) => move(i, mark.seen && e.currentTarget.matches(":hover"))}
            onKeyDown={key}
            onClick={() => openNote({ path, ...(row as Omit<Line, "path">) })}
          >
            <Icon name="plus" size={14} />
          </button>
        </div>
      )}
      {table}
      <Loose notes={loose} task={task} />
    </div>
  );
}

/** Comments that were sent, short: the line each is about, and the words. */
export const NotesSaid = ({ notes }: { notes: readonly (Line & { words: string })[] }): ReactNode =>
  notes.map((n, i) => (
    <span key={i} className="noted-said">
      <span className="about cut" title={`${n.path}:${n.line}`}>
        {nearName(n.path)}:{n.line}
        <code>{n.text.trim()}</code>
      </span>
      {n.words}
    </span>
  ));
