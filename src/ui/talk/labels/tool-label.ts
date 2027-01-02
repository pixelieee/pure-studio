// What a tool does, in a word or two.
import { shortOf } from "../../../shared/address.ts";
import { pageTool } from "../../../shared/browser.ts";
import type { T, Word } from "../../words.ts";
import { type Drawn, drawnAs } from "./board-label.ts";
import { type Deed, toldOf, verbIn } from "./browser-label.ts";
import { type Use, usedAs } from "./computer-label.ts";

const VERBS: Record<string, Word> = {
  read: "读取",
  ls: "读取",
  edit: "编辑",
  write: "写入",
  delete: "删除",
  move: "移动",
  shell: "运行",
  shell_output: "查看后台命令",
  shell_stop: "停止后台命令",
  grep: "查找",
  glob: "查找",
  agent: "分给",
  send: "告诉",
  stop: "停止",
  skill: "使用技能",
  remember: "记住",
  web_search: "搜索网页",
  web_fetch: "打开网页",
};
export const verbOf = (tool: string): Word => VERBS[tool] ?? "使用";

/** The server and the tool in the name of a tool that an MCP server brings. */
export const mcp = (tool: string): RegExpExecArray | null => /^mcp__(.+?)__(.+)$/.exec(tool);

/** What a step does, and to what: "读取 config.ts", "github create_issue". What the agent calls a command says both. */
export function told(
  step: { tool: string; what: string; title?: string; deed?: Deed; use?: Use; drawn?: Drawn },
  t: T,
): [verb: string, what: string] {
  if (step.title) return [step.title, ""];
  if (step.tool === "ask_user") return [t("向你提问"), ""];
  if (step.use) return usedAs(step.use, t);
  if (step.deed) return toldOf(step.deed, t);
  const own = pageTool(step.tool);
  if (own) return [t(verbIn(own)), shortOf(step.what)];
  if (step.drawn) return drawnAs(step.drawn, t);
  const [, server, tool] = mcp(step.tool) ?? [];
  return server
    ? [server, [tool, step.what].filter(Boolean).join(" · ")]
    : [t(verbOf(step.tool)), step.what || (VERBS[step.tool] ? "" : step.tool)];
}
