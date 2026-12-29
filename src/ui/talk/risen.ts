// The steps of the running task that are over for a while: they leave the list at the end and join one line above the plan,
// so that below it stands only what goes on. Else a long series without a word would all be below.
import { type RefObject, useLayoutEffect, useState } from "react";
import type { Quiet, Words } from "./parts.ts";

type Series = (Quiet | Words)[];

/** So many rows stay in the list at the end. */
const RECENT = 6;

/** The rows of an item, each with whether it still goes on. */
const rowsIn = (i: Quiet | Words): boolean[] => {
  if (i.kind === "steps") return i.steps.map((s) => s.state === "running");
  return i.kind === "thought" ? [!i.took] : [false];
};

/** How many rows of a series have risen. One alone does not, and none that comes after a step that still runs. */
export function countRisen(run: Series): number {
  const rows = run.flatMap(rowsIn);
  const over = rows.length > RECENT + 1 ? rows.length - RECENT : 0;
  const goesOn = rows.indexOf(true);
  return goesOn < 0 ? over : Math.min(over, goesOn);
}

/** The series cut in two after so many rows. */
export function cutAfter(run: Series, rows: number): [risen: Series, latest: Series] {
  const cut: [Series, Series] = [[], []];
  let left = rows;
  for (const i of run) {
    const many = rowsIn(i).length;
    if (many <= left) cut[0].push(i);
    else if (left && i.kind === "steps") {
      cut[0].push({ ...i, steps: i.steps.slice(0, left) });
      cut[1].push({ ...i, steps: i.steps.slice(left) });
    } else cut[1].push(i);
    left = Math.max(0, left - many);
  }
  return cut;
}

/** How many rows of the series at the end have risen. While the user has one of the list in `box` open, all stay where they are. */
export function useRisen(id: number, run: Series, box: RefObject<HTMLElement | null>): number {
  const now = countRisen(run);
  const [at, setAt] = useState({ id, rows: now });
  const same = at.id === id;
  useLayoutEffect(() => {
    if (same && (at.rows === now || box.current?.querySelector('.recent [aria-expanded="true"]'))) return;
    setAt({ id, rows: now });
  }, [same, at.rows, id, now, box]);
  return same ? at.rows : now;
}
