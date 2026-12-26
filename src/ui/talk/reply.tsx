// The answer the agent gives at once to a message sent while it works. It is set apart from the words of the task.
import type { ReactNode } from "react";
import { useWords } from "../context.ts";
import { Beat, Icon } from "../parts/icons.tsx";
import type { Aside } from "./asides.ts";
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

/** What the user said; a side question says that it is one. */
export function Mine({ text, side, told }: { text: string; side?: boolean | undefined; told?: boolean | undefined }): ReactNode {
  const { t } = useWords();
  if (told)
    return (
      <div className="mine told">
        <Prose text={text} />
      </div>
    );
  return (
    <p className={side ? "mine side" : "mine"}>
      <Said message={text} />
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
