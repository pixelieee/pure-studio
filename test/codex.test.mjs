// Codex, seen as the window sees it: a stand-in for its app server, no real one.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { bare, sides } from "../src/main/codex/items.ts";
import { CodexSpeech } from "../src/main/codex/speech.ts";
import { MAKERS } from "../src/main/makers/records.ts";
import { clean } from "./clean.mjs";
import { guestOf, outer, prompt } from "./guest-of.mjs";

const fake = path.join(import.meta.dirname, "fake-codex.mjs");
// As the system writes it: the program is told, and tells, its folder by that name.
const home = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "codex-")));
const open = new Set();
after(async () => {
  await Promise.all([...open].map((g) => g.stop()));
  clean(home);
});
const { modes } = MAKERS.find((m) => m.id === "codex");

function codex(like = "") {
  const start = { command: process.execPath, args: [fake], env: { ...outer, FAKE_CODEX: like, FAKE_CODEX_HOME: home } };
  const g = guestOf({ id: "codex", name: "Codex", start, speak: (at, to) => new CodexSpeech(at, to), modes }, home);
  open.add(g.agent);
  void g.end.then(() => open.delete(g.agent));
  return g;
}

test("it begins by asking, and says what can be chosen", async () => {
  const { agent } = codex();
  const state = await agent.ask({ type: "state" });
  assert.deepEqual(
    [state.mode, state.guest.modes, state.model, state.guest.modelName, state.effort],
    ["ask", ["ask", "auto"], "m-1", "Model 1", "high"],
  );
  assert.deepEqual((await agent.ask({ type: "models" })).models, [
    { provider: "Codex", id: "m-1", name: "Model 1", efforts: ["low", "high"] },
    { provider: "Codex", id: "m-2", name: "Model 2" },
  ]);
});

test("each turn says who is asked and what the sandbox lets through, and what the user chose", async () => {
  const g = codex();
  const sent = async () => {
    g.heard.length = 0;
    prompt(g, "settings");
    await g.event("done");
    return JSON.parse(g.said());
  };
  const asking = { approvalPolicy: "untrusted", approvalsReviewer: "user", sandboxPolicy: { type: "readOnly", networkAccess: false } };
  assert.deepEqual(await sent(), asking);
  const state = await g.agent.ask({ type: "set", model: "Codex/m-2" });
  assert.deepEqual([state.model, state.effort], ["m-2", "low"]);
  assert.deepEqual(await sent(), { model: "m-2", effort: "low", ...asking });
  assert.equal((await g.agent.ask({ type: "set", mode: "auto" })).mode, "auto");
  assert.deepEqual(await sent(), {
    model: "m-2",
    effort: "low",
    approvalPolicy: "never",
    approvalsReviewer: "user",
    sandboxPolicy: { type: "dangerFullAccess" },
  });
  await assert.rejects(g.agent.ask({ type: "set", mode: "plan" }), /no such mode/);
});

test("one that can't be made to ask is not begun, and settings that are none of ours count as the widest", async () => {
  await assert.rejects(codex("ruled").agent.ask({ type: "state" }), /can not be made to ask/);
  const g = codex();
  prompt(g, "drift");
  await g.event("done");
  assert.equal((await g.agent.ask({ type: "state" })).mode, "auto");
});

