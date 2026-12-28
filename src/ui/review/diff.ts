// Changes as rows: a unified diff, for the review pane, and an edit that waits for the user's word.
import { compare } from "./compare.ts";

export type Row = { kind: "same" | "add" | "del"; line: number; text: string } | { kind: "gap"; hidden: number };

/** The rows of one file's diff; `gap` is the count of unchanged lines left out before a hunk. */
export function rows(diff: string): Row[] {
  const out: Row[] = [];
  let before = 1;
  let after = 1;
  for (const line of diff.split("\n")) {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(line);
    if (hunk) {
      const start = Number(hunk[2]);
      if (start > after) out.push({ kind: "gap", hidden: start - after });
      [before, after] = [Number(hunk[1]), start];
    } else if (line.startsWith("+")) out.push({ kind: "add", line: after++, text: line.slice(1) });
    else if (line.startsWith("-")) out.push({ kind: "del", line: before++, text: line.slice(1) });
    else if (line.startsWith(" ")) {
      out.push({ kind: "same", line: after++, text: line.slice(1) });
      before++;
    }
  }
  return out;
}

/** What a call of `edit` or `write` would change. The model wrote the input, so its shape is checked. Line numbers are not known: 0. */
export function changeOf(tool: string, input: Record<string, unknown>): Row[] {
  const lines = (text: unknown) => (typeof text === "string" && text ? text.replace(/\r?\n$/, "").split(/\r?\n/) : []);
  if (tool === "write") return lines(input.content).map((text) => ({ kind: "add", line: 0, text }));
  if (tool !== "edit" || !Array.isArray(input.edits)) return [];
  return input.edits.flatMap((e: { old_text?: unknown; new_text?: unknown } | null) => {
    return compare(lines(e?.old_text), lines(e?.new_text)).map((r) => ({ ...r, line: 0 }));
  });
}
