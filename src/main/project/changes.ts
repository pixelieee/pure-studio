// What changed in a project, from git: against the last commit, or since a snapshot taken before a task.
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Changes, FileChange, Shown } from "../../shared/bridge.ts";
import { type Git, gitIn, wordsOf } from "./git.ts";

/** New files shown at most, so a folder that is missing from .gitignore can't stall the pane. */
const MAX_NEW = 200;
/** New files larger than this stay out of a snapshot; they are data, not work. */
const MAX_SIZE = 1024 * 1024;
// Whatever the user's own settings are, the answer has one form.
const DIFF = [
  ...["diff", "--no-color", "--no-ext-diff", "--no-textconv", "--full-index", "-M", "--submodule=short"],
  ...["--src-prefix=a/", "--dst-prefix=b/"],
];

/** A name as git writes it: in quotes when it holds a quote, a backslash or a control character. */
function plain(name: string): string {
  if (!name.startsWith('"')) return name;
  const as: Record<string, string> = { a: "\x07", b: "\b", t: "\t", n: "\n", v: "\v", f: "\f", r: "\r" };
  return name
    .slice(1, -1)
    .replace(/\\([0-7]{3}|.)/g, (_, c: string) => (c.length === 3 ? String.fromCharCode(Number.parseInt(c, 8)) : (as[c] ?? c)));
}

/** Split `git diff` output into files. Only a line feed ends a line here: a file may hold any other sign that breaks lines. */
export function splitDiff(text: string): FileChange[] {
  return `\n${text.replace(/\n$/, "")}`
    .split("\ndiff --git ")
    .slice(1)
    .map((part) => {
      const lines = part.split("\n");
      const at = lines.findIndex((l) => l.startsWith("@@ "));
      const head = at < 0 ? lines : lines.slice(0, at);
      const body = at < 0 ? [] : lines.slice(at);
      const after = (key: string) => head.find((l) => l.startsWith(key))?.slice(key.length);
      const was = after("new file mode ") === undefined;
      const is = after("deleted file mode ") === undefined;
      const from = after("rename from ");
      // Both names are the same but for their first letter, unless it was renamed.
      const both = head[0]!.slice(0, (head[0]!.length - 1) / 2);
      const to = after("rename to ");
      return {
        ...(head.some((l) => l.startsWith("Binary files ")) ? { binary: true as const } : {}),
        path: to === undefined ? plain(both).slice(2) : plain(to),
        ...(from === undefined ? {} : { from: plain(from) }),
        id: createHash("sha1").update(part).digest("hex"),
        was,
        is,
        ...(head.some((l) => /^(index|(old|new|new file|deleted file) mode) .*\b160000$/.test(l)) ? { repository: true as const } : {}),
        diff: body.join("\n"),
        added: body.filter((l) => l.startsWith("+")).length,
        removed: body.filter((l) => l.startsWith("-")).length,
      };
    });
}

/** The names in what git lists with -z. */
export const names = (out: string): string[] => out.split("\0").filter(Boolean);
/** Names as git reads them from its input. */
export const listed = (paths: Iterable<string>): string => [...paths].map((p) => `${p}\0`).join("");
/** Files that git doesn't know. A repository inside the project is not one. */
const newFiles = async (git: Git) => names(await git(["ls-files", "--others", "--exclude-standard", "-z"])).filter((f) => !f.endsWith("/"));
const headOf = async (git: Git) => (await git(["rev-parse", "--verify", "-q", "HEAD"], { okay: 1 })).trim();
/** `more`: new files that are not among them. */
const seen = (files: FileChange[], more: number): Changes => ({ files: byPath(files), ...(more > 0 && { more }) });
const byPath = (files: FileChange[]) => files.sort((a, b) => a.path.localeCompare(b.path));

/** The changes that were shown, or null when one of them is not there any more. */
export function picked(shown: readonly Shown[], now: FileChange[]): FileChange[] | null {
  const named = (s: Shown): string => `${s.id} ${s.path}`;
  const wanted = new Set(shown.map(named));
  const files = now.filter((f) => wanted.has(named(f)));
  return files.length && files.length === wanted.size ? files : null;
}

