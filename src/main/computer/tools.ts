// What an agent is told of the tools for desktop programs. The words are the library's; what is added is what only this
// app can say: which other tools there are, and that the user is asked.
import { COMPUTER_TOOLS, type ComputerTool } from "../../shared/computer.ts";
import type { ToolInfo } from "../browser/server.ts";
import type { Library } from "./library.ts";

/** How a program gets allowed. */
export const ALLOW = "To use one, name its full path in computer_open: the user is asked about it then.";

const TITLES: Record<ComputerTool, string> = {
  computer_windows: "List windows",
  computer_open: "Open a program",
  computer_look: "Look at a window",
  computer_act: "Act in a window",
};
/** Each request to a model carries this, so it is short. */
const MORE: Partial<Record<ComputerTool, string>> = {
  computer_windows: "For desktop programs only: use the browser tools for web pages, and your own tools for files and commands.",
  computer_open: "The user is asked about each program once.",
};

/** Whether a tool only looks, so that it works while a plan is made. */
export const onlyLooks = (tool: string): boolean => tool === "computer_windows" || tool === "computer_look";

/** The tools of the library that this app knows. */
export function toolsOf(library: Library): ToolInfo[] {
  // Nothing is started for this: a hand begins with its first call.
  const hand = library.createHand({ permissions: () => new Map(), ask: async () => false, tell: () => {} });
  const { definitions } = library.createTools(hand, ALLOW);
  hand.close();
  return COMPUTER_TOOLS.flatMap((name) => {
    const found = definitions.find((d) => d.name === name);
    if (!found) return [];
    return {
      name,
      description: [found.description, MORE[name]].filter(Boolean).join(" "),
      inputSchema: found.inputSchema as Record<string, unknown>,
      annotations: { title: TITLES[name], readOnlyHint: onlyLooks(name), openWorldHint: false },
    };
  });
}
