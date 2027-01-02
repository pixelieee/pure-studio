// Putting changed files back, and taking that back once. This is the only place that writes to a project's files. It
// touches exactly what the window has shown, keeps a copy of all of it first, and puts that back when anything fails.
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Shown, Undone } from "../../shared/bridge.ts";
import { changesOf, listed, picked, type Snapshots, setIndex } from "./changes.ts";
import { type Git, gitIn, wordsOf } from "./git.ts";

/** What stands at a path. `copy`: where its bytes are kept. */
type Thing = { kind: "none" } | { kind: "file"; copy: string } | { kind: "link"; to: string; folder: boolean };

/** What was there before an undo. */
interface Kept {
  id: string;
  cwd: string;
  dir: string;
  /** What was staged, as a tree. */
  staged: string;
  things: Map<string, Thing>;
  /** How the undo left each path. */
  left: Map<string, string>;
}

const statOf = (place: string) => fs.promises.lstat(place).catch(() => null);

/**
 * Whether a path can be written without touching anything else: no link on the way to it, and no folder in its place.
 * What is in `leaving` goes first and so is not in the way.
 */
async function isFree(cwd: string, file: string, leaving: ReadonlySet<string>): Promise<boolean> {
  const parts = file.split("/");
  if (path.isAbsolute(file) || parts.some((p) => /^(\.{0,2}|\.git)$/i.test(p))) return false;
  for (let n = 1; n < parts.length; n++) {
    const above = parts.slice(0, n).join("/");
    if (leaving.has(above)) return true;
    const stat = await statOf(path.join(cwd, above));
    if (!stat) return true;
    if (!stat.isDirectory()) return false;
  }
  const stat = await statOf(path.join(cwd, file));
  if (!stat || stat.isFile() || stat.isSymbolicLink()) return true;
  if (!stat.isDirectory()) return false;
  const inside = await fs.promises.readdir(path.join(cwd, file), { recursive: true, withFileTypes: true });
  return inside
    .filter((e) => !e.isDirectory())
    .every((e) => leaving.has(path.relative(cwd, path.join(e.parentPath, e.name)).replaceAll(path.sep, "/")));
}

/** What stands at a path, in one word that changes with it. */
async function print(place: string): Promise<string> {
  const stat = await statOf(place);
  if (!stat) return "none";
  if (stat.isSymbolicLink()) return `link ${await fs.promises.readlink(place)}`;
  if (!stat.isFile()) return "other";
  const hash = createHash("sha256");
  for await (const part of fs.createReadStream(place)) hash.update(part as Buffer);
  return `file ${hash.digest("hex")}`;
}

/** Remove a file or a link, and the folders that are empty without it. */
async function remove(cwd: string, file: string): Promise<void> {
  await fs.promises.unlink(path.join(cwd, file)).catch((e: NodeJS.ErrnoException) => {
    if (e.code !== "ENOENT" && e.code !== "ENOTDIR") throw e;
  });
  try {
    for (let up = path.posix.dirname(file); up !== "."; up = path.posix.dirname(up)) await fs.promises.rmdir(path.join(cwd, up));
  } catch {} // not empty: it stays
}

/** Whether the lines of a file end as on Unix, told from its beginning. */
async function endsPlain(file: string): Promise<boolean> {
  for await (const part of fs.createReadStream(file, { end: 65_535, highWaterMark: 65_536 })) {
    const text = (part as Buffer).toString("latin1");
    return text.includes("\n") && !text.includes("\r\n");
  }
  return false;
}

export class Undo {
  private readonly dir: string;
  private readonly snapshots: Snapshots;
  /** Only the last undo can be taken back. */
  private last: Kept | null = null;

  /** `dir` belongs to this run of the app. */
  constructor(dir: string, snapshots: Snapshots) {
    this.dir = dir;
    this.snapshots = snapshots;
  }

  /** Put files back to a snapshot, or without one to the last commit. Nothing has changed unless it says "done". */
  async undo(cwd: string, shown: readonly Shown[], since?: string): Promise<Undone> {
    const git = gitIn(cwd);
    let kept: Kept | undefined;
    try {
      const now = () => (since ? this.snapshots.since(cwd, since) : changesOf(cwd));
      const files = picked(shown, await now());
      if (!files) return { kind: "stale" };
      if (!since && !(await git(["rev-parse", "--verify", "-q", "HEAD"], { okay: 1 }))) return { kind: "uncommitted" };
      if (await git(["ls-files", "--unmerged"])) return { kind: "merging" };
      const repository = files.find((f) => f.repository);
      if (repository) return { kind: "blocked", path: repository.path };

      // By path, for a file that became a link is on the list twice, and a renamed one has two paths.
      const paths = new Set(files.flatMap((f) => (f.from === undefined ? [f.path] : [f.from, f.path])));
      const back = new Set(files.filter((f) => f.was).map((f) => f.from ?? f.path));
      const here = new Set(files.filter((f) => f.is).map((f) => f.path));
      const leaving = new Set([...paths].filter((p) => !back.has(p)));
      for (const p of paths) {
        if (!(await isFree(cwd, p, leaving))) return { kind: "blocked", path: p };
        const stat = await statOf(path.join(cwd, p));
        if (here.has(p) !== !!(stat && !stat.isDirectory()) && !this.onlyCase(p, here)) return { kind: "stale" };
      }

      kept = await this.keep(cwd, paths, here);
      // What was copied is what was shown, up to this moment.
      if (!picked(shown, await now())) {
        await this.drop(kept);
        return { kind: "stale" };
      }
      const env = await this.snapshots.objects(git);
      const staged = since ? await this.snapshots.stagedAt(cwd, since) : "HEAD";
      if (staged) await setIndex(git, env, staged, paths);
      for (const p of leaving) await remove(cwd, p);
      // Git would turn the line ends of files that never had others, and then call them changed.
      const plain = new Set<string>();
      for (const f of files) {
        const thing = kept.things.get(f.path);
        if (f.was && thing?.kind === "file" && (await endsPlain(thing.copy))) plain.add(f.from ?? f.path);
      }
      await this.write(git, env, since ?? "HEAD", new Set([...back].filter((p) => !plain.has(p))));
      await this.write(git, env, since ?? "HEAD", plain, ["-c", "core.autocrlf=false", "-c", "core.eol=lf"]);
      for (const p of paths) kept.left.set(p, await print(path.join(cwd, p)));
    } catch (e) {
      if (!kept) return { kind: "failed", why: wordsOf(e) };
      return { kind: "failed", why: wordsOf(e), ...(await this.rescue(kept)) };
    }
    const old = this.last;
    this.last = kept;
    if (old) await this.drop(old);
    return { kind: "done", back: kept.id };
  }

