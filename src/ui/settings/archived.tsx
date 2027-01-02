// The tasks that were put out of sight, by project, each with the way back.
import type { ReactNode } from "react";
import { useWords } from "../context.ts";
import { nameAmong } from "../parts/path.ts";
import type { State } from "../state/state.ts";
import { bringBack, openSaved } from "../state/tasks/tasks.ts";
import { age } from "../words.ts";
import { Group } from "./rows.tsx";

export function Archived({ state }: { state: State }): ReactNode {
  const { t, lang } = useWords();
  const { projects, archived } = state.boot!.settings;
  const away = new Set(archived);
  const now = Date.now();
  const groups = projects
    .map((project) => ({ project, tasks: (state.saved[project] ?? []).filter((s) => away.has(s.id)) }))
    .filter((g) => g.tasks.length);
  if (!groups.length) return <p className="none">{t("没有归档的任务")}</p>;
  return groups.map(({ project, tasks }) => (
    <Group key={project} title={nameAmong(project, projects)}>
      {tasks.map((s) => (
        <div key={s.id} className="setting">
          <button type="button" className="said link" onClick={() => void openSaved(s, project)}>
            {s.title}
            <small>{age(s.updated, now, lang)}</small>
          </button>
          <button type="button" className="plain" onClick={() => bringBack(s.id)}>
            {t("恢复")}
          </button>
        </div>
      ))}
    </Group>
  ));
}
