// The agents of other makers: which there are on this computer, how they stand, and their own sign-in.
import type { OtherAgent, Standing } from "../../shared/guests.ts";
import { retry } from "./chosen.ts";
import { outdated } from "./processes.ts";
import { reason, set, state } from "./state.ts";

export interface Other extends OtherAgent {
  /** Absent until it has said it. */
  standing?: Standing;
  /** Its maker's sign-in is under way. */
  signing?: true;
  /** Why the last one came to nothing. */
  trouble?: string;
}

const change = (id: string, f: (one: Other) => Other): void => {
  if (state.others) set({ others: state.others.map((o) => (o.id === id ? f(o) : o)) });
};

/** Which there are. What is known of one stays. */
export async function loadOthers(): Promise<void> {
  const found = await window.studio.otherAgents().catch(() => []);
  const before = new Map(state.others?.map((o) => [o.id, o]));
  set({
    others: found.map((one): Other => {
      const { standing, signing, trouble } = (one.found && before.get(one.id)) || {};
      return { ...one, ...(standing && { standing }), ...(signing && { signing }), ...(trouble && { trouble }) };
    }),
  });
}

/** Ask those that are here how they stand, one after the other: each is started for it. */
export async function askOthers(): Promise<void> {
  await loadOthers();
  for (const { id, found } of state.others ?? []) if (found) await stands(id);
}

async function stands(id: string): Promise<void> {
  const standing = await window.studio.agentStanding(id).catch((): Standing => ({ version: "", signedIn: null }));
  change(id, (o) => ({ ...o, standing }));
}

/** Its maker's own sign-in, until that is over. */
export async function signIn(id: string): Promise<void> {
  change(id, ({ trouble: _, ...o }) => ({ ...o, signing: true }));
  let trouble = "";
  try {
    await window.studio.signInAgent(id);
  } catch (e) {
    trouble = reason(e);
  }
  const stopped = !state.others?.find((o) => o.id === id)?.signing;
  if (stopped) return;
  await stands(id);
  change(id, ({ signing: _, ...o }) => ({ ...o, ...(trouble && !o.standing?.signedIn && { trouble }) }));
  if (state.others?.find((o) => o.id === id)?.standing?.signedIn) begun(id);
}

/** Its processes from before the sign-in may not know of it: those that could not begin start again. */
function begun(id: string): void {
  retry(id);
  for (const t of state.tasks) if (t.guest?.id === id && t.live && !t.state?.session) outdated.add(t.id);
}

export function stopSignIn(id: string): void {
  change(id, ({ signing: _, ...o }) => o);
  window.studio.stopSignIn(id);
}
