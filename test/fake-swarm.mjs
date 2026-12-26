// The lines of a swarm for fake-pure.mjs: one worker finishes, one fails, one goes on working and one waits for the user.

const NAMES = [
  "parser",
  "docs",
  "test-fixes",
  "review",
  "keymap",
  "theme",
  "commands",
  "hooks",
  "providers",
  "sessions",
  "replay",
  "a-very-long-worker-name",
];

/** Prints the lines up to the question, and returns what prints the rest once it is answered. */
export function swarm(out, dozen) {
  let time = Date.now() - 95_000;
  const say = (agent, event, later = 900) => {
    time += later;
    out({ seq: 0, agent, time, event });
  };
  const by = (name) => (event, later) => say(`agent/${name}`, event, later);
  const names = NAMES.slice(0, dozen ? 12 : 4);
  const task = {
    parser: "把 `src/parser.ts` 里的读取和检查拆成两个函数，行为不能变。只改这个文件，改完说明改了什么。",
    docs: "更新 `docs/config.md`，写清楚坏文件会怎样。",
    "test-fixes": "修好 `config.test.mjs` 里不稳定的测试，跑三遍确认。",
    review: "看 `parser` 的改动有没有改变行为。",
  };
  for (const [i, name] of names.entries())
    say(
      "agent",
      {
        type: "tool_call",
        id: `c${i}`,
        name: "agent",
        input: { name, task: task[name] ?? "改自己的文件。", role: name === "review" ? "explore" : "general" },
      },
      10,
    );
  for (const [i, name] of names.entries()) {
    by(name)({ type: "subagent_start", path: `agent/${name}`, depth: 1 }, 300);
    say("agent", { type: "tool_result", id: `c${i}`, name: "agent", output: `Started ${name}.`, isError: false }, 10);
    by(name)({ type: "user", content: task[name] ?? "改自己的文件。" }, 100);
  }
  const call = (name, id, tool, input, output) => {
    by(name)({ type: "tool_call", id: `${name}:${id}`, name: tool, input });
    if (output !== undefined) by(name)({ type: "tool_result", id: `${name}:${id}`, name: tool, output, isError: false }, 1500);
  };
  const end = (name, stopReason, error) =>
    by(name)({ type: "subagent_end", path: `agent/${name}`, stopReason, usage: {}, ...(error && { error }) });
  call("parser", 1, "read", { path: "src/parser.ts" }, "…");
  call("docs", 1, "read", { path: "docs/config.md" }, "…");
  call("test-fixes", 1, "read", { path: "test/config.test.mjs" }, "…");
  call("parser", 2, "edit", { path: "src/parser.ts" }, "ok");
  end("docs", "error", "the endpoint answered 503 four times");
  by("parser")(
    {
      type: "text",
      delta:
        "拆好了：`readConfig` 只读文件，`checkConfig` 只检查内容。\n\n- 对外的 `load` 没有变\n- 检查的顺序也没有变\n- 原来的 12 个测试全部通过\n\n`checkConfig` 现在可以单独测试，`test-fixes` 可以直接用它，不必再写临时文件。",
    },
    6000,
  );
  end("parser", "end_turn");
  say("agent", { type: "tool_call", id: "s1", name: "send", input: { to: "test-fixes", message: "可以直接测 checkConfig。" } });
  by("test-fixes")({ type: "user", content: "`parser` 拆出了 `checkConfig`，直接测它，不用写临时文件。", steer: true });
  call("test-fixes", 2, "edit", { path: "test/config.test.mjs" }, "ok");
  if (dozen) {
    for (const name of ["keymap", "theme", "commands", "hooks"]) end(name, "end_turn");
    end("replay", "interrupted");
    call("providers", 1, "shell", { command: "npm test -- packages/ai" });
    call("sessions", 1, "edit", { path: "src/session/store.ts" });
  }
  call("review", 1, "read", { path: "src/parser.ts" });
  by("test-fixes")({ type: "tool_call", id: "test-fixes:3", name: "shell", input: { command: "node --test test/config.test.mjs" } });
  by("test-fixes")(
    {
      type: "approval_request",
      id: "test-fixes:3",
      name: "shell",
      input: { command: "node --test test/config.test.mjs" },
      permission: "exec",
    },
    10,
  );
  return (allow) => {
    by("test-fixes")({ type: "approval", id: "test-fixes:3", allow });
    by("test-fixes")({ type: "tool_result", id: "test-fixes:3", name: "shell", output: "3 pass", isError: !allow });
    by("test-fixes")({ type: "text", delta: allow ? "修好了，跑了三遍都通过。" : "改了测试，但没有跑过。" });
    end("test-fixes", "end_turn");
    by("review")({ type: "tool_result", id: "review:1", name: "read", output: "…", isError: false });
    by("review")({ type: "text", delta: "行为没有变。" });
    end("review", "end_turn");
    for (const name of dozen ? ["providers", "sessions", "a-very-long-worker-name"] : []) end(name, "end_turn");
  };
}
