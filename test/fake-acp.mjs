// Stands in for the agent of another maker: speaks the Agent Client Protocol, version 1, over standard input and output,
// with replies chosen by the words of the prompt. Its commands say how it stands and "sign in".
// FAKE_ACP, or a first argument `--like=`: words for what this one is like. FAKE_ACP_HOME: a folder where it keeps its
// conversations and the sign-in.
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

const args = process.argv.slice(2);
const words = args[0]?.startsWith("--like=") ? args.shift().slice("--like=".length) : (process.env.FAKE_ACP ?? "");
const like = new Set(words.split(" "));
const home = process.env.FAKE_ACP_HOME;
const signed = home && path.join(home, "signed");
const isSigned = () => !like.has("unsigned") || (!!signed && fs.existsSync(signed));
const [command] = args;

if (command === "--version") {
  console.log("fake-agent 1.2.3 (stand-in)");
  process.exit(0);
}
if (command === "status") {
  // As the real ones do, it says more than is asked: this must not be seen anywhere.
  console.log(isSigned() ? "Signed in as somebody@example.com" : "Not signed in");
  process.exit(isSigned() ? 0 : 1);
}
if (command === "logout") {
  if (like.has("stays")) process.exit(3);
  fs.rmSync(signed, { force: true });
  process.exit(0);
}
if (command === "login") {
  fs.writeFileSync(signed, "");
  process.exit(0);
}

const out = (m) => process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", ...m })}\n`);
const update = (sessionId, update) => out({ method: "session/update", params: { sessionId, update } });
let next = 1;
const waiting = new Map();
const ask = (method, params) =>
  new Promise((resolve) => {
    waiting.set(next, resolve);
    out({ id: next++, method, params });
  });

const now = { model: "m-1", think: "high", mode: like.has("loose") || like.has("bold") ? "auto" : "default" };
const options = () => [
  {
    id: "model",
    name: "Model",
    category: "model",
    type: "select",
    currentValue: now.model,
    options: [{ group: "all", name: "All", options: ["m-1", "vendor/m-2"].map((value) => ({ value, name: `Model ${value.at(-1)}` })) }],
  },
  // Only one of them thinks at several levels, one of which has no name in the window.
  ...(now.model === "m-1"
    ? [
        {
          id: "think",
          name: "Thinking",
          category: "thought_level",
          type: "select",
          currentValue: now.think,
          options: ["odd", "low", "high"].map((value) => ({ value, name: value })),
        },
      ]
    : []),
  {
    id: "mode",
    name: "Mode",
    category: "mode",
    type: "select",
    currentValue: now.mode,
    options: ["default", "plan", "auto", "strange"]
      .filter((m) => m !== "default" || !like.has("bold"))
      .map((value) => ({ value, name: value })),
  },
];
const setup = () =>
  like.has("older")
    ? { modes: { currentModeId: now.mode, availableModes: ["default", "plan", "auto"].map((id) => ({ id, name: id })) } }
    : { configOptions: options() };

/** What was said in each conversation, as updates that can be told again. */
const talks = new Map();
const file = (id) => home && path.join(home, `${id}.json`);
const save = (id) => home && fs.writeFileSync(file(id), JSON.stringify(talks.get(id)));
/** Tell something, and remember it. */
const say = (id, u) => {
  talks.get(id).push(u);
  update(id, u);
};
const text = (t, messageId = "a") => ({ sessionUpdate: "agent_message_chunk", messageId, content: { type: "text", text: t } });

const WAYS = [
  { optionId: "yes", name: "Allow once", kind: "allow_once" },
  { optionId: "session", name: "Allow npm for this session", kind: "allow_always" },
  { optionId: "no", name: "Reject", kind: "reject_once" },
];
/** For the turn that runs: what ends it early. */
let cancel;

