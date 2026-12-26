// The list over the message box: what is typed there after a sign can be chosen from it. The box keeps the focus and
// the keys, and the list opens only by typing.
import { type KeyboardEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { useWords } from "./context.ts";
import { FileName } from "./file-name.tsx";
import { endOf, mention, type Token, tokenAt } from "./token.ts";

interface Offer {
  key: string;
  view: ReactNode;
  pick: () => void;
}
interface Group {
  key: string;
  offers: Offer[];
}

/** Write into the box as if it was typed: undo takes it back, and the box says that it changed. */
export function write(box: HTMLTextAreaElement, from: number, to: number, text: string): void {
  box.focus();
  box.setSelectionRange(from, to);
  document.execCommand("insertText", false, text);
}

/** Over everything, so that no edge of the page cuts it. */
const show = (list: HTMLElement | null) => list?.showPopover();

/** `typed`: what it answers to; for another text it begins at its top again. */
function List({ groups, typed, at, point }: { groups: Group[]; typed: string; at: number; point: (i: number) => void }): ReactNode {
  const { t } = useWords();
  let i = 0;
  return (
    <div ref={show} popover="manual" id="offers" className="offers" role="listbox" aria-label={t("文件")}>
      <div className="scroll" key={typed}>
        {groups.map((g) => (
          <section key={g.key}>
            {g.offers.map((o) => {
              const mine = i++;
              return (
                // biome-ignore lint/a11y/useKeyWithClickEvents: the box has the keys
                // biome-ignore lint/a11y/useFocusableInteractive: the box keeps the focus
                <div
                  key={o.key}
                  id={`offer${mine}`}
                  role="option"
                  className="hit"
                  aria-selected={mine === at}
                  onMouseMove={() => point(mine)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={o.pick}
                >
                  {o.view}
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </div>
  );
}

export interface Offers {
  /** The list, while there is something to choose. */
  list: ReactNode;
  /** For the box: which row the keys are on. */
  aria: { "aria-controls"?: string; "aria-activedescendant"?: string };
  /** The text was typed in: open, narrow or close the list. */
  look: () => void;
  /** The caret moved: a list for another place goes. */
  follow: () => void;
  close: () => void;
  /** Whether the list took the key. */
  key: (e: KeyboardEvent) => boolean;
}

/**
 * `text` is what stands in the box, for the task `task` or a new one. `send`: what Enter does where there turns out to be
 * nothing to choose.
 */
export function useOffers(
  field: RefObject<HTMLTextAreaElement | null>,
  { project, task, text }: { project: string; task: string | null; text: string },
  send: () => void,
): Offers {
  const [token, setToken] = useState<Token | null>(null);
  /** The files for the text they were asked for; null until the first answer. */
  const [found, setFound] = useState<{ text: string; files: string[] } | null>(null);
  const [at, setAt] = useState(0);
  const asked = useRef<Promise<string[]> | null>(null);
  /** Where a list was closed with Esc: it stays closed while that word is typed. */
  const shut = useRef(-1);

  const close = () => {
    asked.current = null;
    setToken(null);
    setFound(null);
  };
  // Another text, or none any more: nothing of the last one counts, also when nobody typed.
  const empty = !text;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the box shows the text of another place
  useEffect(() => {
    shut.current = -1;
    close();
  }, [task, project]);
  useEffect(() => {
    if (empty) shut.current = -1;
  }, [empty]);
  const look = () => {
    const { value, selectionStart } = field.current!;
    const now = tokenAt(value, selectionStart);
    if (now?.start !== shut.current) shut.current = -1;
    if (!now || now.start === shut.current) return close();
    if (now.start !== token?.start) setFound(null);
    setToken(now);
    const answer = window.studio.findFiles(project, now.text).catch(() => []);
    asked.current = answer;
    void answer.then((files) => {
      if (asked.current !== answer) return;
      setFound({ text: now.text, files });
      setAt(0);
    });
  };
  const follow = () => {
    const { value, selectionStart } = field.current!;
    if (token && tokenAt(value, selectionStart)?.start !== token.start) close();
  };
  const take = (file: string) => {
    if (token) write(field.current!, token.start, endOf(field.current!.value, token), `${mention(file)} `);
  };
  const groups: Group[] = [
    { key: "files", offers: (found?.files ?? []).map((f) => ({ key: f, view: <FileName path={f} />, pick: () => take(f) })) },
  ];
  const all = groups.flatMap((g) => g.offers);

  const key = (e: KeyboardEvent): boolean => {
    if (!token || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return false;
    const known = found?.text === token.text;
    if (known && !all.length) return false;
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (step && all.length) {
      const next = (at + step + all.length) % all.length;
      setAt(next);
      document.getElementById(`offer${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Escape") {
      shut.current = token.start;
      close();
    } else if (e.key === "Enter" || e.key === "Tab") {
      if (known) all[at]!.pick();
      else {
        // Typed faster than the files were found: the key counts for what is typed, not for what still stands there.
        const answer = asked.current;
        void answer?.then((files) => {
          if (asked.current !== answer) return;
          if (files.length) take(files[0]!);
          else if (e.key === "Enter") send();
        });
      }
    } else return false;
    e.preventDefault();
    return true;
  };
  const open = !!token && !!all.length;
  return {
    list: open && <List groups={groups} typed={found?.text ?? ""} at={at} point={setAt} />,
    aria: open ? { "aria-controls": "offers", "aria-activedescendant": `offer${at}` } : {},
    look,
    follow,
    close,
    key,
  };
}
