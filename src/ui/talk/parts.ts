// A turn as it is shown: the agent's words at their place, and between them its thoughts and steps, each series as one
// line. Words stay where they were said, also when the turn is over. Pure.
import type { Item } from "./thread.ts";

export type Quiet = Extract<Item, { kind: "thought" | "steps" }>;

/** One place in a turn. `run`: a series of thoughts and steps. */
export type Part = { id: number; item: Item; run?: never } | { id: number; run: Quiet[]; item?: never };
/** `away`: it is part of the line above or below it now. */
export type Placed = Part & { away?: true };

/** The first words of a thought, without the marks of Markdown. A line of nothing but signs, as code has them, says nothing. */
export const beginning = (text: string): string =>
  (text.split("\n").find((line) => /[\p{L}\p{N}]/u.test(line) && !/^\s*```/.test(line)) ?? "").trim().replace(/^#+\s*|\*\*|`/g, "");

const quiet = (i: Item): i is Quiet => i.kind === "thought" || i.kind === "steps";

/** What marks words that are meant for the user: a question, something set apart, more than one paragraph. */
const TELLS = /[?？\n]|\*\*|__|^\s*(?:#|[-*+>|]|\d+[.)])\s/;
/** A remark is no wider than this many letters; a Chinese character is as wide as two. */
const WIDE = 80;

/** Whether words only tell what the agent does next. */
export function passing(text: string): boolean {
  const words = text.trim();
  return !TELLS.test(words) && words.length + (words.match(/[\u2e80-\uffef]/g)?.length ?? 0) <= WIDE;
}

/** Whether a series goes on with this: one step of the agent's checklist does not run into the next. */
const sameStep = (run: readonly Quiet[], item: Quiet): boolean => run.at(-1)?.of === item.of;

/** Everything of a turn in its order, thoughts and steps that follow one another as one part. */
export function parts(items: readonly Item[]): Part[] {
  const out: Part[] = [];
  for (const item of items) {
    const end = out.at(-1);
    if (!quiet(item)) out.push({ id: item.id, item });
    else if (end?.run && sameStep(end.run, item)) end.run.push(item);
    else out.push({ id: item.id, run: [item] });
  }
  return out;
}

/** The parts of a turn that is over: a new try between two series is told no more, and they are one. */
export function folded(all: readonly Part[]): Placed[] {
  const out: Placed[] = [];
  /** The series that takes in what follows. */
  let run: Quiet[] | null = null;
  for (const p of all) {
    if (p.run && run && sameStep(run, p.run[0]!)) {
      run.push(...p.run);
      out.push({ ...p, away: true });
    } else if (p.run) {
      run = [...p.run];
      out.push({ id: p.id, run });
    } else if (p.item.kind === "note" && p.item.note === "retry" && run) out.push({ ...p, away: true });
    else {
      run = null;
      out.push(p);
    }
  }
  return out;
}

/** What there is to copy of a turn: the answer and all that is meant for the user, without the remarks on the way. */
export function toldIn(items: readonly Item[]): string {
  const texts = items.flatMap((i) => (i.kind === "text" ? [i.text] : []));
  return texts.filter((text, n) => n === texts.length - 1 || !passing(text)).join("\n\n");
}
