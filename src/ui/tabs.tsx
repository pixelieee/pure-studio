// The head of the pane beside a task: what it shows, a way to the other view when there are two, and the way out.
import type { ReactNode } from "react";
import { useWords } from "./context.ts";
import { IconButton } from "./icons.tsx";
import { closeReview, openCrew, review, type Task } from "./store.ts";

export function Top({ task, on, children }: { task: Task; on: "crew" | "changes"; children?: ReactNode }): ReactNode {
  const { t } = useWords();
  return (
    <div className="top">
      {task.swarm.workers.length > 0 && (
        <div className="tabs">
          <button type="button" aria-pressed={on === "crew"} onClick={() => openCrew(task.id)}>
            {t("协作")}
          </button>
          <button type="button" aria-pressed={on === "changes"} onClick={() => on === "changes" || void review()}>
            {t("改动")}
          </button>
        </div>
      )}
      {children}
      <span className="fill" />
      <IconButton name="x" label={t("关闭")} onClick={closeReview} />
    </div>
  );
}
