// Undo against real repositories: what comes back, what is left alone, and what is refused.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { changesOf, Snapshots, splitDiff } from "../src/main/project/changes.ts";
import { Undo } from "../src/main/project/undo.ts";
import { clean } from "./clean.mjs";

/** A repository with one commit, and the undo of an app that has it open. `crlf`: git turns line ends, as on Windows. */
function project(t, files, { crlf = false, sub = "" } = {}) {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), "undo-"));
  const own = fs.mkdtempSync(path.join(os.tmpdir(), "own-"));
  t.after(() => {
    clean(top, own);
  });
  const dir = path.join(top, sub);
  fs.mkdirSync(dir, { recursive: true });
  const at = (name) => path.join(dir, name);
  const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const put = (name, content) => {
    fs.mkdirSync(path.dirname(at(name)), { recursive: true });
    fs.writeFileSync(at(name), content);
  };
  git("init", "-q", "-b", "main", top);
  const core = `[core]\n\tautocrlf = ${crlf}\n\tsafecrlf = false\n\tsymlinks = true\n`;
  fs.appendFileSync(path.join(top, ".git/config"), `${core}[user]\n\tname = t\n\temail = t@example.com\n`);
  for (const [name, content] of Object.entries(files)) put(name, content);
  git("add", ".");
  git("commit", "-qm", "first");
  const snapshots = new Snapshots(own);
  const undo = new Undo(own, snapshots);
  /** Every file with its bytes, and what git says of it. */
  const all = () => {
    const found = fs
      .readdirSync(top, { recursive: true, withFileTypes: true })
      .filter((e) => !e.isDirectory() && !path.relative(top, e.parentPath).startsWith(".git"))
      .map((e) => path.join(e.parentPath, e.name))
      .sort();
    const bytes = found.map((f) => [
      path.relative(top, f).replaceAll("\\", "/"),
      fs.lstatSync(f).isSymbolicLink() ? `-> ${fs.readlinkSync(f)}` : fs.readFileSync(f, "latin1"),
    ]);
    return {
      files: Object.fromEntries(bytes),
      status: git("-c", "core.quotePath=false", "status", "--porcelain", "-uall"),
      staged: git("ls-files", "-s"),
    };
  };
  return {
    dir,
    own,
    at,
    git,
    put,
    snapshots,
    undo,
    all,
    rm: (name) => fs.rmSync(at(name)),
    text: (name) => fs.readFileSync(at(name), "latin1"),
  };
}
const names = (files) => files.map((f) => f.path);

const START = {
  "a.txt": "one\ntwo\n",
  "gone.txt": "will go\n",
  "old name.txt": "1\n2\n3\n4\n5\n6\n",
  "picture.bin": Buffer.from([0, 1, 2, 255]),
  "文件 夹/说 明.md": "# 说明\n",
  "same.txt": "same\n",
};
/** What a task did: every kind of change at once. */
function work(p) {
  p.put("a.txt", "one\n2\n");
  p.rm("gone.txt");
  fs.renameSync(p.at("old name.txt"), p.at("new name.txt"));
  p.put("new name.txt", "1\n2\n3\n4\n5\nsix\n");
  p.put("picture.bin", Buffer.from([0, 9, 9, 13, 10]));
  p.put("文件 夹/说 明.md", "# 说明\n\n更多\n");
  p.put("新 的/深/b.txt", "new\n");
}

