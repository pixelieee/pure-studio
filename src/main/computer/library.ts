// The library that uses desktop programs, as far as this app knows it. It is no part of the app: PURE_STUDIO_COMPUTER
// names the folder that it was built into, and without that an agent has no such tools and the window shows nothing of them.
import path from "node:path";
import { pathToFileURL } from "node:url";

/** What the user allows in a program, by its key. */
export type Permissions = ReadonlyMap<string, "look" | "act" | "never">;

export interface UsedWindow {
  ref: string;
  title: string;
  /** Full path. */
  program: string;
  /** What the program calls itself, in the user's language. */
  name?: string;
}

/** A step that waits for the user's word. All but the verb in `does` was written by the program. */
export interface Question {
  program: string;
  name?: string;
  window: string;
  does: string;
  receiver?: string;
  fields: { name: string; value: string }[];
}

/** What the hand does, as it happens. `at`: the point, and the size of the window, in the window's pixels. */
export type HandEvent =
  | { type: "started"; program: string }
  | { type: "looked"; window: UsedWindow }
  | { type: "begins"; window: UsedWindow; at?: { x: number; y: number; width: number; height: number } }
  | { type: "ended"; record: { refusal?: string; window?: UsedWindow } }
  | { type: "stopped" };

/** Uses programs for one task, in the background. */
export interface Hand {
  windows(): Promise<{ ref: string; info: { program: string; name?: string } }[]>;
  /** Nothing is sent to any program after it, until `resume`. */
  stop(): void;
  resume(): void;
  close(): void;
  /** Brings a window to the front; false when the system did not allow it. */
  show(window: string): Promise<boolean>;
  /** A picture that does not wait for the steps. `jpeg` is in base64. Undefined when nothing changed since that stamp. */
  picture(
    window: string,
    options: { since?: string; maxSide: number },
  ): Promise<{ jpeg: string; width: number; height: number; stamp: string } | undefined>;
}

/** The same as tools for a model. */
export interface HandTools {
  definitions: { name: string; description: string; inputSchema: object }[];
  call(
    name: string,
    input: Record<string, unknown>,
    signal: AbortSignal,
  ): Promise<{ text: string; image?: string; isError?: boolean } | undefined>;
}

export interface Library {
  createHand(host: {
    permissions(): Permissions;
    ask(question: Question, signal: AbortSignal): Promise<boolean>;
    tell(event: HandEvent): void;
  }): Hand;
  /** `allow` tells the model how a program gets allowed. */
  createTools(hand: Hand, allow: string): HandTools;
  /** Everything is allowed only with "act", and "never" is final. What is between them, now or later, is less than "act". */
  judgeProgram(program: { program: string }, permissions: Permissions): { level: string; why: string; warning?: string };
  /** The path as `Permissions` has it. */
  programKey(program: string): string;
}

/** Null without a folder, and when there is no library in it. */
export async function loadLibrary(folder: string | undefined): Promise<Library | null> {
  if (!folder) return null;
  try {
    const found = (await import(pathToFileURL(path.join(folder, "index.js")).href)) as Partial<Library>;
    const { createHand, createTools, judgeProgram, programKey } = found;
    if (createHand && createTools && judgeProgram && programKey) return { createHand, createTools, judgeProgram, programKey };
    throw new Error("it is not the library that this app knows");
  } catch (e) {
    console.error(`PURE_STUDIO_COMPUTER: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}
