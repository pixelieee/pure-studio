// A unified diff as rows with line numbers, for the review pane.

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
