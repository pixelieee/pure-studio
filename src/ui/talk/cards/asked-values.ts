// What else a call is given, as its approval card names it: nothing is left out, and what all agents mean the same by has a word.

import { duration, type T, type Word } from "../../words.ts";
import { mcp } from "../labels/tool-label.ts";
import type { Ask } from "../thread.ts";

/** What agents call the folder that a command runs in, and the file that a call is about. */
const FOLDER = /^(cwd|workdir|working_directory)$/;
const FILE = /^(path|file_?path)$/i;

/** How long a command may take, or is waited for, where the name of the value says in what it is counted. */
const LIMIT = /^timeout_?(seconds|ms)$/i;

/** The name of a value that a call was given. What a command is for is the model's word. */
const nameOf = (name: string, tool: string): Word | null =>
  FOLDER.test(name) ? "文件夹" : FILE.test(name) ? "路径" : tool === "shell" && name === "description" ? "用途" : null;

/** A limit is a round number: whole minutes are told without seconds. */
function limitOf(ms: number, lang: Parameters<typeof duration>[1]): string {
  const minutes = ms / 60_000;
  return Number.isInteger(minutes) ? (lang === "zh" ? `${minutes} 分钟` : `${minutes} min`) : duration(ms, lang);
}

type Call = Pick<Extract<Ask, { kind: "approve" }>, "tool" | "rest">;

/** Whether the command goes on beside the task: until it has ended, or as a service, which outlasts the task. */
export function besideOf({ tool, rest }: Call): "command" | "service" | null {
  const has = (name: string) => tool === "shell" && rest.some(([n, value]) => n === name && value === "true");
  return has("service") ? "service" : has("background") ? "command" : null;
}

/** The values of a call by their names. Those of an MCP server's tool keep the names that it gives them. */
export function valuesOf(call: Call, t: T, lang: Parameters<typeof duration>[1]): [name: string, value: string][] {
  if (mcp(call.tool)) return call.rest;
  const beside = besideOf(call);
  const way: [string, string][] = beside
    ? [[t("运行方式"), t(beside === "service" ? "作为服务运行，任务结束后继续运行" : "在后台运行，任务会等它结束")]]
    : [];
  const rest = call.rest.filter(([name]) => !(beside && (name === "background" || name === "service")));
  return [
    ...way,
    ...rest.map(([name, value]): [string, string] => {
      const limit = call.tool === "shell" && LIMIT.exec(name);
      if (limit && Number(value) > 0) return [t("时限"), limitOf(Number(value) * (limit[1]!.toLowerCase() === "ms" ? 1 : 1000), lang)];
      const known = nameOf(name, call.tool);
      return [known ? t(known) : name, value];
    }),
  ];
}
