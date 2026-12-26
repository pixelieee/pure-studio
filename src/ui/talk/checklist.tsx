// The agent's checklist, on the message box: one line that opens to the whole list. It shows what the agent wrote; a
// step that was not finished stays unfinished, also when the task has ended.
import { type ReactNode, useState } from "react";
import { useWords } from "../context.ts";
import { Icon } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import type { Word } from "../words.ts";
import { gist, type Todo } from "./todos.ts";

const STATUS: Record<Todo["status"], Word> = { pending: "还没做", active: "正在做", done: "做完了" };

function List({ todos, running }: { todos: Todo[]; running: boolean }): ReactNode {
  const { t } = useWords();
  const [open, setOpen] = useState(false);
  const { done, text } = gist(todos);
  return (
    <section className="todos" aria-label={t("步骤")}>
      <button type="button" className="gist" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="count">
          {done}/{todos.length}
        </span>
        <span className="cut">{text || t("做完了")}</span>
        <Icon name="next" size={14} />
      </button>
      <Motion on={open} kind="grow">
        <ol>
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

/** The list of the task in front. When all is done and the task has ended, there is nothing left to say. */
export function Checklist({ todos, running }: { todos: Todo[] | null; running: boolean }): ReactNode {
  const on = !!todos && (running || todos.some((s) => s.status !== "done"));
  return (
    <Motion on={on} kind="grow">
      {todos && <List todos={todos} running={running} />}
    </Motion>
  );
}
