// The answer the agent gives at once to a message sent while it works. It is set apart from the words of the task.
import { type ReactNode, useContext, useLayoutEffect, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { Beat, Icon } from "../parts/icons.tsx";
import type { Aside } from "./asides.ts";
import { Wanted } from "./fold.tsx";
import { Unfolded } from "./follow.ts";
import { Prose } from "./prose.tsx";
import { Said } from "./quote.tsx";

/** `text` is null while the answer is on its way. `missed`: the task stopped before it got the message. `side`: it never gets it. */
export function Reply({ text, missed = false, side = false }: { text: string | null; missed?: boolean; side?: boolean }): ReactNode {
  const { t } = useWords();
  const title = side ? t("不计入对话") : missed ? undefined : t("即时回复，任务仍在进行");
  return (
    <div className="reply" role="note" aria-label={t(side ? "顺便问" : "即时回复")} title={title}>
      <Icon name="reply" size={15} />
      {text === null ? (
        <Beat label={t("思考中")} />
      ) : (
        <div>
          {text && <Prose text={text} />}
          {missed && <p className="missed">{t("任务已停止，这条未执行")}</p>}
        </div>
      )}
    </div>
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
  if (told)
    return (
      <div className="mine told">
        <Prose text={text} />
      </div>
    );
  const folds = linesOf(text) > LONG;
  // Words that are looked for are never hidden in it.
  const cut = folds && !open && !(words && text.toLowerCase().includes(words));
  return (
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
}

/** The messages that the task has not taken in yet, each with its answer. */
export const Asides = ({ asides }: { asides: readonly Aside[] }): ReactNode =>
  asides.map((a) => (
    <div key={a.id} className="item">
      <Mine text={a.text} side={a.side} />
      <Reply text={a.reply} missed={a.missed} side={a.side} />
    </div>
  ));
