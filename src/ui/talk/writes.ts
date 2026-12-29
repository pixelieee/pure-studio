// A long call while the agent still writes it: a page of the board, or a file. Its arguments come in pieces of JSON that is
// not whole yet; they are read letter by letter for what the call is about and for what is being written. Pure.
import { boardTool } from "../../shared/board-tools.ts";
import type { T } from "../words.ts";
import { drawnAs } from "./on-board.ts";
import { verbOf } from "./verbs.ts";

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

/** "设计 主界面", "写入 a.ts": as the step will be told of. */
export function writtenAs(w: Writes, t: T): [verb: string, what: string] {
  if (boardTool(w.tool)) return drawnAs({ does: w.changes ? "change" : "design", pages: w.what ? [w.what] : [] }, t);
  return w.tool === "write" || w.tool === "edit" ? [t(verbOf(w.tool)), w.what] : [t("准备下一步"), ""];
}
