// The uncommitted changes of a project, from git: what the review pane shows.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { FileChange } from "../shared/bridge.ts";

const run = promisify(execFile);
const MAX = 20 * 1024 * 1024;
/** New files shown at most, so a folder that is missing from .gitignore can't stall the pane. */
const MAX_NEW = 200;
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

/** Changed and new files, against the last commit. Empty outside a git repository. */
export async function changesOf(cwd: string): Promise<FileChange[]> {
  const git = async (args: string[], okay: number[] = []) => {
    try {
      return (await run("git", [...SAFE, ...args], { cwd, maxBuffer: MAX, windowsHide: true })).stdout;
    } catch (e) {
      const { code, stdout } = e as { code?: number; stdout?: string };
      if (code !== undefined && okay.includes(code)) return stdout ?? "";
      throw e;
    }
  };
  try {
    await git(["rev-parse", "--git-dir"]);
  } catch {
    return [];
  }
  const base = await git(["rev-parse", "--verify", "-q", "HEAD"], [1]);
  const tracked = await git([...DIFF, "--relative", ...(base ? ["HEAD"] : ["--cached"]), "--"]);
  const fresh = (await git(["ls-files", "--others", "--exclude-standard", "-z"])).split("\0").filter(Boolean).slice(0, MAX_NEW);
  // --no-index exits with 1 when the files differ, which a new file always does.
  const added = await Promise.all(fresh.map((f) => git([...DIFF, "--no-index", "--", "/dev/null", f], [1])));
  return [...splitDiff(tracked), ...added.flatMap(splitDiff)].sort((a, b) => a.path.localeCompare(b.path));
}
