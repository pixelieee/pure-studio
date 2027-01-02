// Stands in for `pure --rpc` in tests: speaks its lines, with replies chosen by the words of the prompt.
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { browse } from "./fake-browser.mjs";
import { besides, commandIn } from "./fake-commands.mjs";
import { aboutConfig } from "./fake-config.mjs";
import { aboutMemory, keep, remembers, suggest } from "./fake-memory.mjs";
import { workIn } from "./fake-programs.mjs";
import { copied, kept, one, steps, swarm } from "./fake-swarm.mjs";

// The whole text of a file of which two lines are other than before.
const PLAN = "> Draft\n\n# 发布计划\n\n先构建，再试用。\n";
const REWRITTEN = Array.from({ length: 40 }, (_, i) => (i === 9 ? "line 9, new" : `line ${i}`)).join("\n") + "\nand one more\n";

// With FAKE_OLD it is a pure from before the checklist and `aside`, and servers of the one who starts it.
const old = !!process.env.FAKE_OLD;
// As pure does, it names the first that it doesn't know.
const unknown = old && process.argv.find((a) => ["--checklist", "--mcp-config"].includes(a));
if (unknown) {
  process.stderr.write(`pure: Unknown option '${unknown}'\n`);
  process.exit(2);
}
const out = (v) => process.stdout.write(`${JSON.stringify(v)}\n`);
let asked = 0;
let renamed = false;
let answerName;
const say = (event, agent = "agent") => out({ seq: 0, agent, time: Date.now(), event });
// While the file FAKE_DEAD is there it does not come up, as when pure was removed.
if (process.env.FAKE_DEAD && fs.existsSync(process.env.FAKE_DEAD)) {
  process.stderr.write("node:internal/modules/cjs/loader:1587\n  throw err;\n\nError: Cannot find module 'pure'\n");
  process.exit(1);
}
// With FAKE_HOLD it reads nothing before this file is there.
while (process.env.FAKE_HOLD && !fs.existsSync(process.env.FAKE_HOLD)) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
// With FAKE_THERE, a file, it writes down where it was started.
if (process.env.FAKE_THERE) fs.appendFileSync(process.env.FAKE_THERE, `${process.cwd()}\n`);
// With FAKE_SLOW it takes so many ms until it reads its first line.
if (process.env.FAKE_SLOW) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(process.env.FAKE_SLOW));

const state = {
  type: "state",
  provider: "fake",
  model: "fake-1",
  effort: "medium",
  mode: "ask",
  // There from the start, as in pure; it is saved with the first message. Not the process id: the system uses those again.
  session: randomUUID(),
  title: "",
  // With FAKE_UNLISTED it is not known before the model lists are read, as in pure.
  contextWindow: process.env.FAKE_UNLISTED ? null : 200000,
  stats: { tasks: 0, turns: 0, input: 0, output: 0, cacheRead: 0, context: 0 },
  ...(!old && { swarm: false }),
};
const sessions = [{ id: "s1", cwd: process.cwd(), title: "整理导入顺序", model: "fake-1", updated: Date.now() - 7_200_000 }];
/** A long conversation, for the tests that need one. */
if (process.env.FAKE_LONG)
  sessions.push({ id: "s2", cwd: process.cwd(), title: "一段很长的对话", model: "fake-1", updated: Date.now() - 9_000_000 });
/** A conversation that had a swarm, for the test that opens it. */
const KEPT = "分步做的 swarm";
if (process.env.FAKE_KEPT) sessions.push({ id: "s3", cwd: process.cwd(), title: KEPT, model: "fake-1", updated: Date.now() - 9_000_000 });
/** What was asked and answered in a saved conversation, turn by turn. */
const saidIn = ({ id, title }) =>
  id !== "s2"
    ? [[title, "整理好了。"]]
    : Array.from({ length: 40 }, (_, i) => [
        `问题 ${i}`,
        `${"说明一下。\n\n".repeat(6)}${i === 7 ? "The JSON **parser** stops at the first comma." : "好了。"}`,
      ]);
// Where "saved" tasks go: a folder that the test names, one file each.
const store = process.argv.includes("--save") && process.env.FAKE_STORE;
if (store)
  for (const f of fs.readdirSync(store).filter((f) => f.endsWith(".json")))
    sessions.push(JSON.parse(fs.readFileSync(path.join(store, f), "utf8")));