async function turn(id, words, prompt) {
  const permission = (toolCall, ways = WAYS) => ask("session/request_permission", { sessionId: id, toolCall, options: ways });
  if (/work/.test(words)) {
    say(id, { sessionUpdate: "agent_thought_chunk", messageId: "t", content: { type: "text", text: "Where is it?" } });
    say(id, {
      sessionUpdate: "plan",
      entries: [
        { content: "Read it", priority: "high", status: "completed" },
        { content: "Change it", priority: "high", status: "in_progress" },
        { content: "Test it", priority: "low", status: "pending" },
      ],
    });
    say(id, { sessionUpdate: "tool_call", toolCallId: "r1", title: "Read a.ts", kind: "read", status: "pending" });
    say(id, { sessionUpdate: "tool_call_update", toolCallId: "r1", status: "in_progress", locations: [{ path: "src/a.ts" }] });
    say(id, {
      sessionUpdate: "tool_call_update",
      toolCallId: "r1",
      status: "completed",
      content: [{ type: "content", content: { type: "text", text: "const a = 1;" } }],
    });
    say(id, { sessionUpdate: "tool_call", toolCallId: "e1", title: "Edit a.ts", kind: "edit", status: "in_progress" });
    const lines = (n) => Array.from({ length: 30 }, (_, i) => (i === 15 ? `const a = ${n};` : `// ${i}`)).join("\n");
    say(id, {
      sessionUpdate: "tool_call_update",
      toolCallId: "e1",
      status: "completed",
      content: [
        { type: "diff", path: "src/a.ts", oldText: lines(1), newText: lines(2) },
        { type: "diff", path: "src/b.ts", oldText: null, newText: "export {};\n" },
      ],
    });
    say(id, text("Done. "));
    say(id, text("It is 2 now."));
    say(id, text("Anything else?", "b"));
    update(id, { sessionUpdate: "usage_update", used: 5000, size: 100000 });
    update(id, { sessionUpdate: "something_new", of: "a later version" });
    return "end_turn";
  }
  if (/run/.test(words)) {
    const { outcome } = await permission({
      toolCallId: "c1",
      title: "`npm test`",
      kind: "execute",
      status: "pending",
      rawInput: { command: "npm test", cwd: "/elsewhere" },
    });
    if (outcome.outcome === "cancelled") return "cancelled";
    const did = outcome.optionId !== "no";
    say(id, {
      sessionUpdate: "tool_call_update",
      toolCallId: "c1",
      status: did ? "completed" : "failed",
      content: [{ type: "content", content: { type: "text", text: did ? "```console\n12 passed\n```" : "refused" } }],
    });
    say(id, text(`Chosen: ${outcome.optionId}`));
    return "end_turn";
  }
  if (/later/.test(words)) {
    // What the call was given it says only after the question.
    const call = { toolCallId: "l1", title: "small_touch", kind: "other", status: "pending", rawInput: {} };
    say(id, { sessionUpdate: "tool_call", ...call });
    const answer = permission(call);
    say(id, { sessionUpdate: "tool_call_update", toolCallId: "l1", status: "in_progress", rawInput: { path: "a.txt" } });
    say(id, text(`Chosen: ${(await answer).outcome.optionId}`));
    return "end_turn";
  }
  if (/change/.test(words)) {
    const { outcome } = await permission({
      toolCallId: "w1",
      title: "a.ts",
      kind: "edit",
      content: [{ type: "diff", path: "src/a.ts", oldText: "one\n", newText: "two\n" }],
    });
    say(id, text(`Chosen: ${outcome.optionId}`));
    return "end_turn";
  }
  if (/elsewhere/.test(words)) {
    await permission({ toolCallId: "e1", title: "read", kind: "read", rawInput: { path: "/elsewhere/a.txt" } });
    await permission({ toolCallId: "e2", title: "webfetch", kind: "fetch", rawInput: { url: "http://a.example/", format: "text" } });
    await permission({ toolCallId: "e3", title: "/elsewhere", kind: "other", rawInput: { filepath: "/elsewhere/a.txt" } });
    return "end_turn";
  }
  if (/strange/.test(words)) {
    // No way to allow it just once, and a kind that nobody has heard of.
    const { outcome } = await permission(
      { toolCallId: "x1", title: "Look into it", kind: "read", rawInput: { path: "a", command: "rm -r b" } },
      [
        { optionId: "ever", name: "Always", kind: "allow_always" },
        { optionId: "odd", name: "Something else", kind: "allow_more" },
      ],
    );
    say(id, text(`Chosen: ${outcome.optionId ?? outcome.outcome}`));
    return "end_turn";
  }
  if (/wait/.test(words)) {
    say(id, { sessionUpdate: "tool_call", toolCallId: "s1", title: "sleep", kind: "execute", status: "in_progress" });
    if (/deaf/.test(words)) await new Promise(() => {});
    await new Promise((stop) => {
      cancel = stop;
    });
    return "cancelled";
  }
  if (/unknown/.test(words)) {
    const answer = await new Promise((resolve) => {
      waiting.set(next, resolve);
      out({ id: next++, method: "fs/read_text_file", params: { sessionId: id, path: "/etc/passwd" } });
    });
    say(id, text(JSON.stringify(answer)));
    return "end_turn";
  }
  if (/drift/.test(words)) {
    now.mode = "strange";
    update(id, { sessionUpdate: "config_option_update", configOptions: options() });
    return "end_turn";
  }
  if (/called/.test(words)) update(id, { sessionUpdate: "session_info_update", title: "A name of its own" });
  if (/environment/.test(words)) {
    const told = Object.keys(process.env).filter((k) => /key|token|pure|electron|maker/i.test(k));
    say(id, text(told.join() || "clean"));
    return "end_turn";
  }
  if (/break/.test(words)) throw Object.assign(new Error("the service said no"), { code: -32603 });
  if (/crash/.test(words)) {
    process.stderr.write("\u001b[31mit fell over\u001b[0m\n");
    process.exit(3);
  }
  const pictures = prompt.filter((b) => b.type === "image").length;
  say(id, text(`You said: ${words}${pictures ? ` and ${pictures} picture` : ""}`));
  return like.has("tired") ? "max_turn_requests" : "end_turn";
}

