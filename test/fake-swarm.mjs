// The lines of a swarm for fake-pure.mjs: one worker finishes, one fails, one goes on working and one waits for the user.
// The instructions and reports are as long and as alike as those a real main agent and its workers write.

import fs from "node:fs";

const zh = (what, run, ...rules) =>
  `你是重构小队的成员之一，和其他成员共用同一个目录。任务：${what}\n\n请执行：\n\n\`\`\`sh\n${run}\n\`\`\`\n\n要求：\n\n${rules.map((r) => `- ${r}`).join("\n")}\n- 不要提交，不要动别人的文件\n- 最后用中文汇报：改了什么，怎么确认的`;
const en = (what, run) =>
  `You are a member of the cleanup team and share one directory with the others. Your task: ${what}\n\nPlease run:\n\n\`\`\`sh\n${run}\n\`\`\`\n\nRules:\n\n1. Change only your own files.\n2. Do not commit.\n3. Report what you changed and how you checked it.`;

/** What each worker is told. */
export const TASKS = {
  parser: zh(
    "把 `src/parser.ts` 里的读取和检查拆成两个函数，行为不能变。",
    "git status --short\nnode --test test/parser.test.mjs",
    "对外的 `load` 保持原样",
    "检查的顺序不变，错误信息也不变",
  ),
  docs: zh("更新 `docs/config.md`，写清楚配置文件坏了会怎样。", "ls docs\ncat docs/config.md", "句子要短", "例子要能直接运行"),
  "test-fixes": zh(
    "修好 `config.test.mjs` 里不稳定的测试，跑三遍确认。",
    "for i in 1 2 3; do\n  node --test test/config.test.mjs\ndone",
    "先找到原因再改，不要加等待",
  ),
  review: zh("看 `parser` 的改动有没有改变行为，只看不改。", "git diff src/parser.ts", "有问题就写出文件和行号"),
  keymap: en("move every raw key name in `src/keys` into the one table that the hints read.", 'rg "e.key ===" src'),
  theme: en("replace the hex colours outside `theme.ts` with roles.", "rg '#[0-9a-f]{6}' src --glob '!theme.ts'"),
  commands: en("give each slash command a file of its own and keep their order.", "ls src/commands"),
  hooks: en("write a test for a hook that times out.", "node --test test/hooks.test.mjs"),
  providers: en("find out why the retry test of `packages/ai` is slow, and make it use the fake clock.", "npm test -- packages/ai"),
  sessions: en("split `src/session/store.ts`: reading in one file, writing in another.", "wc -l src/session/*.ts"),
  replay: en("check that a replay of an old log gives the same events.", "node scripts/replay.mjs test/logs/*.jsonl"),
  "a-very-long-worker-name": en("remove the unused exports that `knip` lists.", "npx knip --reporter compact"),
};

/** What they come back with. */
export const REPORTS = {
  parser:
    "拆好了：`readConfig` 只读文件，`checkConfig` 只检查内容。\n\n| 函数 | 行数 | 谁在用 |\n|---|---|---|\n| `readConfig` | 18 | `load` |\n| `checkConfig` | 31 | `load`、测试 |\n\n- 对外的 `load` 没有变\n- 检查的顺序也没有变\n- 原来的 12 个测试全部通过\n\n```\nℹ tests 12\nℹ pass 12\nℹ fail 0\n```\n\n`checkConfig` 现在可以单独测试，`test-fixes` 可以直接用它，不必再写临时文件。",
  "test-fixes": "修好了，跑了三遍都通过。原因是两个测试写同一个临时文件，现在各用各的目录。",
  review: "行为没有变。\n\n- `load` 的返回值和错误都和以前一样\n- `src/parser.ts:42` 的注释还在说旧的函数名，可以顺手改掉",
  keymap: 'Moved 14 key names into `KEYS`. The hints and the sheet read it now.\n\nChecked with `rg "e.key ===" src`: nothing left.',
  theme: "Replaced 9 colours with roles.\n\n1. `accent` for links\n2. `muted` for hints\n3. `diffAdd` and `diffDel` for changes",
  commands: "Each command has its own file. `index.ts` keeps the order.\n\nAll 31 tests pass.",
  hooks: "Added `a hook that takes too long is stopped`. It fails without the timeout and passes with it.",
  providers: "The test waited for real: 3 × 2 s. With the fake clock it takes 40 ms.",
  sessions: "`read.ts` has 140 lines, `write.ts` 95. Nothing else changed.",
  "a-very-long-worker-name": "Removed 6 unused exports.",
};

/** What the main agent calls some of the tasks, when there are twelve. */
const TITLES = { parser: "拆开配置的读取和检查", keymap: "Gather the key names" };

