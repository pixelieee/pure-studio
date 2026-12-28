// Below a message that the task has not taken in yet: a way not to wait for that.
import type { ReactNode } from "react";
import { useWords } from "../context.ts";
import { sendNow } from "../state/send-now.ts";
import { taskOf } from "../state/state.ts";

/** With another maker's agent it waits for the end of the task, not of a step. When it goes in by itself is told on a longer look. */
export function Pending({ task }: { task: string }): ReactNode {
  const { t } = useWords();
  const why = taskOf(task)?.guest
    ? "这个任务结束后会自动送达。点一下就停下任务，马上处理"
    : "当前步骤结束后会自动送达。点一下就停下这一步，马上处理";
  return (
    <button type="button" className="awaits" title={t(why)} onClick={() => sendNow(task)}>
      {t("立即发送")}
    </button>
  );
}
