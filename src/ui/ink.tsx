// Text that is being written: the newest words fade in where they stand. Nothing moves and nothing is held back.
import { type ReactNode, useRef } from "react";

/** How long a piece stays an element of its own; the fade in css/steps.css (`.ink`) is shorter. */
const FRESH = 250;
/** A piece longer than this did not come word by word; fading it would only delay it. */
const BULK = 400;

/** `text` only grows. Settled words are one plain text, so a long paragraph has at most a few elements more. */
export function Ink({ text }: { text: string }): ReactNode {
  const pieces = useRef<{ from: number; time: number }[]>([]);
  const length = useRef(0);
  const now = performance.now();
  // The parser may read the end anew ("**" becomes bold), and the text gets shorter.
  if (text.length < length.current) pieces.current = [];
  else if (text.length > length.current) {
    pieces.current = pieces.current.filter((p) => now - p.time < FRESH);
    if (text.length - length.current <= BULK) pieces.current.push({ from: length.current, time: now });
    else pieces.current = [];
  }
  length.current = text.length;
  const all = pieces.current;
  return (
    <>
      {text.slice(0, all[0]?.from ?? text.length)}
      {all.map((p, i) => (
        <span key={p.from} className="ink">
          {text.slice(p.from, all[i + 1]?.from)}
        </span>
      ))}
    </>
  );
}
