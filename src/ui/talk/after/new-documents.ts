// The documents that the agent wrote in a turn: they are made to be read, where a change of code is made to be looked through. Pure.

import { headsOf } from "../../pane/paper/heads.ts";
import { inProject } from "../../parts/path.ts";
import type { Item } from "../thread.ts";

export interface NewDocument {
  path: string;
  /** Its first heading, "" for none. */
  title: string;
}

/** Those that were written as a whole, each once, in their order. One that only had a few words changed is among the changes. */
export function documentsIn(items: readonly Item[], project: string): NewDocument[] {
  const found = new Map<string, NewDocument>();
  for (const { tool, state, what, change } of items.flatMap((i) => (i.kind === "steps" ? i.steps : []))) {
    if (state !== "done" || !/\.(md|markdown)$/i.test(what)) continue;
    const path = inProject(what, project);
    if (/^([a-z]:|\/|\.\.(\/|$))/i.test(path)) continue;
    if (tool === "delete") found.delete(path.toLowerCase());
    if (tool !== "write") continue;
    const text = (change ?? []).flatMap((row) => (row.kind === "add" ? [row.text] : [])).join("\n");
    found.set(path.toLowerCase(), { path, title: headsOf(text)[0]?.words ?? "" });
  }
  return [...found.values()];
}
