// Git that the system could not start: it is started again, and when that is in vain, nothing was done and that is said.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { test } from "node:test";
import { promisify } from "node:util";
import { begun } from "../src/main/project/git.ts";
import { GIT_UNSTARTED } from "../src/shared/bridge.ts";

/** Fails with each of `codes` in turn, and then works. */
const after = (...codes) => {
  const start = async () => {
    start.count++;
    const code = codes.shift();
    if (code !== undefined) throw Object.assign(new Error("failed"), { code });
    return "done";
  };
  start.count = 0;
  return start;
};

test("a program that never began is started again, and one that failed is not", async () => {
  assert.equal(await begun(after(0xc0000142, "EAGAIN")), "done");
  for (const code of [1, 128, "ENOENT"]) {
    const start = after(code);
    await assert.rejects(begun(start), { code });
    assert.equal(start.count, 1, "it may have done something");
  }
  const never = after(...Array(9).fill(0xc0000142));
  await assert.rejects(begun(never), { message: GIT_UNSTARTED });
  assert.equal(never.count, 3);
});

test("Windows tells of such a program by its exit code", { skip: process.platform !== "win32" }, async () => {
  const start = () => promisify(execFile)(process.execPath, ["-e", "process.exit(0xc0000142)"], { windowsHide: true });
  await assert.rejects(begun(start), { message: GIT_UNSTARTED });
});
