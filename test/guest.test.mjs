// An agent that speaks the Agent Client Protocol, seen as the window sees it: a stand-in, no real one.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { GuestAgent } from "../src/main/acp/guest.ts";
import { Kept } from "../src/main/acp/kept.ts";
import { clean } from "./clean.mjs";

const fake = path.join(import.meta.dirname, "fake-acp.mjs");
const home = fs.mkdtempSync(path.join(os.tmpdir(), "guest-"));
const open = new Set();
after(async () => {
  await Promise.all([...open].map((g) => g.stop()));
  clean(home);
});
/** What the tests were started with, without anybody's keys. */
const outer = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/KEY|TOKEN|SECRET|BASE_URL|^PURE_/i.test(k)));
const MODES = { default: "ask", plan: "plan", auto: "auto" };

/** One process of it. `heard` has its lines; `until` waits for one of them. */
function guest(like = "", { untitled } = {}) {
  const heard = [];
  const waits = new Set();
  const look = () => {
    for (const w of [...waits])
      if (heard.some(w.fits)) {
        waits.delete(w);
        w.done(heard.find(w.fits));
      }
  };
  let ended;
  const end = new Promise((resolve) => {
    ended = resolve;
  });
  const start = {
    command: process.execPath,
    args: [fake, "acp"],
    env: { ...outer, FAKE_ACP: like, FAKE_ACP_HOME: home },
  };
  const agent = new GuestAgent(
    { id: "fake", name: "Fake", start, modes: MODES, untitled },
    home,
    "1.0.0",
    new Kept(path.join(home, "guests.json")),
    (line) => {
      heard.push(line);
      look();
    },
    (why) => {
      open.delete(agent);
      ended(why);
    },
  );
  open.add(agent);
  const until = (fits) =>
    new Promise((done) => {
      waits.add({ fits, done });
      look();
    });
  const events = (type) => heard.flatMap((l) => (l.kind === "event" && (!type || l.event.type === type) ? [l.event] : []));
  const event = async (type, more = () => true) => (await until((l) => l.kind === "event" && l.event.type === type && more(l.event))).event;
  const said = () =>
    events("text")
      .map((e) => e.delta)
      .join("");
  return { agent, heard, until, events, event, said, end };
}
const prompt = (g, content, more = {}) => g.agent.send({ type: "prompt", content, ...more });

test("it says what can be chosen, and what of that the window has words for", async () => {
  const { agent } = guest("loose");
  const state = await agent.ask({ type: "state" });
  assert.deepEqual(
    { ...state, guest: { ...state.guest } },
    {
      type: "state",
      provider: "Fake",
      model: "m-1",
      effort: "high",
      // It would begin with doing everything unasked: every conversation begins with asking.
      mode: "ask",
      guest: {
        id: "fake",
        name: "Fake",
        modes: ["ask", "plan", "auto"],
        models: true,
        modelName: "Model 1",
        pictures: true,
        reopens: true,
      },
      session: null,
      title: "",
      contextWindow: null,
      stats: { context: 0 },
    },
  );
  assert.deepEqual((await agent.ask({ type: "models" })).models, [
    { provider: "Fake", id: "m-1", name: "Model 1", efforts: ["low", "high"] },
    { provider: "Fake", id: "vendor/m-2", name: "Model 2" },
  ]);
  const next = await agent.ask({ type: "set", model: "Fake/vendor/m-2", mode: "plan" });
  assert.deepEqual([next.model, next.effort, next.mode], ["vendor/m-2", undefined, "plan"]);
  await assert.rejects(agent.ask({ type: "set", mode: "accept-edits" }), /no such mode/);
  await assert.rejects(agent.ask({ type: "compact" }), /^Error: unknown type: compact$/);
});

test("one with the older modes is set by their own request", async () => {
  const { agent } = guest("older loose");
  const state = await agent.ask({ type: "state" });
  assert.deepEqual([state.model, state.mode, state.guest.models], [null, "ask", false]);
  assert.equal((await agent.ask({ type: "set", mode: "auto" })).mode, "auto");
});

test("a mode that the window has no words for counts as the widest", async () => {
  const g = guest();
  prompt(g, "drift");
  await g.event("done");
  const { body } = g.heard.findLast((l) => l.kind === "reply" && l.type === "state");
  assert.equal(body.mode, "auto");
});

