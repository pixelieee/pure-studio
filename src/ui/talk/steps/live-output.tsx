// What the agent thinks or writes at this moment, below its row in the opened list: the last lines of it, as they come. The row
// opens all of it. While the list is closed none of it is shown: loose lines without a frame look like a fault.
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { useWords } from "../../context.ts";
import type { Word } from "../../words.ts";
import { leafOf } from "./thought-window.ts";

/** Without the marks of Markdown, and without empty lines: there is room for three. */
const plain = (text: string): string => text.replace(/^\s*#+\s+|\*\*|`+/gm, "").replace(/\n\s*\n/g, "\n");

/** `code`: it is no thought but a file, a page, or what a command prints, letter for letter. `label`: what it is. */
export function Aloud({
  text,
  code = false,
  label = code ? "正在写入的内容" : "思考",
  open,
}: {
  text: string;
  code?: boolean;
  label?: Word;
  open: () => void;
}): ReactNode {
  const { t } = useWords();
  const box = useRef<HTMLButtonElement>(null);
  const from = leafOf(text);
  const was = useRef(-1);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each word that comes may begin a line
  useLayoutEffect(() => {
    const el = box.current!;
    el.toggleAttribute("data-more", el.scrollHeight > el.clientHeight + 1);
    // What is cut off above moves nothing that is seen.
    el.scrollTo({ top: el.scrollHeight, behavior: was.current === from ? "auto" : "instant" });
    was.current = from;
  }, [text, from]);
  return (
    <button ref={box} type="button" className={code ? "aloud mono" : "aloud"} aria-label={t(label)} onClick={open}>
      {(code ? text.slice(from).replace(/\n\s*\n/g, "\n") : plain(text.slice(from))).trimEnd()}
    </button>
  );
}
