// Reading the end of a command from what pure tells the model.
import assert from "node:assert/strict";
import { test } from "node:test";
import { shellResult } from "../src/ui/talk/steps/shell-result.ts";

test("what a command wrote comes without the headings that are for the model", () => {
  assert.deepEqual(shellResult("Exit code: 0\n\nstdout:\nhi\r\n"), { output: "hi\r\n", code: 0, killed: "" });
  assert.deepEqual(shellResult("Exit code: 2\n\nstdout:\na\n\n\nstderr:\nb\n"), { output: "a\n\nb\n", code: 2, killed: "" });
  assert.deepEqual(shellResult("Exit code: 1\n\nstderr:\nno such file\n"), { output: "no such file\n", code: 1, killed: "" });
  assert.deepEqual(shellResult("Exit code: 0"), { output: "", code: 0, killed: "" });
});

test("a command that was ended has no code, and a refusal is no result", () => {
  assert.deepEqual(shellResult("Exit code: none (timed out after 5s)\n\nstdout:\nx"), {
    output: "x",
    code: null,
    killed: "timed out after 5s",
  });
  assert.equal(shellResult("The user said no."), null);
});
