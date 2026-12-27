// The agents of other makers, one record each. They run as the maker's own program that the user has installed and signed
// in to: nothing of them is shipped, and no key or sign-in of theirs is read here. A new one is a new record.
import type { Modes } from "../acp/choices.ts";

/** A program by the name that one types, and the npm package it may come in. */
export interface Named {
  name: string;
  pack?: string;
}

export interface Maker {
  id: string;
  name: string;
  /** Where the maker tells how to install it. */
  page: string;
  /** The program that one signs in to and that tells its version. */
  program: Named;
  /** Its installer puts it here, which is not always on PATH: "~" is the user's folder. */
  places?: string[];
  /** The program that speaks the protocol, where it is not the same. `finds`: the variable that leads it to `program`. */
  speaker?: Named & { page: string; finds: string };
  /** What makes it speak the protocol. */
  acp: string[];
  /** Set for its process only, never in its settings. */
  env?: Record<string, string>;
  version: string[];
  /** Whether somebody is signed in: by how the command ends, or by a count that it prints ("0 credentials"). */
  status: { args: string[]; count?: string };
  /**
   * How it signs in: a method of the protocol, or a command. `asks`: the command asks its questions in a terminal, so it
   * gets a window of its own, and what is typed there does not pass through this app.
   */
  signIn: { method: string } | { args: string[]; asks?: true };
  /** Its own modes that do what the window says of one. The others are not offered. */
  modes: Modes;
  untitled?: string;
}

/**
 * opencode changes files and runs commands without a question, unless it is told otherwise. This tells it for the one
 * process; `plan` goes on refusing changes. Only questions and refusals stand here: it can never widen anything.
 */
const ASKING = {
  permission: { edit: "ask", bash: "ask" },
  agent: {
    build: { permission: { edit: "ask", bash: "ask" } },
    general: { permission: { edit: "ask", bash: "ask" } },
    plan: { permission: { edit: "deny", bash: "ask" } },
  },
};

export const MAKERS: readonly Maker[] = [
  {
    id: "opencode",
    name: "opencode",
    page: "https://opencode.ai/docs/",
    program: { name: "opencode", pack: "opencode-ai" },
    places: ["~/.opencode/bin"],
    acp: ["acp"],
    env: { OPENCODE_CONFIG_CONTENT: JSON.stringify(ASKING) },
    version: ["--version"],
    status: { args: ["auth", "list"], count: "(\\d+) credentials?" },
    signIn: { args: ["auth", "login"], asks: true },
    modes: { build: "ask", plan: "plan" },
    untitled: "^New session\\b",
  },
  {
    id: "antigravity",
    name: "Antigravity",
    page: "https://antigravity.google/docs/cli",
    program: { name: "agy" },
    acp: ["acp"],
    version: ["--version"],
    status: { args: ["login", "--status"] },
    signIn: { method: "oauth-personal" },
    modes: { default: "ask", "accept-edits": "accept-edits", plan: "plan", auto: "auto" },
  },
  {
    id: "codex",
    name: "Codex",
    page: "https://developers.openai.com/codex/cli",
    program: { name: "codex", pack: "@openai/codex" },
    speaker: {
      name: "codex-acp",
      pack: "@agentclientprotocol/codex-acp",
      page: "https://github.com/agentclientprotocol/codex-acp",
      finds: "CODEX_PATH",
    },
    acp: [],
    version: ["--version"],
    status: { args: ["login", "status"] },
    signIn: { args: ["login"] },
    // Its "workspace-write" runs commands unasked in a sandbox, and in "agent" another model decides: neither is one of ours.
    modes: { "read-only": "ask", "agent-full-access": "auto" },
  },
];
