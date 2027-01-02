// What people call a program. Its file says so for most; a few that come with Windows go by another name. Pure.
import { baseName } from "../../parts/path.ts";
import type { T, Word } from "../../words.ts";

const KNOWN: Record<string, Word> = {
  notepad: "记事本",
  calc: "计算器",
  calculatorapp: "计算器",
  mspaint: "画图",
  explorer: "文件资源管理器",
  systemsettings: "系统设置",
};

/** `program`: its path or its file. `own`: what it calls itself, where that is known. */
export function nameIn(program: string, t: T, own = ""): string {
  const file = baseName(program).replace(/\.exe$/i, "");
  const known = KNOWN[file.toLowerCase()];
  if (known) return t(known);
  return own || (file === file.toLowerCase() ? file.charAt(0).toUpperCase() + file.slice(1) : file);
}
