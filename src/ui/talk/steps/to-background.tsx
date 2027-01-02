// Below a command that the task waits for: a way to have it go on beside the task.
import type { ReactNode } from "react";
import { useWords } from "../../context.ts";
import { Icon } from "../../parts/icons.tsx";
import { set, taskOf } from "../../state/state.ts";
import { moveOn } from "../../state/tasks/background-commands.ts";

/** Most commands are over before one could want it, and the line is to stay still for them: so long it takes, in ms. */
const SOON_MS = 3000;

/** `tool`: the step that runs, for `ran` ms. Nothing is drawn for a step that can't go on by itself, or an agent that has no such way. */
export function ToBackground({ task, tool, ran }: { task: string; tool: string | undefined; ran: number }): ReactNode {
  const { t } = useWords();
  const now = taskOf(task);
  if (tool !== "shell" || ran < SOON_MS || !now || now.guest || now.thread.asks.length) return null;
  return (
    <button
      type="button"
      className="look"
      title={t("命令继续运行，任务不再等它，结束时会收到结果")}
      onClick={() => void moveOn(now).catch((e: Error) => set({ trouble: e.message }))}
    >
      <Icon name="term" size={14} />
      {t("转到后台")}
    </button>
  );
}
