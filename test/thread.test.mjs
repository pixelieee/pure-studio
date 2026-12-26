import assert from "node:assert/strict";
import { test } from "node:test";
import { quotesOf, withQuotes } from "../src/ui/quotes.ts";
import { answered, apply, EMPTY, ended, sent, turns } from "../src/ui/thread.ts";

const ev = (event, agent = "agent", time = 0) => ({ kind: "event", agent, time, event });
const run = (...events) =>
  apply(
    EMPTY,
    events.map((e) => (e.kind ? e : ev(e))),
  );
const user = (content, more) => ({ type: "user", content, ...more });
const call = (id, name, input) => ({ type: "tool_call", id, name, input });

test("text pieces join; tool calls between texts gather in one fold", () => {
  const t = run(
    user("hi"),
    { type: "text", delta: "a" },
    { type: "text", delta: "b" },
    call("1", "read", { path: "x.ts" }),
    call("2", "shell", { command: "ls" }),
    {
      type: "text",
      delta: "c",
    },
  );
  assert.deepEqual(
    t.items.map((i) => (i.kind === "steps" ? i.steps.map((s) => s.what) : i.text)),
    ["hi", "ab", ["x.ts", "ls"], "c"],
  );
  assert.equal(new Set(t.items.map((i) => i.id)).size, 4);
});

test("a note that pure adds for the model is not shown as the user's words", () => {
  const t = apply(sent(EMPTY, "plan it"), [
    ev(
      user([
        { type: "text", text: "plan it" },
        { type: "text", text: "(Plan mode is on)" },
      ]),
    ),
  ]);
  assert.deepEqual(t.queued, []);
  assert.deepEqual(
    t.items.map((i) => i.text),
    ["plan it"],
  );
});

test("changes are offered only when something that could change files ran", () => {
  const task = (allow, isError) =>
    run(
      user("hi"),
      call("1", "shell", { command: "npm test" }),
      { type: "approval", id: "1", allow },
      { type: "tool_result", id: "1", name: "shell", output: "", isError },
      { type: "done", stopReason: "end_turn" },
    ).items.at(-1).edited;
  assert.deepEqual([task(true, false), task(true, true), task(false, true)], [true, true, false]);
});

test("calls that run side by side each get their own result", () => {
  const t = run(user("hi"), call("1", "read", {}), call("2", "read", {}), {
    type: "tool_result",
    id: "1",
    name: "read",
    output: "no",
    isError: true,
  });
  assert.deepEqual(
    t.items[1].steps.map((s) => s.state),
    ["failed", "running"],
  );
});

test("a sent message waits until the agent takes it in, once", () => {
  const waiting = sent(sent(EMPTY, "go"), "go");
  assert.deepEqual([waiting.queued, waiting.running, waiting.items.length], [["go", "go"], true, 0]);
  const t = apply(waiting, [ev(user([{ type: "text", text: "go" }]))]);
  assert.deepEqual([t.queued, t.items[0].text], [["go"], "go"]);
});

test("a question goes when it is answered, by us, by a rule or by the result", () => {
  const req = { type: "approval_request", id: "1", name: "shell", input: { command: "rm x" }, permission: "exec" };
  const t = run(user("hi"), call("1", "shell", { command: "rm x" }), req);
  assert.equal(t.asks[0].what, "rm x");
  assert.equal(answered(t, "1").asks.length, 0);
  assert.equal(apply(t, [ev({ type: "approval", id: "1", allow: false })]).asks.length, 0);
  assert.equal(apply(t, [ev({ type: "tool_result", id: "1", name: "shell", output: "", isError: false })]).asks.length, 0);
});

test("a worker's question is shown with its name, its own steps are not", () => {
  const t = run(
    user("hi"),
    ev(call("w:1", "shell", { command: "ls" }), "agent/审查"),
    ev({ type: "approval_request", id: "w:1", name: "shell", input: { command: "ls" }, permission: "exec" }, "agent/审查"),
  );
  assert.equal(t.items.length, 1);
  assert.equal(t.asks[0].agent, "agent/审查");
});

