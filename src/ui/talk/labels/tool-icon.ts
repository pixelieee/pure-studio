// The icon of a step, by its tool.
import { boardTool } from "../../../shared/board-tools.ts";
import { pageTool } from "../../../shared/browser.ts";
import { computerTool } from "../../../shared/computer.ts";
import type { IconName } from "../../parts/icons.tsx";

const ICONS: Record<string, IconName> = {
  read: "file",
  ls: "folder",
  grep: "find",
  glob: "find",
  edit: "pen",
  write: "pen",
  delete: "pen",
  move: "pen",
  shell: "term",
  shell_output: "term",
  shell_stop: "term",
  agent: "crew",
  skill: "book",
  web_search: "web",
  web_fetch: "web",
};

/** What stands for a tool. */
export const iconOf = (tool: string): IconName =>
  ICONS[tool] ?? (pageTool(tool) ? "web" : computerTool(tool) ? "app" : boardTool(tool) ? "pen" : "tool");
