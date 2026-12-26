// Words on one line that lose their middle where there is no room, not their end: that is where names and paths differ.
import type { ReactNode } from "react";

/** So many letters at the end of a name stay. */
const END = 8;
/** A name of so few letters has room everywhere, and stays in one piece. */
const SHORT = 16;

/** `keep`: how many letters stay at the end. */
export function Middle({ text, keep = END }: { text: string; keep?: number }): ReactNode {
  const letters = [...text];
  if (letters.length <= Math.max(SHORT, keep)) return <span className="cut">{text}</span>;
  const at = letters.length - keep;
  return (
    <span className="middle">
      {/* Two pieces would be read as two words. */}
      <span className="unseen">{text}</span>
      <span aria-hidden="true">{letters.slice(0, at).join("")}</span>
      <span aria-hidden="true">{letters.slice(at).join("")}</span>
    </span>
  );
}