const elsewhere = [{ id: "e1", cwd: "elsewhere", title: "别处的任务", model: "fake-1", updated: Date.now() - 86_400_000 }];
sessions.sort((a, b) => b.updated - a.updated); // the latest first, as pure lists them
const usage = { inputTokens: 1, outputTokens: 1 };
// With FAKE_KEYS, a file, there is no provider until one is set up; the file is where the key "is kept". While it says
// only "later" the usual one is there.
const keys = process.env.FAKE_KEYS;
let own = "";
/** The key that was given last. */
let key = "";
if (keys && !fs.existsSync(keys)) Object.assign(state, { provider: null, model: null });
else if (keys && fs.readFileSync(keys, "utf8") !== "later") Object.assign(state, { provider: "openai", model: "gpt" });
// With FAKE_PROBLEM the service that was chosen can't be used, for that reason, until one is set up.
/** As a service with everybody's models has them. */
const MANY = [
  "claude-opus-5-6",
  "claude-sonnet-5-6",
  "gpt-5.2",
  "deepseek-v4.1-flash",
  "kimi-k3",
  "glm-5.4",
  "qwen4-max",
  "gpt-5.2-2026-11-20",
].map((id, i) => ({ provider: "fake", id, efforts: i % 2 ? [] : ["low", "medium", "high", "xhigh", "max"], created: 1_790_000_000 + i }));
const problem = keys && fs.existsSync(keys) ? "" : process.env.FAKE_PROBLEM;
if (problem) Object.assign(state, { provider: null, model: null, problem });
let running = false;
/** What a conversation is compacted into. */
const SUMMARY = [
  "## Goal\n让购物车的合计按优惠后的价格计算，并保留两位小数。",
  "## Constraints & Preferences\n- 不改动 `src/cart.mjs` 的导出名称\n- 提交前运行 `npm test`",
  "## Progress\n### Done\n- 已读 `src/cart.mjs` 与 `test/cart.test.mjs`\n### In Progress\n- 正在处理折扣为 0 的情况",
  "## Next Steps\n1. 补一条折扣为 0 的测试\n2. 运行全部测试",
].join("\n\n");
let giveUp; // ends the summary that is being written, when the user stops it
let late = false; // it does not hear the first time that it is to stop
let after; // what an answer goes on to
let rest = null; // tells the end of an answer that was begun
const unread = []; // what was written to a worker that it has not read
let turn; // names the one that uses programs

const text = (words) => {
  for (const delta of words.match(/[\s\S]{1,12}/g)) say({ type: "text", delta });
};
const done = (stopReason = "end_turn") => {
  running = false;
  say({ type: "done", stopReason, usage });
};
const list = (id, ...steps) => {
  say({ type: "tool_call", id, name: "checklist", input: { steps: steps.map(([text, status]) => ({ text, status })) } });
  say({ type: "tool_result", id, name: "checklist", output: "Shown.", isError: false });
};

function save() {
  const meta = { id: state.session, cwd: process.cwd(), title: state.title, model: `fake/${state.model}`, updated: Date.now() };
  if (!store) return;
  // It appears whole: another one that starts now reads every file of the folder.
  const place = path.join(store, `${meta.id}.json`);
  const draft = `${place}.${process.pid}`;
  fs.writeFileSync(draft, JSON.stringify(meta));
  fs.renameSync(draft, place);
}

/** An agent that can only read is given changes: it finds a problem in each line that says BUG, by what follows there. */
function look(content) {
  running = true;
  say({ type: "user", content });
  if (content.includes("HOLD")) return say({ type: "tool_call", id: "r1", name: "read", input: { path: "src/list.txt" } });
  let path = "";
  const found = [];
  for (const line of content.split("\n")) {
    path = /^### (\S+)/.exec(line)?.[1] ?? path;
    const [, at, comment] = /^(\d+)\t[+ ] .*BUG (.+)$/.exec(line) ?? [];
    if (at) found.push({ path, line: Number(at), comment });
  }
  text(content.includes("GARBLE") ? "看起来不错。" : `看完了：\n\`\`\`json\n${JSON.stringify(found, null, 1)}\n\`\`\``);
  done();
}

/** The pictures of a message, as the model gets them. */
const blocks = (images = []) => images.map(({ media_type, data }) => ({ type: "image", source: { type: "base64", media_type, data } }));

