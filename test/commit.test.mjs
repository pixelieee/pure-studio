// Commits in real repositories: what goes in, what stays out, and what is said when git or a hook refuses.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { changesOf, Snapshots } from "../src/main/project/changes.ts";
import { aboutCommit, commit } from "../src/main/project/commit.ts";
import { clean } from "./clean.mjs";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-commit-"));
after(() => clean(root));

const FILES = {
  "a.txt": "1\n",
  "sub/包 含/b c.txt": "1\n",
  "gone.txt": "1\n",
  "old name.txt": "1\n2\n3\n4\n",
  "bin.dat": "\0\x01",
  "other.txt": "1\n",
};

/** A repository. `sub`: the project is that folder of it. */
function repo({ sub = "", files = FILES, first = true, user = true } = {}) {
  const top = fs.mkdtempSync(path.join(root, "r-"));
  const own = fs.mkdtempSync(path.join(root, "own-"));
  const git = (...args) =>
    execFileSync("git", ["-c", "core.quotePath=false", ...args], { cwd: top, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const put = (name, content) => {
    fs.mkdirSync(path.dirname(path.join(top, name)), { recursive: true });
    fs.writeFileSync(path.join(top, name), content);
  };
  git("init", "-q", "-b", "main");
  const who = user ? "[user]\n\tname = t\n\temail = t@example.com\n" : "[user]\n\tuseConfigOnly = true\n\tname =\n\temail =\n";
  fs.appendFileSync(
    path.join(top, ".git/config"),
    `[core]\n\tautocrlf = false\n\thooksPath = .git/hooks\n[commit]\n\tgpgsign = false\n${who}`,
  );
  for (const [name, content] of Object.entries(files)) put(name, content);
  if (first) {
    git("add", ".");
    git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "first");
  }
  const cwd = path.join(top, sub);
  const snapshots = new Snapshots(own);
  return {
    top,
    cwd,
    git,
    put,
    snapshots,
    hook: (name, text) => fs.writeFileSync(path.join(top, ".git/hooks", name), `#!/bin/sh\n${text}\n`, { mode: 0o755 }),
    /** What the last commit changed. */
    last: () => git("show", "--no-renames", "--name-status", "--format=", "HEAD").trim().split("\n").sort(),
    status: () => git("status", "--porcelain", "-uall").trimEnd().split("\n").filter(Boolean),
    staged: () => git("ls-files", "-s"),
    commit: (files, message = "words", since) =>
      commit(
        cwd,
        snapshots,
        files.map((f) => ({ path: f.path, id: f.id })),
        message,
        since,
      ),
  };
}

/** What a task may do. */
function work({ top, put }) {
  put("a.txt", "2\n");
  put("sub/包 含/b c.txt", "2\n");
  put("sub/新 文件.txt", "new\n");
  put("bin.dat", "\0\x02");
  fs.rmSync(path.join(top, "gone.txt"));
  fs.renameSync(path.join(top, "old name.txt"), path.join(top, "new name.txt"));
}

test("the files that were shown are committed, whatever happened to them, and other staged work stays staged", async () => {
  const r = repo();
  const mark = await r.snapshots.take(r.cwd);
  work(r);
  const files = await r.snapshots.since(r.cwd, mark);
  assert.equal(files.length, 6);
  r.put("other.txt", "staged\n");
  r.git("add", "other.txt");
  r.put("other.txt", "staged\nand not\n");
  r.put("mine.txt", "mine\n");
  r.git("add", "mine.txt");
  r.put("loose.txt", "loose\n");
  const message = '-说明 "one"\n\n# not a remark\n$HOME `x` %PATH%';
  assert.deepEqual(await r.commit(files, message, mark), { kind: "done", branch: "main" });
  assert.deepEqual(r.last(), [
    "A\tnew name.txt",
    "A\tsub/新 文件.txt",
    "D\tgone.txt",
    "D\told name.txt",
    "M\ta.txt",
    "M\tbin.dat",
    "M\tsub/包 含/b c.txt",
  ]);
  assert.equal(r.git("log", "-1", "--format=%B").trim(), message);
  assert.deepEqual(r.status(), ["A  mine.txt", "MM other.txt", "?? loose.txt"]);
  assert.equal(r.git("show", ":other.txt"), "staged\n");

  // The task still shows its changes, but there is nothing more to commit of them.
  const now = await r.snapshots.since(r.cwd, mark);
  assert.deepEqual(
    now.filter((f) => f.committed).map((f) => f.path),
    files.map((f) => f.path),
  );
  assert.deepEqual(
    await r.commit(
      now.filter((f) => f.committed),
      "again",
      mark,
    ),
    { kind: "stale" },
  );
});

test("in a folder of a repository, and only one of the files", async () => {
  const r = repo({ sub: "sub" });
  work(r);
  const files = await changesOf(r.cwd);
  assert.deepEqual(files.map((f) => f.path).sort(), ["包 含/b c.txt", "新 文件.txt"].sort());
  assert.deepEqual(await r.commit(files.filter((f) => !f.was)), { kind: "done", branch: "main" });
  assert.deepEqual(r.last(), ["A\tsub/新 文件.txt"]);
  assert.equal(r.status().length, 6);
});

test("a deletion and a rename that are staged already go along; so does the first commit of all", async () => {
  const r = repo({ first: false });
  r.put("new.txt", "1\n");
  assert.deepEqual(await r.commit(await changesOf(r.cwd), "first"), { kind: "done", branch: "main" });
  assert.deepEqual(r.status(), []);
  r.git("rm", "-q", "gone.txt");
  r.git("mv", "old name.txt", "new name.txt");
  assert.deepEqual(await r.commit(await changesOf(r.cwd)), { kind: "done", branch: "main" });
  assert.deepEqual(r.last(), ["A\tnew name.txt", "D\tgone.txt", "D\told name.txt"]);
  assert.deepEqual(r.status(), []);
});

test("where it goes, and which files hold earlier changes too", async () => {
  const r = repo();
  r.put("a.txt", "mine\n");
  r.put("untracked.txt", "mine\n");
  r.put("bin.dat", "\0\x09"); // the task leaves this one alone
  const mark = await r.snapshots.take(r.cwd);
  r.put("a.txt", "mine\nits\n");
  r.put("untracked.txt", "mine\nits\n");
  r.put("other.txt", "its\n");
  const paths = (await r.snapshots.since(r.cwd, mark)).map((f) => f.path);
  assert.deepEqual(paths, ["a.txt", "other.txt", "untracked.txt"]);
  assert.deepEqual(await aboutCommit(r.cwd, r.snapshots, paths, mark), { branch: "main", mixed: 2 });
  assert.deepEqual(await aboutCommit(r.cwd, r.snapshots, paths), { branch: "main", mixed: 0 });
  r.git("checkout", "-q", "--detach");
  const head = r.git("rev-parse", "--short", "HEAD").trim();
  assert.deepEqual(await aboutCommit(r.cwd, r.snapshots, paths), { branch: head, loose: true, mixed: 0 });

  const none = repo({ first: false });
  const start = await none.snapshots.take(none.cwd);
  none.put("a.txt", "2\n");
  assert.deepEqual(await aboutCommit(none.cwd, none.snapshots, ["a.txt"], start), { branch: "main", mixed: 1 });
});

test("a hook runs; when it says no there is no commit, its words are told, and the index is as it was", async () => {
  const r = repo();
  work(r);
  r.put("other.txt", "staged\n");
  r.git("add", "other.txt");
  const files = (await changesOf(r.cwd)).filter((f) => f.path !== "other.txt");
  const [staged, status, head] = [r.staged(), r.status(), r.git("rev-parse", "HEAD")];
  r.hook("pre-commit", "printf '\\033[31mlint: a.txt is bad\\033[0m\\n'; echo 'error: 1 problem' >&2; exit 1");
  const said = await r.commit(files);
  assert.equal(said.kind, "hook");
  assert.match(said.why, /^lint: a\.txt is bad\nerror: 1 problem$/);
  assert.deepEqual([r.staged(), r.status(), r.git("rev-parse", "HEAD")], [staged, status, head]);

  // The hook sees what is going to be committed, and nothing else.
  r.hook("pre-commit", "git diff --cached --name-only > .git/seen");
  assert.equal((await r.commit(files.filter((f) => f.path === "a.txt"))).kind, "done");
  assert.equal(fs.readFileSync(path.join(r.top, ".git/seen"), "utf8"), "a.txt\n");
});

test("a look at the changes runs no hook", async () => {
  const r = repo();
  work(r);
  r.hook("post-index-change", "touch .git/seen");
  const seen = path.join(r.top, ".git/seen");
  const touch = (time) => fs.utimesSync(path.join(r.top, "other.txt"), time, time); // git writes its index anew
  touch(1);
  r.git("status");
  assert.ok(fs.existsSync(seen), "git by itself runs it");
  fs.rmSync(seen);
  touch(2);
  await changesOf(r.cwd);
  assert.ok(!fs.existsSync(seen));
});

test("what git can't do now is told by its kind, and changes nothing", async () => {
  const r = repo();
  r.put("a.txt", "2\n");
  r.put("new.txt", "1\n");
  const files = await changesOf(r.cwd);
  const lock = path.join(r.top, ".git/index.lock");
  fs.writeFileSync(lock, "");
  assert.deepEqual(await r.commit(files), { kind: "busy" });
  fs.rmSync(lock);
  r.put("a.txt", "3\n");
  assert.deepEqual(await r.commit(files), { kind: "stale" });
  assert.deepEqual(r.status(), [" M a.txt", "?? new.txt"]);

  const nobody = repo({ user: false });
  nobody.put("new.txt", "1\n");
  assert.deepEqual(await nobody.commit(await changesOf(nobody.cwd)), { kind: "nobody" });
  assert.deepEqual(nobody.status(), ["?? new.txt"]);

  // A merge without a conflict that waits for its commit.
  const m = repo();
  m.git("checkout", "-qb", "side");
  m.put("side.txt", "1\n");
  m.git("add", ".");
  m.git("commit", "-qm", "side");
  m.git("checkout", "-q", "main");
  m.git("merge", "-q", "--no-ff", "--no-commit", "side");
  m.put("a.txt", "2\n");
  assert.deepEqual(await m.commit((await changesOf(m.cwd)).filter((f) => f.path === "a.txt")), { kind: "merging" });
});
