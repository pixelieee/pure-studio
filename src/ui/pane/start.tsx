// The pane without a tab: a search for a file, and what else can be opened.
import type { ReactNode } from "react";
import type { Task } from "../state/state.ts";
import { FileSearch } from "./file-search.tsx";
import { Openers } from "./openers.tsx";

export function Start({ task, seek }: { task: Task; seek: boolean }): ReactNode {
  return (
    <div className="begins">
      <FileSearch project={task.project} seek={seek}>
        <div className="ways">
          <Openers task={task} />
        </div>
      </FileSearch>
    </div>
  );
}
