// Stands in for `codex app-server`: the same protocol over standard input and output, with replies chosen by the words of
// the message. FAKE_CODEX: words for what this one is like. FAKE_CODEX_HOME: a folder where it keeps its conversations.
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

const like = new Set((process.env.FAKE_CODEX ?? "").split(" "));
const home = process.env.FAKE_CODEX_HOME;
const signed = path.join(home, "codex-signed");

const out = (m) => process.stdout.write(`${JSON.stringify(m)}\n`);
let next = 0;
const waiting = new Map();
const ask = (method, params) =>
  new Promise((resolve) => {
    waiting.set(next, resolve);
    out({ id: next++, method, params });
  });

const POLICIES = { "read-only": { type: "readOnly", networkAccess: false }, "danger-full-access": { type: "dangerFullAccess" } };
const now = { model: "m-1", effort: null };
const file = (id) => path.join(home, `codex-${id}.json`);
const threads = new Map();
/** Ends the turn that runs before its time. */
let stop;

const model = (id, name, efforts, effort) => ({
  id,
  model: id,
  displayName: name,
  hidden: false,
  supportedReasoningEfforts: efforts.map((reasoningEffort) => ({ reasoningEffort, description: "" })),
  defaultReasoningEffort: effort,
});
const settings = ({ approvalPolicy, approvalsReviewer, sandbox }) => {
  Object.assign(now, { approvalPolicy, approvalsReviewer, sandbox: POLICIES[sandbox] });
  // A company may not want it so.
  if (like.has("ruled")) now.approvalsReviewer = "auto_review";
};
const entered = (id, turns = []) => ({
  thread: { id, name: null, turns },
  modelProvider: "p",
  model: now.model,
  reasoningEffort: now.effort,
  approvalPolicy: now.approvalPolicy,
  approvalsReviewer: now.approvalsReviewer,
  sandbox: now.sandbox,
});

async function turn(threadId, turnId, words) {
  const at = { threadId, turnId };
  const all = threads.get(threadId).at(-1).items;
  const started = (item) => out({ method: "item/started", params: { ...at, item } });
  const completed = (item) => {
    all.push(item);
    out({ method: "item/completed", params: { ...at, item } });
  };
  const say = (text, id = randomUUID()) => {
    for (const delta of text.split(/(?<= )/)) out({ method: "item/agentMessage/delta", params: { ...at, itemId: id, delta } });
    completed({ type: "agentMessage", id, text });
  };
  const command = (id, line, more = {}) => ({
    type: "commandExecution",
    id,
    command: `"C:\\Windows\\powershell.exe" -Command '${line}'`,
    cwd: process.cwd(),
    status: "inProgress",
    aggregatedOutput: null,
    ...more,
  });
  const change = (path, kind, diff) => ({ path, kind: { type: kind }, diff });
  if (words.startsWith("{")) {
    say(words);
    return "completed";
  }
  if (/work/.test(words)) {
    out({ method: "item/reasoning/summaryTextDelta", params: { ...at, itemId: "t", summaryIndex: 0, delta: "Where is it?" } });
    completed({ type: "reasoning", id: "t", summary: ["Where is it?"], content: [] });
    const plan = [
      { step: "Read it", status: "completed" },
      { step: "Change it", status: "inProgress" },
      { step: "Test it", status: "pending" },
    ];
    out({ method: "turn/plan/updated", params: { ...at, explanation: null, plan } });
    started(command("r1", "Get-Content a.ts"));
    completed(command("r1", "Get-Content a.ts", { status: "completed", aggregatedOutput: "const a = 1;" }));
    const changes = [
      change("src/a.ts", "update", "@@ -1,3 +1,3 @@\n // a\n-const a = 1;\n+const a = 2;\n // b\n"),
      change("src/b.ts", "add", "export {};\n"),
    ];
    started({ type: "fileChange", id: "e1", changes, status: "inProgress" });
    completed({ type: "fileChange", id: "e1", changes, status: "completed" });
    completed({ type: "agentMessage", id: "a", text: "Done." });
    say("Anything else?", "b");
    // What a helper says is not the conversation.
    out({ method: "item/agentMessage/delta", params: { threadId: "another", turnId: "x", itemId: "y", delta: "Not this." } });
    out({
      method: "thread/tokenUsage/updated",
      params: { ...at, tokenUsage: { last: { totalTokens: 5000 }, total: { totalTokens: 9000 }, modelContextWindow: 100000 } },
    });
    return "completed";
  }
  if (/run/.test(words)) {
    const it = command("c1", "npm test");
    started(it);
    const { decision } = await ask("item/commandExecution/requestApproval", {
      ...at,
      ...(/helper/.test(words) && { threadId: "another" }),
      kind: "command",
      itemId: "c1",
      command: it.command,
      cwd: /elsewhere/.test(words) ? "/elsewhere" : it.cwd,
      reason: null,
      availableDecisions: ["accept", ...(/often/.test(words) ? ["acceptForSession"] : []), { acceptWithExecpolicyAmendment: {} }, "cancel"],
    });
    if (decision === "cancel") return "interrupted";
    const did = decision !== "decline";
    completed({ ...it, status: did ? "completed" : "declined", aggregatedOutput: did ? "12 passed" : null });
    say(`Chosen: ${decision}`);
    return "completed";
  }
  if (/change/.test(words)) {
    started({ type: "fileChange", id: "w1", changes: [change("src/a.ts", "update", "@@ -1 +1 @@\n-one\n+two\n")], status: "inProgress" });
    const { decision } = await ask("item/fileChange/requestApproval", { ...at, itemId: "w1", reason: "It is read-only", grantRoot: null });
    say(`Chosen: ${decision}`);
    return "completed";
  }
  if (/more/.test(words)) {
    const permissions = { network: { enabled: true }, fileSystem: null };
    const answer = await ask("item/permissions/requestApproval", {
      ...at,
      itemId: "p1",
      reason: "To load it",
      cwd: process.cwd(),
      permissions,
    });
    say(`Chosen: ${JSON.stringify(answer)}`);
    return "completed";
  }
  if (/server/.test(words)) {
    const tool = { type: "mcpToolCall", id: "m1", server: "small", tool: "touch", arguments: { path: "a.txt" }, status: "inProgress" };
    started(tool);
    const form = /form/.test(words) ? { name: { type: "string" } } : {};
    const { action } = await ask("mcpServer/elicitation/request", {
      ...at,
      serverName: "small",
      mode: "form",
      message: "Allow it?",
      requestedSchema: { type: "object", properties: form },
      _meta: { codex_approval_kind: "mcp_tool_call", tool_name: "touch", tool_params: { path: "a.txt" } },
    });
    completed({ ...tool, status: "completed", result: { content: [{ type: "text", text: "written" }] } });
    say(`Chosen: ${action}`);
    return "completed";
  }
  if (/wait/.test(words)) {
    started(command("s1", "sleep"));
    await new Promise((resolve) => {
      stop = resolve;
    });
    return "interrupted";
  }
  if (/unknown/.test(words)) {
    say(JSON.stringify(await ask("account/chatgptAuthTokens/refresh", { reason: "unauthorized" })));
    return "completed";
  }
  if (/drift/.test(words)) {
    const threadSettings = {
      model: "m-1",
      effort: "low",
      approvalPolicy: "on-request",
      approvalsReviewer: "user",
      sandboxPolicy: now.sandbox,
    };
    out({ method: "thread/settings/updated", params: { threadId, threadSettings } });
    return "completed";
  }
  if (/called/.test(words)) out({ method: "thread/name/updated", params: { threadId, threadName: "A name of its own" } });
  if (/break/.test(words)) throw { message: "the service said no", codexErrorInfo: "serverOverloaded" };
  if (/expired/.test(words)) throw { message: "401", codexErrorInfo: "unauthorized" };
  if (/crash/.test(words)) {
    process.stderr.write("it fell over\n");
    process.exit(3);
  }
  say(`You said: ${words}`);
  return "completed";
}

