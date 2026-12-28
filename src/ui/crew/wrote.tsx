// The files that the workers changed, and who changed each: two marks at one file are two who worked on it.
import type { ReactNode } from "react";
import { Kind } from "../pane/file-name.tsx";
import { Mark } from "../parts/mark.tsx";
import { baseName, folderOf } from "../parts/path.ts";
import { openFile } from "../state/view.ts";
import type { Worker } from "./swarm.ts";

const CHANGES = ["edit", "write", "delete", "move"];

/** The path in the project, with `/`. */
function inProject(path: string, project: string): string {
  const [all, root] = [path, project].map((p) => p.replaceAll("\\", "/")) as [string, string];
  return all.toLowerCase().startsWith(`${root.toLowerCase()}/`) ? all.slice(root.length + 1) : all.replace(/^\.\//, "");
}

/** The files by their paths in the project, the latest last, each with the names of those who changed it. */
export function wroteBy(workers: readonly Worker[], project: string): Map<string, string[]> {
  const files = new Map<string, string[]>();
  for (const { name, step } of workers
    .flatMap((w) => w.steps.map((step) => ({ name: w.name, step })))
    .sort((a, b) => a.step.began - b.step.began)) {
    if (!CHANGES.includes(step.tool) || step.state !== "done" || !step.what) continue;
    const path = inProject(step.what, project);
    const who = files.get(path) ?? [];
    files.set(path, who.includes(name) ? who : [...who, name]);
  }
  return files;
}

export function Wrote({
  files,
  places,
  near,
}: {
  files: ReadonlyMap<string, readonly string[]>;
  places: ReadonlyMap<string, number>;
  near: string;
}): ReactNode {
  return [...files].map(([path, who]) => (
    <li key={path}>
      <button type="button" className={who.includes(near) ? "row is-near" : "row"} title={path} onClick={() => openFile(path)}>
        <Kind path={path} />
        <span className="cut">{baseName(path)}</span>
        <span className="cut where-is">{path.includes("/") && folderOf(path)}</span>
        <span className="who-did" role="img" aria-label={who.join(", ")} title={who.join(", ")}>
          {who.map((n) => (
            <Mark key={n} of={places.get(n) ?? 0} size={20} />
          ))}
        </span>
      </button>
    </li>
  ));
}
