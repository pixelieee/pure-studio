// The tools with which an agent uses the user's desktop programs, by name: the main process serves them (main/computer),
// and the window puts what was done with them into words (ui/talk/labels/computer-label.ts).

/** The MCP server that has them. It is not that of the web tabs, as here this app asks the user itself, and not pure. */
export const COMPUTER_SERVER = "pure_studio_computer";

export const COMPUTER_TOOLS = ["computer_windows", "computer_open", "computer_look", "computer_act"] as const;
export type ComputerTool = (typeof COMPUTER_TOOLS)[number];

const PREFIX = `mcp__${COMPUTER_SERVER}__`;

/** Which of these tools a call is for, by the name that pure gives it; null for any other. */
export function computerTool(tool: string): ComputerTool | null {
  const name = tool.startsWith(PREFIX) ? tool.slice(PREFIX.length) : "";
  return COMPUTER_TOOLS.find((t) => t === name) ?? null;
}

/** What the user is asked: whether a task may use a program, or may do one step that perhaps can't be undone. */
export type ProgramQuestion = {
  /** Full path of the program, what it calls itself, and its icon as a data URL. */
  program: string;
  name?: string;
  icon?: string;
} & (
  | {
      kind: "program";
      /** It is only looked at. */
      looks: boolean;
      /** What it can reach that one may not expect. */
      reach?: "files" | "settings";
      /** What else the library says that the user should know first. */
      warning?: string;
      /** It is where any program could have put it, so its name says little. */
      odd: boolean;
    }
  | {
      kind: "step";
      window: string;
      /** Such as `press button "Send"`. */
      does: string;
      /** Who seems to get it. */
      receiver?: string;
      /** What the window's fields hold. */
      fields: { name: string; value: string }[];
    }
);

/** What the agent of a task does with a program at this moment. */
export interface ComputerNow {
  program: string;
  name?: string;
  icon?: string;
  /** The window's title; "" until one is known. */
  title: string;
  /** Where in the window it does something, from 0 to 1 each way, and how wide the window was then for its height. */
  at?: { x: number; y: number; wide: number };
}

/** What a window looks like, as a data URL. `stamp` names it, to ask whether it still looks so. */
export interface ComputerPicture {
  url: string;
  width: number;
  height: number;
  stamp: string;
}

/** What the agent of a task uses now; null once it uses none. */
export interface ComputerNews {
  task: string;
  now: ComputerNow | null;
}
