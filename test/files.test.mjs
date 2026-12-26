// What the window may see of a project's files, and what it may not.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { listFolder, readFile } from "../src/main/files.ts";

/** A project in a folder that also holds a file which is none of its business. */
function project(t) {
  const outer = fs.mkdtempSync(path.join(os.tmpdir(), "files-"));
  t.after(() => fs.rmSync(outer, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const dir = path.join(outer, "project");
  fs.mkdirSync(path.join(outer, "project-2"));
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(outer, "secret.txt"), "secret");
  fs.writeFileSync(path.join(outer, "project-2", "a.txt"), "secret");
  const put = (name, content) => {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  };
  return { outer, dir, put };
}
const names = async (dir, folder = "") => (await listFolder(dir, folder)).entries.map((e) => e.name + (e.folder ? "/" : ""));

test("a folder is listed folders first, one level at a time, without what git ignores", async (t) => {
  const { dir, put } = project(t);
  for (const f of ["b10.txt", "b9.txt", "A.txt", "src/x.ts", "src/deep/y.ts", "out/z.js", "src/x.log", "-n.log", "新 [1].txt"]) put(f, "x");
  assert.deepEqual(await names(dir), ["out/", "src/", "-n.log", "A.txt", "b9.txt", "b10.txt", "新 [1].txt"], "without a repository");
  put(".gitignore", "out/\n*.log\n");
  execFileSync("git", ["init", "-q"], { cwd: dir });
  assert.deepEqual(await names(dir), ["src/", ".gitignore", "A.txt", "b9.txt", "b10.txt", "新 [1].txt"]);
  assert.deepEqual(await names(dir, "src"), ["deep/", "x.ts"]);
  assert.deepEqual(await names(dir, "src/deep"), ["y.ts"]);
});

test("a folder with too many files is cut, and says by how much", async (t) => {
  const { dir, put } = project(t);
  for (let i = 0; i < 1003; i++) put(`many/${i}.txt`, "");
  const { entries, more } = await listFolder(dir, "many");
  assert.deepEqual([entries.length, more], [1000, 3]);
});

test("a path that leaves the project is refused", async (t) => {
  const { outer, dir, put } = project(t);
  put("a.txt", "a");
  for (const file of ["../secret.txt", "a/../../secret.txt", "../project-2/a.txt", path.join(outer, "secret.txt"), "//host/share/a.txt"])
    await assert.rejects(readFile(dir, file), /not in this project/, file);
  for (const folder of ["..", "../project-2", outer]) await assert.rejects(listFolder(dir, folder), /not in this project/, folder);
  assert.deepEqual(await readFile(dir, path.join(dir, "a.txt")), { kind: "text", text: "a" }, "a full path into it is fine");
  assert.deepEqual(await readFile(dir, "src/../a.txt"), { kind: "text", text: "a" });
});

test("a link is not listed, and one that leads out is refused", async (t) => {
  const { outer, dir, put } = project(t);
  put("in/a.txt", "a");
  // A junction needs no rights on Windows; elsewhere it is an ordinary link.
  fs.symlinkSync(path.join(outer, "project-2"), path.join(dir, "out"), "junction");
  fs.symlinkSync(path.join(dir, "in"), path.join(dir, "again"), "junction");
  assert.deepEqual(await names(dir), ["in/"]);
  await assert.rejects(readFile(dir, "out/a.txt"), /not in this project/);
  await assert.rejects(listFolder(dir, "out"), /not in this project/);
  assert.deepEqual(await readFile(dir, "again/a.txt"), { kind: "text", text: "a" });
});

test("text, pictures, and what can't be shown", async (t) => {
  const { dir, put } = project(t);
  put("a.txt", "\ufeffone\r\ntwo\n");
  put("wide.txt", Buffer.from("\ufeff宽\r\n", "utf16le"));
  put("p.PNG", Buffer.from([1, 2, 3]));
  put("z.bin", Buffer.from([65, 0, 66]));
  put("big.log", "x".repeat(1024 * 1024 + 1));
  assert.deepEqual(await readFile(dir, "a.txt"), { kind: "text", text: "one\ntwo\n" });
  assert.deepEqual(await readFile(dir, "wide.txt"), { kind: "text", text: "宽\n" });
  assert.deepEqual(await readFile(dir, "p.PNG"), { kind: "picture", url: "data:image/png;base64,AQID" });
  assert.deepEqual(await readFile(dir, "z.bin"), { kind: "binary", size: 3 });
  assert.deepEqual(await readFile(dir, "big.log"), { kind: "big", size: 1024 * 1024 + 1 });
  assert.deepEqual(await readFile(dir, "none.txt"), { kind: "gone" });
  await assert.rejects(readFile(dir, ""), /not a file/);
});
