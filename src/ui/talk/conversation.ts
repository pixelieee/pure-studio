// What a conversation in the window consists of. How the agent's lines change it is in thread.ts.
import type { FileChange } from "../../shared/bridge.ts";
import type { OwnAsk } from "../../shared/own-asks.ts";
import type { Question, Summed, Ways } from "../../shared/protocol.ts";
import type { Row } from "../review/diff.ts";
import type { Todo } from "./after/plan-items.ts";
import type { Named } from "./labels/board-label.ts";
import type { Deed, Told } from "./labels/browser-label.ts";
import type * as onComputer from "./labels/computer-label.ts";
import type { Aside } from "./notes/side-questions.ts";
import type { Step } from "./steps/step.ts";
import type { Writes } from "./steps/streaming-call.ts";

export type Item =
  /**
   * `reply`: what was answered at once, when it was sent while a task ran (null: not yet, `saying` is what there is of it); `aside` is its number. `side`:
   * a side question, which the agent does not know of. `unsent`: the agent was gone before it took the message in.
   */
  | {
      kind: "user";
      id: number;
      pictures?: string[];
      text: string;
      aside?: number;
      reply?: string | null;
      saying?: string;
      missed?: true;
      side?: true;
      unsent?: true;
      /** To a worker, which ended without reading it. */
      unread?: true;
      /** The main agent wrote it to a worker, in Markdown; not the user. */
      told?: true;
      /** The workers its work was shared among. */
      team?: Mate[];
      /** The agent's checklist, under the last message of the task it is for. */
      todos?: Todo[];
    }
  | { kind: "text"; id: number; text: string }
  /** What the model thought. `took` is 0 while it still thinks. */
  | { kind: "thought"; id: number; of?: string; text: string; began: number; took: number }
  | { kind: "steps"; id: number; of?: string; steps: Step[] }
  | { kind: "note"; id: number; tone: "plain" | "bad"; note: Note; detail: string /** A new try that came through. */; over?: true }
  /** The conversation was made shorter by itself or on request: how long it was, in tokens. `failed`: why it was not. */
  | ({ kind: "packed"; id: number; before: number; failed?: string } & Summed)
  /** What the user wrote to a worker, which ended without reading it. */
  | { kind: "unread"; id: number; worker: string; texts: string[] }
  /** `at`: when, in ms; a conversation opened again does not say. */
  | { kind: "end"; id: number; at: number; took: number; edited: boolean; files?: Touched[]; more?: number };

/** What a turn did to a file, as its end tells it. */
export type Touched = Pick<FileChange, "path" | "added" | "removed">;

/** A worker as the conversation keeps it: when it ran, on the agent's clock, and how it ended. `ended` is 0 while it works. */
export interface Mate {
  name: string;
  state: "queued" | "working" | "done" | "failed" | "stopped";
  /** 0 before it has started. */
  began: number;
  ended: number;
}

/** What was said, what came of it, and how it ended. */
export interface Turn {
  id: number;
  user?: Extract<Item, { kind: "user" }>;
  /** The agent's words, thoughts and steps, in their order. */
  items: Item[];
  notes: Item[];
  end?: Extract<Item, { kind: "end" }>;
  /** What came after its end, without a message. */
  after: Item[];
}

export type Note = "failed" | "retry" | "interrupted" | "limit" | "cut" | "refused" | "ended" | "unstarted";

/** Something only the user can decide; the task waits. */
export type Ask =
  | {
      kind: "approve";
      id: string;
      agent: string;
      tool: string;
      what: string;
      permission: string;
      reason: string;
      always: string;
      change: Row[];
      /** What else the call is given, by name: nothing of it is kept from the user. */
      rest: [name: string, value: string][];
      /** What it would do in a web page of the task. */
      deed?: Deed;
      /** How the agent of another maker may be allowed it. */
      ways?: Ways;
    }
  | { kind: "question"; id: string; agent: string; questions: Question[] }
  /** Asked by the app itself, and answered to it. */
  | { kind: "own"; id: string; agent: string; about: OwnAsk };

export interface Thread {
  /** The folder that the paths in it are in, where that is not the project: a worker's own copy of it. */
  copy?: string;
  items: Item[];
  asks: Ask[];
  /** Sent, not taken in by the agent yet. */
  queued: Waiting[];
  /** Sent while the task runs, not taken in yet, answered at once. */
  asides: Aside[];
  running: boolean;
  /** What each agent knows of the web pages of the task. */
  pages: Readonly<Record<string, Told>>;
  /** What the agent of the task knows of the windows of desktop programs. */
  programs: onComputer.Shown;
  /** What the pages on the board are called. */
  onBoard: Named;
  /** When the running task began (the agent's clock), and whether it changed files. */
  began: number;
  edited: boolean;
  /** Since when all of it waits for an answer of the user, 0 while it works (see steps/working-time.ts). */
  held: number;
  /** The user has stopped what runs, also when the agent has not told of its beginning yet. */
  halted?: boolean;
  /** Nothing is left to do but wait for what runs beside it: a message that comes now is taken in at once. */
  waits?: boolean;
  /** Since when the agent makes room in its context, on its clock; 0 or absent while it does not. */
  packing?: number;
  /** The call that its agent is writing at this moment. */
  writes?: Writes;
  next: number;
}

/** A message on its way to the agent. */
export interface Waiting {
  /** A turn begins with it: the agent takes it in first, whatever comes after. */
  begins?: true;
  /** The task is being stopped for it. */
  now?: true;
  /** It is kept in the window until the task is over: the agent has not heard of it. */
  held?: true;
  text: string;
  pictures: readonly string[];
}