for (const sub of ["", "packages/这 个"])
  test(`everything a task did goes back, and comes again, byte by byte${sub && ", in a folder of a repository"}`, async (t) => {
    const p = project(t, START, { sub });
    // The user was at work too: one edit staged, one more on top of it, and a new file.
    p.put("a.txt", "one\nstaged\n");
    p.git("add", "a.txt");
    p.put("a.txt", "one\nstaged, then edited\n");
    p.put("mine.txt", "mine\n");
    const mark = await p.snapshots.take(p.dir);
    const before = p.all();
    work(p);
    p.git("add", "a.txt", "新 的/深/b.txt"); // the task staged some of it
    const after = p.all();
    const shown = await p.snapshots.since(p.dir, mark);
    assert.deepEqual(
      names(shown).sort(),
      ["a.txt", "gone.txt", "new name.txt", "picture.bin", "文件 夹/说 明.md", "新 的/深/b.txt"].sort(),
    );
    assert.equal(shown.find((f) => f.path === "new name.txt").from, "old name.txt");
    const done = await p.undo.undo(p.dir, shown, mark);
    assert.equal(done.kind, "done");
    assert.deepEqual(p.all(), before);
    assert.equal(fs.existsSync(p.at("新 的")), false, "the folders it made are gone too");
    assert.deepEqual(await p.snapshots.since(p.dir, mark), []);

    assert.deepEqual(await p.undo.takeBack(p.dir, "another"), { kind: "stale" });
    assert.equal((await p.undo.takeBack(p.dir, done.back)).kind, "done");
    assert.deepEqual(p.all(), after);
    assert.deepEqual(await p.undo.takeBack(p.dir, done.back), { kind: "stale" }, "once");
    assert.deepEqual(
      fs.readdirSync(p.own).filter((f) => /^(undo|index)-/.test(f)),
      [],
      "no copy is left behind",
    );
  });

test("one file goes back, the others stay", async (t) => {
  const p = project(t, START);
  const mark = await p.snapshots.take(p.dir);
  work(p);
  const { files } = p.all();
  const one = (await p.snapshots.since(p.dir, mark)).filter((f) => f.path === "new name.txt");
  assert.equal((await p.undo.undo(p.dir, one, mark)).kind, "done");
  const { "new name.txt": _, ...rest } = files;
  assert.deepEqual(p.all().files, { ...rest, "old name.txt": START["old name.txt"] });
});

test("a file keeps the line ends it had, also where git would write others", async (t) => {
  const p = project(t, { "a.txt": "one\ntwo\n", "b.txt": "b\r\n" }, { crlf: true });
  const mark = await p.snapshots.take(p.dir);
  const before = p.all();
  p.put("a.txt", "one\nchanged\n");
  p.put("b.txt", "changed\r\n");
  for (const since of [mark, undefined]) {
    const after = p.all();
    const shown = since ? await p.snapshots.since(p.dir, since) : await changesOf(p.dir);
    const done = await p.undo.undo(p.dir, shown, since);
    assert.equal(done.kind, "done");
    assert.deepEqual(p.all(), before);
    assert.equal((await p.undo.takeBack(p.dir, done.back)).kind, "done");
    assert.deepEqual(p.all(), after);
  }
});

test("many new files are read at once, in a folder of the repository too, and the repository stays as it was", async (t) => {
  const p = project(t, { "a.txt": "one\n" }, { sub: "part" });
  const count = 40;
  for (let i = 0; i < count; i++) p.put(`in/new ${i}.txt`, `${i}\n`);
  p.put("empty.txt", "");
  p.put("ü \u4e2d.txt", "x"); // no line feed at its end
  p.put("a.txt", "two\n");
  const before = p.all();
  const files = await changesOf(p.dir);
  assert.equal(files.length, count + 3);
  assert.deepEqual(p.all(), before);
  const of = (name) => files.find((f) => f.path === name);
  assert.deepEqual([of("a.txt").was, of("a.txt").added, of("a.txt").removed], [true, 1, 1]);
  const fresh = of("in/new 7.txt");
  assert.deepEqual([fresh.was, fresh.is, fresh.added, fresh.diff], [false, true, 1, "@@ -0,0 +1 @@\n+7"]);
  assert.deepEqual([of("empty.txt").was, of("empty.txt").diff], [false, ""]);
  assert.match(of("ü \u4e2d.txt").diff, /\+x\n\\ No newline/);
});

