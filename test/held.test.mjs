// The time of a task leaves out what it waited for the user (talk/steps/working-time.ts).
import assert from "node:assert/strict";
import { test } from "node:test";
import { answered, apply, EMPTY, ended } from "../src/ui/talk/thread.ts";

const ev = (time, event, agent = "agent") => ({ kind: "event", agent, time, event });
const call = (id, name) => ({ type: "tool_call", id, name, input: {} });
const asks = (id) => ({ type: "approval_request", id, name: "write", input: {}, permission: "write" });
const result = (id) => ({ type: "tool_result", id, name: "write", output: "ok", isError: false });
const user = { type: "user", content: "go" };
const steps = (t) => t.items.flatMap((i) => (i.kind === "steps" ? i.steps : []));

test("the wait for an answer counts neither for the task nor for its step, and the time stands still meanwhile", () => {
  const waits = apply(EMPTY, [ev(1000, user), ev(3000, call("1", "write")), ev(4000, asks("1"))]);
  assert.equal(waits.held, 4000);
  const goes = apply(waits, [ev(1_004_000, { type: "approval", id: "1", allow: true })]);
  assert.equal(goes.held, 0);
  const done = apply(goes, [ev(1_005_000, result("1")), ev(1_006_000, { type: "done", stopReason: "end_turn" })]);
  assert.equal(steps(done)[0].took, 2000);
  assert.equal(done.items.at(-1).took, 5000);
  // The answer goes out by a click, before the agent tells of it.
  assert.equal(answered(waits, "1", 1_004_000).began, 1_001_000);
});

test("a task that is stopped or dies while it waits did not work until then", () => {
  const waits = apply(EMPTY, [ev(1000, user), ev(3000, call("1", "write")), ev(4000, asks("1"))]);
  const stopped = apply(waits, [ev(900_000, { type: "done", stopReason: "interrupted" })]);
  assert.equal(stopped.items.findLast((i) => i.kind === "end").took, 3000);
  assert.ok(!stopped.held);
  assert.ok(!ended(waits, "gone").held);
});

test("while others work the time goes on; it stands still when all of them wait too", () => {
  const begin = [ev(1000, user), ev(2000, call("a", "agent")), ev(2000, call("b", "agent"))];
  const mate = (name) => ev(2000, { type: "subagent_start", path: `agent/${name}` }, `agent/${name}`);
  const two = apply(EMPTY, [...begin, mate("one"), mate("two"), ev(3000, asks("1"), "agent/one")]);
  assert.ok(!two.held);
  const both = apply(two, [ev(5000, asks("2"), "agent/two")]);
  assert.equal(both.held, 5000);
  assert.equal(answered(both, "2", 9000).began, 5000);
});
