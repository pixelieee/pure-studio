// Whether what is written there goes to the agent with the next message, or stays on the board for the user alone.
import { type ReactNode, useId } from "react";
import { useWords } from "../../context.ts";

export function Goes({ on, set }: { on: boolean; set: (on: boolean) => void }): ReactNode {
  const { t } = useWords();
  const name = useId();
  return (
    <div className="sends-it">
      <button type="button" role="switch" className="switch" aria-checked={on} aria-labelledby={name} onClick={() => set(!on)} />
      <span id={name}>{t("随下一条消息发送")}</span>
    </div>
  );
}
