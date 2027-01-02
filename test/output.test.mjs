// What a command and what a tool gave back are shown as.
import assert from "node:assert/strict";
import { test } from "node:test";
import { langOf, linesRead, shellOf } from "../src/ui/talk/steps/output.ts";

test("a command of PowerShell is told from one of the others", () => {
  for (const command of ["Get-ChildItem -Force", "cd a; Remove-Item b", "echo $env:PATH", "ls | Where-Object { $_.Name }"])
    assert.equal(shellOf(command), "ps1", command);
  for (const command of ["git log --oneline", 'grep "a-B" x | head -3', "echo $HOME", "npm run pre-Build"])
    assert.equal(shellOf(command), "sh", command);
});

test("an output that is JSON is one, whole", () => {
  assert.deepEqual(
    [langOf('{"a": 1}'), langOf("[1]"), langOf("[info] done"), langOf('{"a": 1} and more'), langOf("ok")],
    ["json", "json", "", "", ""],
  );
});

test("a file that was read keeps its numbers beside it", () => {
  assert.deepEqual(linesRead(" 9\ta\n10\t\tb\n... (3 more lines; use offset to continue)"), {
    rows: [
      { kind: "same", line: 9, text: "a" },
      { kind: "same", line: 10, text: "\tb" },
    ],
    more: 3,
  });
  for (const other of ["export const a = 1;", "1\ta\n7\tb\n8\tc", "", "(empty file)", "1\ta\nand a word"])
    assert.equal(linesRead(other), null, other);
});