  /** Bring back what the last undo took away. */
  async takeBack(cwd: string, id: string): Promise<Undone> {
    const kept = this.last;
    if (kept?.id !== id || kept.cwd !== cwd) return { kind: "stale" };
    const leaving = new Set([...kept.things].filter(([, t]) => t.kind === "none").map(([p]) => p));
    try {
      for (const [p, left] of kept.left) {
        if ((await print(path.join(cwd, p))) !== left) return { kind: "stale" };
        if (!(await isFree(cwd, p, leaving))) return { kind: "blocked", path: p };
      }
      await this.stage(kept);
      await this.putBack(kept);
    } catch (e) {
      return { kind: "failed", why: wordsOf(e) }; // the copies stay, so it can be tried again
    }
    this.last = null;
    await this.drop(kept);
    return { kind: "done", back: "" };
  }

  /** The old name of a file that was renamed from `A` to `a` still finds it on some disks. */
  private onlyCase = (file: string, here: ReadonlySet<string>): boolean =>
    !here.has(file) && [...here].some((h) => h.toLowerCase() === file.toLowerCase());

  private async keep(cwd: string, paths: ReadonlySet<string>, here: ReadonlySet<string>): Promise<Kept> {
    const id = randomUUID();
    const dir = path.join(this.dir, `undo-${id}`);
    await fs.promises.mkdir(dir, { recursive: true });
    const kept: Kept = { id, cwd, dir, staged: "", things: new Map(), left: new Map() };
    try {
      kept.staged = await this.snapshots.withIndex(cwd, async (git, env) => (await git(["write-tree"], { env })).trim());
      for (const p of paths) kept.things.set(p, here.has(p) ? await this.copy(path.join(cwd, p), dir, kept.things.size) : { kind: "none" });
    } catch (e) {
      await this.drop(kept);
      throw e;
    }
    return kept;
  }

  private async copy(place: string, dir: string, n: number): Promise<Thing> {
    if ((await fs.promises.lstat(place)).isSymbolicLink()) {
      const folder = await fs.promises.stat(place).then(
        (s) => s.isDirectory(),
        () => false,
      );
      return { kind: "link", to: await fs.promises.readlink(place), folder };
    }
    const copy = path.join(dir, String(n));
    await fs.promises.copyFile(place, copy, fs.constants.COPYFILE_FICLONE);
    return { kind: "file", copy };
  }

  /** Write files of a tree as git would when it checks them out: with its line ends, links and filters. `how`: settings for it. */
  private async write(
    git: Git,
    objects: Record<string, string>,
    tree: string,
    files: ReadonlySet<string>,
    how: readonly string[] = [],
  ): Promise<void> {
    if (!files.size) return;
    const index = path.join(this.dir, `index-${randomUUID()}`);
    const env = { ...objects, GIT_INDEX_FILE: index };
    try {
      await git(["read-tree", tree], { env });
      await git([...how, "checkout-index", "-f", "-q", "-z", "--stdin"], { env, input: listed(files) });
    } finally {
      await fs.promises.rm(index, { force: true });
    }
  }

  private async stage({ cwd, staged, things }: Kept): Promise<void> {
    const git = gitIn(cwd);
    await setIndex(git, await this.snapshots.objects(git), staged, things.keys());
  }

  /** The files, as they were. It needs no git. */
  private async putBack({ cwd, things }: Kept): Promise<void> {
    for (const [p, t] of things) if (t.kind === "none") await remove(cwd, p);
    for (const [p, t] of things) {
      if (t.kind === "none") continue;
      const place = path.join(cwd, p);
      await fs.promises.mkdir(path.dirname(place), { recursive: true });
      await fs.promises.rm(place, { force: true });
      if (t.kind === "file") await fs.promises.copyFile(t.copy, place);
      else await fs.promises.symlink(t.to, place, t.folder ? "dir" : "file");
    }
  }

  /** After a failure half-way: everything as it was, the files first, as git may still fail. If so, say where the copies are. */
  private async rescue(kept: Kept): Promise<{ copies?: string }> {
    try {
      await this.putBack(kept);
      await this.stage(kept);
      await this.drop(kept);
      return {};
    } catch {
      return { copies: kept.dir };
    }
  }

  private drop = ({ dir }: Kept): Promise<void> => fs.promises.rm(dir, { recursive: true, force: true });
}
