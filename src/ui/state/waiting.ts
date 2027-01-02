// What came with the project in front and waits for the user to approve it. Small marks lead to it; nothing is asked.
import type { Hook, Server } from "../../shared/config.ts";
import { askAgent } from "./agents/processes.ts";
import { set, state } from "./state.ts";

/** Ask anew: for another project, when the user comes back to the window, and after a change to the extensions. */
export async function countWaiting(): Promise<void> {
  const { project } = state;
  // An older agent refuses what it does not know, and then nothing waits.
  const count = async (type: string, pending: (answer: Record<string, unknown>) => number) =>
    project ? askAgent({ type }).then(pending, () => 0) : 0;
  const [servers, hooks] = await Promise.all([
    count("mcp", (a) => (a.servers as Server[]).filter((s) => s.state === "pending").length),
    count("hooks", (a) => (a.hooks as Hook[]).filter((h) => h.status === "pending").length),
  ]);
  if (state.project !== project) return; // the answer for the other one is on its way
  if (servers !== state.waiting.servers || hooks !== state.waiting.hooks) set({ waiting: { servers, hooks } });
}
