// What `pure --rpc` says about its own settings and extensions (pure-agent: packages/code/docs/json-and-rpc.md).

/** One of the agent's settings: what the next task here uses, and where that comes from. */
export interface Setting<T> {
  value: T;
  source: "user" | "project" | "environment" | "default";
  /** The environment variable that decides, with that source. */
  variable?: string;
  /** What the user saved, also when something else decides. */
  user?: T;
}

export interface Config {
  provider: Setting<string | null>;
  model: Setting<string | null>;
  effort: Setting<string>;
  "compaction.auto": Setting<boolean>;
  repeatGuard: Setting<unknown>;
  protectedPaths: Setting<string[]>;
  "swarm.workers": Setting<number>;
}

/** New values by name; null goes back to the default. */
export type ConfigPatch = Partial<Record<keyof Config, unknown>>;

export interface Instructions {
  files: { path: string; source: "user" | "project"; truncated?: boolean }[];
  skipped: { path: string; reason: string }[];
}

export interface Skill {
  name: string;
  description: string;
  source: "user" | "project" | "path";
  path: string;
}

export interface Hook {
  source: "user" | "project" | "claude";
  event: string;
  matcher?: string;
  command: string | string[];
  shell?: string;
  name?: string;
  /** Files of the project that the command runs. */
  scripts?: string[];
  status: "runs" | "pending" | "listed";
  id?: string;
}

export interface Server {
  name: string;
  source: "user" | "project";
  state: "ready" | "connecting" | "failed" | "disconnected" | "pending" | "off";
  error?: string;
  tools: string[];
  id?: string;
  /** What a project's server would start, for the user to read before they approve it. */
  declaration?: Record<string, unknown>;
}
