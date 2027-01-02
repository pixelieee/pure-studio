// Pure. What a command and its output, or a file that was read, are to be shown as.
import type { Row } from "../../review/diff.ts";

/** What only PowerShell writes: a command such as Get-Item, `$env:` and `$null`. */
const POWERSHELL = /(?:^|[\s;|({])[A-Z][A-Za-z]+-[A-Z][A-Za-z]+\b|\$(?:env:|null\b|true\b|false\b|_\b)/;

/** The language of a command: pure does not say which shell it has. */
export const shellOf = (command: string): string => (POWERSHELL.test(command) ? "ps1" : "sh");

/** Longer than this it is not looked at whether an output is JSON. */
const LONG = 50_000;

/** The language of what a tool gave back; "" for what is only text. */
export function langOf(output: string): string {
  if (!/^[{[]/.test(output) || output.length > LONG) return "";
  try {
    JSON.parse(output);
    return "json";
  } catch {
    return "";
  }
}

const NUMBERED = /^ *(\d+)\t(.*)$/;

/** The lines of a file as the tool that reads it numbers them, and how many follow that it left out; null for anything else. */
export function linesRead(output: string): { rows: Row[]; more: number } | null {
  const rows: Row[] = [];
  const all = output.split("\n");
  for (const line of all) {
    const m = NUMBERED.exec(line);
    // Each is the next of the one before: a table of numbers is no file.
    if (!m || (rows.length && Number(m[1]) !== (rows.at(-1) as { line: number }).line + 1)) break;
    rows.push({ kind: "same", line: Number(m[1]), text: m[2]! });
  }
  const rest = all.slice(rows.length).join("\n").trim();
  const more = /^\.\.\. \((\d+) more lines?\b[^\n]*$/.exec(rest);
  return rows.length && (more || !rest) ? { rows, more: Number(more?.[1] ?? 0) } : null;
}
