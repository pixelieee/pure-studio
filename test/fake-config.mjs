// The part of the fake agent that is about its settings and extensions: answers as `pure --rpc` gives them.
const config = {
  provider: { value: "fake", source: "user", user: "fake" },
  model: { value: "fake-1", source: "user", user: "fake-1" },
  effort: { value: "high", source: "default" },
  "compaction.auto": { value: true, source: "default" },
  repeatGuard: { value: { stopAt: 13 }, source: "default" },
  protectedPaths: { value: [], source: "default" },
  "swarm.workers": { value: 6, source: "environment", variable: "FAKE_WORKERS", user: 4 },
};
const DEFAULTS = structuredClone(config);
const home = "C:/home/.pure";
const hooks = [
  { source: "user", event: "Stop", command: "scripts/notify.ps1", status: "runs" },
  {
    source: "project",
    event: "PostToolUse",
    matcher: "edit|write",
    command: "npm run format",
    shell: "bash",
    scripts: ["scripts/format.mjs"],
    status: "pending",
    id: "h1",
  },
];
const servers = [
  { name: "github", source: "user", state: "ready", tools: Array.from({ length: 26 }, (_, i) => `t${i}`) },
  { name: "postgres", source: "user", state: "failed", error: "no answer within 30 s", tools: [] },
  {
    name: "linear",
    source: "project",
    state: "pending",
    tools: [],
    id: "s1",
    declaration: {
      command: "npx",
      args: ["linear-mcp", "--read"],
      cwd: "C:\\work\\shop",
      host: "mcp.example.com",
      env: { LINEAR_TOKEN: null },
      autoApprove: "all",
    },
  },
];

/** The reply to a request about these, or undefined when it is about something else. */
export function aboutConfig(m, cwd) {
  switch (m.type) {
    case "settings":
      return { type: "settings", settings: config };
    case "save_settings":
      if (m.settings.protectedPaths?.includes("bad/")) return { type: "error", message: "a protected path is a name" };
      for (const [k, v] of Object.entries(m.settings))
        config[k] = v === null ? { ...DEFAULTS[k], source: "default" } : { value: v, source: "user", user: v };
      return { type: "settings", settings: config };
    case "instructions":
      return {
        type: "instructions",
        files: [
          { path: `${home}/AGENTS.md`, source: "user", bytes: 10 },
          { path: `${cwd}/AGENTS.md`, source: "project", bytes: 90000, truncated: true },
        ],
        skipped: [
          { path: `${cwd}/CLAUDE.md`, reason: "shadowed" },
          { path: `${cwd}/docs/AGENTS.md`, reason: "empty" },
        ],
      };
    case "skills":
      return {
        type: "skills",
        skills: [
          { name: "release-notes", description: "根据提交写更新日志", source: "user", path: `${home}/skills/release-notes` },
          { name: "add-provider", description: "接入一家新的模型服务", source: "project", path: `${cwd}/.agents/skills/add-provider` },
        ],
      };
    case "hooks":
      return { type: "hooks", hooks };
    case "approve_hooks":
      for (const h of hooks) if (m.ids.includes(h.id)) h.status = "runs";
      return { type: "hooks", hooks };
    case "mcp":
      for (const s of servers) if (s.state === "connecting") Object.assign(s, { state: "ready", tools: ["a", "b"] });
      return { type: "mcp", servers };
    case "approve_mcp":
      for (const s of servers) if (m.ids.includes(s.id)) s.state = "connecting";
      return { type: "mcp", servers };
    case "reconnect_mcp":
      Object.assign(
        servers.find((s) => s.name === m.name),
        { state: "ready", error: undefined, tools: ["query"] },
      );
      return { type: "mcp", servers };
  }
}
