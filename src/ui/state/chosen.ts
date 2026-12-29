// The agent of another maker that was chosen for the next task, and its process, which is ready for the first message.
// Only for that task: the one after it begins with pure again, where pure has a service to ask.
import type { AgentState } from "../../shared/protocol.ts";
import { nextId, type Ready, stateOf } from "./processes.ts";
import { keyless, reason, set, state } from "./state.ts";

export interface Chosen {
  id: string;
  name: string;
  /** Null until it has said it: the first time that takes seconds. */
  state: AgentState | null;
  /** Why it can't. */
  trouble?: string;
}

let ready: Ready | null = null;

/** Null: pure. */
export function choose(who: { id: string; name: string } | null): void {
  if (who?.id === state.chosen?.id) return;
  dropReady();
  set({ trouble: "", chosen: who && { id: who.id, name: who.name, state: null } });
  if (who) bring();
}

/** While pure has no service to ask, the one that was taken in its place on the first page does every task. */
export function stay(): void {
  const guest = state.boot?.settings.guest;
  const one = keyless(state) && !state.chosen && guest && state.others?.find((o) => o.id === guest && o.found);
  if (one) choose(one);
}

/** Start its process where the next task will work, unless it is there. */
export function follow(): void {
  if (state.chosen && ready?.project !== (state.project ?? "")) bring();
}

/** Start it anew, for one that could not begin before. */
export function retry(id: string): void {
  if (state.chosen?.id === id && !state.chosen.state) bring();
}

/** Start it anew in any case: what it knew of the account is over. */
export function restart(id: string): void {
  if (state.chosen?.id === id) bring();
}

function dropReady(): void {
  if (ready) void window.studio.stop(ready.id);
  ready = null;
}

function bring(): void {
  const { chosen } = state;
  if (!chosen) return;
  dropReady();
  const [id, project] = [nextId(), state.project ?? ""];
  const { id: guest, name } = chosen;
  const started = window.studio.start(id, project, false, guest);
  const first = started.then(() => stateOf(id));
  const mine: Ready = { id, project, started, first: first.catch(() => null) };
  ready = mine;
  const tell = (more: Partial<Chosen>) => {
    if (ready === mine) set({ chosen: { id: guest, name, state: null, ...more }, trouble: more.trouble ?? "" });
  };
  tell({});
  first.then(
    (now) => tell({ state: now }),
    (e) => tell({ trouble: reason(e) }),
  );
}

/** Its process, for what the message box asks. */
export const chosenId = (): string | undefined => ready?.id;

/** Its process, for the task that begins; null for pure. */
export function takeChosen(): Ready | null {
  if (!state.chosen) return null;
  if (!ready || ready.project !== (state.project ?? "")) bring();
  const mine = ready;
  ready = null;
  return mine;
}

/** Its process has ended by itself. Nobody has said anything yet, so the next message starts another one. */
export function lostChosen(id: string, why: string): void {
  if (ready?.id !== id) return;
  ready = null;
  if (state.chosen) set({ chosen: { ...state.chosen, state: null, trouble: why }, trouble: why });
}
