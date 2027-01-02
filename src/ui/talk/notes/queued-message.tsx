// Below a message that the task has not taken in yet: a way not to wait for that.
import type { ReactNode } from "react";
import { useWords } from "../../context.ts";
import { taskOf } from "../../state/state.ts";
import { sendNow } from "../../state/tasks/send-now.ts";

/** With another maker's agent, or when the user chose so, it waits for the end of the task, not of a step. When it goes in by itself is told on a longer look. */
export function Pending({ task }: { task: string }): ReactNode {
  const { t } = useWords();
  const now = taskOf(task);
  const why = !now?.thread.running
    ? "立即发送"
    : now.guest || now.thread.queued.some((q) => q.held)
      ? "这个任务结束后会自动送达。点击可停止任务并立即处理"
      : "当前步骤结束后会自动送达。点击可停止这一步并立即处理";
  return (
    <button type="button" className="awaits" title={t(why)} onClick={() => sendNow(task)}>
      {t("立即发送")}
    </button>
  );
}
