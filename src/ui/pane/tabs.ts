// The tabs of the pane beside a task: which there are, in which order, and which one is in front. Pure functions.
import type { PageNow } from "../../shared/bridge.ts";

/** What a tab shows. All but terminals, web pages and files are there once in a task. */
export type Tab =
  | { kind: "changes" | "files" | "crew" | "board" }
  /** `id` names its shell. `runs`: what the shell says is running in it; "" for nothing. */
  | { kind: "terminal"; id: string; shell: string; runs: string; since: number }
  /** A page of the web; `id` names it. */
  | { kind: "web"; id: string; now: PageNow }
  /** The output of a command in the background. `id`: its name there. `name`: what it is for. */
  | { kind: "command"; id: string; name: string }
  /** `path`: in the project, with "/"; or in `copy`, a worker's copy of it. */
  | { kind: "file"; path: string; copy?: string };

export type Kind = Tab["kind"];

export interface Tabs {
  /** The pane is open. */
  open: boolean;
  /** It takes the whole width. */
  wide: boolean;
  /** As they stand in the row. */
  row: readonly Tab[];
  /** The same tabs by their ids, the one in front first, then as they were last looked at. */
  used: readonly string[];
}
export const NO_TABS: Tabs = { open: false, wide: false, row: [], used: [] };

export const idOf = (tab: Tab): string =>
  tab.kind === "terminal" || tab.kind === "web"
    ? tab.id
    : tab.kind === "file"
      ? `file ${tab.copy ? `${tab.copy} ` : ""}${tab.path}`
      : tab.kind === "command"
        ? `command ${tab.id}`
        : tab.kind;

export const tabOf = (tabs: Tabs, id: string): Tab | undefined => tabs.row.find((t) => idOf(t) === id);

/** The tab in front; none while there are none. */
export const frontTab = (tabs: Tabs): Tab | undefined => tabs.row.find((t) => idOf(t) === tabs.used[0]);

/** The tab of a kind that was looked at last. */
export const lastOf = (tabs: Tabs, kind: Kind): Tab | undefined => tabs.used.map((id) => tabOf(tabs, id)).find((t) => t?.kind === kind);

const first = (used: readonly string[], id: string) => [id, ...used.filter((u) => u !== id)];

/** Bring a tab to the front: the one with its id, as it is now, or a new one at the end. Opens the pane. */
export function put(tabs: Tabs, tab: Tab): Tabs {
  const id = idOf(tab);
  const row = tabOf(tabs, id) ? tabs.row.map((t) => (idOf(t) === id ? tab : t)) : [...tabs.row, tab];
  return { ...tabs, open: true, row, used: first(tabs.used, id) };
}

/** Add a new tab right after another one, without bringing it to the front: it is the next one behind. */
export function putBehind(tabs: Tabs, tab: Tab, after: string): Tabs {
  const at = tabs.row.findIndex((t) => idOf(t) === after);
  const [front, ...rest] = tabs.used;
  return {
    ...tabs,
    row: tabs.row.toSpliced(at < 0 ? tabs.row.length : at + 1, 0, tab),
    used: [...(front ? [front] : []), idOf(tab), ...rest],
  };
}

/**
 * Add a tab that nobody asked for, at the end: nothing else changes. Where the pane is open with nothing in front, that
 * stays so.
 */
export const putAside = (tabs: Tabs, tab: Tab): Tabs => ({
  ...tabs,
  row: [...tabs.row, tab],
  used: tabs.open && !tabs.used.length ? tabs.used : [...tabs.used, idOf(tab)],
});

/** Take tabs away. The one that was looked at before comes to the front. */
export const drop = (tabs: Tabs, gone: (id: string) => boolean): Tabs => ({
  ...tabs,
  row: tabs.row.filter((t) => !gone(idOf(t))),
  used: tabs.used.filter((id) => !gone(id)),
});

/** Put a tab at another place of the row. */
export function move(tabs: Tabs, id: string, to: number): Tabs {
  const tab = tabOf(tabs, id);
  return tab ? { ...tabs, row: tabs.row.filter((t) => t !== tab).toSpliced(Math.max(0, to), 0, tab) } : tabs;
}

/** The id of the tab `by` places further in the row, round its ends. */
export function beside(tabs: Tabs, by: number): string {
  const at = tabs.row.findIndex((t) => idOf(t) === tabs.used[0]);
  const next = tabs.row.at((at + by) % tabs.row.length);
  return next ? idOf(next) : "";
}

export const baseOf = (path: string): string => path.slice(path.lastIndexOf("/") + 1);

/** The name of a file and its ending apart: where there is little room the name gives way, and the ending stays. */
export function partsOf(name: string): [string, string] {
  const dot = name.lastIndexOf(".");
  return dot > 0 && name.length - dot <= 6 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
}

/** Whether a name is always there in full: cut to so little it would tell nothing. Chinese letters take the room of two. */
export const isShort = (name: string): boolean => [...name].reduce((n, c) => n + (c > "\u2e7f" ? 2 : 1), 0) <= 16;

/** For each file that shares its name with another one in the row: the folder that tells them apart. */
export function foldersOf(tabs: Tabs): Map<string, string> {
  const files = tabs.row.flatMap((t) => (t.kind === "file" ? [t.path] : []));
  const found = new Map<string, string>();
  for (const path of files) {
    const same = files.filter((f) => f !== path && baseOf(f) === baseOf(path));
    const names = path.split("/").slice(0, -1);
    if (!same.length) continue;
    // From the file upwards, until no other one goes the same way.
    let depth = 1;
    const way = (p: string) => p.split("/").slice(0, -1).slice(-depth).join("/");
    while (depth < names.length && same.some((f) => way(f) === way(path))) depth++;
    found.set(path, way(path));
  }
  return found;
}

/**
 * What runs in a shell, from the title it gives its window; "" when nothing does. A shell at rest shows its own path
 * there, or the folder it is in.
 */
export function runsIn(title: string, shell: string): string {
  const said = title.replace(/^(Administrator|管理员): +/, "").trim();
  // CMD: "C:\Windows\System32\cmd.exe - npm  run dev"
  const run = /\.exe" - (.+)$|\.exe - (.+)$/i.exec(said);
  if (run) return (run[1] ?? run[2]!).replace(/\s+/g, " ");
  // A path, also behind the user's or the system's name: "me@here: ~/work", "MINGW64:/c/work".
  if (/^(\S+@\S+:\s*|\w+:)?(~|\/|[a-z]:[\\/])/i.test(said) || said.replace(/^Windows /, "") === shell) return "";
  return said.replace(/\s+/g, " ").slice(0, 80);
}