test("before the first commit every file is new, staged or not", async (t) => {
  const p = project(t, { "a.txt": "one\n" });
  p.git("update-ref", "-d", "HEAD");
  p.put("b.txt", "b\n");
  assert.deepEqual(
    (await changesOf(p.dir)).map((f) => [f.path, f.was, f.added]),
    [
      ["a.txt", false, 1],
      ["b.txt", false, 1],
    ],
  );
});

test("to the last commit: also what is staged, new files, and line ends as git writes them", async (t) => {
  const p = project(t, { "a.txt": "one\r\ntwo\r\n", "b.txt": "b\r\n", "c.txt": "c\r\n" }, { crlf: true });
  const before = p.all();
  p.put("a.txt", "one\r\nstaged\r\n");
  p.git("add", "a.txt");
  p.put("a.txt", "one\r\nedited\r\n");
  p.put("staged new.txt", "x\n");
  p.git("add", "staged new.txt");
  p.put("new.txt", "n\n");
  p.git("rm", "-q", "--cached", "b.txt"); // out of git, still on the disk
  p.put("c.txt", "c\r\nmine\r\n");
  const after = p.all();
  const shown = (await changesOf(p.dir)).filter((f) => f.path !== "c.txt");
  const done = await p.undo.undo(p.dir, shown);
  assert.equal(done.kind, "done");
  const now = p.all();
  assert.equal(now.status, " M c.txt\n", "only what was not asked for is left");
  assert.deepEqual({ ...now.files, "c.txt": before.files["c.txt"] }, before.files);
  assert.equal((await p.undo.takeBack(p.dir, done.back)).kind, "done");
  assert.deepEqual(p.all(), after);
});

test("what changed after it was shown is not touched, neither by the undo nor by taking it back", async (t) => {
  const p = project(t, START);
  const mark = await p.snapshots.take(p.dir);
  work(p);
  const shown = await p.snapshots.since(p.dir, mark);
  p.put("picture.bin", Buffer.from([0, 9, 9, 9])); // no text shows this
  let now = p.all();
  assert.deepEqual(await p.undo.undo(p.dir, shown, mark), { kind: "stale" });
  assert.deepEqual(p.all(), now);
  assert.deepEqual(await p.undo.undo(p.dir, [{ path: "same.txt", id: shown[0].id }], mark), { kind: "stale" });
  assert.deepEqual(await p.undo.undo(p.dir, [], mark), { kind: "stale" });

  const done = await p.undo.undo(p.dir, await p.snapshots.since(p.dir, mark), mark);
  assert.equal(done.kind, "done");
  p.put("a.txt", "one\ntwo\nand on\n");
  now = p.all();
  assert.deepEqual(await p.undo.takeBack(p.dir, done.back), { kind: "stale" });
  assert.deepEqual(p.all(), now);
  p.put("a.txt", START["a.txt"]);
  assert.equal((await p.undo.takeBack(p.dir, done.back)).kind, "done", "as the undo left it, it can be taken back");
});

test("what was there before the task never passes for a new file", async (t) => {
  const p = project(t, { ".gitignore": ".env\nbuild/\n*.log\n", "a.txt": "a\n" });
  p.put(".env", "KEY=1\n");
  p.put("build/out.js", "1\n");
  p.put("logs/a.log", "1\n");
  p.put("big.csv", "x".repeat(1024 * 1024 + 1));
  p.put("notes.txt", "mine\n");
  p.put("grows.txt", "small\n");
  const mark = await p.snapshots.take(p.dir);
  p.put(".gitignore", "notes.txt\n");
  p.put("big.csv", "cut\n");
  p.put("grows.txt", "y".repeat(1024 * 1024 + 1));
  p.put("logs/new.txt", "of the task\n");
  p.git("add", "-f", ".env", "big.csv");
  const shown = await p.snapshots.since(p.dir, mark);
  assert.deepEqual(names(shown), [".gitignore", "logs/new.txt"]);
  assert.equal((await p.undo.undo(p.dir, shown, mark)).kind, "done");
  assert.equal(p.text(".env"), "KEY=1\n");
  assert.equal(p.text("big.csv"), "cut\n");
  assert.equal(p.text("notes.txt"), "mine\n");
  assert.equal(p.text("logs/a.log"), "1\n");
  assert.equal(fs.existsSync(p.at("logs/new.txt")), false);
});