test("its thoughts, plan, steps, changes and words come as those of pure", async () => {
  const g = guest();
  prompt(g, "work");
  const done = await g.event("done");
  assert.equal(done.stopReason, "end_turn");
  assert.deepEqual(g.events()[0], { type: "user", content: "work" });
  assert.deepEqual(g.events("thinking"), [{ type: "thinking", delta: "Where is it?" }]);
  // What it says in one message stays together, and another message begins a paragraph.
  assert.equal(g.said(), "Done. It is 2 now.\n\nAnything else?");
  const calls = g.events("tool_call");
  assert.deepEqual(calls[0].input.steps, [
    { text: "Read it", status: "done" },
    { text: "Change it", status: "active" },
    { text: "Test it", status: "pending" },
  ]);
  assert.deepEqual(
    calls.slice(1).map((c) => [c.id, c.name, c.input.path]),
    [
      ["r1", "read", "Read a.ts"],
      ["e1", "edit", "Edit a.ts"],
      ["e1#2", "write", "src/b.ts"],
    ],
  );
  const [read, edit] = g.events("tool_change");
  assert.deepEqual(read, { type: "tool_change", id: "r1", name: "read", input: { path: "src/a.ts" } });
  // Of a whole file only the lines around the change.
  assert.deepEqual(edit.input.edits, [
    {
      old_text: "// 12\n// 13\n// 14\nconst a = 1;\n// 16\n// 17\n// 18",
      new_text: "// 12\n// 13\n// 14\nconst a = 2;\n// 16\n// 17\n// 18",
    },
  ]);
  assert.deepEqual(
    g.events("tool_result").map((r) => [r.id, r.output, r.isError]),
    [
      ["r1", "const a = 1;", false],
      ["e1", "", false],
      ["e1#2", "", false],
    ],
  );
  const state = await g.agent.ask({ type: "state" });
  assert.deepEqual([state.contextWindow, state.stats.context, state.title], [100000, 5000, "work"]);
  assert.match(state.session, /^fake:/);
});

test("a command waits for the user: once is once, and its own ways come beside it", async () => {
  const g = guest();
  prompt(g, "run");
  const ask = await g.event("approval_request");
  assert.deepEqual(ask, {
    type: "approval_request",
    id: "c1",
    name: "shell",
    input: { command: "npm test", cwd: "/elsewhere" },
    permission: "exec",
    reason: "",
    ways: { once: true, more: [{ id: "session", name: "Allow npm for this session" }] },
  });
  assert.equal(g.said(), "", "nothing goes on before the answer");
  // A way that was not offered lets nothing through.
  g.agent.send({ type: "approve", id: "c1", allow: true, way: "everything" });
  await g.event("done");
  assert.equal(g.said(), "Chosen: no");
  assert.deepEqual(g.events("approval"), [{ type: "approval", id: "c1", allow: false }]);
  g.heard.length = 0;
  prompt(g, "run");
  await g.event("approval_request");
  g.agent.send({ type: "approve", id: "c1", allow: true });
  await g.event("done");
  assert.equal(g.said(), "Chosen: yes");
  assert.equal(g.events("tool_result")[0].output, "12 passed");
  g.heard.length = 0;
  prompt(g, "run");
  await g.event("approval_request");
  g.agent.send({ type: "approve", id: "c1", allow: true, way: "session" });
  await g.event("done");
  assert.equal(g.said(), "Chosen: session");
});

test("without a way to allow it once, a plain yes is no yes; and a command is shown whatever it is called", async () => {
  const g = guest();
  prompt(g, "strange");
  const ask = await g.event("approval_request");
  assert.deepEqual([ask.name, ask.input, ask.permission, ask.reason], ["shell", { command: "rm -r b", path: "a" }, "exec", "Look into it"]);
  assert.deepEqual(ask.ways, {
    once: false,
    more: [
      { id: "ever", name: "Always" },
      { id: "odd", name: "Something else" },
    ],
  });
  g.agent.send({ type: "approve", id: "x1", allow: true });
  await g.event("done");
  assert.equal(g.said(), "Chosen: cancelled");
});

test("a change that is asked about is shown as the change", async () => {
  const g = guest();
  prompt(g, "change");
  const ask = await g.event("approval_request");
  // Its title is only the name of the file.
  assert.deepEqual([ask.name, ask.permission, ask.reason], ["edit", "write", ""]);
  assert.deepEqual(ask.input, { path: "src/a.ts", edits: [{ old_text: "one\n", new_text: "two\n" }] });
  g.agent.send({ type: "approve", id: "w1", allow: true });
  await g.event("done");
});

