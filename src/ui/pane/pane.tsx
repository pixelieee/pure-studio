// The pane beside a task: one row of tabs, and what the chosen one shows.
import type { ReactNode } from "react";
import { useWords } from "../context.ts";
import { Crew } from "../crew/crew.tsx";
import { Review } from "../review/review.tsx";
import type { State, Tab, Task } from "../state/state.ts";
import { busy, openCrew, openTab } from "../state/view.ts";
import type { Word } from "../words.ts";
import { Files } from "./files.tsx";
import { Terminal } from "./terminal.tsx";

const TABS: [Tab, Word][] = [
  ["changes", "改动"],
  ["files", "文件"],
  ["terminal", "终端"],
  ["crew", "协作"],
];

export function SidePane({ state, tab, task }: { state: State; tab: Tab; task: Task }): ReactNode {
  const { t } = useWords();
  const tabs = TABS.filter(([id]) => id !== "crew" || task.swarm.workers.length > 0);
  return (
    <aside className={`review in-${tab}`} aria-label={t(TABS.find(([id]) => id === tab)![1])}>
      <div className="top">
        <div className="tabs">
          {tabs.map(([id, name]) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === tab}
              onClick={() => (id === "crew" ? openCrew(task.id) : id !== tab && openTab(id))}
            >
              {t(name)}
            </button>
          ))}
        </div>
      </div>
      {tab === "changes" && (
        <Review pane={state.review} both={!!task.files} task={task} still={!busy(state, task.project)} after={state.after} />
      )}
      {tab === "files" && <Files key={task.id} task={task} />}
      {tab === "terminal" && <Terminal key={task.id} task={task} />}
      {tab === "crew" && <Crew key={task.id} task={task} picked={state.crew ?? ""} />}
    </aside>
  );
}