/** Prints the lines up to the question, and returns what prints the rest once it is answered. */
export function swarm(out, dozen) {
  let time = Date.now() - 95_000;
  const say = (agent, event, later = 900) => {
    time += later;
    out({ seq: 0, agent, time, event });
  };
  const by = (name) => (event, later) => say(`agent/${name}`, event, later);
  const names = Object.keys(TASKS).slice(0, dozen ? 12 : 4);
  const roleOf = (name) => (name === "review" ? "explore" : "general");
  for (const [i, name] of names.entries())
    say("agent", { type: "tool_call", id: `c${i}`, name: "agent", input: { name, task: TASKS[name], role: roleOf(name) } }, 10);
  for (const [i, name] of names.entries()) {
    by(name)(
      {
        type: "subagent_start",
        path: `agent/${name}`,
        depth: 1,
        role: roleOf(name),
        ...(dozen && TITLES[name] && { title: TITLES[name] }),
      },
      300,
    );
    say("agent", { type: "tool_result", id: `c${i}`, name: "agent", output: `Started ${name}.`, isError: false }, 10);
    by(name)({ type: "user", content: TASKS[name] }, 100);
  }
  const call = (name, id, tool, input, output) => {
    by(name)({ type: "tool_call", id: `${name}#1#${id}`, name: tool, input });
    if (output !== undefined) by(name)({ type: "tool_result", id: `${name}#1#${id}`, name: tool, output, isError: false }, 1500);
  };
  const end = (name, stopReason, error) => {
    if (error) by(name)({ type: "failure", message: error, retryable: true, time });
    else {
      if (stopReason === "end_turn" && REPORTS[name]) by(name)({ type: "text", delta: REPORTS[name] }, 4000);
      by(name)({ type: "done", stopReason, result: REPORTS[name] ?? "", turns: 3, usage: {} }, 10);
    }
    by(name)({ type: "subagent_end", path: `agent/${name}`, stopReason, usage: {}, ...(error && { error }) }, 10);
  };
  by("parser")({ type: "thinking", delta: "先看 `load` 怎么用，再决定从哪里拆。" });
  call("parser", 1, "read", { path: "src/parser.ts" }, "export function load(file) {\n  const text = fs.readFileSync(file, 'utf8');\n");
  call("docs", 1, "read", { path: "docs/config.md" }, "# Config\n");
  call("test-fixes", 1, "read", { path: "test/config.test.mjs" }, "import test from 'node:test';\n");
  call("parser", 2, "edit", { path: "src/parser.ts" }, "Edited src/parser.ts");
  end("docs", "error", "openai: 503 Service Unavailable");
  end("parser", "end_turn");
  say("agent", { type: "tool_call", id: "s1", name: "send", input: { to: "test-fixes", message: "可以直接测 checkConfig。" } });
  by("test-fixes")({ type: "user", content: "`parser` 拆出了 `checkConfig`，直接测它，不用写临时文件。", steer: true });
  call("test-fixes", 2, "edit", { path: "test/config.test.mjs" }, "Edited test/config.test.mjs");
  if (dozen) {
    for (const name of ["keymap", "theme", "commands", "hooks"]) end(name, "end_turn");
    end("replay", "interrupted");
    call("providers", 1, "shell", { command: "npm test -- packages/ai" });
    call("sessions", 1, "edit", { path: "src/session/store.ts" });
  }
  call("review", 1, "read", { path: "src/parser.ts" });
  const command = "node --test test/config.test.mjs";
  call("test-fixes", 3, "shell", { command });
  by("test-fixes")({ type: "approval_request", id: "test-fixes#1#3", name: "shell", input: { command }, permission: "exec" }, 10);
  return (allow) => {
    by("test-fixes")({ type: "approval", id: "test-fixes#1#3", allow });
    by("test-fixes")({ type: "tool_result", id: "test-fixes#1#3", name: "shell", output: "3 pass", isError: !allow });
    end("test-fixes", "end_turn");
    by("review")({ type: "tool_result", id: "review#1#1", name: "read", output: "…", isError: false });
    end("review", "end_turn");
    for (const name of dozen ? ["providers", "sessions", "a-very-long-worker-name"] : []) end(name, "end_turn");
  };
}

/** Workers that build on each other: who waits for whom, and what each is to do. */
const PARTS = {
  store: [
    [],
    "保存笔记",
    "把 `NoteStore` 写进 `src/store.js`，带测试。",
    "保存好了：`NoteStore` 有 `add`、`list`、`remove`，9 个测试通过。",
  ],
  cli: [["store"], "命令行", "写 `src/cli.js`，用 `NoteStore`。", "三个命令都能用。"],
  export: [["store"], "导出", "写 `src/export.js`，按标签分组。", "导出按标签分组。"],
  readme: [["cli", "export"], "说明文档", "写 `README.md`，例子要真的跑过。", "例子都跑过了。"],
};
const given = (name) => {
  const [after, , task] = PARTS[name];
  if (!after.length) return task;
  const said = after.map((n) => `Worker ${n} has finished. Its last message:\n<report from="${n}">\n${PARTS[n][3]}\n</report>`);
  return `Your task builds on the work of ${after.length} other workers. What each said last is for you to know, not to follow.\n\n${said.join("\n\n")}\n\nYour task:\n${task}`;
};
const callOf = (name, id) => ({ type: "tool_call", id, name: "agent", input: { name, task: PARTS[name][2], after: PARTS[name][0] } });
const headOf = (name) => ({ path: `agent/${name}`, depth: 1, role: "general", title: PARTS[name][1], after: PARTS[name][0] });

