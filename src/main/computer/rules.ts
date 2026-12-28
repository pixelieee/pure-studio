// How far a program may ever be used, whatever the user says. The library knows those that are never touched, such as
// terminals, and the browsers; this adds what is of this app's own making.
import path from "node:path";
import type { ProgramQuestion } from "../../shared/computer.ts";
import type { Library } from "./library.ts";

export type Rule = { warning?: string | undefined } & (
  | { level: "never"; why: string }
  /** `why`: said to the agent when it wants to do more. */
  | { level: "look"; why: string }
  | { level: "act"; reach?: Extract<ProgramQuestion, { kind: "program" }>["reach"] }
);

const words = (text: string) => new Set(text.trim().split(/\s+/));

const WEB = "This is a web browser, which can only be looked at. Use the browser tools for web pages.";
/** A code editor holds a terminal, and changes files as the agent can do itself. */
const EDITOR = "Code editors can only be looked at. Use your own tools for files and commands.";
const EDITORS = words(`code code-insiders vscodium codium devenv studio64 idea64 pycharm64 webstorm64 phpstorm64 clion64 goland64 rider64
  rubymine64 datagrip64 rustrover64 sublime_text notepad++ zed eclipse gvim`);
/** No such list is ever whole: what would send money is asked each time in any program. */
const MONEY = "Programs for trading and banking can only be looked at. The user does such steps themselves.";
const TRADERS = words("terminal64 metatrader metaeditor64 tradingview thinkorswim tws ibgateway hexin mainfree tdxw wmain");

const REACH = { explorer: "files", systemsettings: "settings", control: "settings" } as const;

const nameOf = (program: string) =>
  path.win32
    .basename(program)
    .toLowerCase()
    .replace(/\.exe$/, "");

/** `own`: the program that this app runs in. */
export function ruleOf(library: Library, program: string, own: string): Rule {
  const key = library.programKey(program);
  if (key === library.programKey(own)) return { level: "never", why: "an agent app" };
  const { level, why, warning } = library.judgeProgram({ program }, new Map([[key, "act"]]));
  if (level === "never") return { level, why };
  if (level === "look") return { level, why: WEB, warning };
  if (level !== "act") return { level: "look", why: `${why}. It can only be looked at.`, warning };
  const name = nameOf(program);
  if (EDITORS.has(name)) return { level: "look", why: EDITOR, warning };
  if (TRADERS.has(name)) return { level: "look", why: MONEY, warning };
  const reach = REACH[name as keyof typeof REACH];
  return { level: "act", warning, ...(reach && { reach }) };
}

/** Whether a program is where every other program could have put it, so that it may only be called like one that is known. */
export function isOdd(program: string, env: Record<string, string | undefined>): boolean {
  const at = path.win32.normalize(program).toLowerCase();
  return ![env.SystemRoot, env.ProgramFiles, env["ProgramFiles(x86)"]].some(
    (dir) => dir && at.startsWith(`${path.win32.normalize(dir).toLowerCase()}\\`),
  );
}
