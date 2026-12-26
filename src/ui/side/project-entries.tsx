// The projects as entries of a menu: their names, and quiet beside them the folder they lie in.
import type { ReactNode } from "react";
import { useWords } from "../context.ts";
import { Entry } from "../parts/menu.tsx";
import { Middle } from "../parts/middle.tsx";
import { baseName, folderOf } from "../parts/path.ts";

/** `pick` is told which one, `add` that the user wants to open another folder. */
export function ProjectEntries({
  projects,
  now,
  pick,
  add,
}: {
  projects: readonly string[];
  now: string | null;
  pick: (project: string) => void;
  add?: () => void;
}): ReactNode {
  const { t } = useWords();
  return (
    <div className="places">
      <div className="list scroll">
        {projects.map((p) => (
          <Entry
            key={p}
            name={<Middle text={baseName(p)} />}
            icon="folder"
            also={<Middle text={folderOf(p)} />}
            tip={p}
            on={p === now}
            pick={() => pick(p)}
          />
        ))}
      </div>
      {add && (
        <>
          <hr />
          <Entry name={t("打开文件夹")} icon="folderOpen" pick={add} />
        </>
      )}
    </div>
  );
}
