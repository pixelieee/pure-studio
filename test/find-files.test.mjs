// Finding a file of a project by a few letters.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { Finder, matching } from "../src/main/find-files.ts";

function project(t) {
  const outer = fs.mkdtempSync(path.join(os.tmpdir(), "find-"));
  t.after(() => fs.rmSync(outer, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const dir = path.join(outer, "project");
  fs.mkdirSync(dir);
  const put = (name, minutes = 0, root = dir) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${name} ${minutes}`);
    const time = new Date(Date.UTC(2026, 0, 1, 0, minutes));
    fs.utimesSync(file, time, time);
  };
  const git = (...args) => execFileSync("git", ["-c", "user.name=a", "-c", "user.email=a@b", ...args], { cwd: dir, stdio: "pipe" });
  return { outer, dir, put, git };
}

test("a name comes before a path, and letters in between count only where nothing has them as typed", () => {
  const files = [
    "src/restore.ts",
    "src/ui/store.ts",
    "store/a.ts",
    "src/task-store.ts",
    "s/t/o/r/e.md",
    "src/stairs-to-core.ts",
    "README.md",
  ];
  assert.deepEqual(matching(files, "store"), ["src/ui/store.ts", "src/task-store.ts", "src/restore.ts", "store/a.ts"]);
  assert.deepEqual(matching(files, "stco"), ["src/stairs-to-core.ts"]);
  assert.deepEqual(matching(files, "UI\\st"), ["src/ui/store.ts"]);
  assert.deepEqual(matching(files, "readme"), ["README.md"]);
  assert.deepEqual(matching(files, "nothing"), []);
  assert.deepEqual(matching(["文档/配置.md", "a.md"], "配置"), ["文档/配置.md"]);
});

test("of many files a few are given back", () => {
  const files = Array.from({ length: 50_000 }, (_, i) => `src/part-${i}/file-${i}.ts`);
  for (const text of ["", "f", "part", "p9e9"]) assert.equal(matching(files, text).length, 30, text);
});

test("changed files come first, the latest before the others; ignored and deleted ones are left out", async (t) => {
  const { dir, put, git } = project(t);
  git("init", "-q");
  put(".gitignore");
  fs.writeFileSync(path.join(dir, ".gitignore"), "out/\n");
  for (const f of ["a.ts", "bb.ts", "src/ccc.ts", "gone.ts", "out/x.ts"]) put(f);
  assert.deepEqual(
    (await new Finder().find(dir, "")).toSorted(),
    [".gitignore", "a.ts", "bb.ts", "gone.ts", "src/ccc.ts"],
    "no commit yet",
  );
  git("add", ".");
  git("commit", "-qm", "first");
  put("src/ccc.ts", 3);
  put("new 文件.ts", 5);
  put("bb.ts", 4);
  git("add", "bb.ts");
  fs.rmSync(path.join(dir, "gone.ts"));
  const finder = new Finder();
  assert.deepEqual(await finder.find(dir, ""), ["new 文件.ts", "bb.ts", "src/ccc.ts", "a.ts", ".gitignore"]);
  assert.deepEqual(await finder.find(path.join(dir, "src"), ""), ["ccc.ts"], "a project can be a folder of a repository");
});

test("a search begins with the files as they are now", async (t) => {
  const { dir, put } = project(t);
  put("a.ts");
  const finder = new Finder();
  assert.deepEqual(await finder.find(dir, ""), ["a.ts"]);
  put("b.ts");
  assert.deepEqual(await finder.find(dir, "b"), []);
  assert.deepEqual(await finder.find(dir, ""), ["a.ts", "b.ts"]);
  assert.deepEqual(await finder.find(dir, "b"), ["b.ts"]);
});

test("without a repository the folders are walked, and a link leads nowhere", async (t) => {
  const { outer, dir, put } = project(t);
  put("secret.txt", 0, path.join(outer, "other"));
  for (const f of ["z.ts", "src/deep/y.ts", "node_modules/m/index.js"]) put(f);
  fs.symlinkSync(path.join(outer, "other"), path.join(dir, "out"), "junction");
  assert.deepEqual(await new Finder().find(dir, ""), ["z.ts", "src/deep/y.ts"]);
  assert.deepEqual(await new Finder().find(path.join(outer, "none"), ""), []);
});
