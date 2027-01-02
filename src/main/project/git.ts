// Runs git in a folder, for reading only what it says.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { GIT_UNSTARTED } from "../../shared/bridge.ts";
import { turns } from "../system/concurrency.ts";
import { onPath } from "../system/find-program.ts";

const run = promisify(execFile);
const MAX = 20 * 1024 * 1024;
// The repository's own config may name programs to run on a diff or a status: turn those off. Its hooks run for a commit only.
const SAFE = ["-c", "core.fsmonitor=false", "-c", "core.quotePath=false"];
const NO_HOOKS = ["-c", "core.hooksPath=/dev/null"];

/** A project with two hundred new files must not start as many programs at once. */
const inTurn = turns(6);

/**
 * What a call ends with when the system could not start the program, so that nothing of it has run: on Windows
 * STATUS_DLL_INIT_FAILED as its exit code, which a computer with too much open gives, else the error of the start.
 */
const UNSTARTED: readonly unknown[] = [0xc0000142, "EAGAIN", "ENOMEM", "EMFILE", "ENFILE"];
const STARTS = 3;

/** Run a program again when it never began. Another failure is thrown as it is. */
export async function begun<R>(start: () => Promise<R>): Promise<R> {
  for (let n = 1; ; n++)
    try {
      return await start();
    } catch (e) {
      if (!UNSTARTED.includes((e as { code?: unknown }).code)) throw e;
      if (n === STARTS) throw new Error(GIT_UNSTARTED);
    }
}

/** Where git is, once it was found. */
let program: string | null = null;

export type Git = (
  args: string[],
  options?: { okay?: number; env?: Record<string, string>; input?: string; hooks?: true },
) => Promise<string>;

/** Git in one folder. `okay`: an exit code that is an answer, not a failure. `input`: what it reads. `hooks`: let the repository's hooks run. */
export const gitIn =
  (cwd: string): Git =>
  async (args, { okay, env, input, hooks } = {}) => {
    program ??= onPath("git");
    if (!program) throw new Error("git was not found on PATH");
    const at = program;
    const start = async () => {
      const git = run(at, [...SAFE, ...(hooks ? [] : NO_HOOKS), ...args], {
        cwd,
        env: { ...process.env, ...env },
        maxBuffer: MAX,
        windowsHide: true,
      });
      if (input !== undefined) {
        git.child.stdin?.on("error", () => {}); // it ended before it read all; its exit code says why
        git.child.stdin?.end(input);
      }
      return (await git).stdout;
    };
    try {
      // The user's own hooks may take minutes, and hold up nobody.
      return await (hooks ? begun(start) : inTurn(() => begun(start)));
    } catch (e) {
      const { code, signal, stdout, stderr } = e as { code?: number | string; signal?: string; stdout?: string; stderr?: string };
      if (code !== undefined && code === okay) return stdout ?? "";
      // Node's message is the whole command line, which says nothing to the user.
      if (code !== undefined && typeof code !== "string")
        (e as Error).message =
          stderr?.trim() || `git ${args.find((a) => /^[a-z-]+$/.test(a) && !a.startsWith("-"))} failed (${code ?? signal})`;
      throw e;
    }
  };

/** What a failed call says: git's own words, or the system's. */
export const wordsOf = (e: unknown): string => {
  const { stderr, message } = e as { stderr?: unknown; message?: unknown };
  return (typeof stderr === "string" && stderr.trim()) || String(message ?? e);
};
