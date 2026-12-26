// The answer the agent gives at once to a message sent while it works. It is set apart from the words of the task.
import type { ReactNode } from "react";
import type { Aside } from "./asides.ts";
import { useWords } from "./context.ts";
import { Icon } from "./icons.tsx";
import { Prose } from "./prose.tsx";
import { Said } from "./quote.tsx";

/** `text` is null while the answer is on its way. */
export function Reply({ text }: { text: string | null }): ReactNode {
  const { t } = useWords();
  return (
    <div className="reply" role="note" aria-label={t("先回一句")} title={t("先回一句，任务没有停")}>
      <Icon name="reply" size={15} />
      {text === null ? <span className="beat" role="img" aria-label={t("在想")} /> : <Prose text={text} />}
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
      <Reply text={a.reply} />
    </div>
  ));
