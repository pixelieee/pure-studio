// From task to task without the mouse, in the order in which the sidebar shows them, also while it is closed.
import { now } from "../state/state.ts";
import { openSaved, show } from "../state/tasks/tasks.ts";
import { type Spot, shown } from "./side-order.ts";

const enter = ({ project, task, meta }: Spot): void => {
  if (task) show(task.id);
  else void openSaved(meta!, project);
};

/** The one above or below. From a page that is no task it is the first or the last. */
export function stepTask(by: 1 | -1): void {
  const s = now();
  const spots = shown(s);
  const at = spots.findIndex((r) => (r.task ? r.task.id === s.open : r.meta!.id === s.opening));
  const next = at < 0 ? spots.at(by > 0 ? 0 : -1) : spots[at + by];
  if (next) enter(next);
}

/** The task at a place in the list, from 0. */
export function openAt(place: number): void {
  const spot = shown(now())[place];
  if (spot) enter(spot);
}
