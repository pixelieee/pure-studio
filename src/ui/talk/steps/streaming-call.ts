// A long call while the agent still writes it: a page of the board, or a file. Its arguments come in pieces of JSON that is
// not whole yet; they are read letter by letter for what the call is about and for what is being written. Pure.
import { boardTool } from "../../../shared/board-tools.ts";
import type { T } from "../../words.ts";

export interface Writes {
  /** Which call of the reply it is. */
  index: number;
  tool: string;
  /** The name of the page, or the path of the file, once it is there. */
  what: string;
  /** What is written at this moment, or was last. */
  text: string;
  /** So many lines of it, in the whole call. */
  lines: number;
  /** Whether it changes what is there. */
  changes: boolean;
  /** Where the reader is: in a string, in an escape, after which key, and the string before. */
  at: { inside: boolean; escape: string; key: string; last: string };
}

/** What is a name, and no text to look at. */
const NAMES = new Set(["text", "path", "id", "kind", "description"]);
const PLAIN: Record<string, string> = { n: "\n", t: "\t", r: "", b: "", f: "" };

/** A call that is shorter than this is there before one could read it. */
const LONG = 300;

/** The next piece. Of calls that come at the same time, the one that began last is followed. */
export function writeOn(was: Writes | undefined, index: number, tool: string, delta: string): Writes {
  if (was && index < was.index) return was;
  const w: Writes =
    was?.index === index
      ? { ...was, tool, at: { ...was.at } }
      : { index, tool, what: "", text: "", lines: 0, changes: false, at: { inside: false, escape: "", key: "", last: "" } };
  const { at } = w;
  const put = (letter: string) => {
    at.last += letter;
    if (!at.key || NAMES.has(at.key)) return;
    w.text += letter;
    if (letter === "\n") w.lines++;
  };
  for (const letter of delta) {
    if (at.escape) {
      at.escape += letter;
      const [, kind = ""] = at.escape;
      if (kind !== "u") put(PLAIN[kind] ?? kind);
      else if (at.escape.length < 6) continue;
      else put(String.fromCharCode(Number.parseInt(at.escape.slice(2), 16) || 32));
      at.escape = "";
    } else if (at.inside) {
      if (letter === "\\") at.escape = letter;
      else if (letter !== '"') put(letter);
      else {
        at.inside = false;
        if (at.key === (boardTool(tool) ? "text" : "path")) w.what = at.last.trim();
        else if (at.key && !NAMES.has(at.key)) w.lines++;
      }
    } else if (letter === '"') {
      at.inside = true;
      at.last = "";
      if (at.key && !NAMES.has(at.key)) w.text = "";
    } else if (letter === ":") {
      at.key = at.last;
      if (at.key === "replace" || at.key === "old") w.changes = true;
    } else if (letter === "," || letter === "{") at.key = "";
  }
  return w;
}

/** Whether there is enough of it to be looked at. */
export const long = (w: Writes | undefined): w is Writes => !!w && (w.lines > 8 || w.text.length > LONG);

/** What is told of from its first letter on. Other calls are short: they are there before one could read of them. */
const TOLD = /^(?:write|edit|shell)$|board_edit$/;

/** Whether the line at the end tells of it. */
export const telling = (w: Writes | undefined): w is Writes => !!w && w.tool !== "checklist" && (TOLD.test(w.tool) || long(w));

/** What the model does at this moment and to what: that it writes, and where, so that nobody has to guess it from the text. */
export function writtenAs({ tool, what, changes }: Writes, t: T): [verb: string, what: string] {
  if (boardTool(tool) === "board_comment") return [t("正在回复评论"), ""];
  if (boardTool(tool)) return [t(changes ? "正在修改白板" : "正在写入白板"), what];
  if (tool === "write") return [t("正在写入文件"), what];
  if (tool === "edit") return [t("正在编辑文件"), what];
  return [t(tool === "shell" ? "正在编写命令" : "准备下一步"), ""];
}