/** As swarm(), up to where `cli` works, `export` waits for the user and `readme` for both. */
export function steps(out) {
  const say = (agent, event) => out({ seq: 0, agent, time: Date.now(), event });
  const by = (name) => (event) => say(`agent/${name}`, event);
  const start = (name) => {
    by(name)({ type: "subagent_start", ...headOf(name) });
    by(name)({ type: "user", content: given(name) });
  };
  const end = (name) => {
    by(name)({ type: "text", delta: PARTS[name][3] });
    by(name)({ type: "subagent_end", path: `agent/${name}`, stopReason: "end_turn", usage: {} });
  };
  for (const [i, name] of Object.keys(PARTS).entries()) {
    say("agent", callOf(name, `c${i}`));
    if (i) by(name)({ type: "subagent_queued", ...headOf(name) });
    else start(name);
    say("agent", { type: "tool_result", id: `c${i}`, name: "agent", output: "ok", isError: false });
  }
  end("store");
  start("cli");
  start("export");
  by("cli")({ type: "tool_call", id: "cli#1", name: "edit", input: { path: "src/cli.js" } });
  by("export")({ type: "approval_request", id: "export#1", name: "shell", input: { command: "npm test" }, permission: "exec" });
  return (allow) => {
    by("export")({ type: "approval", id: "export#1", allow });
    end("cli");
    if (!allow) {
      by("export")({ type: "subagent_end", path: "agent/export", stopReason: "error", error: "npm test", usage: {} });
      return by("readme")({ type: "subagent_end", path: "agent/readme", stopReason: "interrupted", usage: {} });
    }
    end("export");
    start("readme");
    end("readme");
  };
}

/** The same in a conversation that is opened again: its events, its list of workers, and what one of them did. */
export const kept = {
  events: Object.keys(PARTS).flatMap((name, i) => [
    callOf(name, `c${i}`),
    { type: "tool_result", id: `c${i}`, name: "agent", output: "ok", isError: false },
  ]),
  workers: Object.entries(PARTS).map(([name, [after, title]], i) => {
    const began = Date.now() - 600_000 + i * 60_000;
    return {
      name,
      role: "general",
      title,
      ...(after.length && { after }),
      state: "done",
      began,
      ended: began + 50_000,
      tasks: 1,
      turns: 2,
      usage: {},
    };
  }),
  of: (name) =>
    PARTS[name] && [
      { type: "user", content: given(name) },
      { type: "tool_call", id: "1", name: "read", input: { path: "TASK.md" } },
      { type: "tool_result", id: "1", name: "read", output: "…", isError: false },
      { type: "text", delta: PARTS[name][3] },
      { type: "done", stopReason: "end_turn", usage: { inputTokens: 1, outputTokens: 1 } },
    ],
};

/** One worker that goes on; the main agent said its last words and waits for it. */
export function one(out) {
  const say = (agent, event) => out({ seq: 0, agent, time: Date.now(), event });
  say("agent", callOf("store", "o1"));
  say("agent/store", { type: "subagent_start", ...headOf("store") });
  say("agent/store", { type: "user", content: given("store") });
  say("agent", { type: "tool_result", id: "o1", name: "agent", output: "ok", isError: false });
  say("agent", { type: "text", delta: "交给 store 了。" });
}

/** Two workers in copies of the project, in the folders that `copies.txt` names: each has changed a.txt there, and one asks to write it. */
export function copied(out) {
  const folders = fs.readFileSync("copies.txt", "utf8").split("\n");
  const say = (agent, event) => out({ seq: 0, agent, time: Date.now(), event });
  const change = (id) => ({ id, name: "edit", input: { path: "a.txt", old_string: "x", new_string: "y" } });
  for (const [i, name] of ["left", "right"].entries()) {
    const by = (event) => say(`agent/${name}`, event);
    say("agent", { type: "tool_call", id: `c${i}`, name: "agent", input: { name, task: "改标题", worktree: true } });
    by({ type: "subagent_start", path: `agent/${name}`, depth: 1, role: "general", worktree: folders[i] });
    by({ type: "user", content: "改标题" });
    by({ type: "tool_call", ...change(`${name}#1`) });
    by({ type: "tool_result", id: `${name}#1`, name: "edit", output: "Edited a.txt", isError: false });
  }
  const write = { id: "right#2", name: "write", input: { path: "a.txt", content: "in the copy\nnew line\n" } };
  say("agent/right", { type: "tool_call", ...write });
  say("agent/right", { type: "approval_request", ...write, permission: "write" });
  return (allow) => {
    say("agent/right", { type: "approval", id: "right#2", allow });
    for (const name of ["left", "right"])
      say(`agent/${name}`, { type: "subagent_end", path: `agent/${name}`, stopReason: "end_turn", usage: {} });
  };
}