test("its thoughts, plan, commands, changes and words come as those of pure", async () => {
  const g = codex();
  prompt(g, "work");
  await g.event("done");
  assert.equal(g.events("thinking")[0].delta, "Where is it?");
  assert.deepEqual(
    g.events("tool_call").map((e) => [e.name, e.input]),
    [
      [
        "checklist",
        {
          steps: [
            { text: "Read it", status: "done" },
            { text: "Change it", status: "active" },
            { text: "Test it", status: "pending" },
          ],
        },
      ],
      ["shell", { command: "Get-Content a.ts" }],
      ["edit", { path: "src/a.ts", edits: [{ old_text: "// a\nconst a = 1;\n// b\n", new_text: "// a\nconst a = 2;\n// b\n" }] }],
      ["write", { path: "src/b.ts", content: "export {};\n" }],
    ],
  );
  assert.deepEqual(
    g.events("tool_result").map((e) => [e.name, e.output, e.isError]),
    [
      ["shell", "const a = 1;", false],
      ["edit", "", false],
      ["write", "", false],
    ],
  );
  assert.equal(g.said(), "Done.\n\nAnything else?");
  const state = await g.agent.ask({ type: "state" });
  assert.deepEqual([state.contextWindow, state.stats.context, state.title], [100000, 5000, "work"]);
});

test("a command waits for the user, who gets only the ways that it takes for this one", async () => {
  const g = codex();
  prompt(g, "run");
  const ask = await g.event("approval_request");
  assert.deepEqual([ask.name, ask.permission, ask.input], ["shell", "exec", { command: "npm test" }]);
  assert.deepEqual(ask.ways, { once: true, more: [] });
  g.agent.send({ type: "approve", id: ask.id, allow: true, way: "acceptForSession" });
  await g.event("done");
  assert.equal(g.said(), "Chosen: decline");
  g.heard.length = 0;
  prompt(g, "run often elsewhere");
  const again = await g.event("approval_request");
  assert.deepEqual(again.input, { command: "npm test", cwd: "/elsewhere" });
  assert.deepEqual(again.ways, { once: true, more: [{ id: "acceptForSession", lasts: "session" }] });
  g.agent.send({ type: "approve", id: again.id, allow: true });
  await g.event("done");
  assert.equal(g.said(), "Chosen: accept");
  assert.equal(g.events("tool_result")[0].output, "12 passed");
  g.heard.length = 0;
  prompt(g, "run for a helper");
  const other = await g.event("approval_request");
  assert.equal(other.input.command, "npm test");
  g.agent.send({ type: "interrupt" });
  assert.equal((await g.event("done")).stopReason, "interrupted");
});

test("a change is asked about with its lines, more access and the tool of a server with what they are for", async () => {
  const g = codex();
  const asked = async (words, answer) => {
    g.heard.length = 0;
    prompt(g, words);
    const { name, permission, input, reason, ways, id } = await g.event("approval_request");
    g.agent.send({ type: "approve", id, ...answer });
    await g.event("done");
    return { name, permission, input, reason, ways, said: g.said() };
  };
  const session = { id: "acceptForSession", lasts: "session" };
  assert.deepEqual(await asked("change", { allow: true, way: "acceptForSession" }), {
    name: "edit",
    permission: "write",
    input: { path: "src/a.ts", edits: [{ old_text: "one\n", new_text: "two\n" }] },
    reason: "It is read-only",
    ways: { once: true, more: [session] },
    said: "Chosen: acceptForSession",
  });
  const more = await asked("more", { allow: true });
  assert.deepEqual([more.permission, more.input.name, more.input.network], ["other", "To load it", { enabled: true }]);
  assert.deepEqual(more.ways, {
    once: false,
    more: [
      { id: "turn", lasts: "turn" },
      { id: "session", lasts: "session" },
    ],
  });
  assert.equal(more.said, 'Chosen: {"permissions":{},"scope":"turn"}', "a plain yes is none where there is no once");
  assert.match((await asked("more", { allow: true, way: "turn" })).said, /"enabled":true.*"scope":"turn"/);
  const tool = await asked("server", { allow: true });
  assert.deepEqual([tool.name, tool.input, tool.said], ["mcp__small__touch", { path: "a.txt" }, "Chosen: accept"]);
  assert.deepEqual([g.events("tool_call").length, g.events("tool_result").map((e) => e.output)], [1, ["written"]]);
  g.heard.length = 0;
  prompt(g, "server form");
  await g.event("done");
  assert.equal(g.said(), "Chosen: cancel", "nothing is filled in for the user");
});

