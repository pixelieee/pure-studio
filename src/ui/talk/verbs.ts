// What a tool does, in one word.
import type { Word } from "../words.ts";

const VERBS: Record<string, Word> = {
  read: "读取",
  ls: "读取",
  edit: "修改",
  write: "写入",
  shell: "运行",
  grep: "查找",
  glob: "查找",
};
export const verbOf = (tool: string): Word => VERBS[tool] ?? "使用";