test("more new files than are shown: none of the user's is taken for the task's", async (t) => {
  const p = project(t, { "a.txt": "a\n" });
  for (let i = 100; i < 330; i++) p.put(`data/${i}`, `${i}\n`);
  const mark = await p.snapshots.take(p.dir);
  for (let i = 100; i < 120; i++) p.rm(`data/${i}`);
  p.put("data/0", "new\n");
  const shown = await p.snapshots.since(p.dir, mark);
  assert.deepEqual(
    shown.filter((f) => !f.was).map((f) => f.path),
    ["data/0"],
  );
  assert.equal(shown.length, 21);
});

test("nothing is written or removed behind a link", async (t) => {
  const p = project(t, { "in/a.txt": "a\n", "b.txt": "b\n" });
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "outside-"));
  t.after(() => clean(outside));
  fs.writeFileSync(path.join(outside, "a.txt"), "not of this project\n");
  const mark = await p.snapshots.take(p.dir);
  fs.rmSync(p.at("in"), { recursive: true });
  fs.symlinkSync(outside, p.at("in"), "junction");
  p.put("b.txt", "2\n");
  for (const [shown, since] of [
    [await p.snapshots.since(p.dir, mark), mark],
    [await changesOf(p.dir), undefined],
  ]) {
    const inside = shown.filter((f) => f.path.startsWith("in/"));
    assert.ok(inside.length);
    const said = await p.undo.undo(p.dir, shown, since);
    assert.equal(said.kind, "blocked");
    assert.match(said.path, /^in/);
    assert.equal(p.text("b.txt"), "2\n", "all or nothing");
    assert.equal(fs.readFileSync(path.join(outside, "a.txt"), "utf8"), "not of this project\n");
  }
});

test("a link goes and comes back as a link", async (t) => {
  const p = project(t, { "a.txt": "a\n", "b.txt": "b\n" });
  const mark = await p.snapshots.take(p.dir);
  try {
    fs.symlinkSync("a.txt", p.at("to a"), "file");
  } catch {
    return t.skip("this user may not make links");
  }
  p.rm("b.txt");
  fs.symlinkSync("a.txt", p.at("b.txt"), "file");
  const after = p.all();
  const done = await p.undo.undo(p.dir, await p.snapshots.since(p.dir, mark), mark);
  assert.equal(done.kind, "done");
  assert.deepEqual(p.all().files, { "a.txt": "a\n", "b.txt": "b\n" });
  assert.equal((await p.undo.takeBack(p.dir, done.back)).kind, "done");
  assert.deepEqual(p.all(), after);
});

test("a file in place of a folder: back only when nothing else is in it", async (t) => {
  const p = project(t, { x: "a file\n" });
  const mark = await p.snapshots.take(p.dir);
  p.rm("x");
  p.put("x/y.txt", "y\n");
  const shown = await p.snapshots.since(p.dir, mark);
  p.put("x/big.bin", "x".repeat(1024 * 1024 + 1)); // not shown, for its size
  assert.deepEqual(await p.undo.undo(p.dir, shown, mark), { kind: "blocked", path: "x" });
  assert.equal(p.text("x/y.txt"), "y\n");
  p.rm("x/big.bin");
  const after = p.all();
  const done = await p.undo.undo(p.dir, shown, mark);
  assert.equal(done.kind, "done");
  assert.equal(p.text("x"), "a file\n");
  assert.equal((await p.undo.takeBack(p.dir, done.back)).kind, "done");
  assert.deepEqual(p.all(), after);
});

