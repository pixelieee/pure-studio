import assert from "node:assert/strict";
import { test } from "node:test";
import { gist, opening, partsOf } from "../src/ui/crew/gist.ts";
import { ALONE, at, follow, halted, received, sending } from "../src/ui/crew/swarm.ts";

let clock = 0;
const ev = (agent, event) => ({ kind: "event", agent, time: ++clock, event });
const lead = (event) => ev("agent", event);
const start = (name) => ev(`agent/${name}`, { type: "subagent_start", path: `agent/${name}`, depth: 1 });
const end = (name, stopReason = "end_turn", error) =>
  ev(`agent/${name}`, { type: "subagent_end", path: `agent/${name}`, stopReason, error });
const by = (name, event) => ev(`agent/${name}`, event);
const states = (s) => Object.fromEntries(s.workers.map((w) => [w.name, w.state]));

test("a worker has the title its task was given, or none", () => {
  const titled = ev("agent/docs", { type: "subagent_start", path: "agent/docs", depth: 1, title: "Write the docs" });
  assert.deepEqual(
    follow(ALONE, [start("parser"), titled]).workers.map((w) => w.title),
    ["", "Write the docs"],
  );
});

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
  // A command goes by what the worker says it is for.
  const input = { command: "cd /p && npm test", description: "Run the tests" };
  assert.equal(
    follow(s, [by("parser", { type: "tool_call", id: "parser:2", name: "shell", input })]).workers[0].steps[1].title,
    "Run the tests",
  );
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

test("the title of a worker does not begin with its name again", () => {
  const titled = (name, title) => follow(ALONE, [{ ...start(name), event: { ...start(name).event, title } }]).workers[0].title;
  assert.equal(titled("store", "store：笔记存储"), "笔记存储");
  assert.equal(titled("store", "store - keep the notes"), "keep the notes");
  assert.equal(titled("store", "storefront: the page"), "storefront: the page");
  assert.equal(titled("store", "store:"), "store:");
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

test("workers that were called for have their place before they start, unless the call failed", () => {
  const call = (id, name) => lead({ type: "tool_call", id, name: "agent", input: { name, task: "x" } });
  let s = follow(ALONE, [lead({ type: "user", content: "split it" }), call("1", "a"), call("2", "b"), call("3", "c")]);
  assert.deepEqual(Object.values(s.coming), ["a", "b", "c"]);
  s = follow(s, [start("a"), lead({ type: "tool_result", id: "3", name: "agent", output: "4 workers are busy", isError: true })]);
  assert.deepEqual([s.goal, Object.values(s.coming), Object.keys(states(s))], ["split it", ["b"], ["a"]]);
  assert.deepEqual(follow(s, [lead({ type: "done", stopReason: "interrupted" })]).coming, {});
});

test("the part of each worker is what the others were not told", () => {
  const told = (what) =>
    `You are one of three. Your task: on this machine (Windows, bash) ${what}\n\nPlease run:\n\n\`\`\`sh\nls\n\`\`\`\n\n- Be brief`;
  assert.deepEqual(partsOf([told("read the **clocks**."), told("list the processes.")]), ["read the clocks.", "list the processes."]);
  // A word is not cut, and what is alike by chance stays.
  assert.deepEqual(partsOf(["Fix the parser.", "Fix the tests."]), ["Fix the parser.", "Fix the tests."]);
  assert.deepEqual(partsOf(["Do it.", "Do it."]), ["Do it.", "Do it."]);
  assert.deepEqual(partsOf(["你是小队的成员。修好它。"]), ["你是小队的成员。修好它。"]);
});

test("a message begins with its words, and its code is whole or not there", () => {
  assert.equal(opening("Look at it.\n\nPlease run:\n\n```sh\nls\n```\n\nThen stop."), "Look at it.");
  assert.equal(opening("Result:\n\n```\n1\n2\n3\n4\n5\n```"), "Result:\n\n```\n1\n2\n3\n```");
  assert.equal(opening("```\n1\n```\nmore"), "```\n1\n```");
  assert.equal(opening("no code"), "no code");
  assert.equal(gist("Load:\n\n- 9 %\n- 47 °C\n\n| a | b |\n|---|---|\n| 1 | 2 |"), "Load: 9 % · 47 °C");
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

test("a worker that writes a long call is known to write it, until the call is there", () => {
  const writing = (delta) => by("a", { type: "call_writing", index: 0, name: "write", delta });
  const s = follow(ALONE, [
    lead({ type: "user", content: "go" }),
    start("a"),
    writing('{"path":"src/a.ts","content":"'),
    writing("x".repeat(900)),
  ]);
  const [{ writes }] = s.workers;
  assert.deepEqual([writes.tool, writes.what, writes.text.length], ["write", "src/a.ts", 400]);
  assert.equal(follow(s, [by("a", { type: "tool_call", id: "1", name: "write", input: {} })]).workers[0].writes, undefined);
});
