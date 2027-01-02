// The conversation of each worker, from the agent's lines.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ALONE, follow, sending } from "../src/ui/crew/swarm.ts";
import { overhear, silenced, talkOf } from "../src/ui/crew/talks.ts";

let clock = 0;
const ev = (agent, event) => ({ kind: "event", agent, time: ++clock, event });
const by = (name, event) => ev(`agent/${name}`, event);
const start = (name) => by(name, { type: "subagent_start", path: `agent/${name}`, depth: 1 });
const end = (name, stopReason, error) => by(name, { type: "subagent_end", path: `agent/${name}`, stopReason, error });
const call = (name, id) => by(name, { type: "tool_call", id: `${name}#${id}`, name: "read", input: { path: `${id}.ts` } });
const result = (name, id) => by(name, { type: "tool_result", id: `${name}#${id}`, name: "read", output: `of ${id}`, isError: false });
const kinds = (t) => t.items.map((i) => i.kind);

test("each worker has its own words, steps and output, and the main agent none of them", () => {
  const talks = overhear({}, [
    ev("agent", { type: "user", content: "all" }),
    start("a"),
    start("b"),
    by("a", { type: "user", content: "read it" }),
    by("b", { type: "user", content: "test it" }),
    by("a", { type: "thinking", delta: "hm" }),
    call("a", 1),
    result("a", 1),
    by("a", { type: "text", delta: "Done." }),
    by("a", { type: "done", stopReason: "end_turn", usage: {} }),
    end("a", "end_turn"),
  ]);
  assert.deepEqual(Object.keys(talks), ["a", "b"]);
  assert.deepEqual(kinds(talks.a), ["user", "thought", "steps", "text", "end"]);
  assert.equal(talks.a.items[2].steps[0].output, "of 1");
  assert.deepEqual([talks.a.running, talks.b.running, kinds(talks.b)], [false, true, ["user"]]);
});

test("a worker that is cut off is over in its own conversation too", () => {
  const some = () => overhear({}, [start("a"), by("a", { type: "user", content: "x" }), call("a", 1)]);
  const last = (t) => [t.running, t.items.find((i) => i.kind === "steps").steps[0].state, t.items.find((i) => i.kind === "note")?.note];
  assert.deepEqual(last(overhear(some(), [end("a", "interrupted")]).a), [false, "stopped", "interrupted"]);
  assert.deepEqual(last(overhear(some(), [end("a", "error", "503")]).a), [false, "stopped", "failed"]);
  assert.deepEqual(last(overhear(some(), [ev("agent", { type: "done", stopReason: "interrupted" })]).a), [false, "stopped", "interrupted"]);
  assert.deepEqual(last(silenced(some(), 9).a), [false, "stopped", "interrupted"]);
  const over = overhear(some(), [end("a", "interrupted")]);
  assert.equal(silenced(over, 9), over);
});

test("a worker that goes on later keeps what it had", () => {
  let talks = overhear({}, [start("a"), by("a", { type: "user", content: "one" }), end("a", "end_turn")]);
  talks = overhear(talks, [start("b"), start("a"), by("a", { type: "user", content: "two" })]);
  assert.deepEqual(
    talks.a.items.filter((i) => i.kind === "user").map((i) => i.text),
    ["one", "two"],
  );
  assert.deepEqual(Object.keys(talks), ["b", "a"]);
});

test("a long conversation loses its oldest steps, never what the worker was told; and there is an end to how many are kept", () => {
  const lines = [start("a"), by("a", { type: "user", content: "x" })];
  for (let i = 0; i < 500; i++) lines.push(call("a", i), result("a", i), by("a", { type: "text", delta: `${i} ` }));
  const t = overhear({}, lines).a;
  const steps = t.items.flatMap((i) => (i.kind === "steps" ? i.steps : []));
  assert.deepEqual([t.items[0].kind, steps.length, steps.at(-1).what], ["user", 400, "499.ts"]);
  const many = overhear(
    {},
    Array.from({ length: 60 }, (_, i) => start(`w${i}`)),
  );
  assert.deepEqual([Object.keys(many).length, Object.keys(many)[0]], [40, "w20"]);
});

test("a message of the user waits in the conversation until the worker reads it, or says that it never did", () => {
  const lines = [start("a"), by("a", { type: "user", content: "x" })];
  const talks = overhear({}, lines);
  let s = sending(follow(ALONE, lines), "a", "faster");
  assert.deepEqual(
    talkOf(talks, s, "a").queued.map((q) => q.text),
    ["faster"],
  );
  const read = [by("a", { type: "user", content: "faster", steer: true })];
  const now = overhear(talks, read, s.mine);
  assert.deepEqual(talkOf(now, follow(s, read), "a").queued, []);
  // Whose words they are is kept: the instruction is the main agent's, this one the user's.
  assert.deepEqual(
    now.a.items.map((i) => !!i.told),
    [true, false],
  );
  const over = [end("a", "end_turn")];
  s = follow(s, over);
  const t = talkOf(overhear(talks, over), s, "a");
  assert.deepEqual([t.queued, t.items.at(-1).text, t.items.at(-1).unread], [[], "faster", true]);
  assert.equal(talkOf(talks, s, "nobody"), undefined);
});
