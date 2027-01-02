// What the window may ask about the user's projects: their files, their changes, and git.
import type { Calls } from "../calls.ts";
import { shown, snapshot, text } from "../system/input-checks.ts";
import { branchesOf, pageOf, switchBranch } from "./branches.ts";
import { readChanges, type Snapshots } from "./changes.ts";
import { aboutCommit, commit } from "./commit.ts";
import { listFolder, nameOf, readFile } from "./files.ts";
import { Finder } from "./find-files.ts";
import type { Undo } from "./undo.ts";
import { writeText } from "./write-file.ts";

/** Longer than any message; a command has room for this much. */
const MAX_MESSAGE = 10_000;

export interface Projects {
  /** Gives a folder back when it is one of the user's projects, or throws. */
  project: (v: unknown) => string;
  /** As `project`, or a worker's copy of one: for looking only. */
  seen: (v: unknown) => string;
  snapshots: Snapshots;
  undo: Undo;
}

/** Gives what settles once all that writes to a project has ended. */
export function answerForProjects({ handle }: Calls, { project, seen, snapshots, undo }: Projects): () => Promise<unknown> {
  /** What writes to a project, and what remembers how it is, one after the other. */
  let turn: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const mine = turn.then(work);
    turn = mine.catch(() => {});
    return mine;
  };
  const finder = new Finder();
  handle("list", (dir, folder) => listFolder(project(dir), text(folder)));
  handle("read", (dir, name) => readFile(seen(dir), text(name)));
  handle("write", (dir, name, was, now) => {
    const [cwd, file, before, after] = [project(dir), text(name), text(was), text(now)];
    return inTurn(() => writeText(cwd, file, before, after));
  });
  handle("pathOf", (dir, place) => nameOf(dir === "" ? "" : project(dir), text(place)));
  handle("findFiles", (dir, letters) => finder.find(project(dir), text(letters)));
  handle("mark", (dir) => {
    const cwd = project(dir);
    return inTurn(() => snapshots.take(cwd));
  });
  handle("changes", (dir, since) => {
    const mark = snapshot(since);
    return mark ? snapshots.read(project(dir), mark) : readChanges(project(dir));
  });
  handle("undo", (dir, files, since) => {
    const [cwd, picked, mark] = [project(dir), shown(files), snapshot(since)];
    return inTurn(() => undo.undo(cwd, picked, mark));
  });
  handle("takeBack", (dir, back) => {
    const [cwd, id] = [project(dir), text(back)];
    return inTurn(() => undo.takeBack(cwd, id));
  });
  handle("branches", (dir) => branchesOf(project(dir)));
  handle("pageOf", (dir) => pageOf(project(dir)));
  handle("switchBranch", (dir, name, make) => switchBranch(project(dir), text(name), make === true));
  handle("aboutCommit", (dir, files, since) => {
    if (!Array.isArray(files)) throw new Error("expected files");
    return aboutCommit(project(dir), snapshots, files.map(text), snapshot(since));
  });
  // Not in turn: hooks may run for minutes, and a task elsewhere is not to wait for them.
  handle("commit", (dir, files, words, since) => {
    const message = text(words).trim();
    if (!message || message.length > MAX_MESSAGE) throw new Error("expected a message");
    return commit(project(dir), snapshots, shown(files), message, snapshot(since));
  });
  return () => turn;
}
