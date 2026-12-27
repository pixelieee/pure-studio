// Below a message that the task has not taken in yet: when it will, and a way not to wait for that.
import type { ReactNode } from "react";
import { useWords } from "../context.ts";
import { sendNow } from "../state/send-now.ts";
import { taskOf } from "../state/state.ts";

/** With another maker's agent it waits for the end of the task, not of a step. */
export function Pending({ task }: { task: string }): ReactNode {
  const { t } = useWords();
  const whole = !!taskOf(task)?.guest;
  return (
    <p className="awaits">
      {t(whole ? "这个任务结束后送达" : "当前步骤结束后送达")}
      <button type="button" title={t(whole ? "停下当前任务，马上处理这条" : "停下当前步骤，马上处理这条")} onClick={() => sendNow(task)}>
        {t("立即发送")}
      </button>
    </p>
  );
}
