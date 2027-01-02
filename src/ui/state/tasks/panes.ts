// The pane beside each saved task, with its tabs: it is as it was when the window opens again. What ran in a terminal or
// printed in the background has ended with the window, and a page that the agent opened for itself was its own: those are
// not kept. A page of the web is loaded anew when it is looked at.
import { isWeb } from "../../../shared/address.ts";
import { drop, idOf, type Tab, type Tabs } from "../../pane/tabs.ts";
import { now, subscribe } from "../state.ts";

const PREFIX = "pane ";
/** An address longer than this holds data rather than a place. */
const LONGEST = 2000;

/** Whether there is something to show in another window. The storage may be from a version that knew other kinds. */
function stays(tab: Tab): boolean {
  switch (tab.kind) {
    case "changes":
    case "files":
    case "crew":
    case "board":
    case "file":
      return true;
    case "web":
      return !tab.now.led && isWeb(tab.now.url) && tab.now.url.length <= LONGEST;
    default:
      return false;
  }
}

/** As it is written down: what a page does at this moment is left out, so that it is not written at each of its steps. */
export function written(tabs: Tabs): string {
  const gone = new Set(tabs.row.filter((t) => !stays(t)).map(idOf));
  const { row, ...rest } = drop(tabs, (id) => gone.has(id));
  if (!row.length) return "";
  const plain = row.map((t) =>
    t.kind === "web" ? { ...t, now: { url: t.now.url, title: t.now.title, loading: false, back: false, forward: false } } : t,
  );
  return JSON.stringify({ ...rest, row: plain });
}

let pages = 0;

/** What was written down, or undefined. Its web pages get new names: one of the same name may have been closed here. */
export function readPane(text: string | null): Tabs | undefined {
  if (!text) return;
  let tabs = JSON.parse(text) as Tabs;
  const unknown = new Set(tabs.row.filter((t) => !stays(t)).map(idOf));
  tabs = drop(tabs, (id) => unknown.has(id));
  if (!tabs.row.length) return;
  const names = new Map(tabs.row.flatMap((t) => (t.kind === "web" ? [[t.id, `web again ${++pages}`]] : [])));
  return {
    ...tabs,
    row: tabs.row.map((t) => (t.kind === "web" ? { ...t, id: names.get(t.id)! } : t)),
    used: tabs.used.map((id) => names.get(id) ?? id),
  };
}

/** The pane that a saved conversation was left with. */
export const paneBefore = (session: string): Tabs | undefined => readPane(localStorage.getItem(PREFIX + session));

/** What was looked at last of each conversation, and what the storage has of it. */
const seen = new Map<string, Tabs>();
const kept = new Map<string, string>();

function keep(session: string, tabs: Tabs): void {
  if (seen.get(session) === tabs) return;
  seen.set(session, tabs);
  const text = written(tabs);
  if (kept.get(session) === text) return;
  kept.set(session, text);
  if (text) localStorage.setItem(PREFIX + session, text);
  else localStorage.removeItem(PREFIX + session);
}

/** From now on the panes are kept. */
export function keepPanes(): void {
  subscribe(() => {
    for (const { pane, state } of now().tasks) if (state?.session && pane) keep(state.session, pane);
  });
}
