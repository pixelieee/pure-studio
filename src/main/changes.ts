// What changed in a project, from git: against the last commit, or since a snapshot taken before a task.
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type { FileChange } from "../shared/bridge.ts";

const run = promisify(execFile);
const MAX = 20 * 1024 * 1024;
/** New files shown at most, so a folder that is missing from .gitignore can't stall the pane. */
const MAX_NEW = 200;
/** New files larger than this stay out of a snapshot; they are data, not work. */
const MAX_SIZE = 1024 * 1024;
// The repository's own config may name programs to run on a diff or a status: turn those off.
const SAFE = ["-c", "core.fsmonitor=false", "-c", "core.quotePath=false"];
const DIFF = ["diff", "--no-color", "--no-ext-diff", "--no-textconv"];

/** Split `git diff` output into files. */
export function splitDiff(text: string): FileChange[] {
  return text
    .split(/^diff --git /m)
    .slice(1)
    .map((part) => {
      const at = part.search(/^@@ /m);
      const head = at < 0 ? part : part.slice(0, at);
      const name = /^\+\+\+ b\/(.*)$/m.exec(head)?.[1] ?? /^--- a\/(.*)$/m.exec(head)?.[1] ?? /^a\/.* b\/(.*)$/m.exec(head)?.[1] ?? "";
      const diff = at < 0 ? "" : part.slice(at);
      const count = (sign: string) => diff.split("\n").filter((l) => l.startsWith(sign)).length;
      return { path: name.replace(/\t$/, ""), diff, added: count("+"), removed: count("-") };
    });
}

type Git = (args: string[], options?: { okay?: number; env?: Record<string, string> }) => Promise<string>;
/** Runs git in a folder. `okay`: an exit code that is an answer, not a failure. */
const gitIn =
  (cwd: string): Git =>
  async (args, { okay, env } = {}) => {
    try {
      return (await run("git", [...SAFE, ...args], { cwd, env: { ...process.env, ...env }, maxBuffer: MAX, windowsHide: true })).stdout;
    } catch (e) {
      const { code, stdout } = e as { code?: number; stdout?: string };
      if (code !== undefined && code === okay) return stdout ?? "";
      throw e;
    }
  };

const newFiles = async (git: Git) =>
  (await git(["ls-files", "--others", "--exclude-standard", "-z"])).split("\0").filter(Boolean).slice(0, MAX_NEW);
const byPath = (files: FileChange[]) => files.sort((a, b) => a.path.localeCompare(b.path));

/** Changed and new files, against the last commit. Empty outside a git repository. */
export async function changesOf(cwd: string): Promise<FileChange[]> {
  const git = gitIn(cwd);
  try {
    await git(["rev-parse", "--git-dir"]);
  } catch {
    return [];
  }
  const base = await git(["rev-parse", "--verify", "-q", "HEAD"], { okay: 1 });
  const tracked = await git([...DIFF, "--relative", ...(base ? ["HEAD"] : ["--cached"]), "--"]);
  // --no-index exits with 1 when the files differ, which a new file always does.
  const added = await Promise.all((await newFiles(git)).map((f) => git([...DIFF, "--no-index", "--", "/dev/null", f], { okay: 1 })));
  return byPath([...splitDiff(tracked), ...added.flatMap(splitDiff)]);
}

/**
 * Snapshots of projects as git trees. Nothing is written to a project or its repository: the index is a copy and new
 * objects go to `dir`, which belongs to this run of the app.
 */
export class Snapshots {
  private readonly dir: string;

  constructor(dir: string) {
    this.dir = dir;
  }

  /** The project as it is now: the name of its tree, or "" where there is no repository or git fails. */
  async take(cwd: string): Promise<string> {
    const index = path.join(this.dir, `index-${randomUUID()}`);
    try {
      const git = gitIn(cwd);
      const [real] = (await git(["rev-parse", "--path-format=absolute", "--git-path", "index"])).split(/\r?\n/);
      const env = { ...(await this.env(git)), GIT_INDEX_FILE: index };
      // With the times and sizes the index knows, only files that changed are read.
      await fs.promises.copyFile(real!, index).catch(() => {});
      const add = ["-c", "core.safecrlf=false", "add"];
      await git([...add, "-u", "--", "."], { env });
      const small = async (f: string) => (await fs.promises.stat(path.join(cwd, f))).size <= MAX_SIZE;
      const found = await newFiles(git);
      const fits = await Promise.all(found.map((f) => small(f).catch(() => false)));
      const files = found.filter((_, i) => fits[i]);
      if (files.length) await git(["--literal-pathspecs", ...add, "--", ...files], { env });
      return (await git(["write-tree"], { env })).trim();
    } catch {
      return "";
    } finally {
      await fs.promises.rm(index, { force: true });
    }
  }

  /** What changed since a snapshot. */
  async since(cwd: string, tree: string): Promise<FileChange[]> {
    const now = await this.take(cwd);
    if (!now || now === tree) return [];
    const git = gitIn(cwd);
    return byPath(splitDiff(await git([...DIFF, "--relative", tree, now, "--"], { env: await this.env(git) })));
  }

  private async env(git: Git): Promise<Record<string, string>> {
    const [objects] = (await git(["rev-parse", "--path-format=absolute", "--git-path", "objects"])).split(/\r?\n/);
    const own = path.join(this.dir, "objects");
    await fs.promises.mkdir(own, { recursive: true });
    return { GIT_OBJECT_DIRECTORY: own, GIT_ALTERNATE_OBJECT_DIRECTORIES: objects! };
  }
}
