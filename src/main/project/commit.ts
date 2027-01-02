// Committing files of a project: exactly those the window has shown, as they are on the disk. What else is staged stays
// staged and out of the commit. Hooks run as they do in a terminal.
import type { AboutCommit, Committed, FileChange, Shown } from "../../shared/bridge.ts";
import { changesOf, listed, names, picked, type Snapshots } from "./changes.ts";
import { type Git, gitIn, wordsOf } from "./git.ts";

/** Git waits for nobody here, and says what went wrong in the words that `reasonOf` knows. */
export const ALONE = { GIT_TERMINAL_PROMPT: "0", LANGUAGE: "en" };
/** Of a hook that talks a lot, the end tells what went wrong. */
const MAX_WORDS = 4000;

const pathsOf = (files: readonly FileChange[]): string[] => files.flatMap((f) => (f.from === undefined ? [f.path] : [f.from, f.path]));

/** Where a commit goes: the branch, or the commit itself when no branch is checked out. */
export async function placeOf(git: Git): Promise<Pick<AboutCommit, "branch" | "loose">> {
  const branch = (await git(["symbolic-ref", "--short", "-q", "HEAD"], { okay: 1 })).trim();
  return branch ? { branch } : { branch: (await git(["rev-parse", "--short", "HEAD"])).trim(), loose: true };
}

/** What the user should know before a commit of these files. */
export async function aboutCommit(cwd: string, snapshots: Snapshots, paths: readonly string[], since?: string): Promise<AboutCommit> {
  const git = gitIn(cwd);
  const [place, before] = await Promise.all([placeOf(git), since ? snapshots.beforeOf(cwd, since) : []]);
  const old = new Set(before);
  return { ...place, mixed: paths.filter((p) => old.has(p)).length };
}

/** Why git refused. A hook that says no ends with 1; when git itself gives up, that is another code. */
function reasonOf(e: unknown): Committed {
  const { code, stdout } = e as { code?: unknown; stdout?: unknown };
  const said = wordsOf(e);
  if (code !== 1) {
    if (/index\.lock|another git process/i.test(said)) return { kind: "busy" };
    if (/partial commit during/i.test(said)) return { kind: "merging" };
    if (/tell me who you are|empty ident|no (name|email) was given|auto-detect email/i.test(said)) return { kind: "nobody" };
  }
  if (code === 1 && /nothing to commit|nothing added|no changes added/i.test(String(stdout))) return { kind: "stale" };
  const hook = code === 1 && !/^error: pathspec/m.test(said);
  // What a call failed with, but not the call itself.
  const { stderr } = e as { stderr?: unknown };
  const words = typeof stderr === "string" ? stderr.trim() || String(stdout ?? "").trim() : said;
  // Colours are for a terminal.
  // biome-ignore lint/suspicious/noControlCharactersInRegex: that is how they begin
  const why = words.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "").slice(-MAX_WORDS);
  return { kind: hook ? "hook" : "failed", why };
}

/** Commit the changes that were shown, and nothing else. Only after "done" is there a commit. */
export async function commit(
  cwd: string,
  snapshots: Snapshots,
  shown: readonly Shown[],
  message: string,
  since?: string,
): Promise<Committed> {
  const git = gitIn(cwd);
  let fresh: string[] = [];
  try {
    const files = picked(shown, await (since ? snapshots.since(cwd, since) : changesOf(cwd)));
    if (!files || files.some((f) => f.committed)) return { kind: "stale" };
    if (await git(["ls-files", "--unmerged"])) return { kind: "merging" };
    const repository = files.find((f) => f.repository);
    if (repository) return { kind: "blocked", path: repository.path };

    const paths = new Set(pathsOf(files));
    // Git commits by name only what it knows: tell it of the new files, without their content.
    const known = new Set(names(await git(["ls-files", "-z"])));
    const unknown = files.filter((f) => f.is && !known.has(f.path)).map((f) => f.path);
    const from = ["--pathspec-from-file=-", "--pathspec-file-nul"];
    if (unknown.length) {
      await git(["--literal-pathspecs", "add", "-N", "-f", ...from], { input: listed(unknown) });
      fresh = unknown;
    }
    await git(["--literal-pathspecs", "commit", "-q", "--only", `--message=${message}`, ...from], {
      env: ALONE,
      input: listed(paths),
      hooks: true,
    });
    return { kind: "done", ...(await placeOf(git)) };
  } catch (e) {
    const gone = fresh.length ? git(["update-index", "--force-remove", "-z", "--stdin"], { input: listed(fresh) }) : "";
    await Promise.resolve(gone).catch(() => {}); // they stay known, which harms nothing
    return reasonOf(e);
  }
}
