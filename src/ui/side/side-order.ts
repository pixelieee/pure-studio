// Which task stands where in the sidebar. What waits for the user, runs or has news stands above the projects, what
// waits first; the rest stands under its project, five of them, the latest first. Nothing moves on its own accord
// under the user's hand: a task that is only opened keeps its place, one that has gone up stays there until they leave
// it, and all keep theirs while the pointer is on the list.
import type { SessionMeta } from "../../shared/protocol.ts";
import type { Worker } from "../crew/swarm.ts";
import type { State, Task } from "../state/state.ts";
import { usedAt } from "../state/tasks/last-used.ts";

/** Tasks shown under a project, or in the list of all, before the older ones are asked for. */
export const RECENT = 5;
const LATEST = 15;
/** Stands for all projects, where their tasks are in one list. */
export const ALL = "";

export interface Row {
  /** The session, or before there is one the task. */
  key: string;
  project: string;
  /** One of this window; without it the row is a saved task that is not open. */
  task?: Task;
  /** What the agent's list says about it, once it is saved. */
  meta?: SessionMeta;
  /** How many of its workers stand under it: while it runs, and then until the user leaves it. */
  crew: number;
  /** One of the older tasks of its project. */
  old: boolean;
}

/** Workers under a task before the others are asked for. */
const MATES = 6;
const WEIGHT: Record<Worker["state"], number> = { waiting: 0, failed: 1, working: 2, queued: 3, stopped: 3, done: 3 };

/**
 * The workers that stand under a task when there are many: what waits, failed or works before what is over, always as
 * many, so that nothing below them moves. Null when all of them do. `picked` is one of them.
 */
export function foremost(workers: readonly Pick<Worker, "name" | "state">[], picked: string): ReadonlySet<string> | null {
  if (workers.length <= MATES + 1) return null;
  const weigh = (w: Pick<Worker, "name" | "state">) => (w.name === picked ? -1 : WEIGHT[w.state]);
  return new Set(
    [...workers]
      .sort((a, b) => weigh(a) - weigh(b))
      .slice(0, MATES)
      .map((w) => w.name),
  );
}

/** The keys of the rows that have their title in common with a task of another project. */
export function twinsIn(rows: readonly Row[]): ReadonlySet<string> {
  const titleOf = (r: Row) => r.task?.title ?? r.meta?.title;
  const homes = new Map<string | undefined, Set<string>>();
  for (const r of rows) homes.set(titleOf(r), (homes.get(titleOf(r)) ?? new Set()).add(r.project));
  return new Set(rows.filter((r) => homes.get(titleOf(r))!.size > 1).map((r) => r.key));
}

/** What a row stands for, and where it is. */
export type Spot = Pick<Row, "project" | "task" | "meta">;

export interface Order {
  active: Row[];
  /** By project, or all under `ALL`. */
  projects: Record<string, Row[]>;
  /** The task in front. */
  front: string | null;
}

const waits = (r: Row): boolean => !!r.task?.thread.asks.length;
const active = (r: Row): boolean => waits(r) || !!r.task?.thread.running || !!r.task?.unread;

/** `rows` as they are, but the `fixed` ones behind the same row as before. `was` finds a row of `before`. */
function settle(rows: Row[], before: readonly Row[], was: (r: Row) => Row | undefined, fixed: (r: Row) => boolean): Row[] {
  const placed = rows.filter((r) => !fixed(r));
  const now = new Map(rows.map((r) => [was(r), r]));
  let above: Row | undefined;
  for (const b of before) {
    const row = now.get(b);
    if (!row) continue;
    if (fixed(row)) placed.splice(above ? placed.indexOf(above) + 1 : 0, 0, row);
    above = row;
  }
  return placed;
}

/** The tasks that the user wants at hand, whatever their project. */
export function pinnedOf(state: Pick<State, "boot" | "tasks" | "saved">): Spot[] {
  const { pinned, archived, projects } = state.boot!.settings;
  return pinned.flatMap((id): Spot[] => {
    const project = projects.find((p) => state.saved[p]?.some((s) => s.id === id));
    const meta = project && state.saved[project]!.find((s) => s.id === id);
    const task = state.tasks.find((k) => k.state?.session === id);
    if (task) return [{ project: task.project, task, ...(meta && { meta }) }];
    return meta && !archived.includes(id) ? [{ project, meta }] : [];
  });
}

