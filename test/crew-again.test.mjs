// The workers of a conversation that is opened again.
import assert from "node:assert/strict";
import { test } from "node:test";
import { lastOf, linesOf, withWorkers } from "../src/ui/crew/before.ts";
import { ALONE, follow } from "../src/ui/crew/swarm.ts";
import { app, openShared } from "./shared.mjs";

test("of a conversation that is opened again, the drawing has those called for last", () => {
  const call = (id, name) => ({ type: "tool_call", id, name: "agent", input: { name } });
  const said = (content) => ({ type: "user", content });
  const worker = (name, began, state = "done") => ({ name, role: "general", state, began, ended: began + 1 });
  const workers = [worker("a", 10), worker("b", 30), worker("c", 20, "failed")];
  const events = [said("one"), call("1", "a"), said("two"), call("2", "B"), call("3", "c"), said("thanks")];
  const last = lastOf(events, workers);
  assert.deepEqual([last.asked.content, last.workers.map((w) => w.name)], ["two", ["b", "c"]]);
  assert.equal(lastOf([said("x")], workers).workers.length, 3, "all of them when the conversation does not say");
  const s = follow(ALONE, linesOf(last.workers, new Map([["b", [said("do b"), { type: "text", delta: "b is done" }]]]), last.asked));
  assert.deepEqual(
    [s.goal, s.workers.map((w) => [w.name, w.state])],
    [
      "two",
      [
        ["c", "failed"],
        ["b", "done"],
      ],
    ],
  );
  assert.deepEqual(
    s.messages.map((m) => m.text),
    ["do b", "b is done"],
  );
  const lines = withWorkers(events, workers);
  assert.deepEqual(
    lines.filter((l) => l.event.type === "subagent_start").map((l) => l.agent),
    ["agent/a", "agent/b", "agent/c"],
  );
});

openShared({ env: { FAKE_KEPT: "1" } });

test("a conversation that is opened again has its workers, and what each of them did", async () => {
  await app.click(".row", "分步做的 swarm");
  await app.see(".team .all .far", "已完成 4/4");
  await app.click(".team .all .plain", "查看 Swarm");
  await app.see(".node.is-done .now-at", "保存好了");
  await app.see(".goal", "分步做的 swarm");
  await app.click(".node", "readme");
  await app.see(".talk", "例子都跑过了。");
});
