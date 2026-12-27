// Runs git in a folder, for reading only what it says.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { onPath } from "./programs.ts";
import { turns } from "./turns.ts";

const run = promisify(execFile);
const MAX = 20 * 1024 * 1024;
// The repository's own config may name programs to run on a diff or a status: turn those off. Its hooks run for a commit only.
const SAFE = ["-c", "core.fsmonitor=false", "-c", "core.quotePath=false"];
const NO_HOOKS = ["-c", "core.hooksPath=/dev/null"];

/** A project with two hundred new files must not start as many programs at once. */
const inTurn = turns(6);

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
      return await (hooks ? start() : inTurn(start));
    } catch (e) {
      const { code, signal, stdout, stderr } = e as { code?: number | string; signal?: string; stdout?: string; stderr?: string };
      if (code !== undefined && code === okay) return stdout ?? "";
      // Node's message is the whole command line, which says nothing to the user.
      if (typeof code !== "string") (e as Error).message = stderr?.trim() || `git ${args[0]} failed (${code ?? signal})`;
      throw e;
    }
  };

/** What a failed call says: git's own words, or the system's. */
export const wordsOf = (e: unknown): string => {
  const { stderr, message } = e as { stderr?: unknown; message?: unknown };
  return (typeof stderr === "string" && stderr.trim()) || String(message ?? e);
};