/** The files of `readChanges`. */
export const changesOf = async (cwd: string): Promise<FileChange[]> => (await readChanges(cwd)).files;

/** Changed and new files, against the last commit. Rejects with git's own words when it can't tell. */
export async function readChanges(cwd: string): Promise<Changes> {
  const git = gitIn(cwd);
  // At once, as starting git is what takes the time. All of them end before anything is said: a running git holds on to
  // the folder.
  const [repository, head, found] = await Promise.allSettled([
    git(["rev-parse", "--path-format=absolute", "--git-path", "index", "--show-prefix"], { env: { LC_ALL: "C" } }),
    headOf(git),
    newFiles(git),
  ]);
  if (repository.status === "rejected") {
    if (/not a git repository/i.test(wordsOf(repository.reason))) return { files: [], bare: true };
    throw repository.reason;
  }
  if (head.status === "rejected") throw head.reason;
  if (found.status === "rejected") throw found.reason;
  const [real, prefix = ""] = repository.value.split(/\r?\n/);
  const fresh = found.value.slice(0, MAX_NEW);
  const base = head.value || (await git(["hash-object", "-t", "tree", "--stdin"], { input: "" })).trim();
  const compare = async (env: Record<string, string> = {}) => splitDiff(await git([...DIFF, "--relative", base, "--"], { env }));
  if (!fresh.length) return seen(await compare(), 0);
  // A copy of the index that knows the new files too, as empty ones: git then compares them all at once, and one that is
  // gone by then is no change.
  const index = path.join(os.tmpdir(), `pure-studio-index-${randomUUID()}`);
  try {
    await fs.promises.copyFile(real!, index).catch(() => {});
    const env = { GIT_INDEX_FILE: index };
    const [empty, off] = await Promise.all([
      git(["hash-object", "--stdin"], { input: "" }),
      git(["diff", "--cached", "--no-renames", "--no-ext-diff", "--name-only", "--diff-filter=D", "--relative", "-z", base, "--"]),
    ]);
    // Taken out of git but still on the disk, a file is two changes: gone there, and new here.
    const removed = new Set(names(off));
    const input = fresh.flatMap((name) => (removed.has(name) ? [] : `100644 ${empty.trim()}\t${prefix}${name}\0`)).join("");
    await git(["update-index", "-z", "--index-info"], { env, input });
    const files = await Promise.all([
      compare(env),
      // --no-index exits with 1 when the files differ, which a new file always does.
      ...fresh
        .filter((name) => removed.has(name))
        .map(async (name) => splitDiff(await git([...DIFF, "--no-index", "--", "/dev/null", name], { okay: 1 }))),
    ]);
    return seen(files.flat(), found.value.length - fresh.length);
  } finally {
    await fs.promises.rm(index, { force: true });
  }
}

/** What a tree does not tell of a snapshot. */
interface About {
  /** What was staged, as a tree too; "" where there was no such tree. */
  staged: string;
  /** The last commit; "" before the first one. */
  head: string;
  /** What was there but is not in the tree: files that are too large, and what git ignores. */
  left: string[];
}

/**
 * Snapshots of projects as git trees. Nothing is written to a project or its repository: the index is a copy and new
 * objects go to `dir`, which is the app's own. A later run finds them there, for as long as `forgetOld` leaves them.
 */
export class Snapshots {
  private readonly dir: string;

  constructor(dir: string) {
    this.dir = dir;
  }

