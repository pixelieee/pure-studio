// The snapshot of a project before a message.
import assert from "node:assert/strict";
import { test } from "node:test";
import { finding, firstMark, mark, markAgain, marked } from "../src/ui/state/tasks/marks.ts";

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

test("what a saved conversation changed counts from where it began, or from its next message when git has that no more", async () => {
  const kept = new Map([["mark s1", "began"]]);
  globalThis.localStorage = { getItem: (key) => kept.get(key) ?? null };
  const answers = [async () => ({ files: [] }), () => Promise.reject(new Error("bad object"))];
  const asked = [];
  globalThis.window = {
    studio: {
      mark: async () => "now",
      changes: (_, since) => {
        asked.push(since);
        return answers.shift()();
      },
    },
  };
  markAgain({ id: "here", project: "p" }, "s1");
  await finding("here");
  assert.equal(finding("here"), undefined);
  mark({ id: "here", project: "p" });
  assert.equal(await firstMark("here"), "began");
  markAgain({ id: "gone", project: "p" }, "s1");
  await finding("gone");
  assert.equal(await firstMark("gone"), "");
  mark({ id: "gone", project: "p" });
  assert.equal(await firstMark("gone"), "now");
  markAgain({ id: "new", project: "p" }, "s2");
  assert.equal(finding("new"), undefined);
  assert.deepEqual(asked, ["began", "began"]);
});