function prompt(content, images = []) {
  // It takes this in with its next step, which does not come.
  if (running && content.includes("held")) return;
  if (process.argv.includes("--tools")) return look(content);
  // It is gone before it took the message in, once: with a store it can tell.
  if (content.includes("too soon") && store && !fs.existsSync(path.join(store, "gone"))) {
    fs.writeFileSync(path.join(store, "gone"), "");
    process.exit(4);
  }
  running = true;
  state.title ||= content.slice(0, 40);
  save();
  const seen = blocks(images);
  say({ type: "user", content: seen.length ? [...seen, ...(content ? [{ type: "text", text: content }] : [])] : content });
  if (content.startsWith("/skill:")) {
    text(`照 ${content.slice("/skill:".length)} 的步骤做完了。`);
    return done();
  }
  const [asked] = /(?<=^|\n\n)browse.*$/s.exec(content) ?? [];
  if (asked && /^(browse|> )/.test(content)) {
    const allowed = () => new Promise((resolve) => (after = resolve));
    return void browse(say, asked, allowed, state.mode === "plan").then(() => {
      text("看过了。");
      done();
    });
  }
  if (content.startsWith("programs")) {
    const mine = Symbol();
    turn = mine;
    const runs = () => running && turn === mine;
    return void workIn(say, content, runs).then(() => {
      if (!runs() || content.startsWith("programs…")) return;
      text("办好了。");
      done();
    });
  }
  // "fill 57": a request that fills 57 % of the context, and a step after it.
  const fill = Number(/fill (\d+)/.exec(content)?.[1] ?? 0);
  if (fill) {
    const context = fill * 2000;
    const { stats: s } = state;
    state.stats = { ...s, input: s.input + context, output: s.output + 950, cacheRead: s.cacheRead + context * 0.8, context };
    say({ type: "tool_call", id: "f", name: "read", input: { path: "src/config.ts" } });
    say({ type: "tool_result", id: "f", name: "read", output: "export const a = 1;", isError: false });
    if (!content.includes("wait")) {
      text("看完了。");
      return done();
    }
  }
  // "自己记 a" remembers it at once, "自己记 a；b" in the place of b, and "自己记 ；b" forgets b. "｜" stands between several.
  if (content.startsWith("beside")) return commandIn(content, { say, out, text, done });
  if (remembers && content.startsWith("自己记")) {
    for (const [i, one] of content.slice(3).trim().split("｜").entries()) {
      const [fresh, replaces] = one.split("；");
      const input = { ...(fresh ? { text: fresh } : {}), ...(replaces ? { replaces } : {}) };
      say({ type: "tool_call", id: `k${i}`, name: "remember", input });
      keep(input);
      say({ type: "tool_result", id: `k${i}`, name: "remember", output: "Saved.", isError: false });
    }
    text("好。");
    return done();
  }
  // "记住 a；b" would have it remember both. With "网页" it has read one before.
  if (remembers && content.startsWith("记住")) {
    const outside = content.includes("网页") ? ["docs.example.com", "mcp:wiki"] : [];
    for (const [i, one] of content.slice("记住".length).trim().split("；").entries()) {
      const level = one.includes("所有项目") ? "global" : "project";
      say({ type: "tool_call", id: `m${i}`, name: "remember", input: { text: one, level } });
      suggest(state.session, one, outside, level);
      say({ type: "tool_result", id: `m${i}`, name: "remember", output: "Suggested, not saved: the user decides.", isError: false });
    }
    text("好，要不要记下由你决定。");
    return done();
  }
  if (content.includes("tests pass")) {
    say({ type: "tool_call", id: "t1", name: "shell", input: { command: "npm test" } });
    say({ type: "tool_result", id: "t1", name: "shell", output: "Exit code: 0\n\nstdout:\n12 passed\n", isError: false });
    text("测试都过了。");
    return done();
  }
  // It ends once this file is there.
  const awaited = /until (\S+)/.exec(content)?.[1];
  if (awaited) {
    const look = setInterval(() => {
      if (!fs.existsSync(awaited)) return;
      clearInterval(look);
      done();
    }, 25);
    return;
  }
  if (content.includes("five looks")) {
    // One picture, each time with another byte after its end.
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    for (const n of [1, 2, 3, 4, 5]) {
      const data = Buffer.from([...Buffer.from(png, "base64"), n]).toString("base64");
      const output = [{ type: "image", source: { type: "base64", media_type: "image/png", data } }];
      say({ type: "tool_call", id: `l${n}`, name: "screenshot", input: { url: "localhost" } });
      say({ type: "tool_result", id: `l${n}`, name: "screenshot", output, isError: false });
    }
    text("看过了。");
    return done();
  }
  if (content.includes("shot")) {
    say({ type: "tool_call", id: "s1", name: "screenshot", input: { url: "localhost" } });
    say({ type: "tool_result", id: "s1", name: "screenshot", output: seen, isError: false });
    text("截好了。");
    return done();
  }
  if (content.includes("crash")) {
    process.stderr.write("out of luck\n");
    process.exit(3);
  }
  // "fail: openai: 401 …" fails with these words.
  if (content.includes("fail")) {
    const message = /fail: (.+)/.exec(content)?.[1] ?? "no such model";
    running = false;
    say({ type: "failure", message });
    out({ type: "error", message, retryable: false });
    return;
  }
  if (content.includes("think")) {
    for (const part of [
      "配置坏了就启动不了。先看它怎么读。\n\n",
      "`load` 里直接 `JSON.parse`，没有保护，坏文件会抛错。\n\n",
      "两种办法：调用的地方各自接住，或者在 `load` 里统一处理。调用的地方有四处，统一处理更省事，也不会漏。\n\n",
      "缺字段的情况也要管：把默认值铺在下面，再盖上读到的值。",
      ...(content.includes("code")
        ? ['\n\n```html\n<div class="layer open">\n  <input placeholder="搜索任务或输入命令…">\n</div>\n```']
        : []),
    ])
      say({ type: "thinking", delta: part });
    return;
  }
  if (content.includes("meanwhile")) {
    // The rest comes once the test has put a file there.
    if (!content.includes("at first silent")) text("我先看一下。");
    const look = () => {
      say({ type: "tool_call", id: "m1", name: "read", input: { path: "a.ts" } });
      say({ type: "tool_result", id: "m1", name: "read", output: "a", isError: false });
    };
    if (content.includes("half")) look();
    const come = () => {
      if (!fs.existsSync("come.txt")) return;
      wait.close();
      if (!content.includes("half")) look();
      for (let i = 0; i < (content.includes("much") ? 60 : 1); i++) text(`后来的第 ${i} 段。\n\n`);
      done();
    };
    const wait = fs.watch(".", come);
    come(); // it may be there already
    return;
  }
  if (content.includes("long")) {
    for (let i = 0; i < 2000; i++) text(`第 ${i} 段：一行 **重点** 和 \`code\`。\n\n`);
    return done();
  }
  // The list is written, and a long file after it in the same reply is not yet.
  // A page of the board that is being written, and then a connection that breaks.
  if (content.includes("slow page")) {
    // With words of its own right before the call no thought or step stands at the end.
    if (content.includes("said")) text("我先画主界面。");
    else say({ type: "thinking", delta: "先想好布局，然后写页面。" });
    const html = Array.from({ length: 40 }, (_, i) => `<p>第 ${i + 1} 段</p>`).join("\n");
    const input = JSON.stringify({ shapes: [{ id: "home", kind: "page", text: "主界面", html }] });
    for (let i = 0; i < input.length; i += 7)
      say({ type: "call_writing", index: 0, name: "mcp__pure_studio_board__board_edit", delta: input.slice(i, i + 7) });
    if (content.includes("breaks")) say({ type: "retry", reason: "retrying (2/11) after cannot connect" });
    // Another try comes through, and the model thinks without a word of it.
    if (content.includes("breaks twice")) {
      say({ type: "retry", reason: "retrying (3/11) after no answer (120 s)" });
      const wait = setInterval(() => {
        if (!fs.existsSync("come.txt")) return;
        clearInterval(wait);
        say({ type: "thinking", delta: "" });
      }, 20);
    }
    return;
  }
  // It makes room in its context first: until the test says so by a file, or in vain.
  if (content.includes("make room")) {
    say({ type: "compaction_start", trigger: "auto", tokens: 160000 });
    const over = (rest) => {
      say({ type: "compaction", trigger: "auto", tokensBefore: 160000, ...rest });
      text("接着做。");
      done();
    };
    if (content.includes("in vain")) return over({ ok: false, error: "the summary was empty" });
    const wait = setInterval(() => {
      if (!fs.existsSync(process.env.FAKE_PACK)) return;
      clearInterval(wait);
      over({ ok: true, summary: SUMMARY, quoted: { kept: 12, left: 3 } });
    }, 20);
    return;
  }
  if (content.includes("still writing"))
    return say({ type: "call_written", name: "checklist", input: { steps: [{ text: "先写页面", status: "active" }] } });
  if (content.startsWith("alive ")) {
    text(`看这里：\n\n\`\`\`live\n${content.slice(6)}`);
    if (content.includes("unfinished")) return;
    text("\n```\n\n就是这样。");
    return done();
  }
  if (content.includes("draw")) {
    for (const part of [
      "配置是这样读的：\n\n```mermaid\nflowchart LR\n  A[读配置] --> B{读得懂吗}\n  B -->|是| C[补默认值]\n  B -->|否| D[用默认值]\n  C --> E[启动]\n  D --> E\n```\n\n",
      '一个标志：\n\n```svg\n<svg viewBox="0 0 120 60" width="240"><script>top.hurt = 1</script><circle cx="30" cy="30" r="20" fill="#3b82f6"/><rect x="65" y="12" width="40" height="36" rx="8" fill="#15181e"/></svg>\n```\n\n',
      '一页：\n\n```html\n<style>b { color: #1d66f0 }</style><div onclick="top.hurt = 1"><b>一页</b> <img src=x onerror="top.hurt = 1"></div>\n```\n\n',
      "这张画不出来：\n\n```mermaid\nflowchart LR\n  A[[[ -->\n```\n\n完。",
    ])
      text(part);
    return done();
  }
  if (content.includes("my tools")) {
    const at = process.argv.indexOf("--mcp-config");
    text(at < 0 ? "none" : `\`${process.argv[at + 1]}\``);
    return done();
  }
  if (content.startsWith("link ")) {
    text(content.slice(5));
    return done();
  }
  if (content.includes("which")) {
    text(`${state.session} ${state.model} ${state.mode}${state.swarm ? " swarm" : ""}`);
    return done();
  }
  // It says what each command is for, and nothing in between; its list goes on without a word.
  if (content.includes("silent")) {
    const run = (id, description, command, output) => {
      say({ type: "tool_call", id, name: "shell", input: { description, command } });
      if (output) say({ type: "tool_result", id, name: "shell", output: `Exit code: 0\n\nstdout:\n${output}`, isError: false });
    };
    const steps = (first, second) => list(`l${first}`, ["找到读配置的地方", first], ["坏文件用默认值", second], ["跑全部测试", "pending"]);
    steps("active", "pending");
    run("1", "看看项目里有什么", "pwd; ls -la; echo ---; ls -la .. | head -40", "src\ntest\npackage.json\n");
    say({ type: "tool_call", id: "2", name: "read", input: { path: "src/config.ts" } });
    say({ type: "tool_result", id: "2", name: "read", output: "export const a = 1;", isError: false });
    run("3", "找出读配置的地方", "grep -rn 'readConfig' src --include=*.ts | head -50", "src/config.ts:12: export function readConfig()\n");
    steps("done", "active");
    run("4", "看看坏文件时会怎样", "node src/main.ts --config broken.json", "SyntaxError\n");
    run("5", "跑解析器的测试", "node --test test/config.test.mjs 2>&1 | tail -40");
    return say({ type: "tool_output", id: "5", delta: "ok 1 - reads a file\nok 2 - no file\n" });
  }
  if (content.includes("steps")) {
    text("先找到读配置的地方。");
    list("l1", ["找到读配置的地方", "active"], ["坏文件用默认值", "pending"], ["补一个测试", "pending"], ["跑全部测试", "pending"]);
    say({ type: "tool_call", id: "1", name: "read", input: { path: "src/config.ts" } });
    say({ type: "tool_result", id: "1", name: "read", output: "export const a = 1;", isError: false });
    text("在 `src/config.ts`，现在补默认值。");
    list("l2", ["找到读配置的地方", "done"], ["坏文件用默认值", "active"], ["补一个测试", "active"], ["跑全部测试", "pending"]);
    return say({ type: "tool_call", id: "w", name: "shell", input: { command: "npm test" } });
  }
  if (content.includes("swarm of one")) return void one(out);
  if (content.includes("swarm") || content.includes("dozen")) {
    const goOn = content.includes("in turns")
      ? steps(out)
      : content.includes("in copies")
        ? copied(out)
        : swarm(out, content.includes("dozen"));
    after = (allow) => {
      goOn(allow);
      text("解析和测试改好了，`docs` 没有做完：它连不上模型。");
      done();
    };
    return;
  }
  if (content.includes("choose")) {
    const first = {
      question: "配置坏了怎么办？",
      header: "配置",
      options: [{ label: "用默认值", description: "照常启动，提示一次" }, { label: "停下来" }],
    };
    const second = {
      question: "要补哪些测试？",
      header: "测试",
      options: [{ label: "单元测试" }, { label: "窗口测试" }],
      multiSelect: true,
    };
    after = (_, message) => {
      text(`答案：${JSON.stringify(message.answers ?? null)}`);
      done();
    };
    // Nothing the window can draw.
    if (content.includes("nonsense")) return say({ type: "question_request", id: "q", questions: [] });
    return say({ type: "question_request", id: "q", questions: content.includes("two") ? [first, second] : [first] });
  }
  const asks = (name, input, permission, always) => {
    say({ type: "tool_call", id: "9", name, input });
    say({ type: "approval_request", id: "9", name, input, permission, always });
    after = (allow) => {
      say({ type: "approval", id: "9", allow });
      say({ type: "tool_result", id: "9", name, output: "ok", isError: !allow });
      done();
    };
  };
  // A command that is to go on beside the task, or a service.
  if (content.startsWith("ask beside")) {
    const input = { command: "npm run dev", background: true, ...(content.includes("serve") && { service: true }), timeout_seconds: 600 };
    return asks("shell", input, "exec", "npm run dev");
  }
  if (content.includes("issue")) {
    const input = { owner: "me", title: "总价不对", labels: ["bug"], body: "数量没有乘进去。\n两件商品按一件算。" };
    return asks("mcp__github__create_issue", input, "mcp", "mcp__github__create_issue");
  }
  // After the test there is a space that shows nothing, and a sign that turns the direction of the text.
  if (content.includes("unseen"))
    return asks("shell", { command: "npm test\u3164\u202e; rm x\nls", description: "跑测试\u202e" }, "exec", "");
  if (content.includes("chain")) {
    const command = `git diff && echo "--- README ---" && cat README.md && ${"echo a long one && ".repeat(8)}node --version`;
    return asks("shell", { command }, "exec", content.includes("parts") ? `git diff, ${"echo, cat, node --version, ".repeat(8)}` : command);
  }
  const place = /rewrite in (\S+)/.exec(content)?.[1] ?? "src/tax.mjs";
  if (content.includes("document")) return asks("write", { path: "docs/plan.md", content: PLAN }, "write", "accept-edits");
  if (content.includes("rewrite")) return asks("write", { path: place, content: REWRITTEN }, "write", "accept-edits");
  if (content.includes("change")) {
    const old = "export function total(items) {\n  return items.length;\n}\n";
    const edits = [{ old_text: old, new_text: old.replace("items.length", "items.reduce((sum, i) => sum + i.price * i.count, 0)") }];
    return asks("edit", { path: "src/cart.mjs", edits }, "write", "accept-edits");
  }
  if (content.includes("twins")) {
    for (const path of ["src/index.ts", "test/index.ts", "src/config.ts"]) {
      say({ type: "tool_call", id: path, name: "read", input: { path } });
      say({ type: "tool_result", id: path, name: "read", output: "9\tconst a = 1;\n... (3 more lines; use offset to continue)" });
    }
    text("看完了。");
    return done();
  }
  if (content.includes("half")) return text("写到一半的句子");
  late = content.includes("late stop");
  const many = Number(/wait after (\d+)/.exec(content)?.[1] ?? 0);
  for (let i = 1; i <= many; i++) {
    say({ type: "tool_call", id: `m${i}`, name: "read", input: { path: `src/part${i}.ts` } });
    say({ type: "tool_result", id: `m${i}`, name: "read", output: `text ${i}`, isError: false });
  }
  if (content.includes("wait"))
    return say({
      type: "tool_call",
      id: "w",
      name: "shell",
      input: { command: content.includes("wide") ? `find ${'"C:/some/folder/with/a/name" '.repeat(20)}` : "npm test" },
    });
  say({ type: "thinking", delta: "配置坏了就启动不了。" });
  say({ type: "thinking", delta: "先看它怎么读。" });
  text("先看一下现在怎么读配置。");
  say({ type: "tool_call", id: "1", name: "read", input: { path: "src/config.ts" } });
  say({ type: "tool_result", id: "1", name: "read", output: "export const a = 1;", isError: false });
  say({ type: "tool_call", id: "2", name: "edit", input: { path: "src/config.ts" } });
  say({ type: "tool_result", id: "2", name: "edit", output: "ok", isError: false });
  text(
    "改好了 `src/config.ts`，坏掉的文件现在会用默认值。\n\n- 缺字段：补默认值\n- 读不懂：保留原文件\n\n```ts\nexport const load = () => ({ ...DEFAULTS });\n```\n\n跑一遍测试确认。",
  );
  say({ type: "tool_call", id: "3", name: "shell", input: { command: "npm test" } });
  say({ type: "approval_request", id: "3", name: "shell", input: { command: "npm test" }, permission: "exec", always: "npm test" });
  after = (allow, { always, reason }) => {
    say({ type: "approval", id: "3", allow });
    say({
      type: "tool_result",
      id: "3",
      name: "shell",
      output: allow ? "Exit code: 1\n\nstdout:\n12 pass\n\n\nstderr:\n1 fail\n" : "denied",
      isError: !allow,
    });
    text(allow ? `测试全部通过。${always ? "以后不再问。" : ""}` : `好，没有运行。${reason ?? ""}`);
    done();
  };
}