test("stopping ends what waits, and the next message goes on", async () => {
  const g = guest();
  prompt(g, "run");
  await g.event("approval_request");
  g.agent.send({ type: "interrupt" });
  assert.equal((await g.event("done")).stopReason, "interrupted");
  g.heard.length = 0;
  prompt(g, "wait");
  await g.event("tool_call");
  // It waits its turn.
  prompt(g, "hello");
  g.agent.send({ type: "interrupt" });
  await g.event("done", (e) => e.stopReason === "end_turn");
  assert.deepEqual(
    g.events().flatMap((e) => (e.type === "done" ? [e.stopReason] : e.type === "user" ? [e.content] : [])),
    ["wait", "interrupted", "hello", "end_turn"],
  );
});

test("one that does not hear is ended when the user asks a second time", async () => {
  const g = guest();
  prompt(g, "wait deaf");
  await g.event("tool_call");
  g.agent.send({ type: "interrupt" });
  g.agent.send({ type: "interrupt" });
  // The stand-in ends with its input, as the real ones do.
  assert.equal(await g.end, "");
});

test("a conversation goes on after the program was closed, as it was, and asks again", async () => {
  const before = guest("loose");
  await before.agent.ask({ type: "set", mode: "auto" });
  prompt(before, "work");
  await before.event("done");
  const { session } = await before.agent.ask({ type: "state" });
  await before.agent.ask({ type: "rename", title: "My name for it" });
  await before.agent.stop();
  const g = guest("loose");
  const { events, state } = await g.agent.ask({ type: "open", id: session });
  assert.deepEqual([state.session, state.title, state.mode], [session, "My name for it", "ask"]);
  assert.deepEqual([events[0], events.at(-1).type], [{ type: "user", content: "work" }, "done"]);
  assert.ok(events.some((e) => e.type === "tool_change" && e.input.edits));
  assert.deepEqual(g.events(), [], "nothing of it is told as if it happened now");
  prompt(g, "hello");
  await g.event("done");
  assert.equal(g.said(), "You said: hello");
  await assert.rejects(guest().agent.ask({ type: "open", id: "fake:nothing" }), /Fake: does not have this conversation any more/);
  await assert.rejects(guest("forgets").agent.ask({ type: "open", id: session }), /Fake: can not open a conversation again/);
});

test("what it calls a conversation is taken, unless that is no name", async () => {
  const g = guest();
  prompt(g, "called");
  await g.event("done");
  assert.equal((await g.agent.ask({ type: "state" })).title, "A name of its own");
  const listed = guest();
  prompt(listed, "hello");
  await listed.event("done");
  assert.deepEqual(await listed.agent.ask({ type: "name" }), { type: "name", title: "Listed name" });
  const none = guest("untitled", { untitled: "^New session" });
  prompt(none, "> quoted\nhello there");
  await none.event("done");
  await assert.rejects(none.agent.ask({ type: "name" }), /no name/);
  assert.equal((await none.agent.ask({ type: "state" })).title, "hello there");
});

test("pictures go along, and so does the reason of an end that is none", async () => {
  const g = guest("tired");
  prompt(g, "look", { images: [{ media_type: "image/png", data: "AA==" }] });
  assert.equal((await g.event("done")).stopReason, "max_turns");
  assert.equal(g.said(), "You said: look and 1 picture");
  assert.equal(g.events("user")[0].content[1].source.data, "AA==");
});

test("without a sign-in it says so, the message can go out again, and works once there is one", async () => {
  const g = guest("unsigned");
  await assert.rejects(g.agent.ask({ type: "state" }), /^Error: Fake: not signed in$/);
  prompt(g, "hello");
  const line = await g.until((l) => l.kind === "reply" && l.type === "error");
  assert.equal(line.body.message, "Fake: not signed in");
  assert.deepEqual(g.events(), []);
  fs.writeFileSync(path.join(home, "signed"), "");
  prompt(g, "hello");
  await g.event("done");
  assert.equal(g.said(), "You said: hello");
});

test("a failure is told, and so is the end of the program", async () => {
  const g = guest();
  prompt(g, "break");
  assert.equal((await g.event("failure")).message, "the service said no");
  prompt(g, "crash");
  assert.equal(await g.end, "it fell over");
  await assert.rejects(g.agent.ask({ type: "state" }), /it fell over/);
});

test("what it wants from this app it has to do itself", async () => {
  const g = guest();
  prompt(g, "unknown");
  await g.event("done");
  assert.match(g.said(), /-32601/);
});

test("one that speaks another version of the protocol is not talked to", async () => {
  await assert.rejects(guest("newer").agent.ask({ type: "state" }), /another version of the protocol/);
});

test("a name that it told by itself is not taken back by its list", async () => {
  const g = guest();
  prompt(g, "called");
  await g.event("done");
  assert.deepEqual(await g.agent.ask({ type: "name" }), { type: "name", title: "A name of its own" });
});
