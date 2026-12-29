// What `pure --rpc` says about its own settings and extensions (pure-agent: packages/code/docs/json-and-rpc.md).
import { OWN_SERVER } from "./browser.ts";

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
  /** Absent in a pure that remembers nothing. */
  memory?: Setting<boolean>;
  /** Whether the model is reminded to say what it does while it works. Absent in a pure that has no choice there. */
  narrate?: Setting<boolean>;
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
  /** Only when it is off. */
  enabled?: false;
}

/** One that the main agent gives work to. */
export interface SubAgent {
  name: string;
  description: string;
  source: "built-in" | "user" | "project";
  /** Which tools it has; all of the main agent's when absent. */
  tools?: string[];
  /** Absent: the main agent's. A model is "service/id". */
  model?: string;
  effort?: string;
  /** What it is told; only of the user's own. */
  prompt?: string;
  /** Stands for its file as it was read. Only one that has it can be changed: the others are not pure's to write. */
  version?: string;
}

/** The user's own instructions for every project. */
export interface OwnInstructions {
  file: string;
  text: string;
  /** The text as it was read, sent back with a change; null while there is no file. */
  version: string | null;
}

/** Whom something is remembered for: every project, or one. */
export type Level = "global" | "project";

/** Something the agent would remember, and asks the user about first. */
export interface Suggestion {
  id: number;
  level: Level;
  text: string;
  /** What the conversation had read by then that is neither the user's nor the project's: "example.com", "mcp:docs". */
  outside: string[];
}

/** What every conversation begins with: the lines kept for all projects and those for this one. */
export interface Memory {
  /** The user has turned it off: no conversation gets any of it. */
  off: boolean;
  /** The most of a file that a conversation gets, in bytes. */
  limit: number;
  files: { level: Level; path: string; text: string; bytes: number; problem?: string }[];
  suggestions: Suggestion[];
  /** The line that was just written, as it stands in the file. */
  added?: { level: Level; line: string };
  /** The line that was just taken out, and which of the file's it was. */
  removed?: { level: Level; line: string; at: number };
  /** What the agent changed by itself, the oldest first, without what was taken back. */
  saved?: MadeChange[];
}

/** One change of the agent. Both `added` and `removed`: one line in the place of another. */
export interface MadeChange {
  n: number;
  added?: { level: Level; line: string };
  removed?: { level: Level; line: string };
}

export interface Hook {
  source: "user" | "project" | "claude";
  event: string;
  matcher?: string;
  command: string | string[];
  shell?: string;
  name?: string;
  timeout?: number;
  onFailure?: string;
  /** Files of the project that the command runs. */
  scripts?: string[];
  status: "runs" | "off" | "pending" | "listed";
  id?: string;
}

export interface Server {
  name: string;
  source: "user" | "project";
  state: "ready" | "connecting" | "failed" | "disconnected" | "pending" | "off";
  error?: string;
  tools: string[];
  id?: string;
  /** What it is, as written: a project's whole, for the user to read before they approve it; their own without values. */
  declaration?: Record<string, unknown>;
  /** The names of the variables and headers of the user's own; pure keeps the values to itself. */
  envNames?: string[];
  headerNames?: string[];
}

/** Without the one of this app (main/browser), which is no setting of the user's. */
export const theirs = (servers: readonly Server[]): Server[] => servers.filter((s) => s.name !== OWN_SERVER || s.source !== "user");

export interface Servers {
  servers: Server[];
  /** The user's file as it was read, sent back with a change; null while there is none. Absent: it can't be changed. */
  version?: string | null;
  problems?: string[];
}
