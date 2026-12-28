// What a conversation with the agent of another maker needs of the protocol that the agent speaks. There is one of these
// for each protocol; the conversation itself, with its turns, questions and titles, is the same for all.
import type { Trouble } from "../../shared/guests.ts";
import type { Choice } from "./choices.ts";
import type { Json } from "./read.ts";

export interface Picture {
  media_type: string;
  data: string;
}

/** One answer that the agent takes to a question. Only "once" is a plain yes; what is not known here is "more". */
export interface Way {
  id: string;
  kind: "once" | "no" | "more";
  /** In the agent's words; or how long it lasts, for the window to say. */
  name?: string;
  lasts?: "turn" | "session";
}

/** The conversation, as the protocol sees it. */
export interface Listener {
  /** Something that the agent said or did, as a `session/update` of the Agent Client Protocol: the others are put into it. */
  hear(update: Json): void;
  /** What can be chosen, what is chosen, or how full it is has changed. */
  news(): void;
  titled(title: string): void;
  /** A call that waits for the user. The id of the way they chose; undefined when nobody will answer any more. */
  ask(call: Json, ways: readonly Way[]): Promise<string | undefined>;
}

export interface Speech {
  readonly pictures: boolean;
  /** It can go on with a conversation from before. */
  readonly reopens: boolean;
  readonly choices: readonly Choice[];
  /** In tokens; 0 for what it has not said. */
  readonly context: { used: number; size: number };

  /** One line of its program, and the end of it. */
  read(line: string): void;
  close(why: string): void;

  hello(): Promise<void>;
  /** Begin a conversation; from then on everything is about that one. Gives the agent's name for it. */
  fresh(): Promise<string>;
  /** Go on with one from before. What was said in it is heard before this ends. */
  load(session: string): Promise<void>;
  /** `about`: as in a `Choice`. */
  choose(about: string, value: string): Promise<void>;
  /** One turn, to its end: why it ended, in the words of the Agent Client Protocol. */
  say(content: string, images: readonly Picture[]): Promise<string>;
  /** End the turn early; `say` then ends with "cancelled". */
  cancel(): void;
  /** The title that the agent gave it, "" while there is none. Rejects where it never has one. */
  title(): Promise<string>;
  /** What of a failure the user can do something about. */
  trouble(e: unknown): Trouble | null;
}

/** Where a conversation takes place. */
export interface Setting {
  /** The agent's name, for messages. */
  name: string;
  cwd: string;
  /** Of this app. */
  version: string;
  write: (line: string) => void;
}

export type Speak = (at: Setting, to: Listener) => Speech;

/** Until it answers for the first time, and until it has a session, in ms. Some look a project over first. */
export const HELLO = 120_000;
export const SESSION = 180_000;
/** For what is only a question about what it has. */
export const QUICK = 30_000;