test("it is never given a token, whatever it asks for", async () => {
  const g = codex();
  prompt(g, "unknown");
  await g.event("done");
  assert.match(g.said(), /unknown method/);
});

test("stopping ends the turn, and a conversation goes on after the program was closed", async () => {
  const g = codex();
  prompt(g, "wait");
  await g.event("tool_call");
  g.agent.send({ type: "interrupt" });
  assert.equal((await g.event("done")).stopReason, "interrupted");
  prompt(g, "work");
  await g.event("done", (e) => e.stopReason === "end_turn");
  await g.agent.ask({ type: "set", mode: "auto" });
  const { session } = await g.agent.ask({ type: "state" });
  await g.agent.stop();
  const h = codex();
  const { state, events } = await h.agent.ask({ type: "open", id: session });
  assert.deepEqual([state.mode, state.title, state.session], ["ask", "wait", session]);
  assert.deepEqual(
    events.map((e) => (e.type === "user" ? e.content : e.type === "text" ? e.delta : e.type)),
    [
      ...["wait", "done", "work", "thinking"],
      ...["tool_call", "tool_result"],
      ...["tool_call", "tool_call", "tool_result", "tool_result"],
      "Done.",
      "\n\nAnything else?",
      "done",
    ],
  );
  prompt(h, "hello");
  await h.event("done");
  assert.equal(h.said(), "You said: hello");
  await assert.rejects(codex().agent.ask({ type: "open", id: "codex:nobody" }), /does not have this conversation any more/);
});

test("without a sign-in it says so before the message goes, and works once there is one", async () => {
  const g = codex("unsigned");
  await assert.rejects(g.agent.ask({ type: "state" }), /^Error: Codex: not signed in$/);
  prompt(g, "hello");
  assert.equal((await g.until((l) => l.type === "error")).body.message, "Codex: not signed in");
  fs.writeFileSync(path.join(home, "codex-signed"), "");
  prompt(g, "hello");
  await g.event("done");
  prompt(g, "expired");
  assert.equal((await g.event("failure")).message, "Codex: not signed in");
  assert.doesNotMatch(JSON.stringify(g.heard), /somebody@example\.com/);
});

test("its own name for it is taken, a failure is told, and so is the end of the program", async () => {
  const g = codex();
  prompt(g, "called", { images: [{ media_type: "image/png", data: "AAAA" }] });
  await g.event("done");
  assert.match(g.said(), /\[image data:image\/png;base64,/);
  assert.equal((await g.agent.ask({ type: "name" })).title, "A name of its own");
  prompt(g, "break");
  assert.equal((await g.event("failure")).message, "the service said no");
  prompt(g, "crash");
  assert.equal(await g.end, "it fell over");
});

test("a command is shown without the shell that it is given to, where that is certain", () => {
  for (const [whole, inner] of [
    [`"C:\\Windows\\System32\\powershell.exe" -Command 'echo a > b'`, "echo a > b"],
    [`"C:\\Windows\\System32\\powershell.exe" -Command Get-ChildItem`, "Get-ChildItem"],
    [`/bin/bash -lc "echo 'a' \\"b\\" \\$c"`, `echo 'a' "b" $c`],
    [`/bin/zsh -lc 'a'"'"'b'`, "a'b"],
    // More than one word is not understood, and stays as it is.
    [`/bin/bash -lc ls -la`, `/bin/bash -lc ls -la`],
    [`bash -lc 'ls`, `bash -lc 'ls`],
    ["git status", "git status"],
  ])
    assert.equal(bare(whole), inner);
});

test("of a difference both sides are shown, and that something lies between its places", () => {
  assert.deepEqual(sides("--- a\n+++ b\n@@ -1 +1 @@\n-a\n+b\n@@ -9,2 +9 @@\n c\n-d\n\\ No newline at end of file"), {
    old: "a\n…\nc\nd",
    now: "b\n…\nc",
  });
});
