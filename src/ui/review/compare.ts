// What stands between two texts, line by line.
import type { Row } from "./diff.ts";

/** Past so many lines that came or went the way is not looked for any more: the one text goes, the other comes. */
const FAR = 1000;
/** As many unchanged lines are shown around a change, as git does. */
const NEAR = 3;

/** The shortest way from `old` to `now` (Myers), as signs in order: " " both, "-" the next of `old`, "+" the next of `now`. */
function way(old: readonly string[], now: readonly string[]): string {
  const [n, m] = [old.length, now.length];
  const far = Math.min(FAR, n + m);
  // How far one is in `old` on each diagonal (old - now), and what that was before each step.
  let at = new Int32Array(2 * far + 3);
  const mid = far + 1;
  const past: Int32Array[] = [];
  for (let d = 0; d <= far; d++) {
    past.push(at);
    at = at.slice();
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && at[mid + k - 1]! < at[mid + k + 1]!) ? at[mid + k + 1]! : at[mid + k - 1]! + 1;
      while (x < n && x - k < m && old[x] === now[x - k]) x++;
      at[mid + k] = x;
      if (x >= n && x - k >= m) return back(past, mid, n, m);
    }
  }
  return "-".repeat(n) + "+".repeat(m);
}

function back(past: Int32Array[], mid: number, n: number, m: number): string {
  let [x, y] = [n, m];
  const out: string[] = [];
  for (let d = past.length - 1; d > 0; d--) {
    const at = past[d]!;
    const k = x - y;
    const added = k === -d || (k !== d && at[mid + k - 1]! < at[mid + k + 1]!);
    const from = added ? at[mid + k + 1]! : at[mid + k - 1]!;
    const both = x - (added ? from : from + 1);
    out.push(" ".repeat(both), added ? "+" : "-");
    [x, y] = added ? [from, from - k - 1] : [from, from - k + 1];
  }
  out.push(" ".repeat(x));
  return out.reverse().join("");
}

/** Every line of both texts, what goes before what comes in its place. The number of a line is that in the text it stands in. */
export function compare(old: readonly string[], now: readonly string[]): Row[] {
  const most = Math.min(old.length, now.length);
  let head = 0;
  while (head < most && old[head] === now[head]) head++;
  let tail = 0;
  while (tail < most - head && old.at(-1 - tail) === now.at(-1 - tail)) tail++;
  const signs = " ".repeat(head) + way(old.slice(head, old.length - tail), now.slice(head, now.length - tail)) + " ".repeat(tail);
  const out: Row[] = [];
  let come: Row[] = [];
  let [x, y] = [0, 0];
  for (const sign of signs) {
    if (sign === "+") come.push({ kind: "add", line: y + 1, text: now[y++]! });
    else if (sign === "-") out.push({ kind: "del", line: x + 1, text: old[x++]! });
    else {
      out.push(...come, { kind: "same", line: y + 1, text: now[y++]! });
      come = [];
      x++;
    }
  }
  return [...out, ...come];
}

/** The same without what is far from any change: a gap stands for it. */
export function brief(all: readonly Row[]): Row[] {
  const near = new Uint8Array(all.length);
  all.forEach((r, i) => {
    if (r.kind !== "same") near.fill(1, Math.max(0, i - NEAR), i + NEAR + 1);
  });
  const out: Row[] = [];
  all.forEach((r, i) => {
    const last = out.at(-1);
    if (near[i]) out.push(r);
    else if (last?.kind === "gap") last.hidden++;
    else out.push({ kind: "gap", hidden: 1 });
  });
  return out;
}
