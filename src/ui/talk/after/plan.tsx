// The agent's checklist, in the conversation under the message it is for: a line that says how far it is, and below it
// the list. It shows what the agent wrote; a step that was not finished stays unfinished, also when the task has ended.
import { type ReactNode, useState } from "react";
import { useWords } from "../../context.ts";
import { Icon } from "../../parts/icons.tsx";
import { Motion } from "../../parts/motion.tsx";
import type { Word } from "../../words.ts";
import type { Todo } from "./plan-items.ts";

const STATUS: Record<Todo["status"], Word> = { pending: "待办", active: "进行中", done: "已完成" };

/** How far a step is: a circle that waits, one that turns, or a full one with a tick. Its style draws all three, so that one goes over into the next. */
const Tick = ({ label }: { label: string }): ReactNode => (
  <svg className="tick" viewBox="0 0 16 16" role="img" aria-label={label}>
    <circle className="rim" cx="8" cy="8" />
    <circle className="arc" cx="8" cy="8" r="6.3" pathLength="100" />
    <path d="M5.3 8.3l1.9 1.9 3.6-4.2" pathLength="100" />
  </svg>
);

/** `last`: it is for the last message. Once all is done, or another message came, and the task has ended, only the line is left. */
export function Plan({ todos, running = false, last }: { todos: readonly Todo[]; running?: boolean; last: boolean }): ReactNode {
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
        <ol>
          {todos.map((s, i) => {
            // Nothing is under way once the task has stopped.
            const status = s.status === "active" && !running ? "pending" : s.status;
            return (
              <li key={i} className={status}>
                <Tick label={t(STATUS[status])} />
                {s.text}
              </li>
            );
          })}
        </ol>
      </Motion>
    </section>
  );
}
