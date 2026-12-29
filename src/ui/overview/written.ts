// The files that the agent of a task wrote, by its own steps: what git compares is known only since the task was opened in this
// window, and only in a repository.
import { useEffect, useState } from "react";
import { baseName, inProject } from "../parts/path.ts";
import type { Task } from "../state/state.ts";
import type { Item } from "../talk/thread.ts";

/** By their paths in the project, the latest first. What was deleted since, or lies elsewhere, is not among them. */
export function writtenBy(items: readonly Item[], project: string): string[] {
  const files = new Map<string, string>();
  for (const { tool, state, what } of items.flatMap((i) => (i.kind === "steps" ? i.steps : []))) {
    if (state !== "done" || !what || !["write", "edit", "delete"].includes(tool)) continue;
    const path = inProject(what, project);
    if (/^([a-z]:|\/|\.\.(\/|$))/i.test(path)) continue;
    files.delete(path.toLowerCase());
    if (tool !== "delete") files.set(path.toLowerCase(), path);
  }
  return [...files.values()].reverse();
}

/** Those that are still there. A folder is read once, and again when the agent has written something else. */
export function useWritten({ thread, project }: Task): string[] {
  const all = writtenBy(thread.items, project);
  const key = all.join("\n");
  const [there, setThere] = useState<string[]>([]);
  useEffect(() => {
    let current = true;
    const paths = key ? key.split("\n") : [];
    const folderIn = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));
    const folders = [...new Set(paths.map(folderIn))];
    const names = (folder: string) =>
      window.studio.list(project, folder).then(
        ({ entries }) => entries.filter((e) => !e.folder).map((e) => `${folder}/${e.name}`.toLowerCase()),
        () => [],
      );
    void Promise.all(folders.map(names)).then((found) => {
      const has = new Set(found.flat());
      if (current) setThere(paths.filter((p) => has.has(`${folderIn(p)}/${baseName(p)}`.toLowerCase())));
    });
    return () => {
      current = false;
    };
  }, [key, project]);
  return there;
}
