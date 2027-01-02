// The tools with which an agent uses the web tabs of its task, by name: the main process serves them (main/browser), and
// the window puts what was done with them into words (ui/talk/labels/browser-label.ts).

/** Our own MCP server, as pure knows it. Not a name that a server of the user's would have. */
export const OWN_SERVER = "pure_studio";

export const PAGE_TOOLS = [
  "browser_open",
  "browser_read",
  "browser_click",
  "browser_type",
  "browser_press",
  "browser_login",
  "browser_scroll",
  "browser_screenshot",
] as const;
export type PageTool = (typeof PAGE_TOOLS)[number];

const PREFIX = `mcp__${OWN_SERVER}__`;

/** Which of these tools a call is for, by the name that pure gives it; null for any other. */
export function pageTool(tool: string): PageTool | null {
  const name = tool.startsWith(PREFIX) ? tool.slice(PREFIX.length) : "";
  return PAGE_TOOLS.find((t) => t === name) ?? null;
}

/** The first line of a result: the address of the page that it is about. Written by the main process, never by a page. */
export const AT = "page: ";
/** Lines below it: the refs that are in a frame of another site, and such a site that has the keyboard. */
export const FRAME = "frame of ";
export const KEYS = "keyboard in a frame of ";
