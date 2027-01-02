// Finding a file of a project by a few letters of its name, for the message box. The project's names are read once and
// kept for a short while, so that every letter typed is only a walk through them.
import fs from "node:fs";
import path from "node:path";
import { gitIn } from "./git.ts";

/** Files offered at most. */
const MOST = 30;
/** Where git can't tell, files are looked for in the folders themselves, and no more than this many. */
const WALKED = 50_000;
/** Changed files whose time is looked at, to put the latest first. */
const TIMED = 500;
/** How long the names of a project serve, in ms. */
const KEPT = 60_000;

const split = (out: string) => out.split("\0").filter(Boolean);

/** The files that git tracks or would track, without links, and those that differ from the last commit, the latest first. */
async function fromGit(project: string): Promise<{ all: string[]; changed: string[] }> {
  const git = gitIn(project);
  const asked = [
    git(["ls-files", "-z", "--cached", "--stage"]),
    // It only looks: without the lock it leaves the index as it is.
    git(["status", "--porcelain", "-z", "--untracked-files=all", "--no-renames", "--ignore-submodules=all", "--", "."], {
      env: { GIT_OPTIONAL_LOCKS: "0" },
    }),
    git(["rev-parse", "--show-prefix"]),
  ] as const;
  // Where one fails the others end first: a running git holds on to the folder.
  await Promise.allSettled(asked);
  const [tracked, status, way] = await Promise.all(asked);
  // "100644 <hash> 0\t<path>": other modes are links and repositories inside this one.
  const files = split(tracked).flatMap((l) => (l.startsWith("100") ? [l.slice(l.indexOf("\t") + 1)] : []));
  // "?? <path>", from the top of the repository; the project may be a folder in it. One that ends with a slash is a
  // repository of its own.
  const top = way.replace(/\r?\n$/, "").length;
  const differ = split(status).map((l) => ({ how: l.slice(0, 2), file: l.slice(3 + top) }));
  const missing = new Set(differ.filter((d) => d.how[1] === "D").map((d) => d.file));
  const added = differ.filter((d) => d.how === "??" && !d.file.endsWith("/")).map((d) => d.file);
  const all = new Set([...files.filter((f) => !missing.has(f)), ...added]);
  const changed = [...new Set(differ.map((d) => d.file))].filter((f) => all.has(f)).slice(0, TIMED);
  const timed = await Promise.all(
    changed.map(async (file) => {
      const stat = await fs.promises.lstat(path.join(project, file)).catch(() => null);
      return { file, time: stat?.mtimeMs ?? 0 };
    }),
  );
  return { all: [...all], changed: timed.sort((a, b) => b.time - a.time).map((t) => t.file) };
}

/** Without git: folder by folder, the near ones first. Links are not followed, so nothing outside is reached. */
async function fromFolders(project: string): Promise<string[]> {
  const found: string[] = [];
  const folders = [""];
  for (const folder of folders) {
    if (found.length >= WALKED || folders.length > WALKED) break;
    const entries = await fs.promises.readdir(path.join(project, folder), { withFileTypes: true }).catch(() => []);
    for (const e of entries) {
      if (e.isFile()) found.push(folder + e.name);
      else if (e.isDirectory() && e.name !== ".git" && e.name !== "node_modules") folders.push(`${folder}${e.name}/`);
    }
  }
  return found.slice(0, WALKED);
}

/** In the order in which they are offered where nothing else decides: changed ones, then the shortest path. */
export async function namesOf(project: string): Promise<string[]> {
  const { all, changed } = await fromGit(project).catch(async () => ({ all: await fromFolders(project), changed: [] }));
  const first = new Set(changed);
  const rest = all.filter((f) => !first.has(f)).sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
  return [...changed, ...rest];
}

/** Whether the letters are all there, in their order. */
function scattered(letters: string, text: string, from: number): boolean {
  let at = from - 1;
  for (const c of letters) {
    at = text.indexOf(c, at + 1);
    if (at < 0) return false;
  }
  return true;
}

const isWord = (c: string) => /[\p{L}\p{N}]/u.test(c);

/** How well a path fits: 0 is best, -1 not at all. As typed comes before letters in between, a name before a path. */
function fit(file: string, typed: string): number {
  const low = file.toLowerCase();
  const name = low.lastIndexOf("/") + 1;
  const at = low.indexOf(typed, name);
  if (at === name) return 0;
  if (at > 0) return isWord(low[at - 1]!) ? 2 : 1;
  if (low.includes(typed)) return 3;
  if (scattered(typed, low, name)) return 4;
  return scattered(typed, low, 0) ? 5 : -1;
}

/** The files, best first, whose path fits what is typed; `files` are in the order that decides between equals. */
export function matching(files: readonly string[], text: string): string[] {
  const typed = text.toLowerCase().replaceAll("\\", "/");
  if (!typed) return files.slice(0, MOST);
  const found: string[][] = [[], [], [], [], [], []];
  for (const f of files) {
    const n = fit(f, typed);
    if (n >= 0 && found[n]!.length < MOST) found[n]!.push(f);
    if (found[0]!.length === MOST) break;
  }
  // Letters in between are a guess: only where nothing has them as typed.
  const sure = found.slice(0, 4).flat();
  return (sure.length ? sure : found.flat()).slice(0, MOST);
}

export class Finder {
  private last: { project: string; names: Promise<string[]> } | null = null;
  private timer: NodeJS.Timeout | undefined;

  /** Paths in a project, with "/". With nothing typed yet its files are read anew: that is how a search begins. */
  async find(project: string, text: string): Promise<string[]> {
    if (!text || this.last?.project !== project) {
      this.last = { project, names: namesOf(project) };
      clearTimeout(this.timer);
      this.timer = setTimeout(() => {
        this.last = null;
      }, KEPT).unref();
    }
    return matching(await this.last.names, text);
  }
}
