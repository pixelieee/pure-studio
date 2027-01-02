// Searching what was said in the conversations of every project, and the way to the place that was found.
import { askAgent } from "./agents/processes.ts";
import { set, state } from "./state.ts";
import { openSaved } from "./tasks/tasks.ts";

/** A conversation in which one message has all the words: the newest that has them. */
export interface TalkHit {
  id: string;
  cwd: string;
  title: string;
  updated: number;
  /** With "title" only the name has them. */
  role: "user" | "assistant" | "title";
  /** The words with what stands around them, and where they are in it. */
  line: string;
  marks: [number, number][];
}

export const wordsOf = (text: string): string[] => text.trim().toLowerCase().split(/\s+/).filter(Boolean);

/** Null when it can't be told: a pure that does not search, or another search has taken the place of this one. */
export async function searchTalks(text: string): Promise<TalkHit[] | null> {
  const cwds = state.boot?.settings.projects ?? [];
  try {
    const { hits } = await askAgent({ type: "search", text, cwds, limit: 20 });
    // Those whose name fits are found by the name already.
    return (hits as TalkHit[]).filter((h) => h.role !== "title");
  } catch {
    return null;
  }
}

/** Open a conversation at the words that were searched for. */
export async function openAt(hit: TalkHit, text: string): Promise<void> {
  const [project, list] = Object.entries(state.saved).find(([, all]) => all.some((s) => s.id === hit.id)) ?? [hit.cwd, []];
  const meta = list.find((s) => s.id === hit.id) ?? { ...hit, model: "" };
  set({ spot: { session: hit.id, words: wordsOf(text) } });
  await openSaved(meta, project);
}

export const spotted = (): void => set({ spot: null });
