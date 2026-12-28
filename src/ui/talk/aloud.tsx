// What the agent thinks at this moment, below the line that says so: the last lines of it, as they come. All of it is in
// the row that the line opens.
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { useWords } from "../context.ts";
import { leafOf } from "./leaf.ts";

/** Without the marks of Markdown, and without empty lines: there is room for three. */
const plain = (text: string): string => text.replace(/^\s*#+\s+|\*\*|`+/gm, "").replace(/\n\s*\n/g, "\n");

export function Aloud({ text, open }: { text: string; open: () => void }): ReactNode {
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
    <button ref={box} type="button" className="aloud" aria-label={t("思考")} onClick={open}>
      {plain(text.slice(from)).trimEnd()}
    </button>
  );
}
