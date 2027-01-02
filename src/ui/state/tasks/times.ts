// When each turn ended, how long it took and which files it changed: the agent does not keep that with a conversation, so
// this window does, and a conversation that is opened again has it still. What was said tells the turns apart, as some may have been undone since,
// or been taken elsewhere.
import type { Item, Thread } from "../../talk/thread.ts";
import { now, subscribe } from "../state.ts";

const PREFIX = "times ";
/** How much of a message tells it from the others. */
const ENOUGH = 40;

type End = Extract<Item, { kind: "end" }>;
/** Of the files that a turn changed so many are kept by their names; the others are counted. */
const MOST = 20;
/** What was said, when its turn ended, and how long that took, in ms. Then the files it changed, and how many more. */
type Time = [said: string, at: number, took: number, files?: [path: string, added: number, removed: number][], more?: number];

/** The end of each turn, with the beginning of what the user said for it. */
function endsOf(items: readonly Item[]): [said: string, end: End][] {
  const ends: [string, End][] = [];
  let said: string | null = null;
  for (const i of items) {
    if (i.kind === "user" && !i.side) said ??= i.text.slice(0, ENOUGH);
    if (i.kind !== "end") continue;
    ends.push([said ?? "", i]);
    said = null;
  }
  return ends;
}

/** The last end that was kept of each conversation. */
const kept = new Map<string, End>();

function keep(session: string, { items }: Thread): void {
  const last = items.findLast((i) => i.kind === "end");
  if (!last?.at || kept.get(session) === last) return;
  kept.set(session, last);
  const times = endsOf(items).flatMap(([said, { at, took, files, more = 0 }]): Time[] => {
    if (!at) return [];
    if (!files) return [[said, at, took]];
    const named = files.slice(0, MOST).map((f): [string, number, number] => [f.path, f.added, f.removed]);
    return [[said, at, took, named, more + files.length - named.length]];
  });
  localStorage.setItem(PREFIX + session, JSON.stringify(times));
}

/** A conversation as the agent gives it, with the times that were kept. `updated`: when it was last used, for its last turn. */
export function withTimes(thread: Thread, session: string, updated: number): Thread {
  const times = JSON.parse(localStorage.getItem(PREFIX + session) ?? "[]") as Time[];
  const ends = endsOf(thread.items);
  const known = new Map<End, End>();
  let from = 0;
  for (const [said, end] of ends) {
    const at = times.findIndex((t, i) => i >= from && t[0] === said);
    if (at < 0) continue;
    from = at + 1;
    const [, when, took, files, more] = times[at]!;
    const changed = files && { files: files.map(([path, added, removed]) => ({ path, added, removed })), ...(more && { more }) };
    known.set(end, { ...end, at: when, took, ...changed });
  }
  const last = ends.at(-1)?.[1];
  if (last && !known.has(last)) known.set(last, { ...last, at: updated });
  return { ...thread, items: thread.items.map((i) => (i.kind === "end" ? (known.get(i) ?? i) : i)) };
}

/** From now on the times of what is done are kept. */
export function keepTimes(): void {
  subscribe(() => {
    for (const { thread, state } of now().tasks) if (state?.session && !thread.running) keep(state.session, thread);
  });
}
