// What a command left behind, read from the text that pure gives the model: "Exit code: 1 (timed out after 5s)", then
// what it wrote under "stdout:" and "stderr:". The window shows the output as a terminal would, and the end apart. Pure.

export interface ShellResult {
  output: string;
  /** Null when it was ended before it could tell. */
  code: number | null;
  /** Why it was ended early, as pure says it. */
  killed: string;
}

/** Null for a text that is not of this form, such as a refusal. */
export function shellResult(text: string): ShellResult | null {
  const head = /^Exit code: (-?\d+|none)(?: \((.*)\))?(?:\r?\n|$)/.exec(text);
  if (!head) return null;
  const output = text
    .slice(head[0].length)
    .replace(/^\s*(?:stdout|stderr):\r?\n/, "")
    .replace(/(\r?\n)\r?\nstderr:\r?\n/, "$1");
  return { output, code: head[1] === "none" ? null : Number(head[1]), killed: head[2] ?? "" };
}