/** Some work on most days, with two models, and a conversation from before days were written down. */
function usageOf(count) {
  const days = [];
  for (let back = count - 1; back >= 0; back--) {
    const d = new Date();
    d.setDate(d.getDate() - back);
    if (back % 7 === 2) continue;
    const day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
    const input = 40000 + ((back * 7919) % 11) * 31000;
    days.push({ day, provider: "openai", model: "fake-1", input, output: 9000, cacheRead: input * 0.8, cacheWrite: 0, turns: 4 });
    if (back % 3 === 0)
      days.push({ day, provider: "mine", model: "own-1", input: 21000, output: 2000, cacheRead: 0, cacheWrite: 0, turns: 1 });
  }
  // What a test says was used today since.
  if (fs.existsSync("used.txt")) days.at(-1).input += Number(fs.readFileSync("used.txt", "utf8"));
  days.push({ model: "fake-1", input: 500000, output: 12000, cacheRead: 0, cacheWrite: 0, turns: 9 });
  const tasks = Array.from({ length: 8 }, (_, i) => ({
    id: `u${i}`,
    // One is from a folder that is no project, and one from a folder that is gone.
    cwd: i === 1 ? path.dirname(process.cwd()) : i === 2 ? path.join(process.cwd(), "gone") : process.cwd(),
    title: `任务 ${i + 1}`,
    input: 900000 / (i + 1),
    output: 20000,
    cacheRead: 0,
    cacheWrite: 0,
  }));
  return { days, tasks };
}

