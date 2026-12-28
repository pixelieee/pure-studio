// What an agent that reads the changes is asked, and how its answer is understood. The model wrote that answer, so its
// shape is checked.
import type { FileChange } from "../../shared/bridge.ts";
import { type Row, rows } from "./diff.ts";
import type { Line } from "./notes.ts";

export interface Finding {
  path: string;
  line: number;
  comment: string;
}

/** The most of all changes that goes into the question, in characters; the agent reads the other files itself. */
const MOST = 200_000;
/** The most of a message that goes with it. */
const SAID = 2000;

const SIGN = { add: "+", del: "-", same: " " } as const;
const shown = (r: Row): string => (r.kind === "gap" ? "…" : `${r.kind === "del" ? "" : r.line}\t${SIGN[r.kind]} ${r.text}`);
const fate = (f: FileChange): string => (f.from ? ` (was ${f.from})` : !f.was ? " (new)" : !f.is ? " (deleted)" : "");

/** `asked`: what the user wanted of the task that made them. */
export function questionOf(files: readonly FileChange[], asked: readonly string[], lang: "zh" | "en"): string {
  let room = MOST;
  const parts: string[] = [];
  const left: string[] = [];
  for (const f of files) {
    const text = `### ${f.path}${fate(f)}\n${f.diff ? rows(f.diff).map(shown).join("\n") : "(no lines to show)"}`;
    if (text.length > room) left.push(f.path);
    else {
      parts.push(text);
      room -= text.length;
    }
  }
  return [
    "Review the changes below. They are in this folder and not committed yet.",
    "Look for what goes wrong: bugs, cases that are not handled, data that can be lost, callers that break. Read the files that the changes rely on. You can only read; nothing can be run or changed.",
    "Name only what you have checked in the code and know a case for. No praise, no style, no summary.",
    `Answer with nothing but a JSON array, [] when there is nothing to name:\n[{"path": "src/a.ts", "line": 12, "comment": "…"}]\n"line" is the number that stands before the line below. A comment says in one or two sentences what goes wrong and when, in ${lang === "zh" ? "Chinese" : "English"}.`,
    ...(asked.length ? [`What was asked for:\n${asked.map((a) => `> ${a.slice(0, SAID).replace(/\n/g, "\n> ")}`).join("\n\n")}`] : []),
    ...(left.length ? [`These changed too, and are too long to show. Read them:\n${left.map((p) => `- ${p}`).join("\n")}`] : []),
    `The changes:\n\n${parts.join("\n\n")}`,
  ].join("\n\n");
}

const isFinding = (v: unknown): v is Finding => {
  const f = v as Finding | null;
  return typeof f?.path === "string" && Number.isInteger(f.line) && typeof f.comment === "string" && !!f.comment.trim();
};

/** The findings in an answer, also when there are words around them. Null when it has none in this form. */
export function findingsIn(answer: string): Finding[] | null {
  const end = answer.lastIndexOf("]") + 1;
  for (const start of answer.matchAll(/\[\s*(?=[{\]])/g)) {
    let said: unknown;
    try {
      said = JSON.parse(answer.slice(start.index, end));
    } catch {
      continue;
    }
    if (!Array.isArray(said)) continue;
    const found = said
      .filter(isFinding)
      .map((f) => ({ path: f.path.replace(/\\/g, "/").replace(/^\.\//, ""), line: f.line, comment: f.comment.trim() }));
    return said.length && !found.length ? null : found;
  }
  return null;
}

const NOWHERE: Line = { path: "", kind: "same", line: 0, text: "" };

/** The line of the changes that a finding is about: its own, or the nearest one that is shown. What it says goes along. */
export function lineOf({ path, line, comment }: Finding, files: readonly FileChange[]): Line & { words: string } {
  const linesOf = (f: FileChange): Line[] => rows(f.diff).flatMap((r) => (r.kind === "gap" ? [] : [{ path: f.path, ...r }]));
  const file = files.find((f) => f.path === path);
  const there = file ? linesOf(file) : [];
  const kept = there.filter((r) => r.kind !== "del");
  const near = (kept.length ? kept : there).reduce<Line | null>(
    (best, r) => (best && Math.abs(best.line - line) <= Math.abs(r.line - line) ? best : r),
    null,
  );
  if (near) return { ...near, words: near.line === line ? comment : `${path}:${line} ${comment}` };
  // It speaks of a file that shows no lines here: it stands at the beginning, with the place in its words.
  const first = files.flatMap(linesOf).find((r) => r.kind !== "same") ?? { ...NOWHERE, path };
  return { ...first, words: `${path}:${line} ${comment}` };
}
