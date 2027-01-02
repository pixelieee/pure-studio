import assert from "node:assert/strict";
import { test } from "node:test";
import { boardText } from "../src/shared/picked.ts";
import { noticeOf } from "../src/ui/state/notices.ts";
import { besidePictures, partsOf, unquoted, withPictures, withQuotes } from "../src/ui/talk/notes/quote-text.ts";
import { asked, leftOver, replied, unanswered } from "../src/ui/talk/notes/side-questions.ts";
import { answered, apply, EMPTY, ended, halt, halting, sent, titleOf, turns, unsent } from "../src/ui/talk/thread.ts";
import { transcript } from "../src/ui/talk/transcript.ts";
import { clock, tally } from "../src/ui/words.ts";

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

test("a stop is remembered also when the agent tells only then that it has begun, and not beyond the end", () => {
  const stopped = halt(sent(EMPTY, "go"));
  assert.equal(halting(stopped), true);
  const begun = apply(stopped, [ev(user("go"), "agent", 5), ev(call("1", "shell", { command: "npm test" }), "agent", 6)]);
  assert.equal(halting(begun), true);
  const over = apply(begun, [ev({ type: "done", stopReason: "interrupted" }, "agent", 7)]);
  assert.equal(halting(over), false);
  assert.equal(halting(apply(sent(over, "again"), [ev(user("again"), "agent", 8)])), false);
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

test("a message the agent was gone too early to take in stays in the conversation, and goes out again", () => {
  const before = run(user("first"), { type: "text", delta: "ok" });
  const died = ended(sent(sent(before, "look", ["data:image/png;base64,AA"]), "and there"), "crash");
  assert.deepEqual(
    died.items.map((i) => i.kind),
    ["user", "text", "user", "user", "note"],
  );
  const { text, pictures, rest } = unsent(died);
  assert.deepEqual([text, pictures, rest.items.length], ["look\n\nand there", ["data:image/png;base64,AA"], 2]);
  // The message that waited for the process reports its end once more.
  assert.deepEqual(ended(died, "crash", "unstarted").items, died.items);
  // Another one was written after it: each goes out by itself.
  const later = ended(sent(died, "the next"), "crash");
  const [first, last] = later.items.filter((i) => i.kind === "note");
  assert.equal(unsent(later).text, "the next");
  assert.equal(unsent(later, last).text, "the next");
  const older = unsent(later, first);
  assert.deepEqual([older.text, older.rest.items.map((i) => i.text ?? i.kind)], ["look\n\nand there", ["first", "ok", "the next", "note"]]);
  // Taken in, or followed by something that was: it is not said twice.
  assert.equal(unsent(ended(before, "crash")), null);
  assert.equal(unsent(ended(apply(died, [ev(user("new"))]), "crash")), null);
});

test("a message that the agent refuses was never taken in: it stands before the reason, and can go out again", () => {
  const no = apply(sent(run(user("first"), { type: "end", stopReason: "end_turn" }), "look"), [
    { kind: "reply", type: "error", body: { message: "no provider is set up" } },
  ]);
  assert.deepEqual([no.queued, no.running], [[], false]);
  assert.deepEqual(
    no.items.slice(-2).map((i) => i.text ?? i.detail),
    ["look", "no provider is set up"],
  );
  assert.equal(unsent(no).text, "look");
});

test("a message of pictures alone is not lost either", () => {
  const picture = "data:image/png;base64,AA";
  assert.deepEqual(unsent(ended(sent(EMPTY, "", [picture]), "crash")).pictures, [picture]);
  const block = { type: "image", source: { type: "base64", media_type: "image/png", data: "AA" } };
  const taken = apply(sent(EMPTY, "", [picture]), [ev(user([block]))]);
  assert.deepEqual([taken.queued, taken.items.length], [[], 1]);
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

test("a step that the user cut short has not failed", () => {
  const cut = (output, isError) => ({ type: "tool_result", id: "1", name: "shell", output, isError });
  const state = (...more) => run(user("hi"), call("1", "shell", { command: "npm test" }), ...more).items[1].steps[0].state;
  assert.equal(state({ type: "done", stopReason: "interrupted", usage: {} }), "stopped");
  assert.equal(state(cut("Cancelled: the user interrupted.", true)), "stopped");
  assert.equal(state(cut("Exit code: none (interrupted)\n\nstdout:\n1 pass\n", false)), "stopped");
  assert.equal(state(cut("Exit code: none (timed out after 5s)\n", false)), "done");
  assert.equal(state(cut("no such command", true)), "failed");
});

test("a sent message waits until the agent takes it in, once", () => {
  const waiting = sent(sent(EMPTY, "go"), "go");
  assert.deepEqual([waiting.queued.map((q) => q.text), waiting.running, waiting.items.length], [["go", "go"], true, 0]);
  const t = apply(waiting, [ev(user([{ type: "text", text: "go" }]))]);
  assert.deepEqual([t.queued.map((q) => q.text), t.items[0].text], [["go"], "go"]);
});

test("a question goes when it is answered, by us, by a rule or by the result", () => {
  const req = { type: "approval_request", id: "1", name: "shell", input: { command: "rm x" }, permission: "exec" };
  const t = run(user("hi"), call("1", "shell", { command: "rm x" }), req);
  assert.equal(t.asks[0].what, "rm x");
  assert.equal(answered(t, "1").asks.length, 0);
  assert.equal(apply(t, [ev({ type: "approval", id: "1", allow: false })]).asks.length, 0);
  assert.equal(apply(t, [ev({ type: "tool_result", id: "1", name: "shell", output: "", isError: false })]).asks.length, 0);
});

test("a question that is asked again says more, and stays one", () => {
  const req = (input) => ({ type: "approval_request", id: "1", name: "tool", input, permission: "other" });
  const t = run(user("hi"), req({ name: "touch" }), req({ name: "touch", path: "a.txt" }));
  assert.equal(t.asks.length, 1);
  assert.match(JSON.stringify(t.asks[0]), /a\.txt/);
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
  assert.deepEqual(t.items.at(-1), { kind: "end", id: 3, at: 5000, took: 4000, edited: true });
  assert.equal(t.running, false);
  assert.equal(run(user("hi"), { type: "done", stopReason: "interrupted", usage: {} }).items[1].note, "interrupted");
  // Which limit it was is told, as one of them only means that the reply was too long.
  assert.equal(run(user("hi"), { type: "done", stopReason: "max_tokens", usage: {} }).items[1].note, "cut");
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
  assert.equal(t.items[1].steps[0].state, "stopped");
});

test("when a turn ended: the time of day, and the date when that is not today", () => {
  const at = new Date(2026, 11, 25, 9, 5).getTime();
  assert.equal(clock(at, at + 60_000, "zh"), "09:05");
  assert.equal(clock(at, at + 60_000, "en"), "09:05");
  assert.match(clock(at, at + 86_400_000, "zh"), /12月25日.*09:05/);
  assert.match(clock(at, at + 86_400_000, "en"), /25 Dec.*09:05/);
});

test("a process that dies ends the task and says why; one we stopped does not", () => {
  const t = run(user("hi"));
  assert.deepEqual([ended(t, "crash").items.at(-1).detail, ended(t, "crash").running], ["crash", false]);
  assert.equal(ended(t, "").items.length, 1);
});

test("a turn is what was said, what came of it, and how it ended", () => {
  const items = [
    { kind: "user", id: 1, text: "a" },
    { kind: "text", id: 2, text: "first" },
    { kind: "steps", id: 3, steps: [] },
    { kind: "note", id: 4, tone: "plain", note: "retry", detail: "" },
    { kind: "text", id: 5, text: "answer" },
    { kind: "end", id: 6, at: 1, took: 1, edited: true },
    { kind: "user", id: 7, text: "b" },
    { kind: "steps", id: 8, steps: [] },
    { kind: "note", id: 9, tone: "plain", note: "interrupted", detail: "" },
  ];
  const ids = (l) => l.map((i) => i.id);
  assert.deepEqual(
    turns(items).map((t) => [t.user.id, ids(t.items), ids(t.notes), t.end?.id]),
    [
      [1, [2, 3, 4, 5], [], 6],
      [7, [8], [9], undefined],
    ],
  );
});

test("a thought ends with the next word", () => {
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
});

test("a step of an edit keeps what it does to the file", () => {
  const edits = [{ old_text: "a\nb\nc", new_text: "a\nB\nB2\nc" }];
  const t = apply(EMPTY, [ev(user("go")), ev(call("1", "edit", { path: "a.ts", edits })), ev(call("2", "read", { path: "a.ts" }))]);
  assert.deepEqual(
    t.items[1].steps.map((s) => s.change?.map((r) => r.kind)),
    [["same", "del", "add", "add", "same"], undefined],
  );
});

test("each quote goes out with its comment, and is found with it again", () => {
  const quotes = [
    { text: "one\n\ntwo lines", words: "why?" },
    { text: "another", words: "" },
    { text: "last", words: "a\nb" },
  ];
  const message = withQuotes(quotes, "and?\n> mine");
  assert.equal(message, "> one\n> \n> two lines\n\nwhy?\n\n> another\n\n> last\n\na\nb\n\nand?\n> mine");
  const said = (parts) => parts.map((p) => (p.quoted ? "Q " : "") + p.text);
  assert.deepEqual(said(partsOf(message)), ["Q one\n\ntwo lines", "why?", "Q another", "Q last", "a\nb\n\nand?\n> mine"]);
  assert.equal(unquoted(message), "why?\na\nb\n\nand?\n> mine");
  assert.deepEqual(said(partsOf("a > b\n\n> c")), ["a > b\n\n> c"], "signs of the user's own stay");
  const skill = withQuotes([{ text: "only", words: "this" }], "/skill:deploy it");
  assert.equal(skill, "/skill:deploy it\n\n> only\n\nthis", "a skill is found at the start only");
  assert.deepEqual(said(partsOf(skill)), ["/skill:deploy it", "Q only", "this"]);
});

const list = (id, ...steps) => call(id, "checklist", { steps: steps.map(([text, status]) => ({ text, status })) });

test("the checklist is the latest one, no step, and stands under the last message of its task", () => {
  const t = run(
    user("go"),
    { type: "text", delta: "a" },
    list("1", ["x", "active"], ["y", "pending"]),
    list("2", ["x", "done"], ["y", "active"], ["z", "odd"], ["", "done"]),
    { type: "tool_result", id: "2", name: "checklist", output: "Shown.", isError: false },
    { type: "text", delta: "b" },
  );
  const plans = (thread) => thread.items.flatMap((i) => (i.kind === "user" ? [i.todos?.map((s) => s.status).join() ?? null] : []));
  assert.deepEqual(plans(t), ["done,active,pending"]);
  assert.deepEqual(
    t.items.map((i) => i.text),
    ["go", "a\n\nb"],
  );
  const after = apply(t, [ev(user("also", { steer: true })), ev({ type: "done", stopReason: "interrupted", usage: {} })]);
  assert.deepEqual(plans(after), [null, "done,active,pending"], "it goes along with what is said into the task");
  const next = apply(after, [ev(user("next"))]);
  assert.deepEqual(plans(next), [null, "done,active,pending", null], "another task begins without one, and that of before stays");
  assert.deepEqual(plans(apply(next, [ev(list("3", ["n", "active"]))])), [null, "done,active,pending", "active"]);
  assert.deepEqual(plans(run(user("go"), call("1", "checklist", { steps: "no" }))), [null]);
});

test("a message sent while a task runs keeps its answer, whichever comes first", () => {
  const going = asked(run(user("go")), 1, "how far?");
  const notice = { type: "text", text: '<notice source="reply">\nYou already replied\n</notice>' };
  const taken = ev(user([notice, { type: "text", text: "how far?" }], { steer: true }));
  assert.equal(replied(going, 1, "half").asides[0].reply, "half");
  const first = apply(replied(going, 1, "half"), [taken]);
  const late = replied(apply(going, [taken]), 1, "half");
  for (const t of [first, late]) {
    assert.deepEqual([t.asides, t.items.length, t.items[1].text, t.items[1].reply], [[], 2, "how far?", "half"]);
  }
  const none = unanswered(apply(going, [taken]), 1);
  assert.equal(none.items[1].reply, undefined);
  assert.deepEqual([unanswered(going, 1).asides, ended(going, "crash").asides], [[], []]);
});

test("the answer to a message comes word by word, and the whole of it counts, whichever comes last", () => {
  const word = (delta, req = -1) => ({ kind: "reply", type: "aside_text", req, body: { delta } });
  const going = asked(run(user("go")), 1, "how far?", ["data:image/png;base64,AA"]);
  const some = apply(going, [word("ha"), word("lf"), word("other", -2)]);
  assert.deepEqual([some.asides[0].saying, some.asides[0].reply, some.asides[0].pictures.length], ["half", null, 1]);
  const taken = apply(some, [ev(user("how far?", { steer: true }))]);
  assert.deepEqual([taken.items[1].saying, taken.items[1].reply], ["half", null], "it stays while the end of it is on its way");
  assert.equal(replied(taken, 1, "half way").items[1].reply, "half way");
  const late = apply(replied(some, 1, "half way"), [word(" more")]);
  assert.equal(late.asides[0].reply, "half way");
});

test("a side question stays out of the task, and gets its place when both it and the task are done", () => {
  const done = ev({ type: "done", stopReason: "end_turn", usage: {} });
  const side = (t) => asked(t, 1, "which file?", [], true);
  const place = (t) => [t.asides.length, t.items.map((i) => (i.side ? [i.text, i.reply] : i.kind))];
  const both = [0, ["user", "text", "end", ["which file?", "a.ts"]]];
  const going = side(run(user("go"), { type: "text", delta: "wo" }));
  const early = apply(replied(going, 1, "a.ts"), [ev({ type: "text", delta: "rds" })]);
  assert.deepEqual([place(early), early.items[1].text], [[1, ["user", "text"]], "words"], "it does not break what is being written");
  assert.deepEqual(place(apply(early, [done])), both);
  assert.deepEqual(place(replied(apply(going, [done]), 1, "a.ts")), both);
  assert.equal(transcript(replied(apply(going, [done]), 1, "a.ts").items), "> go\n\nwo");
  const same = apply(going, [ev(user("which file?", { steer: true }))]);
  assert.deepEqual([same.asides.length, same.items.at(-1).side], [1, undefined], "the same words said to the task are another message");
  assert.deepEqual(place(ended(going, "crash")), [0, ["user", "text", "note"]]);
});

test("a notice alone is not something the user said", () => {
  const t = run(user("go"), user([{ type: "text", text: '<notice source="swarm">\nw1 is done\n</notice>' }]));
  assert.deepEqual([t.items.length, t.running], [1, true]);
});

test("the user is told when a task needs them, is done or failed, and not when they stopped it", () => {
  const thread = (over) => ({ ...EMPTY, running: true, ...over });
  const text = { kind: "text", id: 1, text: "## 改好了 `a.ts`\n更多" };
  assert.equal(noticeOf(thread(), thread({ items: [text] })), null);
  const ask = { kind: "approve", id: "1", agent: "agent", tool: "shell", what: "npm test", permission: "exec", reason: "" };
  assert.deepEqual(noticeOf(thread(), thread({ asks: [ask] })), { about: "waiting", what: "待你确认", detail: "npm test" });
  assert.equal(noticeOf(thread({ asks: [ask] }), thread({ asks: [ask] })), null);
  assert.deepEqual(noticeOf(thread(), thread({ running: false, items: [text] })), { about: "over", what: "已完成", detail: "改好了 a.ts" });
  const note = (note, tone) => ({ kind: "note", id: 2, note, tone, detail: "no route" });
  assert.deepEqual(noticeOf(thread(), thread({ running: false, items: [text, note("failed", "bad")] })), {
    about: "over",
    what: "出错了",
    detail: "no route",
  });
  assert.equal(noticeOf(thread(), thread({ running: false, items: [text, note("interrupted", "plain")] })), null);
});

test("a message that no task takes in any more stays above what is said next, marked as not done", () => {
  const waiting = asked(EMPTY, 1, "and tests");
  for (const [reply, kept] of [
    ["On it.", "On it."],
    ["", undefined],
  ]) {
    const t = leftOver(waiting, 1, reply);
    assert.deepEqual([t.asides, t.items.map((i) => [i.text, i.reply, i.missed])], [[], [["and tests", kept, true]]]);
  }
  const kinds = (t) => t.items.map((i) => i.missed ?? i.kind);
  // The answer may outrun the end of the task.
  const early = leftOver(asked(run(user("go")), 1, "and tests"), 1, "On it.");
  assert.deepEqual([early.asides.length, kinds(early)], [1, ["user"]]);
  const stopped = apply(early, [ev({ type: "done", stopReason: "interrupted", usage: {} })]);
  assert.deepEqual([stopped.asides, kinds(stopped)], [[], ["user", "note", "end", true]]);
  // A process that dies does not take the message with it, whether its answer was there or not.
  const died = ended(asked(run(user("go")), 1, "and tests"), "crash");
  assert.deepEqual([kinds(died), died.items[2].reply], [["user", "note", true], undefined]);
  assert.equal(unanswered(died, 1).items[2].missed, true);
});

test("the line for the steps names what there is little of, and counts the rest", () => {
  const steps = [
    ["read", "a.ts"],
    ["read", "a.ts"],
    ["grep", "x"],
    ["edit", "a.ts"],
    ["write", "a.ts"],
    ["shell", "npm test"],
    ["shell", "npm test"],
  ];
  const of = (lang) =>
    tally(
      steps.map(([tool, what]) => ({ tool, what })),
      lang,
    );
  // Who edits a file has read it.
  assert.equal(of("zh"), "查找 1 次 · 编辑 a.ts · 运行 2 条命令");
  assert.equal(of("en"), "Searched 1 time · Edited a.ts · Ran 2 commands");
  const reads = (n) => Array.from({ length: n }, (_, i) => ({ tool: "read", what: `src/${i}.ts` }));
  assert.equal(tally([...reads(2), { tool: "shell", what: "npm test" }], "zh"), "读取 0.ts、1.ts · 运行 npm test");
  const same = ["/p/ai/index.ts", "/p/core/index.ts"].map((what) => ({ tool: "read", what }));
  assert.equal(tally(same, "zh"), "读取 ai/index.ts、core/index.ts");
  assert.equal(tally([same[0], { ...same[1], tool: "edit" }], "zh"), "读取 ai/index.ts · 编辑 core/index.ts");
  assert.equal(tally(reads(3), "zh"), "读取 3 个文件");
  assert.equal(tally(reads(3), "en"), "Read 3 files");
  const long = { tool: "shell", what: "node --test --test-name-pattern=one test/a.test.mjs" };
  assert.equal(tally([...reads(1), long], "en"), "Read 0.ts · Ran 1 command");
  const workers = ["agent", "agent", "send"].map((tool, i) => ({ tool, what: "ab"[i] ?? "a" }));
  assert.equal(tally(workers, "zh"), "分给 a、b");
  const outside = [
    { tool: "web_search", what: "node" },
    { tool: "web_fetch", what: "https://nodejs.org" },
    { tool: "skill", what: "release" },
    { tool: "mcp__github__search", what: "" },
  ];
  assert.equal(tally(outside, "zh"), "搜索网页 1 次 · 打开 1 个网页 · 使用技能 release · 调用 1 次工具");
  const refused = [
    { tool: "read", what: "a.ts" },
    { tool: "shell", what: "ls", refused: true },
  ];
  assert.equal(tally(refused, "zh"), "读取 a.ts · 拒绝 1 次");
  assert.equal(tally(refused, "en"), "Read a.ts · 1 not allowed");
});

test("a worker that ends after the user said something more is over where it began", () => {
  const start = ev({ type: "subagent_start", path: "agent/a" }, "agent/a", 10);
  const end = (name) => ev({ type: "subagent_end", path: `agent/${name}`, stopReason: "end_turn" }, `agent/${name}`, 40);
  const more = ev({ type: "user", content: [{ type: "text", text: "how far?" }], steer: true });
  const t = run(user("split it"), call("1", "agent", { name: "a" }), start, more, end("a/explore#1"), end("a"));
  const teams = t.items.filter((i) => i.kind === "user").map((i) => i.team);
  assert.deepEqual(teams, [[{ name: "a", state: "done", began: 10, ended: 40 }], undefined]);
});

test("the workers a message was shared among stay with it: how long each took and how it ended", () => {
  const start = (name, time) => ev({ type: "subagent_start", path: `agent/${name}` }, `agent/${name}`, time);
  const end = (name, stopReason, time) => ev({ type: "subagent_end", path: `agent/${name}`, stopReason }, `agent/${name}`, time);
  const t = run(
    user("split it"),
    call("1", "agent", { name: "a" }),
    start("a", 10),
    start("b", 20),
    start("a/explore#1", 25),
    call("2", "agent", { name: "c" }),
    start("c", 30),
    end("a/explore#1", "error", 35),
    end("a", "end_turn", 40),
    end("b", "error", 50),
    ev({ type: "done", stopReason: "interrupted", usage: { inputTokens: 1, outputTokens: 1 } }, "agent", 60),
    user("go on"),
  );
  const [first, second] = turns(t.items);
  assert.deepEqual(first.user.team, [
    { name: "a", state: "done", began: 10, ended: 40 },
    { name: "b", state: "failed", began: 20, ended: 50 },
    { name: "c", state: "stopped", began: 30, ended: 60 },
  ]);
  assert.equal(first.items.length, 1); // the calls that start them stay in one line
  assert.equal(second.user.team, undefined);
});

test("a step of another maker's agent can turn out to be another one, and keeps its place", () => {
  const t = run(user("hi"), call("1", "tool", { title: "a.ts" }), call("2", "read", { path: "b.ts" }), {
    type: "tool_change",
    id: "1",
    name: "edit",
    input: { path: "a.ts", edits: [{ old_text: "one\n", new_text: "two\n" }] },
  });
  const [first, second] = t.items.at(-1).steps;
  assert.deepEqual([first.id, first.tool, first.what, first.state], ["1", "edit", "a.ts", "running"]);
  assert.equal(first.change.length, 2);
  assert.equal(second.tool, "read");
  const less = apply(t, [ev({ type: "tool_change", id: "1", name: "delete", input: { path: "a.ts" } })]);
  assert.equal(less.items.at(-1).steps[0].change, undefined);
  // Deleting and moving files changes the project as an edit does.
  assert.equal(apply(less, [ev({ type: "tool_result", id: "1", name: "delete", output: "", isError: false })]).edited, true);
});

test("a question of another maker's agent keeps the ways that it offers", () => {
  const ways = { once: false, more: [{ id: "x", name: "Always" }] };
  const t = run(user("hi"), { type: "approval_request", id: "1", name: "shell", input: { command: "ls" }, permission: "exec", ways });
  assert.deepEqual(t.asks[0].ways, ways);
});

test("a command is known by its words, whatever else it is given", () => {
  const input = { command: "rm -r b", path: "a" };
  const t = run(user("hi"), { type: "approval_request", id: "1", name: "shell", input, permission: "exec" });
  assert.deepEqual([t.asks[0].what, t.asks[0].rest], ["rm -r b", [["path", "a"]]]);
});

test("while a task makes room in its context that is what goes on, and when it can't, why", () => {
  const start = { type: "compaction_start", trigger: "auto", tokens: 9 };
  const over = (more) => ({ type: "compaction", ok: false, tokensBefore: 9, trigger: "auto", ...more });
  const t = apply(run(user("hi")), [{ ...ev(start), time: 7 }]);
  assert.equal(t.packing, 7);
  assert.equal(apply(t, [ev({ type: "retry", reason: "broken" })]).packing, 7, "its request is sent again");
  // Whatever comes next ends it: a hook can refuse it without a word.
  for (const e of [{ type: "text", delta: "a" }, { type: "done", stopReason: "end_turn" }, over({ ok: true })])
    assert.ok(!apply(t, [ev(e)]).packing, e.type);
  const said = (e) =>
    apply(t, [ev(e)])
      .items.filter((i) => i.kind === "packed")
      .map((i) => i.failed);
  assert.deepEqual(said(over({ error: "no answer" })), ["no answer"]);
  assert.deepEqual(said(over({ error: "interrupted" })), [], "the user stopped it");
  assert.deepEqual(said(over({ error: "no answer", trigger: "manual" })), [], "told where it was asked for");
  // It does not end the task: what comes after is of the same turn.
  assert.equal(turns(apply(t, [ev(over({ error: "no answer" })), ev({ type: "text", delta: "b" })]).items).length, 1);
});

test("a conversation that was compacted says so where it was", () => {
  const packed = (ok, tokensBefore) => ({ type: "compaction", ok, tokensBefore });
  const t = run(
    user("hi"),
    { type: "text", delta: "a" },
    packed(true, 90000),
    { type: "text", delta: "b" },
    packed(false, 95000),
    { type: "done", stopReason: "end_turn" },
    packed(true, 96000),
  );
  const [turn] = turns(t.items);
  assert.deepEqual(
    [turn.items.map((i) => i.before ?? i.text), turn.after.map((i) => i.before)],
    [["a", 90000, "b"], [96000]],
    "after the end it stands below the turn",
  );
});

test("where its picture stands, the board needs no words", () => {
  const board = { text: boardText("白板", '- box a "Start"'), words: "", picture: "data:b" };
  const quote = { text: "said", words: "why?" };
  const message = withQuotes([quote, board], "and?");
  assert.equal(besidePictures(message, ["data:b"]), "> said\n\nwhy?\n\nand?");
  assert.equal(besidePictures(message, undefined), message);
  assert.equal(besidePictures(withQuotes([board], ""), ["data:b"]), "");
  assert.equal(besidePictures("> mine\n\nand", ["data:a"]), "> mine\n\nand");
  assert.deepEqual(withPictures([quote, board], ["data:a"]), ["data:b", "data:a"]);
});

test("the words for a command are its title: on one line, not too long, and with nothing in them unseen", () => {
  assert.equal(titleOf("shell", { description: " Run the tests " }), "Run the tests");
  assert.equal(titleOf("shell", { description: "Run\nthe tests" }), "");
  assert.equal(titleOf("shell", { description: "x".repeat(200) }), "");
  assert.match(titleOf("shell", { description: "Run \u202ethe tests" }), /202e/i);
  assert.equal(titleOf("read", { description: "Run the tests" }), "");
});