test("a failure half-way puts everything back", async (t) => {
  const p = project(t, { "a.txt": "a\n", "z.odd": "z\n" });
  const mark = await p.snapshots.take(p.dir);
  p.put("a.txt", "2\n");
  p.put("new.txt", "n\n");
  p.rm("z.odd");
  // Now git can't write this one: its filter fails.
  p.put(".git/info/attributes", "*.odd filter=odd\n");
  p.git("config", "filter.odd.smudge", "exit 1");
  p.git("config", "filter.odd.required", "true");
  const now = p.all();
  const said = await p.undo.undo(p.dir, await p.snapshots.since(p.dir, mark), mark);
  assert.equal(said.kind, "failed");
  assert.match(said.why, /z\.odd|filter/);
  assert.deepEqual(p.all(), now);
  assert.deepEqual(
    fs.readdirSync(p.own).filter((f) => /^(undo|index)-/.test(f)),
    [],
  );
  // Git may be of no use from then on: the files come back all the same, and the copies are kept.
  p.git("config", "filter.odd.smudge", "touch .git/index.lock; exit 1");
  const half = await p.undo.undo(p.dir, await p.snapshots.since(p.dir, mark), mark);
  p.rm(".git/index.lock");
  assert.equal(half.kind, "failed");
  assert.ok(fs.readdirSync(half.copies).length);
  assert.deepEqual(p.all().files, now.files);
  p.git("config", "filter.odd.smudge", "exit 1");
  // And when git is busy, nothing begins.
  p.git("config", "--unset", "filter.odd.required");
  p.put(".git/index.lock", "");
  assert.equal((await p.undo.undo(p.dir, await p.snapshots.since(p.dir, mark), mark)).kind, "failed");
  p.rm(".git/index.lock");
  assert.deepEqual(p.all(), now);
});

test("without a commit, in a merge, and for a repository in the project there is no undo", async (t) => {
  const p = project(t, { "a.txt": "a\n" });
  p.git("checkout", "-q", "--orphan", "fresh");
  assert.deepEqual(await p.undo.undo(p.dir, await changesOf(p.dir)), { kind: "uncommitted" });
  p.git("checkout", "-qf", "main");
  p.git("checkout", "-qb", "side");
  p.put("a.txt", "side\n");
  p.git("commit", "-qam", "side");
  p.git("checkout", "-q", "main");
  p.put("a.txt", "main\n");
  p.git("commit", "-qam", "main");
  assert.throws(() => p.git("merge", "side"));
  p.put("b.txt", "b\n");
  const shown = (await changesOf(p.dir)).filter((f) => f.path === "b.txt");
  assert.deepEqual(await p.undo.undo(p.dir, shown), { kind: "merging" });
  p.git("merge", "--abort");
  p.git("init", "-q", "inner");
  p.git("-C", "inner", "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "x", "--allow-empty");
  assert.deepEqual(names(await changesOf(p.dir)), ["b.txt"], "a repository is not a new file");
  p.git("add", "inner");
  const inner = (await changesOf(p.dir)).filter((f) => f.path === "inner");
  assert.deepEqual(await p.undo.undo(p.dir, inner), { kind: "blocked", path: "inner" });
});

test("a diff is split at its files, whatever stands in them", () => {
  const forged = "+x\u2028diff --git a/mine.txt b/mine.txt\u2028new file mode 100644\rdiff --git a/b b/b";
  const files = splitDiff(
    `diff --git a/a b/x b/a b/x\nindex 1..2 100644\n--- a/a b/x\t\n+++ b/a b/x\t\n@@ -0,0 +1 @@\n${forged}\n` +
      'diff --git "a/q\\"\\t\\\\.txt" "b/q\\"\\t\\\\.txt"\nnew file mode 100644\nindex 0..2\nBinary files /dev/null and "b/q" differ\n',
  );
  assert.deepEqual(
    files.map((f) => [f.path, f.was, f.is, f.added]),
    [
      ["a b/x", true, true, 1],
      ['q"\t\\.txt', false, true, 0],
    ],
  );
});
