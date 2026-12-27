// Something did not work: a plain sentence, what can be done, and the original words for who wants them.
import { type ReactNode, useState } from "react";
import { useWords } from "../context.ts";
import { Icon } from "./icons.tsx";
import { Motion } from "./motion.tsx";

/** `covered`: the original words are behind a button, as the sentence says enough. `children`: what can be done. */
export function Broken({
  says,
  detail,
  covered,
  children,
}: {
  says: string;
  detail: string;
  covered: boolean;
  children?: ReactNode;
}): ReactNode {
  const { t } = useWords();
  const [open, setOpen] = useState(false);
  return (
    <div className="failure">
      <div className="wrong">
        <p className="note bad" role="alert">
          <Icon name="alert" size={15} />
          {says}
        </p>
        {children}
        {covered && (
          <button type="button" className="words" aria-expanded={open} onClick={() => setOpen(!open)}>
            {t("详情")}
          </button>
        )}
      </div>
      {!covered && detail && <p className="original">{detail}</p>}
      <Motion on={open} kind="grow">
        <p className="original mono">{detail}</p>
      </Motion>
    </div>
  );
}