const refuse = (message, code = -32600) => Object.assign(new Error(message), { code });
const METHODS = {
  initialize: ({ clientInfo }) => {
    if (clientInfo?.name !== "pure-studio") throw refuse("who is that?");
    return { userAgent: "fake", codexHome: home, platformFamily: "", platformOs: "" };
  },
  "account/read": () => ({
    account: like.has("unsigned") && !fs.existsSync(signed) ? null : { type: "chatgpt", email: "somebody@example.com" },
    requiresOpenaiAuth: true,
  }),
  "model/list": ({ modelProvider }) => {
    if (modelProvider !== "p") throw refuse("whose?");
    return { data: [model("m-1", "Model 1", ["low", "odd", "high"], "high"), model("m-2", "Model 2", ["low"], "low")], nextCursor: null };
  },
  "thread/start": (p) => {
    settings(p);
    const id = randomUUID();
    threads.set(id, []);
    return entered(id);
  },
  "thread/resume": (p) => {
    if (!fs.existsSync(file(p.threadId))) throw refuse(`no rollout found for thread id ${p.threadId}`);
    settings(p);
    threads.set(p.threadId, JSON.parse(fs.readFileSync(file(p.threadId), "utf8")));
    return entered(p.threadId, threads.get(p.threadId));
  },
  "thread/read": ({ threadId }) => ({ thread: { id: threadId, name: null } }),
  "turn/start": ({ threadId, input, model, effort, approvalPolicy, approvalsReviewer, sandboxPolicy }) => {
    const words = input.map((i) => i.text ?? `[${i.type} ${i.url.slice(0, 22)}]`).join(" ");
    const id = randomUUID();
    threads.get(threadId).push({ id, items: [{ type: "userMessage", id: randomUUID(), content: input }] });
    const told = words.includes("settings") ? JSON.stringify({ model, effort, approvalPolicy, approvalsReviewer, sandboxPolicy }) : words;
    const end = (status, error = null) => {
      fs.writeFileSync(file(threadId), JSON.stringify(threads.get(threadId)));
      out({ method: "turn/completed", params: { threadId, turn: { id, items: [], status, error } } });
    };
    setImmediate(() =>
      turn(threadId, id, told).then(
        (status) => end(status),
        (error) => end("failed", error),
      ),
    );
    return { turn: { id, items: [], status: "inProgress", error: null } };
  },
  "turn/interrupt": () => {
    stop?.();
    return {};
  },
};

let greeted = false;
readline
  .createInterface({ input: process.stdin })
  .on("line", (line) => {
    const m = JSON.parse(line);
    if (m.method === undefined) {
      waiting.get(m.id)?.(m.result ?? m.error);
      waiting.delete(m.id);
      return;
    }
    if (m.method === "initialized") greeted = true;
    if (m.id === undefined) return;
    try {
      const method = METHODS[m.method];
      if (!method) throw refuse("unknown method", -32601);
      if (!greeted && m.method !== "initialize") throw refuse("Not initialized");
      out({ id: m.id, result: method(m.params) });
    } catch (e) {
      out({ id: m.id, error: { code: e.code ?? -32603, message: e.message } });
    }
  })
  .on("close", () => process.exit(0));
