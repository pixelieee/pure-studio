// Runs git in a folder, for reading only what it says.
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const MAX = 20 * 1024 * 1024;
// The repository's own config may name programs to run on a diff or a status: turn those off.
const SAFE = ["-c", "core.fsmonitor=false", "-c", "core.quotePath=false"];

export type Git = (args: string[], options?: { okay?: number; env?: Record<string, string>; input?: string }) => Promise<string>;

/** Git in one folder. `okay`: an exit code that is an answer, not a failure. `input`: what it reads. */
export const gitIn =
  (cwd: string): Git =>
  async (args, { okay, env, input } = {}) => {
    try {
      const git = run("git", [...SAFE, ...args], { cwd, env: { ...process.env, ...env }, maxBuffer: MAX, windowsHide: true });
      if (input !== undefined) {
        git.child.stdin?.on("error", () => {}); // it ended before it read all; its exit code says why
        git.child.stdin?.end(input);
      }
      return (await git).stdout;
    } catch (e) {
      const { code, stdout } = e as { code?: number; stdout?: string };
      if (code !== undefined && code === okay) return stdout ?? "";
      throw e;
    }
  };

/** What a failed call says: git's own words, or the system's. */
export const wordsOf = (e: unknown): string => {
  const { stderr, message } = e as { stderr?: unknown; message?: unknown };
  return (typeof stderr === "string" && stderr.trim()) || String(message ?? e);
};