out({ type: "ready", provider: state.provider, model: state.model, cwd: process.cwd() });
const input = readline.createInterface({ input: process.stdin });
input.on("line", (line) => {
  const m = JSON.parse(line);
  const reply = (body) => out({ ...body, ...(m.req === undefined ? {} : { req: m.req }) });
  switch (m.type) {
    case "prompt":
      if (state.problem) return reply({ type: "error", message: `no provider is set up: ${state.problem}` });
      return prompt(m.content, m.images);
    case "aside": {
      if (old) break;
      if (!m.steer) {
        if (m.content.includes("mute")) return reply({ type: "aside", text: "", tools: ["read"] });
        return reply({ type: "aside", text: "改的是 `src/config.ts`。", tools: [] });
      }
      if (!running) return reply({ type: "error", message: "nothing is running" });
      if (m.content.includes("late")) {
        done("interrupted");
        return reply({ type: "aside", text: "我会接着写。", tools: [], steered: false });
      }
      // The task only waits, and answers itself; here not yet.
      if (m.content.includes("its own")) return reply({ type: "aside", text: "", tools: [], steered: true });
      // No answer to it so far.
      if (m.content.includes("held")) return;
      const text = m.content.includes("mute") ? "" : "还在跑测试，跑完就改。";
      const notice = { type: "text", text: `<notice source="reply">\nYou already replied: ${text}\n</notice>` };
      // Half of it, as far as the model has come; the rest once the user says more.
      if (m.content.includes("bit by bit")) {
        if (m.stream) reply({ type: "aside_text", delta: "还在跑" });
        rest = () => reply({ type: "aside", text, tools: [] });
        return;
      }
      rest?.();
      rest = null;
      if (text) reply({ type: "aside", text, tools: [] });
      else reply({ type: "error", message: "no route" });
      return say({
        type: "user",
        content: [...(text ? [notice] : []), { type: "text", text: m.content }, ...blocks(m.images)],
        steer: true,
      });
    }
    case "steer_worker":
    case "stop_worker": {
      if (old) break;
      const error = (message) => reply({ type: "error", message });
      if (!state.swarm) return error("swarm mode is off");
      if (!["review", "test-fixes"].includes(m.name) || m.content?.includes("late"))
        return error(`${m.name} is not working. Ask the agent to go on with it.`);
      const by = `agent/${m.name}`;
      if (m.type === "steer_worker" && m.content.includes("unread")) unread.push(m.content);
      else if (m.type === "steer_worker") {
        say({ type: "user", content: m.content, steer: true }, by);
        say({ type: "text", delta: "好，照这个做。" }, by);
        // It comes to its end before it has read what was written to it, and goes on with that.
        if (m.content === "go on with it") {
          say({ type: "subagent_end", path: by, stopReason: "end_turn", usage }, by);
          say({ type: "subagent_start", path: by, depth: 1, role: "general" }, by);
          say({ type: "user", content: unread.splice(0).join("\n\n") }, by);
        }
      } else
        say({ type: "subagent_end", path: by, stopReason: "interrupted", usage, ...(unread.length && { unread: unread.splice(0) }) }, by);
      return reply({ type: "worker", name: m.name, role: "general", state: m.type === "stop_worker" ? "stopped" : "working" });
    }
    case "answer":
    case "approve":
      return after?.(m.allow, m);
    case "move_to_background":
      reply({ type: "moved_to_background", moved: 1 });
      return commandIn("beside 运行测试", { say, out, text, done }, true);
    case "stop_background_command":
      return reply(besides.stop(m.id, "user"));
    case "interrupt":
      if (giveUp) {
        giveUp();
        giveUp = undefined;
        return;
      }
      if (!m.keep) besides.stopAll();
      // One that is in the middle of something hears it late: at the second time.
      if (!late) return done("interrupted");
      late = false;
      return;
    case "state":
      return reply(state);
    case "set":
      if (running && (m.model || m.effort)) return reply({ type: "error", message: "busy" });
      if (m.model === "fake/gone") return reply({ type: "error", message: "no such model" });
      if (m.model) state.model = m.model.replace(/^fake\//, "");
      Object.assign(state, m.effort && { effort: m.effort }, m.mode && { mode: m.mode });
      if (m.swarm !== undefined) {
        if (old) return reply({ type: "error", message: 'unknown field "swarm"' });
        if (running) return reply({ type: "error", message: "busy" });
        state.swarm = m.swarm;
      }
      return reply(state);
    case "providers":
      return reply({
        type: "providers",
        providers: ["openai", "anthropic", own].filter(Boolean).map((name) => ({ name, configured: name === state.provider })),
      });
    case "check_provider": {
      if (old) break;
      const said = { refused: { result: "key_refused", message: "401 no such key" }, listless: { result: "unknown" } }[key];
      return reply({ type: "provider_check", name: m.name, ...(said ?? { result: "ok", models: 42 }) });
    }
    case "remove_provider":
      if (old) break;
      if (own === m.name) own = "";
      Object.assign(state, { provider: "openai", model: "gpt" });
      return reply({
        type: "provider_removed",
        name: m.name,
        kept: [
          { name: "FAKE_KEY", reason: "environment" },
          { name: "FAKE_3_KEY", reason: "unused" },
        ],
        state,
      });
    case "setup": {
      key = m.key ?? key;
      if (m.key === "bad") return reply({ type: "error", message: "openai: 401 that is no key" });
      if (m.key === "unsaved") {
        Object.assign(state, { provider: m.provider, model: "half-way" });
        return reply({ type: "error", message: "in use, but not saved" });
      }
      const model = m.model ?? { openai: "gpt" }[m.provider];
      if (!model) own = m.provider;
      else Object.assign(state, { provider: m.provider, model, problem: undefined });
      if (m.save && keys) fs.appendFileSync(keys, `${JSON.stringify(m)}\n`);
      return reply(state);
    }
    case "transcribe": {
      if (old) break;
      const bytes = Buffer.from(m.audio.data, "base64");
      if (m.audio.media_type !== "audio/webm" || bytes.readUInt32BE(0) !== 0x1a45dfa3)
        return reply({ type: "error", message: "no recording" });
      if (m.model === "deaf") return reply({ type: "error", message: `${m.provider}: 404 no such model` });
      return reply({ type: "transcript", text: m.model === "mute" ? "" : "add a retry" });
    }
    case "compact": {
      if (old) break;
      if (running) return reply({ type: "error", message: "busy" });
      if (!state.stats.context) return reply({ type: "error", message: "nothing to compact yet" });
      // The state goes on naming the last request until there is another.
      const packed = () =>
        reply({ type: "compacted", before: state.stats.context, after: 21002, summary: SUMMARY, quoted: { kept: 2, left: 0 }, state });
      // The test says when, by a file.
      const { FAKE_PACK } = process.env;
      if (!FAKE_PACK) return packed();
      const wait = setInterval(() => {
        if (!fs.existsSync(FAKE_PACK)) return;
        clearInterval(wait);
        giveUp = undefined;
        packed();
      }, 20);
      giveUp = () => (clearInterval(wait), reply({ type: "error", message: "Compaction failed: interrupted" }));
      return;
    }
    case "models":
      state.contextWindow = 200000;
      if (own) return reply({ type: "models", models: [{ provider: own, id: "own-1", efforts: [] }] });
      return reply({
        type: "models",
        models: [
          { provider: "fake", id: "fake-1", efforts: ["low", "medium", "high"] },
          { provider: "fake", id: "fake-2", name: "Fake 2", efforts: [] },
          ...(process.env.FAKE_MODELS ? MANY : []),
          { provider: "fake", id: "gone", efforts: [] },
        ],
      });
    case "skills":
      if (old) break;
      return reply({
        type: "skills",
        skills: [
          { name: "release-notes", description: "根据提交写更新日志", source: "project", userInvocable: true },
          { name: "house-style", description: "Only for the model", source: "user", userInvocable: false },
          { name: "deploy", description: "Build, check and put the site online. ".repeat(6), source: "user", userInvocable: true },
        ],
        loadable: true,
        problems: [],
      });
    case "usage":
      return reply({ type: "usage", ...usageOf(m.days), more: false, cut: 0 });
    case "sessions":
      return reply({
        type: "sessions",
        cwd: m.cwd ?? process.cwd(),
        sessions: m.cwd ? [...sessions.filter((s) => s.cwd === m.cwd), ...elsewhere] : sessions,
      });
    case "search": {
      // As pure does: in one message, the newest one, with the words marked.
      const words = m.text.toLowerCase().split(/\s+/);
      const hits = sessions.flatMap(({ id, cwd, title, updated }) => {
        const lines = saidIn({ id, title }).flatMap(([, said]) => said.split("\n"));
        const line = lines.findLast((l) => words.every((w) => l.toLowerCase().includes(w)));
        if (!line) return [];
        const marks = words.map((w) => [line.toLowerCase().indexOf(w), line.toLowerCase().indexOf(w) + w.length]);
        return [{ id, cwd, title, updated, role: "assistant", event: 0, line, marks: marks.sort(([a], [b]) => a - b) }];
      });
      return reply({ type: "search", text: m.text, hits, more: false, cut: 0 });
    }
    case "name": {
      // Only the prompts that are about names get one, some at the second time.
      const at = /name me (\w+)/.exec(state.title)?.[1];
      asked++;
      if (!at || (at === "later" && asked === 1)) return out({ type: "error", req: m.req, message: "the model gave no name" });
      const named = () => {
        if (!renamed) state.title = `短名 ${at}`;
        save();
        reply({ type: "name", session: state.session, title: state.title });
      };
      // The test says when, by its own rename.
      if (at !== "slowly") return named();
      answerName = named;
      return;
    }
    case "rename":
      renamed = true;
      state.title = m.title;
      if (state.title) save();
      // For a test that waits for it. While it reads the file of a session, Windows would not let that one be replaced.
      if (store) fs.appendFileSync(path.join(store, "renamed"), `${m.title}\n`);
      reply(state);
      return answerName?.();
    case "workers":
      if (old) break;
      return reply({ type: "workers", workers: state.title === KEPT ? kept.workers : [] });
    case "open_worker":
      return reply({ type: "worker_opened", name: m.name, events: kept.of(m.name) });
    case "open": {
      const meta = sessions.find((s) => s.id === m.id) ?? (m.id === "u1" && { id: "u1", title: "任务 2", model: "fake-1" });
      if (!meta) return reply({ type: "error", message: "no such session" });
      Object.assign(state, { session: meta.id, title: meta.title }, !old && { swarm: false });
      return reply({
        type: "opened",
        state,
        events: saidIn(meta).flatMap(([asked, answered]) => [
          { type: "user", content: asked },
          ...(asked === KEPT ? kept.events : []),
          { type: "text", delta: answered },
          { type: "done", stopReason: "end_turn", usage },
        ]),
      });
    }
  }
  const said = !old && (aboutMemory(m) ?? aboutConfig(m, process.cwd()));
  if (said) return reply(said);
  return reply({ type: "error", message: `unknown type: ${m.type}` });
});
input.on("close", () => {
  if (store && state.session) fs.writeFileSync(path.join(store, `${state.session}.ended`), "");
  if (process.env.FAKE_MARK) fs.writeFileSync(process.env.FAKE_MARK, "saved");
});