  /** The project as it is now: the name of its tree, or "" where there is no repository or git fails. */
  async take(cwd: string): Promise<string> {
    try {
      return await this.withIndex(cwd, async (git, env) => {
        const staged = async () => {
          // While a merge waits for the user there is no such tree.
          const tree = await git(["write-tree"], { env }).catch(() => "");
          await this.update(git, env);
          return tree.trim();
        };
        const [index, head, found, ignored] = await Promise.all([staged(), headOf(git), newFiles(git), this.ignored(git)]);
        const fits = await this.small(cwd, found.slice(0, MAX_NEW));
        await this.add(git, env, [], fits);
        const tree = (await git(["write-tree"], { env })).trim();
        const kept = new Set(fits);
        const left = [...found.filter((f) => !kept.has(f)), ...ignored];
        await fs.promises.writeFile(this.placeOf(cwd, tree), JSON.stringify({ staged: index, head, left } satisfies About));
        return tree;
      });
    } catch {
      return "";
    }
  }

  /** What was staged at a snapshot, or "". */
  stagedAt = async (cwd: string, tree: string): Promise<string> => (await this.about(cwd, tree)).staged;

  /** Files that had changes nobody had committed when a snapshot was taken. */
  async beforeOf(cwd: string, tree: string): Promise<string[]> {
    const git = gitIn(cwd);
    const [env, { head }] = await Promise.all([this.objects(git), this.about(cwd, tree)]);
    if (!head) return names(await git(["ls-tree", "-r", "--name-only", "-z", tree], { env }));
    return names(await git(["diff", "--no-renames", "--no-ext-diff", "--name-only", "--relative", "-z", head, tree, "--"], { env }));
  }

  /** The files of `read`. */
  since = async (cwd: string, tree: string): Promise<FileChange[]> => (await this.read(cwd, tree)).files;

