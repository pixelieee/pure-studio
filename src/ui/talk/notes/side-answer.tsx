// The answer the agent gives at once to a message sent while it works: words like all others, which only a side question sets apart.
import { type ReactNode, useContext, useLayoutEffect, useRef, useState } from "react";
import { useWords } from "../../context.ts";
import { CopyButton } from "../../parts/copy-button.tsx";
import { Beat } from "../../parts/icons.tsx";
import { Thumbs } from "../pictures/thumbnails.tsx";
import { Prose } from "../prose/prose.tsx";
import { Unfolded } from "../scroll/auto-scroll.ts";
import { Wanted } from "../steps/collapsible.tsx";
import { Said } from "./quote.tsx";
import { besidePictures } from "./quote-text.ts";
import type { Aside } from "./side-questions.ts";

/** `text` is null while nothing of the answer is there, `live`: more of it comes. `missed`: the task stopped before it got the message. `side`: it never gets it. */
export function Reply({
  text,
  live = false,
  missed = false,
  side = false,
}: {
  text: string | null;
  live?: boolean;
  missed?: boolean;
  side?: boolean;
}): ReactNode {
  const { t } = useWords();
  if (side)
    return (
      <div className="at-once" role="note" aria-label={t("顺便问")} title={t("不计入对话")}>
        {text === null ? <Beat label={t("思考中")} /> : <Prose text={text} live={live} />}
      </div>
    );
  // Until it comes, the line of the task shows that the agent is there.
  return (
    <>
      {text && (
        <div className="at-once" role="note" aria-label={t("即时回复")}>
          <Prose text={text} live={live} />
        </div>
      )}
      {missed && <p className="missed">{t("任务已停止，这条未执行")}</p>}
    </>
  );
}

/** A message with more lines than this, by a guess at how much one holds, shows only its beginning at first. */
const LONG = 16;
const linesOf = (text: string): number => text.split("\n").reduce((sum, line) => sum + 1 + Math.floor(line.length / 70), 0);

/** What the user said; a side question says that it is one. A long one is not to stand between the user and the answer. */
export function Mine({ text, side, told }: { text: string; side?: boolean | undefined; told?: boolean | undefined }): ReactNode {
  const { t } = useWords();
  const [open, setOpen] = useState(false);
  const words = useContext(Wanted);
  const unfolded = useContext(Unfolded);
  const was = useRef(open);
  // Before anything else goes by the new height: the end of the conversation is not to be followed away from here.
  useLayoutEffect(() => {
    if (was.current !== open) unfolded();
    was.current = open;
  }, [open, unfolded]);
  if (!text) return null;
  if (told)
    return (
      <div className="mine told">
        <Prose text={text} />
      </div>
    );
  const folds = linesOf(text) > LONG;
  // Words that are looked for are never hidden in it.
  const cut = folds && !open && !(words && text.toLowerCase().includes(words));
  const bubble = (
    <p className={side ? "mine side" : "mine"}>
      {folds ? (
        <>
          <span className={cut ? "all-of-it cut-off" : "all-of-it"}>
            <Said message={text} />
          </span>
          <button type="button" className="more-of-it" aria-expanded={!cut} onClick={() => setOpen(cut)}>
            {t(cut ? "展开" : "收起")}
          </button>
        </>
      ) : (
        <Said message={text} />
      )}
      {side && <span>{t("顺便问")}</span>}
    </p>
  );
  return (
    <div className="uttered">
      <CopyButton text={text} />
      {bubble}
    </div>
  );
}

/** The messages that the task has not taken in yet, each with its answer. `due`: what stands under the last of them while it
 *  has no answer: below one that is answered it would say that it was never sent. */
export const Asides = ({ asides, due }: { asides: readonly Aside[]; due?: ReactNode }): ReactNode =>
  asides.map((a) => (
    <div key={a.id} className="item live put">
      {a.pictures && <Thumbs pictures={a.pictures} />}
      <Mine text={besidePictures(a.text, a.pictures)} side={a.side} />
      {a === asides.findLast((o) => !o.side && !o.missed) && a.reply === null && !a.saying && due}
      <Reply text={a.reply ?? a.saying ?? null} live={a.reply === null} missed={a.missed} side={a.side} />
    </div>
  ));
