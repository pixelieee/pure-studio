// The agent's checklist, in the conversation under the message it is for: a line that says how far it is, and below it
// the list. It shows what the agent wrote; a step that was not finished stays unfinished, also when the task has ended.
import { type ReactNode, useState } from "react";
import { useWords } from "../context.ts";
import { Icon } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import type { Word } from "../words.ts";
import type { Todo } from "./todos.ts";

const STATUS: Record<Todo["status"], Word> = { pending: "待办", active: "进行中", done: "已完成" };

/** `last`: it is for the last message. Once the task goes on elsewhere, or all is done and the task has ended, only the line is left. */
export function Plan({ todos, running, last }: { todos: readonly Todo[]; running: boolean; last: boolean }): ReactNode {
  const { t } = useWords();
  /** What the user chose. */
  const [wish, setWish] = useState<boolean | null>(null);
  const done = todos.filter((s) => s.status === "done").length;
  const open = wish ?? (running || (last && done < todos.length));
  return (
    <section className="plan" aria-label={t("计划")}>
      <button type="button" className="step" onClick={() => setWish(!open)} aria-expanded={open}>
        <Icon name="list" size={15} />
        <span className="cut">{t("计划")}</span>
        <span>
          {done}/{todos.length}
        </span>
        <Icon name="next" size={14} />
      </button>
      <Motion on={open} kind="grow">
        <ol className="boxed">
          {todos.map((s, i) => {
            // Nothing is under way once the task has stopped.
            const status = s.status === "active" && !running ? "pending" : s.status;
            return (
              <li key={i} className={status}>
                <span className="tick" role="img" aria-label={t(STATUS[status])}>
                  {status === "done" && <Icon name="ok" size={14} />}
                </span>
                {s.text}
              </li>
            );
          })}
        </ol>
      </Motion>
    </section>
  );
}