  /**
   * What changed since a snapshot. Rejects with git's own words when it can't tell. What was there already but is not in it, for its size or because git was to ignore
   * it, is no change: it must never pass for a new file of the task.
   */
  read(cwd: string, tree: string): Promise<Changes> {
    return this.withIndex(cwd, async (git, env) => {
      const left = new Set((await this.about(cwd, tree)).left);
      const known = (f: string) => left.has(f) || [...f.matchAll(/\//g)].some((m) => left.has(f.slice(0, m.index + 1)));
      const compare = async () => {
        await this.update(git, env);
        const out = names(await git(["diff", "--cached", "--no-renames", "--name-status", "--relative", "-z", tree, "--"], { env }));
        return (sign: string) => out.filter((_, i) => i % 2 && out[i - 1] === sign);
      };
      const [by, found] = await Promise.all([compare(), newFiles(git)]);
      const off = by("D");
      // Gone from the list of git, but maybe not from the disk.
      const there = await Promise.all(off.map((f) => isThere(cwd, f)));
      const here = off.filter((_, i) => there[i]);
      const old = new Set(off);
      const added = found.filter((f) => !old.has(f) && !known(f));
      const fresh = added.slice(0, MAX_NEW);
      const fits = await this.small(cwd, [...here, ...fresh]);
      await this.add(git, env, ["-f"], fits);
      const big = here.filter((f) => !fits.includes(f));
      if (big.length) await setIndex(git, env, tree, big);
      const more = by("A").filter(known);
      if (more.length) await git(["update-index", "--force-remove", "-z", "--stdin"], { env, input: listed(more) });
      const [text, head] = await Promise.all([git([...DIFF, "--cached", "--relative", tree, "--"], { env }), headOf(git)]);
      const all = seen(splitDiff(text), added.filter((f) => !fits.includes(f)).length);
      if (!head || !all.files.length) return all;
      const open = new Set(names(await git(["diff", "--cached", "--no-renames", "--name-only", "--relative", "-z", head, "--"], { env })));
      const isOpen = (f: FileChange) => open.has(f.path) || (!!f.from && open.has(f.from));
      return { ...all, files: all.files.map((f) => (isOpen(f) ? f : { ...f, committed: true as const })) };
    });
  }

  /** Run git with a copy of the index, and new objects in a place of our own. */
  async withIndex<T>(cwd: string, work: (git: Git, env: Record<string, string>) => Promise<T>): Promise<T> {
    const index = path.join(this.dir, `index-${randomUUID()}`);
    const git = gitIn(cwd);
    try {
      const { real, env } = await this.places(git);
      // With the times and sizes the index knows, only files that changed are read.
      await fs.promises.copyFile(real, index).catch(() => {});
      return await work(git, { ...env, GIT_INDEX_FILE: index });
    } finally {
      await fs.promises.rm(index, { force: true });
    }
  }

  /** The surroundings in which git finds the trees of snapshots. */
  objects = async (git: Git): Promise<Record<string, string>> => (await this.places(git)).env;

  private async places(git: Git): Promise<{ real: string; env: Record<string, string> }> {
    const out = await git(["rev-parse", "--path-format=absolute", "--git-path", "index", "--git-path", "objects"]);
    const [real, objects] = out.split(/\r?\n/);
    const own = path.join(this.dir, "objects");
    await fs.promises.mkdir(own, { recursive: true });
    return { real: real!, env: { GIT_OBJECT_DIRECTORY: own, GIT_ALTERNATE_OBJECT_DIRECTORIES: objects! } };
  }

  /** Two projects can be the same to the letter, and yet have other files that are in no snapshot. */
  private placeOf = (cwd: string, tree: string): string =>
    path.join(this.dir, `about-${createHash("sha1").update(cwd).digest("hex")}-${tree}`);

  private about = async (cwd: string, tree: string): Promise<About> =>
    fs.promises.readFile(this.placeOf(cwd, tree), "utf8").then(
      (text) => JSON.parse(text) as About,
      () => ({ staged: "", head: "", left: [] }),
    );

  /** Bring what the index knows up to date with the disk. Git takes it for an error when it knows nothing yet. */
  private async update(git: Git, env: Record<string, string>): Promise<void> {
    await this.add(git, { ...env, LANGUAGE: "en" }, ["-u", "--", "."]).catch((e) => {
      if (!/pathspec '\.' did not match/.test(wordsOf(e))) throw e;
    });
  }

  private async add(git: Git, env: Record<string, string>, args: string[], files?: string[]): Promise<void> {
    if (files && !files.length) return;
    const from = files ? ["--pathspec-from-file=-", "--pathspec-file-nul"] : [];
    const input = files ? { input: listed(files) } : {};
    await git(["--literal-pathspecs", "-c", "core.safecrlf=false", "add", ...from, ...args], { env, ...input });
  }

  private async small(cwd: string, files: string[]): Promise<string[]> {
    const fits = await Promise.all(
      files.map((f) =>
        fs.promises.lstat(path.join(cwd, f)).then(
          (s) => s.size <= MAX_SIZE,
          () => false,
        ),
      ),
    );
    return files.filter((_, i) => fits[i]);
  }

  /** What git ignores: files, and whole folders with a "/" at their end. */
  private async ignored(git: Git): Promise<string[]> {
    const all = names(await git(["ls-files", "--others", "--ignored", "--exclude-standard", "--directory", "-z"]));
    const folders = all.filter((f) => f.endsWith("/"));
    if (!folders.length) return all;
    // A folder that only happens to hold nothing else is on the list too; a new file in it is news.
    const really = new Set(names(await git(["check-ignore", "-z", "--stdin"], { okay: 1, input: listed(folders.map((f) => `./${f}`)) })));
    return all.filter((f) => !f.endsWith("/") || really.has(`./${f}`));
  }
}

/** Whether a file is on the disk under exactly this name: some disks find `a` when asked for `A`. */
async function isThere(cwd: string, file: string): Promise<boolean> {
  const folder = path.join(cwd, path.dirname(file));
  const found = await fs.promises.readdir(folder, { withFileTypes: true }).catch(() => []);
  return found.some((e) => e.name === path.basename(file) && !e.isDirectory());
}

/** Make the index say of these paths what a tree says; what the tree lacks leaves the index. */
export const setIndex = async (git: Git, env: Record<string, string>, tree: string, paths: Iterable<string>): Promise<void> => {
  await git(["--literal-pathspecs", "reset", "-q", tree, "--pathspec-from-file=-", "--pathspec-file-nul"], { env, input: listed(paths) });
};
