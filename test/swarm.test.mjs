import assert from "node:assert/strict";
import { test } from "node:test";
import { ALONE, at, CARD, follow, halted, plan, received, sending } from "../src/ui/crew/swarm.ts";

let clock = 0;
const ev = (agent, event) => ({ kind: "event", agent, time: ++clock, event });
const lead = (event) => ev("agent", event);
const start = (name) => ev(`agent/${name}`, { type: "subagent_start", path: `agent/${name}`, depth: 1 });
const end = (name, stopReason = "end_turn", error) =>
  ev(`agent/${name}`, { type: "subagent_end", path: `agent/${name}`, stopReason, error });
const by = (name, event) => ev(`agent/${name}`, event);
const states = (s) => Object.fromEntries(s.workers.map((w) => [w.name, w.state]));

test("a worker: its role and task, what it does, and its report", () => {
  let s = follow(ALONE, [lead({ type: "tool_call", id: "1", name: "agent", input: { name: "parser", task: "fix it", role: "general" } })]);
  s = follow(s, [
    start("parser"),
    by("parser", { type: "user", content: "fix it" }),
    by("parser", { type: "text", delta: "Looking." }),
    by("parser", { type: "tool_call", id: "parser:1", name: "edit", input: { path: "a.ts" } }),
  ]);
  const [w] = s.workers;
  assert.deepEqual([w.role, w.task, w.state, w.said], ["general", "fix it", "working", ""]);
  assert.deepEqual([w.steps[0].what, w.steps[0].state], ["a.ts", "running"]);
  s = follow(s, [
    by("parser", { type: "tool_result", id: "parser:1", name: "edit", output: "ok", isError: false }),
    by("parser", { type: "text", delta: "Fixed." }),
    end("parser"),
  ]);
  assert.equal(s.workers[0].state, "done");
  assert.deepEqual(
    s.messages.map((m) => [m.way, m.text]),
    [
      ["to", "fix it"],
      ["from", "Fixed."],
    ],
  );
});

test("a worker waits while any of its requests is open", () => {
  const ask = (id) => by("a", { type: "approval_request", id, name: "shell", input: {}, permission: "exec" });
  let s = follow(ALONE, [start("a"), ask("a:1"), ask("a:2")]);
  assert.equal(s.workers[0].state, "waiting");
  s = follow(s, [by("a", { type: "approval", id: "a:1", allow: true })]);
  assert.equal(s.workers[0].state, "waiting");
  s = follow(s, [by("a", { type: "approval", id: "a:2", allow: false })]);
  assert.equal(s.workers[0].state, "working");
});

test("only a worker that ended by itself is done; the replay keeps every end as it was", () => {
  const s = follow(ALONE, [
    lead({ type: "user", content: "go" }),
    ...["a", "b", "c", "d", "e"].map(start),
    end("a"),
    end("b", "error", "no such model"),
    end("c", "interrupted"),
    end("d", "max_turns"),
    lead({ type: "done", stopReason: "interrupted" }),
  ]);
  const last = { a: "done", b: "failed", c: "stopped", d: "stopped", e: "stopped" };
  assert.deepEqual(states(s), last);
  assert.equal(s.workers[1].error, "no such model");
  assert.deepEqual(states(at(s, s.frames.at(-1))), last);
  assert.deepEqual(states(at(s, s.frames[0])), { a: "working" });
  assert.equal(halted(s, 99), s);
});

test("an agent inside a sub-agent counts as that one's work", () => {
  const s = follow(ALONE, [
    start("general#1"),
    ev("agent/general#1/explore#1", { type: "subagent_start", path: "agent/general#1/explore#1", depth: 2 }),
    ev("agent/general#1/explore#1", { type: "tool_call", id: "9", name: "grep", input: { pattern: "x" } }),
    ev("agent/general#1/explore#1", { type: "subagent_end", path: "agent/general#1/explore#1", stopReason: "error", error: "no" }),
  ]);
  assert.deepEqual(states(s), { "general#1": "working" });
  assert.equal(s.workers[0].role, "general");
  assert.equal(s.workers[0].steps.length, 1);
});

test("the next task's first worker begins a new picture; without one the old stays", () => {
  let s = follow(ALONE, [start("a"), end("a"), lead({ type: "done", stopReason: "end_turn" }), lead({ type: "user", content: "next" })]);
  assert.deepEqual(states(s), { a: "done" });
  s = follow(s, [start("b")]);
  assert.deepEqual(states(s), { b: "working" });
  assert.equal(s.frames.length, 1);
});

test("one to twelve workers fit any width without touching", () => {
  for (const width of [300, 340, 460, 720])
    for (let n = 1; n <= 12; n++) {
      const p = plan(n, width);
      assert.equal(p.cards.length, n);
      p.cards.forEach((c, i) => {
        assert.ok(c.x >= 0 && c.x + c.w <= width && c.w >= 120, `${n} in ${width}: ${JSON.stringify(c)}`);
        for (const d of p.cards.slice(i + 1)) assert.ok(d.x >= c.x + c.w || c.x >= d.x + d.w || d.y >= c.y + CARD, `${n} in ${width}`);
      });
    }
});

test("a message is the user's when they sent it, and the main agent's when the same words come again", () => {
  const steer = { kind: "event", agent: "agent/a", time: 9, event: { type: "user", content: "only the parser", steer: true } };
  const s = follow(sending(follow(ALONE, [start("a")]), "a", "only the parser"), [steer, steer]);
  assert.deepEqual(
    s.messages.map((m) => !!m.mine),
    [true, false],
  );
  assert.deepEqual(received(sending(ALONE, "a", "x"), "a", "x").mine, []);
});