test("the end: how long it took, and whether files may have changed", () => {
  const t = apply(EMPTY, [
    ev(user("hi"), "agent", 1000),
    ev(call("1", "edit", { path: "a" })),
    ev({ type: "tool_result", id: "1", name: "edit", output: "ok", isError: false }),
    ev({ type: "done", stopReason: "end_turn", usage: {} }, "agent", 5000),
  ]);
  assert.deepEqual(t.items.at(-1), { kind: "end", id: 3, took: 4000, edited: true });
  assert.equal(t.running, false);
  assert.equal(run(user("hi"), { type: "done", stopReason: "interrupted", usage: {} }).items[1].note, "interrupted");
});

test("a failed task says so once, though pure prints it twice", () => {
  const t = apply(run(user("hi"), call("1", "shell", {})), [
    ev({ type: "failure", message: "no route" }),
    { kind: "reply", type: "error", body: { message: "no route" } },
  ]);
  assert.deepEqual(
    t.items.filter((i) => i.kind === "note").map((i) => i.detail),
    ["no route"],
  );
  assert.equal(t.items[1].steps[0].state, "failed");
});

test("a process that dies ends the task and says why; one we stopped does not", () => {
  const t = run(user("hi"));
  assert.deepEqual([ended(t, "crash").items.at(-1).detail, ended(t, "crash").running], ["crash", false]);
  assert.equal(ended(t, "").items.length, 1);
});

test("a turn is what was said, the work, and the words after it", () => {
  const items = [
    { kind: "user", id: 1, text: "a" },
    { kind: "text", id: 2, text: "first" },
    { kind: "steps", id: 3, steps: [] },
    { kind: "note", id: 4, tone: "plain", note: "retry", detail: "" },
    { kind: "text", id: 5, text: "answer" },
    { kind: "end", id: 6, took: 1, edited: true },
    { kind: "user", id: 7, text: "b" },
    { kind: "steps", id: 8, steps: [] },
    { kind: "note", id: 9, tone: "plain", note: "interrupted", detail: "" },
  ];
  const ids = (l) => l.map((i) => i.id);
  assert.deepEqual(
    turns(items).map((t) => [t.user.id, ids(t.work), ids(t.answer), ids(t.notes), t.end?.id]),
    [
      [1, [2, 3, 4], [5], [], 6],
      [7, [8], [], [9], undefined],
    ],
  );
});

test("a thought ends with the next word, and folds with the work", () => {
  const lines = [
    ev(user("go"), "agent", 1000),
    ev({ type: "thinking", delta: "first " }, "agent", 1000),
    ev({ type: "thinking", delta: "this" }, "agent", 2000),
    ev({ type: "thinking", delta: "a worker's" }, "agent/w1", 2500),
  ];
  const going = apply(EMPTY, lines);
  assert.deepEqual(going.items[1], { kind: "thought", id: 2, text: "first this", began: 1000, took: 0 });
  const t = apply(going, [ev({ type: "text", delta: "done" }, "agent", 4000)]);
  assert.equal(t.items[1].took, 3000);
  const [turn] = turns(t.items);
  assert.deepEqual([turn.work.length, turn.answer[0].text], [1, "done"]);
});

test("quotes go out at the head of a message and are found there again", () => {
  const quotes = ["one\n\ntwo lines", "another"];
  const message = withQuotes(quotes, "why?\n> mine");
  assert.equal(message, "> one\n> \n> two lines\n\n> another\n\nwhy?\n> mine");
  assert.deepEqual(quotesOf(message), { quotes, text: "why?\n> mine" });
  assert.deepEqual(quotesOf(withQuotes(["only"], "")), { quotes: ["only"], text: "" });
  assert.deepEqual(quotesOf("a > b"), { quotes: [], text: "a > b" });
});
