import assert from "node:assert/strict";
import { test } from "node:test";
import { onPath } from "../src/main/system/find-program.ts";

test("a program is found on PATH only, never in the folder one works in", () => {
  const all = () => true;
  assert.equal(onPath("git", "win32", { Path: '.;;bin;"C:\\Git\\cmd";D:\\x' }, all), "C:\\Git\\cmd\\git.exe");
  assert.equal(onPath("git", "win32", { Path: ".;" }, all), null);
  assert.equal(onPath("git", "linux", { PATH: ":.:/usr/bin" }, all), "/usr/bin/git");
  assert.equal(
    onPath("git", "linux", { PATH: "/a:/b" }, (f) => f === "/b/git"),
    "/b/git",
  );
});
