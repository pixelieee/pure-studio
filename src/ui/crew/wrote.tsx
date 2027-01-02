// The files that the workers changed, and who changed each: two marks at one file are two who worked on it.
import type { ReactNode } from "react";
import { useWords } from "../context.ts";
import { Kind } from "../pane/file-name.tsx";
import { fullPath, within } from "../pane/tree.ts";
import { Mark } from "../parts/mark.tsx";
import { baseName, folderOf, inProject } from "../parts/path.ts";
import { openFile } from "../state/view.ts";
import type { Worker } from "./swarm.ts";

const CHANGES = ["edit", "write", "delete", "move"];

/** A file that workers changed. */
export interface Written {
  /** In the project, or in `copy`. */
  path: string;
  /** The copy of the project that it was changed in, where the worker has one. */
  copy?: string;
  who: string[];
}

/** The files, the latest last, each with the names of those who changed it. One that is in two copies is two files. */
export function wroteBy(workers: readonly Worker[], project: string): Written[] {
  const files = new Map<string, Written>();
  for (const { name, copy, step } of workers
    .flatMap((w) => w.steps.map((step) => ({ name: w.name, copy: w.copy, step })))
    .sort((a, b) => a.step.began - b.step.began)) {
    if (!CHANGES.includes(step.tool) || step.state !== "done" || !step.what) continue;
    const own = copy && within(copy, step.what);
    const file = own ? { path: own, copy } : { path: inProject(step.what, project) };
    const key = `${file.copy ?? ""}\0${file.path}`;
    const who = files.get(key)?.who ?? [];
    files.set(key, { ...file, who: who.includes(name) ? who : [...who, name] });
  }
  return [...files.values()];
}

export function Wrote({
  files,
  places,
  near,
}: {
  files: readonly Written[];
  places: ReadonlyMap<string, number>;
  near: string;
}): ReactNode {
  const { t } = useWords();
  return files.map(({ path, copy, who }) => (
    <li key={`${copy} ${path}`}>
      <button
        type="button"
        className={who.includes(near) ? "row is-near" : "row"}
        title={copy ? fullPath(copy, path) : path}
        onClick={() => openFile(path, copy)}
      >
        <Kind path={path} />
        <span className="cut">{baseName(path)}</span>
        <span className="cut where-is">{[copy && t("单独副本"), path.includes("/") && folderOf(path)].filter(Boolean).join(" / ")}</span>
        <span className="who-did" role="img" aria-label={who.join(", ")} title={who.join(", ")}>
          {who.map((n) => (
            <Mark key={n} of={places.get(n) ?? 0} size={20} />
          ))}
        </span>
      </button>
    </li>
  ));
}
