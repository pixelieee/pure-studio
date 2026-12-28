// A turn as it is shown: the agent's words at their place, and between them its thoughts and steps, each series as one
// line. When the turn is over, a passing remark ("now the tests") goes into the line of the steps it led to. Pure.
import type { Item } from "./thread.ts";

export type Quiet = Extract<Item, { kind: "thought" | "steps" }>;
export type Words = Extract<Item, { kind: "text" }>;

/** One place in a turn. `run`: a series of thoughts and steps, with the remarks that went into it. */
export type Part = { id: number; item: Item; run?: never } | { id: number; run: (Quiet | Words)[]; item?: never };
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
const sameStep = (run: readonly (Quiet | Words)[], item: Quiet): boolean => run.findLast(quiet)?.of === item.of;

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

/** The parts of a turn that is over. The last words are the answer and stay, and so does all that is no remark. */
export function folded(all: readonly Part[]): Placed[] {
  const out: Placed[] = [];
  const last = all.findLastIndex((p) => p.item?.kind === "text");
  /** The line that takes in what follows, and the remarks that wait for one. */
  let run: (Quiet | Words)[] | null = null;
  let waiting: Words[] = [];
  all.forEach((p, i) => {
    if (p.run) {
      if (run && sameStep(run, p.run.find(quiet)!)) {
        run.push(...waiting, ...p.run);
        out.push({ ...p, away: true });
      } else {
        run = [...waiting, ...p.run];
        out.push({ id: p.id, run });
      }
      waiting = [];
      return;
    }
    const { item } = p;
    if (item.kind === "text" && i !== last && passing(item.text) && all[i + 1]?.run) {
      waiting.push(item);
      out.push({ ...p, away: true });
    } else if (item.kind === "note" && item.note === "retry" && run) out.push({ ...p, away: true });
    else {
      run = null;
      out.push(p);
    }
  });
  return out;
}
