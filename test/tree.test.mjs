import assert from "node:assert/strict";
import { test } from "node:test";
import { fold, fullPath, look, UNOPENED, within } from "../src/ui/pane/tree.ts";

test("a path an agent writes becomes a path in the project, or none", () => {
  const w = "C:\\work\\app";
  for (const p of ["src/a.ts", "src\\a.ts", "./src//a.ts", "C:\\work\\app\\src\\a.ts", "c:/Work/app/src/a.ts", "x/../src/a.ts"])
    assert.equal(within(w, p), "src/a.ts", p);
  for (const p of ["", ".", w, "..\\a.ts", "src/../../a.ts", "C:\\work\\app-2\\a.ts", "D:\\a.ts", "/etc/hosts", "\\\\host\\a"])
    assert.equal(within(w, p), null, p);
  assert.equal(within("/home/me/app/", "/home/me/app/src/a.ts"), "src/a.ts");
  assert.equal(within("/home/me/app", "/home/me/App/a.ts"), null);
  assert.equal(within("/home/me/app", "odd\\name.ts"), "odd\\name.ts");
  assert.equal(within("C:\\", "C:\\a.ts"), "a.ts");
  assert.equal(fullPath(w, "src/a.ts"), "C:\\work\\app\\src\\a.ts");
  assert.equal(fullPath("/home/me/app", "src/a.ts"), "/home/me/app/src/a.ts");
});

test("the way back from a file leads to its place in the tree", () => {
  const read = look(fold(UNOPENED, "test"), "src/ui/a.ts");
  assert.deepEqual(read, { file: "src/ui/a.ts", last: "src/ui/a.ts", folders: ["test", "src", "src/ui"] });
  const back = look(read, "");
  assert.deepEqual([back.file, back.last], ["", "src/ui/a.ts"]);
  assert.deepEqual(fold(back, "src").folders, ["test", "src/ui"]);
});