/** `before` is the order on screen, and `held` whether the pointer is on it. */
export function order(state: Pick<State, "boot" | "tasks" | "saved" | "open">, before: Order | null, held: boolean): Order {
  const { projects, pinned, archived, sideBy } = state.boot!.settings;
  const front = state.open;
  const isFront = (r: Row) => !!front && r.task?.id === front;
  // A task has another key once it is saved.
  const known = new Map<string, Row>();
  const wasUp = new Set(before?.active);
  for (const b of [...wasUp, ...Object.values(before?.projects ?? {}).flat()]) {
    known.set(b.key, b);
    if (b.task) known.set(b.task.id, b);
  }
  const was = (r: Row) => known.get(r.key) ?? (r.task && known.get(r.task.id));
  // Nothing says when: it was just used.
  const used = (r: Row) => usedAt(r.task?.thread, r.meta) ?? Number.MAX_VALUE;
  // The one in front moves when something is done with it, not when it is looked at.
  const rests = (r: Row, old: Row) => wasUp.has(old) || (!active(r) && used(r) <= used(old));
  const fixed = (r: Row) => {
    const old = was(r);
    return !!old && (held || (isFront(r) && rests(r, old)));
  };
  const isUp = (r: Row) => (fixed(r) ? wasUp.has(was(r)!) : active(r));

  const crewOf = (r: Row): number => {
    if (!r.task) return 0;
    const { workers, over } = r.task.swarm;
    const { running } = r.task.thread;
    const old = was(r);
    const stays = !isFront(r) || before?.front === front;
    // Bringing a task at work to the front is asking for its workers; else the list neither grows nor shrinks when held.
    if (held && old && (stays || !running)) return Math.min(old.crew, workers.length);
    if (over) return 0;
    // Once they are done they stand there until one leaves the task: coming back to it moves nothing.
    return running || (isFront(r) && stays && old?.crew) ? workers.length : 0;
  };
  const row = (r: Spot): Row => {
    const made: Row = { ...r, key: r.task?.state?.session ?? r.task?.id ?? r.meta!.id, crew: 0, old: false };
    return { ...made, crew: crewOf(made) };
  };

  const up: Row[] = [];
  const under: Order["projects"] = {};
  const rowsOf = (project: string): Row[] => {
    const listed = state.saved[project] ?? [];
    const mine = state.tasks.filter((k) => k.project === project);
    const here = new Set(mine.map((k) => k.state?.session));
    return [
      ...mine.toReversed().map((task) => row({ project, task, meta: listed.find((s) => s.id === task.state?.session) })),
      ...listed.filter((s) => !here.has(s.id) && !archived.includes(s.id)).map((meta) => row({ project, meta })),
    ].filter((r) => !pinned.includes(r.key));
  };
  for (const list of sideBy === "time" ? [ALL] : projects) {
    const rows = list === ALL ? projects.flatMap(rowsOf) : rowsOf(list);
    const prior = before?.projects[list];
    // Where the list was not on screen, there is no place to keep.
    const stays = (r: Row) => !!prior && fixed(r);
    up.push(...rows.filter(isUp));
    const byTime = rows.filter((r) => !isUp(r)).sort((a, b) => used(b) - used(a));
    const back = held && prior ? byTime.filter((r) => !was(r)) : [];
    const rest = settle(
      byTime.filter((r) => !back.includes(r)),
      prior ?? [],
      was,
      stays,
    );
    const seen = new Set(held && prior ? rest.filter((r) => was(r)?.old === false) : []);
    // What the user takes back from the archive comes to its old place, not to the end.
    for (const r of back.toReversed()) {
      const next = rest.findIndex((x) => used(x) <= used(r));
      if (next >= 0 && rest.slice(next).some((x) => seen.has(x))) seen.add(r);
      rest.splice(next < 0 ? rest.length : next, 0, r);
    }
    for (const r of rest) if (seen.size < (list === ALL ? LATEST : RECENT)) seen.add(r);
    under[list] = rest.map((r) => ({ ...r, old: !seen.has(r) && !isFront(r) }));
  }
  // The latest started first, across the projects.
  const at = (r: Row) => state.tasks.indexOf(r.task!);
  up.sort((a, b) => Number(waits(b)) - Number(waits(a)) || at(b) - at(a));
  return { active: settle(up, before?.active ?? [], was, fixed), projects: under, front };
}

/** The order on screen: what comes next starts from it. */
let screen: Order | null = null;

export function arrange(state: State, held: boolean): Order {
  screen = order(state, screen, held);
  return screen;
}

/** All rows that stand in the sidebar, from top to bottom, without what is folded away. */
export function shown(state: State): Spot[] {
  const { active, projects } = order(state, screen, true);
  const { folded } = state.boot!.settings;
  const under = Object.entries(projects).flatMap(([path, rows]) => (folded.includes(path) ? [] : rows.filter((r) => !r.old)));
  return [...pinnedOf(state), ...active, ...under];
}
