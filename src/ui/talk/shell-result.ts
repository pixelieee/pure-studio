// What a command left behind, read from the text that pure gives the model: "Exit code: 1 (timed out after 5s)", then
// what it wrote under "stdout:" and "stderr:". The window shows the output as a terminal would, and the end apart. Pure.

export interface ShellResult {
  output: string;
  /** Null when it was ended before it could tell. */
  code: number | null;
  /** Why it was ended early, as pure says it. */
  killed: string;
  /** It has not ended: its name in the background, where it goes on. */
  beside?: string;
}

/** What a step keeps of its end. */
export const keptOf = ({ code, beside }: ShellResult): { code: number | null } | { beside: string } => (beside ? { beside } : { code });

/** What pure tells the model of a command that goes on without the call: its name is at the end of the first sentence, or in it. */
const GOES_ON =
  /^(?:Running in the background|Not ended after|The user moved it to the background|The user has written to you)[^\n]*? as (sh-\w+)[.,]/;

/** Null for a text that is not of this form, such as a refusal. */
export function shellResult(text: string): ShellResult | null {
  const beside = GOES_ON.exec(text)?.[1];
  if (beside) return { output: /\nOutput so far:\r?\n([\s\S]*)$/.exec(text)?.[1] ?? "", code: null, killed: "", beside };
  const head = /^Exit code: (-?\d+|none)(?: \((.*)\))?(?:\r?\n|$)/.exec(text);
  if (!head) return null;
  const output = text
    .slice(head[0].length)
    .replace(/^\s*(?:stdout|stderr):\r?\n/, "")
    .replace(/(\r?\n)\r?\nstderr:\r?\n/, "$1");
  return { output, code: head[1] === "none" ? null : Number(head[1]), killed: head[2] ?? "" };
}
