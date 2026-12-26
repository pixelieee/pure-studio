// The branch that a new task would work on, beside the name of its project.
import { type ReactNode, useEffect, useState } from "react";
import { PaneIcon } from "../pane/pane-icons.tsx";
import { Middle } from "../parts/middle.tsx";

/** The last answers, by project: what was known is shown until git has said it again. */
const known = new Map<string, string>();

/** Nothing where there is no repository. Without a branch it is the commit. */
export function Branch({ project }: { project: string }): ReactNode {
  const [, drawn] = useState(0);
  useEffect(() => {
    let current = true;
    const look = () =>
      void window.studio
        .aboutCommit(project, [])
        .then(
          ({ branch }) => branch,
          () => "",
        )
        .then((branch) => {
          if (known.get(project) === branch) return;
          known.set(project, branch);
          if (current) drawn((n) => n + 1);
        });
    look();
    // Whoever comes back to the window may have changed it elsewhere.
    addEventListener("focus", look);
    return () => {
      current = false;
      removeEventListener("focus", look);
    };
  }, [project]);
  const branch = known.get(project);
  if (!branch) return null;
  return (
    <span className="branch" title={branch}>
      <PaneIcon name="branch" size={14} />
      <Middle text={branch} keep={12} />
    </span>
  );
}
