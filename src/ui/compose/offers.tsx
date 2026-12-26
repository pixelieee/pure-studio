// The list over the message box: files after "@", commands after "/" at the start. The box keeps the focus and the keys,
// and the list opens only by typing.
import { type KeyboardEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { FileName } from "../pane/file-name.tsx";
import { loadSkills } from "../state/settings.ts";
import { type Command, type CommandGroup, fitting } from "./commands.ts";
import { endOf, mention, type Token, tokenAt } from "./token.ts";

interface Offer {
  key: string;
  view: ReactNode;
  pick: () => void;
}
interface Group {
  name: string;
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
  let i = 0;
  return (
    <div ref={show} popover="manual" id="offers" className="offers" role="listbox" aria-label={groups.map((g) => g.name).join(" ")}>
      <div className="scroll" key={typed}>
        {groups.map((g) => (
          <section key={g.name} aria-label={g.name}>
            {groups.length > 1 && <h6>{g.name}</h6>}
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

const placeOf = (t: Token): string => `${t.sign}${t.start}`;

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

/** A command: its name, what it does where the name does not say it, and the word that finds it. */
const CommandRow = ({ name, note = "", id, own }: Command): ReactNode => (
  <>
    <span className="base">{name}</span>
    <span className="dir cut">{note}</span>
    {!own && <small>/{id}</small>}
  </>
);

/**
 * `text` is what stands in the box, for the task `task` or a new one. `send`: what Enter does where there turns out to be
 * nothing to choose.
 */
export function useOffers(
  field: RefObject<HTMLTextAreaElement | null>,
  { project, task, text }: { project: string; task: string | null; text: string },
  commands: readonly CommandGroup[],
  send: () => void,
): Offers {
  const { t } = useWords();
  const [token, setToken] = useState<Token | null>(null);
  /** The files for the text they were asked for; null until the first answer. */
  const [found, setFound] = useState<{ text: string; files: string[] } | null>(null);
  const [at, setAt] = useState(0);
  const asked = useRef<Promise<string[]> | null>(null);
  /** Sign and place of a list that was closed with Esc: it stays closed while that word is typed. */
  const shut = useRef("");

  const close = () => {
    asked.current = null;
    setToken(null);
    setFound(null);
  };
  // Another text, or none any more: nothing of the last one counts, also when nobody typed.
  const empty = !text;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the box shows the text of another place
  useEffect(() => {
    shut.current = "";
    close();
  }, [task, project]);
  useEffect(() => {
    if (empty) shut.current = "";
  }, [empty]);
  const look = () => {
    const { value, selectionStart } = field.current!;
    const now = tokenAt(value, selectionStart);
    if (!now || placeOf(now) !== shut.current) shut.current = "";
    if (!now || shut.current) return close();
    if (now.start !== token?.start) setFound(null);
    setToken(now);
    setAt(0);
    if (now.sign === "/") {
      if (!token) void loadSkills();
      return;
    }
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
  /** Put words in the place of what is typed. */
  const put = (words: string) => {
    if (token) write(field.current!, token.start, endOf(field.current!.value, token), words);
  };
  const take = (file: string) => put(`${mention(file)} `);
  const run = (c: Command) => {
    put(c.run ? "" : `/${c.id} `);
    c.run?.();
  };
  const groups: Group[] =
    token?.sign === "/"
      ? fitting(commands, token.text).map((g) => ({
          name: g.name,
          offers: g.commands.map((c) => ({ key: c.id, view: <CommandRow {...c} />, pick: () => run(c) })),
        }))
      : found?.files.length
        ? [{ name: t("文件"), offers: found.files.map((f) => ({ key: f, view: <FileName path={f} />, pick: () => take(f) })) }]
        : [];
  const all = groups.flatMap((g) => g.offers);
  // What the task does meanwhile can take a command away.
  const here = Math.min(at, all.length - 1);

  const key = (e: KeyboardEvent): boolean => {
    if (!token || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return false;
    const known = token.sign === "/" || found?.text === token.text;
    if (known && !all.length) return false;
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (step && all.length) {
      const next = (here + step + all.length) % all.length;
      setAt(next);
      document.getElementById(`offer${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Escape") {
      shut.current = placeOf(token);
      close();
    } else if (e.key === "Enter" || e.key === "Tab") {
      if (known) all[here]!.pick();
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
    list: open && <List groups={groups} typed={token.sign === "/" ? token.text : (found?.text ?? "")} at={here} point={setAt} />,
    aria: open ? { "aria-controls": "offers", "aria-activedescendant": `offer${here}` } : {},
    look,
    follow,
    close,
    key,
  };
}
