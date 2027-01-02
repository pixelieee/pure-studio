// The tools with which an agent reads the board of its conversation and draws on it, by name: the main process serves them
// (main/board/board-tools.ts), and the window puts what was done with them into words.

/** The MCP server that has them. */
export const BOARD_SERVER = "pure_studio_board";
export const BOARD_TOOLS = ["board_read", "board_edit", "board_comment"] as const;
export type BoardTool = (typeof BOARD_TOOLS)[number];

const PREFIX = `mcp__${BOARD_SERVER}__`;

/** Which of these tools a call is for, by the name that pure gives it; null for any other. */
export function boardTool(tool: string): BoardTool | null {
  const name = tool.startsWith(PREFIX) ? tool.slice(PREFIX.length) : "";
  return BOARD_TOOLS.find((t) => t === name) ?? null;
}
