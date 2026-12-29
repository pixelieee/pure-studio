// The agents of other makers, one record each. They run as the maker's own program that the user has installed and signed
// in to: nothing of them is shipped, and no key or sign-in of theirs is read here. A new one is a new record.
import type { Modes } from "../guests/choices.ts";

/** A program by the name that one types, and the npm package it may come in. */
export interface Named {
  name: string;
  pack?: string;
}

/** Those that can be spoken here. */
export type Protocol = "acp" | "codex";

export interface Maker {
  id: string;
  name: string;
  /** Where the maker tells how to install it. */
  page: string;
  /** The program that one signs in to and that tells its version. */
  program: Named;
  /** Its installer puts it here, which is not always on PATH: "~" is the user's folder. */
  places?: string[];
  /** How it is talked to: the protocol, and what makes the program speak it. */
  talk: { protocol: Protocol; args: string[] };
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
  /** How the user signs out of it: a command, as above. It is the whole program that is signed out, not only here. */
  signOut: { args: string[]; asks?: true };
  /** Its own modes that do what the window says of one. The others are not offered. */
  modes: Modes;
  /** What the user has allowed for good in its own settings runs unasked, and it can't be told otherwise: the window says so. */
  rules?: true;
  untitled?: string;
}

/**
 * opencode changes files and runs commands without a question, unless it is told otherwise. This tells it for the one
 * process. Only questions and refusals stand here: it can never widen anything.
 *
 * Of its rules the last one that fits decides, and a rule that the user has too keeps the user's place in the row, where
 * a "*" of theirs may follow. So each is written with signs for any letter: as a rule that nobody else has it comes
 * last. `mode` is an older name for `agent` that is read after it, hence the same again, written in another way.
 *
 * "*_*" are the tools of MCP servers. Its helpers ("task") are refused: what one of them asks never gets out of it over
 * the protocol, and it would wait for ever; helpers that the user made may also have rules of their own.
 */
const asking = (edit: "ask" | "deny") => ({
  "edi?": edit,
  "bas?": "ask",
  "webfetc?": "ask",
  "websearc?": "ask",
  "*_**": "ask",
  "tas?": "deny",
});
const again = (edit: "ask" | "deny") => ({
  "ed?t": edit,
  "ba?h": "ask",
  "webfet?h": "ask",
  "websear?h": "ask",
  "**_*": "ask",
  "ta?k": "deny",
});
const ASKING = {
  permission: asking("ask"),
  agent: { build: { permission: asking("ask") }, plan: { permission: asking("deny") } },
  mode: { build: { permission: again("ask") }, plan: { permission: again("deny") } },
};

export const MAKERS: readonly Maker[] = [
  {
    id: "opencode",
    name: "opencode",
    page: "https://opencode.ai/docs/",
    program: { name: "opencode", pack: "opencode-ai" },
    places: ["~/.opencode/bin"],
    talk: { protocol: "acp", args: ["acp"] },
    env: { OPENCODE_CONFIG_CONTENT: JSON.stringify(ASKING) },
    version: ["--version"],
    status: { args: ["auth", "list"], count: "(\\d+) credentials?" },
    signIn: { args: ["auth", "login"], asks: true },
    signOut: { args: ["auth", "logout"], asks: true },
    modes: { build: "ask", plan: "plan" },
    untitled: "^New session\\b",
  },
  {
    id: "antigravity",
    name: "Antigravity",
    page: "https://antigravity.google/docs/cli",
    program: { name: "agy" },
    talk: { protocol: "acp", args: ["acp"] },
    version: ["--version"],
    status: { args: ["login", "--status"] },
    signIn: { method: "oauth-personal" },
    signOut: { args: ["logout"] },
    modes: { default: "ask", "accept-edits": "accept-edits", plan: "plan", auto: "auto" },
  },
  {
    id: "codex",
    name: "Codex",
    page: "https://developers.openai.com/codex/cli",
    program: { name: "codex", pack: "@openai/codex" },
    talk: { protocol: "codex", args: ["app-server"] },
    version: ["--version"],
    status: { args: ["login", "status"] },
    signIn: { args: ["login"] },
    signOut: { args: ["logout"] },
    // It could also run commands unasked in a sandbox, or let another model decide: neither is one of ours.
    modes: { "read-only": "ask", "full-access": "auto" },
    rules: true,
  },
];