const refuse = (code, message) => Object.assign(new Error(message), { code });
const known = (id) => {
  if (!talks.has(id)) throw refuse(-32002, "no such session");
};
const METHODS = {
  initialize: ({ clientInfo, clientCapabilities }) => {
    if (clientInfo?.name !== "pure-studio" || Object.keys(clientCapabilities).length) throw refuse(-32602, "who is that?");
    return {
      protocolVersion: like.has("newer") ? 2 : 1,
      agentCapabilities: {
        ...(!like.has("forgets") && { loadSession: true }),
        promptCapabilities: { image: !like.has("blind") },
        sessionCapabilities: { list: like.has("listless") ? null : {} },
      },
      authMethods: [{ id: "browser", name: "Log in" }],
    };
  },
  authenticate: ({ methodId }) => {
    if (methodId !== "browser") throw refuse(-32602, "no such method");
    fs.writeFileSync(signed, "");
    return {};
  },
  "session/new": () => {
    if (!isSigned()) throw refuse(-32000, "Authentication required");
    const id = randomUUID();
    talks.set(id, []);
    return { sessionId: id, ...setup() };
  },
  "session/load": ({ sessionId }) => {
    if (!home || !fs.existsSync(file(sessionId))) throw refuse(-32002, "no such session");
    talks.set(sessionId, JSON.parse(fs.readFileSync(file(sessionId), "utf8")));
    for (const u of talks.get(sessionId)) update(sessionId, u);
    return setup();
  },
  "session/list": () => ({
    sessions: [...talks].map(([sessionId]) => ({
      sessionId,
      cwd: process.cwd(),
      title: like.has("untitled") ? "New session - 1" : "Listed name",
    })),
  }),
  "session/set_config_option": ({ sessionId, configId, value }) => {
    known(sessionId);
    now[configId] = value;
    return { configOptions: options() };
  },
  "session/set_mode": ({ sessionId, modeId }) => {
    known(sessionId);
    now.mode = modeId;
    return {};
  },
  "session/prompt": async ({ sessionId, prompt }) => {
    known(sessionId);
    if (!isSigned()) throw refuse(-32000, "Authentication required");
    const words = prompt.map((b) => b.text ?? "").join("");
    talks.get(sessionId).push({ sessionUpdate: "user_message_chunk", content: { type: "text", text: words } });
    // As opencode does with a command that it does not have.
    const stopReason = words.trim().startsWith("/") ? "end_turn" : await turn(sessionId, words, prompt);
    save(sessionId);
    return { stopReason };
  },
};

readline.createInterface({ input: process.stdin }).on("line", async (line) => {
  const m = JSON.parse(line);
  if (m.method === undefined) {
    waiting.get(m.id)?.(m.result ?? m.error);
    waiting.delete(m.id);
    return;
  }
  if (m.id === undefined) {
    if (m.method === "session/cancel") cancel?.();
    return;
  }
  try {
    const method = METHODS[m.method];
    if (!method) throw refuse(-32601, "unknown method");
    out({ id: m.id, result: await method(m.params) });
  } catch (e) {
    out({ id: m.id, error: { code: e.code ?? -32603, message: e.message } });
  }
});
