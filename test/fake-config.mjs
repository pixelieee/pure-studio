// The part of the fake agent that is about its settings and extensions: answers as `pure --rpc` gives them.
import { remembers } from "./fake-memory.mjs";

const config = {
  provider: { value: "fake", source: "user", user: "fake" },
  model: { value: "fake-1", source: "user", user: "fake-1" },
  effort: { value: "high", source: "default" },
  "compaction.auto": { value: true, source: "default" },
  repeatGuard: { value: { stopAt: 13 }, source: "default" },
  protectedPaths: { value: [], source: "default" },
  narrate: { value: true, source: "default" },
  "swarm.workers": { value: 6, source: "environment", variable: "FAKE_WORKERS", user: 4 },
  ...(remembers && { memory: { value: true, source: "default" } }),
};
const DEFAULTS = structuredClone(config);
const home = "C:/home/.pure";
const hooks = [
  { source: "user", event: "Stop", command: "scripts/notify.ps1", status: "runs", id: "u1" },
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
  {
    name: "github",
    source: "user",
    state: "ready",
    tools: Array.from({ length: 26 }, (_, i) => `t${i}`),
    declaration: { command: "npx", args: ["-y", "@github/mcp"] },
    envNames: ["GITHUB_TOKEN"],
  },
  {
    name: "postgres",
    source: "user",
    state: "failed",
    error: "connecting timed out after 30 s",
    tools: [],
    declaration: { command: "postgres-mcp" },
  },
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

const off = new Set();
const own = { text: "", version: null };
let version = 1;
const mcp = () => ({ type: "mcp", file: `${home}/mcp.json`, version: `v${version}`, servers, problems: [] });
/** As pure does: what is left out stays, null takes away, and a value of a variable is never told again. */
function saveServer({ name, server }) {
  let s = servers.find((x) => x.name === name);
  if (!s) {
    s = { name, source: "user", tools: [], declaration: {}, envNames: [] };
    servers.push(s);
  }
  const { env = {}, ...rest } = server;
  for (const [k, v] of Object.entries(rest))
    if (v === null) delete s.declaration[k];
    else s.declaration[k] = v;
  s.envNames = [...new Set([...(s.envNames ?? []), ...Object.keys(env)])].filter((n) => env[n] !== null);
  if (s.declaration.command === "missing") Object.assign(s, { state: "failed", error: '"missing" is not on PATH', tools: [] });
  else s.state = s.declaration.enabled === false ? "off" : "connecting";
}

/** What is left out stays, null takes away. */
const withWish = (agent, { model = agent.model, effort = agent.effort }) => ({
  ...agent,
  model: model ?? undefined,
  effort: effort ?? undefined,
});
let agents = [
  { name: "explore", description: "Find where something is or how it works.", source: "built-in", tools: ["read", "ls", "glob", "grep"] },
  { name: "general", description: "A self-contained task.", source: "built-in" },
  {
    name: "reviewer",
    description: "审查改动，找出问题和漏掉的测试",
    source: "user",
    tools: ["read", "ls", "glob", "grep"],
    prompt: "List problems by severity.",
    version: "a0",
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
        ].map((s) => ({ ...s, ...(off.has(s.name) && { enabled: false }) })),
      };
    case "agents":
      return { type: "agents", agents, problems: [] };
    case "set_agent":
      agents = agents.map((a) => (a.name === m.name ? withWish(a, m) : a));
      return { type: "agents", agents, problems: [] };
    case "save_agent":
      agents = [...agents.filter((a) => a.name !== m.name), { ...m.agent, source: "user", version: `a${version++}` }];
      return { type: "agents", agents, problems: [] };
    case "remove_agent":
      agents = agents.filter((a) => a.name !== m.name);
      return { type: "agents", agents, problems: [] };
    case "enable_skill":
      off[m.enabled ? "delete" : "add"](m.name);
      return aboutConfig({ type: "skills" }, cwd);
    case "user_instructions":
      return { type: "user_instructions", file: "~/.pure/AGENTS.md", ...own };
    case "save_user_instructions":
      // Another program was faster, once.
      if (m.text.includes("别处") && !own.raced) Object.assign(own, { raced: true, text: "别的程序写的", version: `i${version++}` });
      if (m.version !== own.version) return { type: "error", message: "AGENTS.md has changed since it was read; nothing was saved" };
      Object.assign(own, { text: m.text, version: `i${version++}` });
      return { type: "user_instructions", file: "~/.pure/AGENTS.md", ...own };
    case "hooks":
      return { type: "hooks", hooks };
    case "approve_hooks":
      for (const h of hooks) if (m.ids.includes(h.id)) h.status = "runs";
      return { type: "hooks", hooks };
    case "revoke_hooks":
      for (const h of hooks) if (m.ids.includes(h.id)) h.status = "pending";
      return { type: "hooks", hooks };
    case "enable_hook":
      hooks.find((h) => h.id === m.id).status = m.enabled ? "runs" : "off";
      return { type: "hooks", hooks };
    case "save_hook": {
      if (m.hook.matcher === "(") return { type: "error", message: "the matcher ( is no valid pattern" };
      const at = hooks.findIndex((h) => h.id === m.id);
      hooks.splice(Math.max(at, 0), at < 0 ? 0 : 1, { ...m.hook, source: "user", status: "runs", id: `u${++version}` });
      return { type: "hooks", hooks };
    }
    case "remove_hook":
      hooks.splice(
        hooks.findIndex((h) => h.id === m.id),
        1,
      );
      return { type: "hooks", hooks };
    case "mcp":
      for (const s of servers) if (s.state === "connecting") Object.assign(s, { state: "ready", tools: ["a", "b"] });
      return mcp();
    case "save_mcp":
    case "remove_mcp":
      if (m.version !== `v${version}`) return { type: "error", message: "mcp.json has changed since it was read; nothing was saved" };
      version++;
      if (m.type === "save_mcp") saveServer(m);
      else
        servers.splice(
          servers.findIndex((s) => s.name === m.name),
          1,
        );
      return mcp();
    case "revoke_mcp":
      for (const s of servers) if (m.ids.includes(s.id)) Object.assign(s, { state: "pending", tools: [] });
      return mcp();
    case "approve_mcp":
      for (const s of servers) if (m.ids.includes(s.id)) s.state = "connecting";
      return mcp();
    case "reconnect_mcp":
      Object.assign(
        servers.find((s) => s.name === m.name),
        { state: "ready", error: undefined, tools: ["query"] },
      );
      return mcp();
  }
}
