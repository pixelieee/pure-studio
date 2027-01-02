// A step: one thing the agent did with a tool, as the conversation shows it.
import type { Row } from "../../review/diff.ts";
import type { Drawn } from "../labels/board-label.ts";
import type { Deed } from "../labels/browser-label.ts";
import type { Use } from "../labels/computer-label.ts";

/** One thing the agent did with a tool. */
export interface Step {
  id: string;
  tool: string;
  /** What it was done to: a path, a command, a pattern. */
  what: string;
  /** What a command is for, in the agent's words. Where the user is asked, the command itself is shown. */
  title?: string;
  /** `stopped`: the user, or the end of the task, cut it short. */
  state: "running" | "done" | "failed" | "stopped";
  output: string;
  /** Of a command: its exit code, null when it was ended before it could tell. */
  code?: number | null;
  /** When it began, and how long it went on, in ms; 0 where nothing says so. */
  began: number;
  took: number;
  /** What it gave back to look at: a screenshot. */
  pictures?: string[];
  /** What an edit does to the file. */
  change?: Row[];
  /** The user, or the mode, did not let it run. */
  refused?: boolean;
  /** What it did in a web page of the task. */
  deed?: Deed;
  /** What it did on the board. */
  drawn?: Drawn;
  /** What it did in a desktop program. */
  use?: Use;
  /** Of a command that goes on in the background: its name there. */
  beside?: string;
}

/** What a call is about that looks at a command in the background, or stops it: what that one is for. "" for other calls. */
export function besideOf(series: readonly { kind: string; steps?: Step[] }[], tool: string, { id }: Record<string, unknown>): string {
  if (tool !== "shell_output" && tool !== "shell_stop") return "";
  const began = series.flatMap((i) => i.steps ?? []).findLast((s) => s.beside === id);
  return began?.title || began?.what || "";
}
