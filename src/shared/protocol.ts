// The lines `pure --rpc` writes, as far as the window uses them (pure-agent: packages/code/docs/json-and-rpc.md).
// Lines come from another process: parseLine checks the envelope, and readers ignore types they do not know.

export type Mode = "ask" | "accept-edits" | "plan" | "auto";
export type Effort = "minimal" | "low" | "medium" | "high" | "xhigh" | "max";

export interface Question {
  question: string;
  header: string;
  options: { label: string; description?: string }[];
  multiSelect?: boolean;
}

type Block = { type: string; text?: string; source?: { type: string; media_type?: string; data?: string } };

/** How a guest may be allowed something: `once` when it can be just this time, and whatever else, in its own words. */
export interface Ways {
  once: boolean;
  more: { id: string; name?: string; lasts?: "turn" | "session" }[];
}

/**
 * An agent of another maker, as the main process presents it: by the same lines as pure, with what it can do. The window
 * offers nothing else, and does not know more about it.
 */
export interface Guest {
  id: string;
  name: string;
  /** Those of the modes that it has. */
  modes: Mode[];
  /** Whether another model can be chosen. */
  models: boolean;
  /** What it calls the one it uses. */
  modelName?: string;
  /** What the user has allowed for good in settings of its own is not asked about in any mode. */
  rules: boolean;
  /** Whether it takes pictures. */
  pictures: boolean;
  /** Whether it opens a conversation again after its process ended. */
  reopens: boolean;
}

/** An event of the conversation. */
export type AgentEvent =
  | { type: "user"; content: string | Block[]; steer?: boolean }
  | { type: "thinking" | "text"; delta: string }
  | { type: "tool_call"; id: string; name: string; input: Record<string, unknown> }
  /** A piece of the arguments of a call that is being written: JSON that is not whole. `index`: which call of the reply. */
  | { type: "call_writing"; index: number; name: string; delta: string }
  /** A call is written, and the rest of the reply still comes: to be seen, not done yet. It follows as `tool_call`. */
  | { type: "call_written"; name: string; input: Record<string, unknown> }
  /** Of a guest: a call turned out to be another one, or got what it lacked. */
  | { type: "tool_change"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_output"; id: string; delta: string }
  | { type: "tool_result"; id: string; name: string; output: string | Block[]; isError: boolean }
  | {
      type: "approval_request";
      id: string;
      name: string;
      input: Record<string, unknown>;
      permission: string;
      reason?: string;
      always?: string;
      /** Of a guest, which has its own ways to allow and takes no reason for a no. */
      ways?: Ways;
    }
  | { type: "approval"; id: string; allow: boolean }
  | { type: "question_request"; id: string; questions: Question[] }
  /** A sub-agent or a worker of a swarm; its own events come with `agent` set to its path. */
  /** `worktree`: the folder of its own copy of the project; the paths that it names are in there. */
  | { type: "subagent_start"; path: string; role?: string; title?: string; after?: string[]; worktree?: string }
  /** A worker waits to start: for those named in `after`, or for room. It starts, or ends without having started. */
  | { type: "subagent_queued"; path: string; role?: string; title?: string; after: string[] }
  /** `unread`: what the user wrote to a worker and nobody has read. The main agent is not told of it. */
  | { type: "subagent_end"; path: string; stopReason: string; error?: string; unread?: string[] }
  | { type: "retry"; reason: string }
  /** The model has ended its turn: the task only waits for what runs beside it, until the next event of its agent. */
  | { type: "waiting" }
  /** It summarizes the conversation to make room in its context; nothing else comes until that is over. */
  | { type: "compaction_start"; trigger?: string; tokens: number }
  /** `error`: why it did not work. */
  | ({ type: "compaction"; ok: boolean; tokensBefore: number; trigger?: string; error?: string } & Summed)
  | { type: "failure"; message: string }
  | { type: "done"; stopReason: string; usage: { inputTokens: number; outputTokens: number } };

/** What a conversation was compacted into, in words, and how many messages of the user the agent goes on seeing word for word, and how many older ones not. */
export interface Summed {
  summary?: string;
  quoted?: { kept: number; left: number };
}

/** The state of a session's process: answers `state`, `set`, `rename`, and part of `opened`. */
export interface AgentState {
  provider: string | null;
  model: string | null;
  /** Why the service that was chosen can't be used, in the agent's words; there is no provider then. */
  problem?: string;
  /** Absent for a guest whose model has no levels, or others than these. */
  effort?: Effort;
  mode: Mode;
  /** Absent for pure. */
  guest?: Guest;
  session: string | null;
  title: string;
  contextWindow: number | null;
  /** `context`: the size of the last request and its answer. The others count the conversation; `input` holds what came from the cache. */
  stats: { context: number; input?: number; output?: number; cacheRead?: number };
  /** Whether it may give work to other agents. Absent in a pure from before the switch. */
  swarm?: boolean;
}

export interface SessionMeta {
  id: string;
  cwd: string;
  title: string;
  model: string;
  updated: number;
  /** The guest that has it; absent for pure. */
  agent?: string;
}

export interface ModelEntry {
  provider: string;
  id: string;
  name?: string;
  efforts?: Effort[];
  /** When it came out, in seconds since 1970, where the service says. */
  created?: number;
}

/** A model service pure knows, and whether it can be used. */
export interface ProviderEntry {
  name: string;
  configured: boolean;
}

/** What a service said when it was asked for its models with the key and the address that it has now. */
export interface ProviderCheck {
  /** `unknown`: it gives no list, which is no failure; only the first message will tell. */
  result: "ok" | "unknown" | "no_key" | "key_refused" | "wrong_address" | "no_connection" | "timed_out" | "failed";
  models?: number;
  /** Its own words. */
  message?: string;
}

/** What is still there of a service that was removed, and why: `unused` is a saved key that only has a name like its own. */
export interface Kept {
  name: string;
  reason: "environment" | "shared" | "unused";
}

/** Instructions kept under a name: a prompt that starts with "/skill:<name>" goes out with them. */
export interface SkillEntry {
  name: string;
  description: string;
  /** False for one that only the model may use. */
  userInvocable: boolean;
}

/** A command that goes on beside the agent: said when it goes there, and when it has ended. */
export interface BackgroundCommand {
  id: string;
  command: string;
  /** What it is for, in the agent's words. */
  description?: string;
  /** It does not end by itself, as a development server; the task does not wait for it. */
  service: boolean;
  startedAt: number;
  endedAt?: number;
  /** Null for one that was stopped. */
  exitCode?: number | null;
  stoppedBy?: "model" | "user" | "task" | "limit";
}

/** One line of output: an event of an agent, or an answer to a request. */
export type AgentLine =
  | { kind: "event"; agent: string; time: number; event: AgentEvent }
  | { kind: "reply"; type: string; req?: number; body: Record<string, unknown> };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** A line of output, or undefined when it is not one of ours. */
export function parseLine(line: string): AgentLine | undefined {
  let v: unknown;
  try {
    v = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (!isObject(v)) return undefined;
  if (isObject(v.event) && typeof v.event.type === "string")
    return { kind: "event", agent: String(v.agent ?? "agent"), time: Number(v.time) || 0, event: v.event as AgentEvent };
  if (typeof v.type !== "string") return undefined;
  return { kind: "reply", type: v.type, ...(typeof v.req === "number" ? { req: v.req } : {}), body: v };
}
