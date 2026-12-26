// A project by its name; beside one that shares it with another project stands quietly the folder that tells them apart.
import type { ReactNode } from "react";
import { Middle } from "../parts/middle.tsx";
import { baseName, folderApart, nameAmong } from "../parts/path.ts";
import { useStore } from "../state/state.ts";

const useProjects = (): readonly string[] => useStore().boot?.settings.projects ?? [];

/** The same where there are only words. */
export const useProjectName = (path: string): string => nameAmong(path, useProjects());

export function ProjectName({ path }: { path: string }): ReactNode {
  const folder = folderApart(path, useProjects());
  const name = <Middle text={baseName(path)} />;
  if (!folder) return name;
  return (
    <span className="named">
      {name} <small>{folder}</small>
    </span>
  );
}
