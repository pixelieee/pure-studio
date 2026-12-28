// The snapshot of a project before a message.
import assert from "node:assert/strict";
import { test } from "node:test";
import { mark, marked } from "../src/ui/state/marks.ts";

test("a message waits until the project is remembered, also when that fails", async () => {
  const calls = [];
  globalThis.window = { studio: { mark: () => new Promise((resolve, reject) => calls.push({ resolve, reject })) } };
  for (const end of ["resolve", "reject"]) {
    mark({ id: end, project: "p" });
    let gone = false;
    const waits = marked(end).then(() => {
      gone = true;
    });
    await new Promise(setImmediate);
    assert.equal(gone, false);
    calls.at(-1)[end]("tree");
    await waits;
    assert.equal(gone, true);
  }
  await marked("never marked");
});
