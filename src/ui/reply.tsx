// The answer the agent gives at once to a message sent while it works. It is set apart from the words of the task.
import type { ReactNode } from "react";
import type { Aside } from "./asides.ts";
import { useWords } from "./context.ts";
import { Icon } from "./icons.tsx";
import { Prose } from "./prose.tsx";
import { Said } from "./quote.tsx";

/** `text` is null while the answer is on its way. `missed`: the task stopped before it got the message. */
export function Reply({ text, missed = false }: { text: string | null; missed?: boolean }): ReactNode {
  const { t } = useWords();
  return (
    <div className="reply" role="note" aria-label={t("先回一句")} title={missed ? undefined : t("先回一句，任务没有停")}>
      <Icon name="reply" size={15} />
      {text === null ? (
        <span className="beat" role="img" aria-label={t("在想")} />
      ) : (
        <div>
          {text && <Prose text={text} />}
          {missed && <p className="missed">{t("任务已停，这条没有做")}</p>}
        </div>
      )}
    </div>
  );
}

/** The messages that the task has not taken in yet, each with its answer. */
export const Asides = ({ asides }: { asides: readonly Aside[] }): ReactNode =>
  asides.map((a) => (
    <div key={a.id} className="item">
      <p className="mine">
        <Said message={a.text} />
      </p>
      <Reply text={a.reply} missed={a.missed} />
    </div>
  ));
