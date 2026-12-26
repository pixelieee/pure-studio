// What is written and not sent yet, by task: it is still there when the window opens again. Each draft has an entry of its
// own in the page's storage, from the first letter until it is sent or deleted; the new-task page has one too.
import { now, type State, subscribe } from "./state.ts";

const PREFIX = "draft ";

/** The draft of a saved conversation, or without its id the one of the new-task page. */
export const draftOf = (session = ""): string => localStorage.getItem(PREFIX + session) ?? "";

/** What the storage holds, for the tasks of this window. */
const kept = new Map<string, string>();

function keep(session: string, text: string): void {
  if (kept.get(session) === text) return;
  kept.set(session, text);
  if (text.trim()) localStorage.setItem(PREFIX + session, text);
  else localStorage.removeItem(PREFIX + session);
}

const look = ({ tasks, draft }: State): void => {
  keep("", draft);
  for (const t of tasks) if (t.state?.session) keep(t.state.session, t.draft);
};

/** From now on what is typed is kept. The state has the draft of the new-task page by then. */
export function keepDrafts(): void {
  look(now());
  subscribe(() => look(now()));
}
