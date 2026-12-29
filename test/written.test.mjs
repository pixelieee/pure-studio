// Which files a task wrote, by its own steps (ui/overview/written.ts).
import assert from "node:assert/strict";
import { test } from "node:test";
import { writtenBy } from "../src/ui/overview/written.ts";

const steps = (...all) => [{ kind: "steps", id: 1, steps: all.map(([tool, what, state = "done"]) => ({ tool, what, state })) }];

test("what was written is there once, the latest first; what was refused, deleted or lies elsewhere is not", () => {
  const all = steps(
    ["write", "docs/a.md"],
    ["write", "C:\\work\\it\\b.html"],
    ["read", "c.md"],
    ["write", "d.md", "failed"],
    ["write", "gone.md"],
    ["delete", "gone.md"],
    ["write", "C:\\else\\e.md"],
    ["write", "../f.md"],
    ["edit", "./docs/a.md"],
  );
  assert.deepEqual(writtenBy([{ kind: "text", id: 2, text: "" }, ...all], "C:\\work\\it"), ["docs/a.md", "b.html"]);
});
