// The mark of an agent: a shape in a colour of its own, the same in the swarm, the overview and the settings.
import type { CSSProperties, ReactNode } from "react";

/** The main agent's mark, then those of its workers, by turns. Drawn in a square of 20. */
const MARKS = [
  "M2.5 9.3a7.5 7.5 0 0 1 15 0zM4.2 10.9h11.6a6 6 0 0 1-11.6 0z",
  "M9.4 9.4H6.2a3.2 3.2 0 1 1 3.2-3.2zM10.6 9.4V6.2a3.2 3.2 0 1 1 3.2 3.2zM10.6 10.6h3.2a3.2 3.2 0 1 1-3.2 3.2zM9.4 10.6v3.2a3.2 3.2 0 1 1-3.2-3.2z",
  "M3 3a7 7 0 0 1 0 14zM17 3a7 7 0 0 0 0 14z",
  "M3.2 9.6V3.2a6.4 6.4 0 0 1 6.4 6.4zM10.4 3.2h6.4a6.4 6.4 0 0 1-6.4 6.4zM16.8 10.4v6.4a6.4 6.4 0 0 1-6.4-6.4zM9.6 16.8H3.2a6.4 6.4 0 0 1 6.4-6.4z",
  "M2.3 10a5 5 0 1 0 10 0 5 5 0 1 0-10 0zM7.7 10a5 5 0 1 0 10 0 5 5 0 1 0-10 0z",
];
const KINDS = MARKS.length - 1;

/**
 * Tells the workers of a task apart. `of`: the place of the worker among them, -1 for the main agent. After four the
 * shapes come again, each in the colour of another.
 */
export function Mark({ of, size }: { of: number; size: number }): ReactNode {
  const shape = of < 0 ? 0 : (of % KINDS) + 1;
  const tint = of < 0 ? "var(--ink)" : `var(--w${((of + Math.floor(of / KINDS)) % KINDS) + 1})`;
  return (
    <span className="mark" style={{ "--size": `${size}px`, color: tint } as CSSProperties} aria-hidden="true">
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" fillRule="evenodd">
        <path d={MARKS[shape]} />
      </svg>
    </span>
  );
}
