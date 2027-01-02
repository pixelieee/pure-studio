// Comments on lines of the changes: where each one stands in a diff, and how they go out together as one message.
import type { FileChange } from "../../shared/bridge.ts";
import { unquoted, withQuotes } from "../talk/notes/quote-text.ts";
import { type Row, rows } from "./diff.ts";

/** What a comment is about. The number counts in the new file, for a removed line in the old one. */
export interface Line {
  path: string;
  kind: "same" | "add" | "del";
  line: number;
  text: string;
}
export interface Note extends Line {
  id: number;
  words: string;
  /** It is being written, and does not go out yet. */
  open: boolean;
  /** An agent that read the changes wrote it. */
  found?: true;
  /** It was left empty, and is on its way out. */
  leaving?: true;
}

const SIGN = { add: "+", del: "-", same: " " } as const;
const KIND = { "+": "add", "-": "del", " ": "same" } as const;
/** The most of a line that goes out with its comment. */
const MOST = 200;

/** Where the comments of one file stand now: on their own line, or on the nearest one that reads the same. `loose`: that line is gone. */
export function place(notes: readonly Note[], all: readonly Row[]): { at: Map<number, Note[]>; loose: Note[] } {
  const at = new Map<number, Note[]>();
  const loose: Note[] = [];
  for (const n of notes) {
    let best = -1;
    let far = Number.POSITIVE_INFINITY;
    all.forEach((r, i) => {
      // A line that is new since the last commit may be an old one to the task; only a removed line is another thing.
      if ((r.kind === "del") !== (n.kind === "del") || r.kind === "gap" || r.text !== n.text || Math.abs(r.line - n.line) >= far) return;
      best = i;
      far = Math.abs(r.line - n.line);
    });
    if (best < 0) loose.push(n);
    else at.set(best, [...(at.get(best) ?? []), n]);
  }
  return { at, loose };
}

/** The written comments as they are read in the changes, each with the number its line has now. */
export function inOrder(notes: readonly Note[], files: readonly FileChange[]): Note[] {
  const ready = notes.filter((n) => !n.open);
  const known = new Set(files.map((f) => f.path));
  const found = files.flatMap((f) => {
    const mine = ready.filter((n) => n.path === f.path);
    if (!mine.length) return [];
    const all = rows(f.diff);
    const { at, loose } = place(mine, all);
    const standing = [...at].sort(([a], [b]) => a - b);
    return [...standing.flatMap(([i, here]) => here.map((n) => ({ ...n, line: (all[i] as Line).line }))), ...loose];
  });
  return [...found, ...ready.filter((n) => !known.has(n.path))];
}

/** One message of them all: each line as a Markdown quote, and below it what is said about it. */
export const messageOf = (notes: readonly Note[]): string =>
  notes
    .map((n) => withQuotes([{ text: `${n.path}:${n.line}\n${SIGN[n.kind]} ${n.text.trimEnd().slice(0, MOST)}`, words: n.words }], ""))
    .join("\n\n");

/** The comments of a message that is nothing else, or null. */
export function notesIn(message: string): (Line & { words: string })[] | null {
  const found = message
    .split(/\n\n(?=> .+:\d+\n> [-+ ])/)
    .map((part) => /^> (.+):(\d+)\n> ([-+ ]) ?(.*)\n\n([\s\S]+)$/.exec(part))
    .map((m) => m && { path: m[1]!, line: Number(m[2]), kind: KIND[m[3] as "+"], text: m[4]!, words: m[5]! });
  return found.every((n) => n !== null) ? found : null;
}

/** What the user wrote in a message, without what it is about. */
export const wordsOf = (message: string): string =>
  notesIn(message)
    ?.map((n) => n.words)
    .join("\n") ||
  unquoted(message) ||
  message;
