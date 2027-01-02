// The branches of a repository, and going to another one: what a terminal would do, and never more than that.
import { type Branches, GIT_UNSTARTED, type Switched } from "../../shared/bridge.ts";
import { ALONE, placeOf } from "./commit.ts";
import { gitIn, wordsOf } from "./git.ts";

/** The local branches: where one is, then the one worked on last. Rejects where there is no repository. */
export async function branchesOf(cwd: string): Promise<Branches> {
  const git = gitIn(cwd);
  const [now, list] = await Promise.all([
    placeOf(git),
    git(["for-each-ref", "--sort=-committerdate", "--format=%(HEAD)%09%(refname:lstrip=2)%09%(worktreepath)", "refs/heads"]),
  ]);
  const names = list
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [here, name = "", folder = ""] = line.split("\t");
      return { name, ...(here !== "*" && folder && { elsewhere: folder }) };
    });
  const mine = (b: { name: string }) => !now.loose && b.name === now.branch;
  return { ...now, names: [...names.filter(mine), ...names.filter((b) => !mine(b))] };
}

/** The page at GitHub of what a remote's address names, or "". A name or a key in the address is not in it. */
export const pageAt = (address: string): string => {
  const [, name] =
    /^(?:https:\/\/(?:[^@/]*@)?|ssh:\/\/git@|git@)github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(address.trim()) ?? [];
  return name ? `https://github.com/${name}` : "";
};

export const pageOf = async (cwd: string): Promise<string> => pageAt(await gitIn(cwd)(["remote", "get-url", "origin"]).catch(() => ""));

/** Go to a branch, or with `make` to a new one that begins here. Changes that are not committed come along, or git refuses. */
export async function switchBranch(cwd: string, name: string, make: boolean): Promise<Switched> {
  const git = gitIn(cwd);
  const good = await git(["check-ref-format", "--branch", name]).then(
    (said) => said.trim() === name,
    (e) => {
      if (wordsOf(e) === GIT_UNSTARTED) throw e;
      return false;
    },
  );
  if (!good) return { kind: "name" };
  try {
    await git(["switch", "-q", ...(make ? ["-c"] : ["--no-guess"]), name], { env: ALONE, hooks: true });
  } catch (e) {
    const why = wordsOf(e);
    // A hook that runs afterwards may fail when all is done.
    if ((await placeOf(git)).branch !== name) {
      if (/would be overwritten/i.test(why)) return { kind: "unsaved" };
      if (/already exists/i.test(why)) return { kind: "taken" };
      return { kind: "failed", why };
    }
  }
  return { kind: "done" };
}
