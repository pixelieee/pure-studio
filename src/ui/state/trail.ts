// Where the user has been in this window, for going back and forward. Nothing of the window or the agent is in here.
import type { Page } from "./state.ts";

/** What fills the window: a task or one of its workers, else the settings, else the page for a new task in a project. */
export interface Place {
  open: string | null;
  worker: string;
  project: string | null;
  settings: Page | null;
}
export interface Trail {
  past: readonly Place[];
  here: Place;
  next: readonly Place[];
}

/** More steps back than anybody takes. */
const LONGEST = 50;

/** Two places that are one stop: every page of the settings is the settings, every new task the new-task page. */
const same = (a: Place, b: Place): boolean =>
  a.settings || b.settings ? !!a.settings === !!b.settings : a.open === b.open && a.worker === b.worker;

/** The trail once `place` fills the window. */
export function follow(trail: Trail, place: Place): Trail {
  const { past, here, next } = trail;
  if (same(here, place)) {
    const still = here.open === place.open && here.project === place.project && here.settings === place.settings;
    return still ? trail : { past, here: place, next };
  }
  return { past: [...past, here].slice(-LONGEST), here: place, next: [] };
}

/** One step back or forward, over places that are gone. Null when there is none to go to. */
export function step(trail: Trail, way: "back" | "forward", there: (p: Place) => boolean): Trail | null {
  const { past, here, next } = trail;
  if (way === "back") {
    const i = past.findLastIndex((p) => there(p) && !same(p, here));
    return i < 0 ? null : { past: past.slice(0, i), here: past[i]!, next: [here, ...next] };
  }
  const i = next.findIndex((p) => there(p) && !same(p, here));
  return i < 0 ? null : { past: [...past, here], here: next[i]!, next: next.slice(i + 1) };
}
