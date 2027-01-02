// What the pane can open, one row each with its key: the menu behind the +, and the page without a tab.
import type { ReactNode } from "react";
import { useWords } from "../context.ts";
import { keysOf } from "../keys.ts";
import { Icon } from "../parts/icons.tsx";
import type { Task } from "../state/state.ts";
import { openTab, paneOf } from "../state/view.ts";
import type { Word } from "../words.ts";
import { PaneIcon } from "./pane-icons.tsx";
import { type Kind, lastOf, type Tab } from "./tabs.ts";

/** Kinds that one opens without naming a thing. */
export type Plain = Exclude<Kind, "file" | "command">;

export const NAMES: Record<Plain, Word> = {
  changes: "改动",
  files: "文件",
  terminal: "终端",
  web: "浏览器",
  crew: "Swarm",
  board: "白板",
};

/** The sign of what a tab shows. */
export function KindIcon({ kind, size = 16 }: { kind: Tab["kind"]; size?: number }): ReactNode {
  switch (kind) {
    case "files":
      return <Icon name="folder" size={size} />;
    case "terminal":
    case "command":
      return <Icon name="term" size={size} />;
    case "web":
      return <Icon name="web" size={size} />;
    case "file":
      return <Icon name="file" size={size} />;
    case "crew":
      return <Icon name="crew" size={size} />;
    case "changes":
      return <PaneIcon name="changes" size={size} />;
    case "board":
      return <PaneIcon name="board" size={size} />;
  }
}

/** `close`: the rows are those of a menu, which goes when one is taken. */
export function Openers({ task, close }: { task: Task; close?: () => void }): ReactNode {
  const { t } = useWords();
  // Another terminal has a key of its own.
  const another = !!lastOf(paneOf(task), "terminal");
  const rows: [Plain, Word | null][] = [
    ["changes", "查看改动"],
    ["files", "查找文件"],
    ["terminal", another ? "新终端" : "打开或收起终端"],
    ["web", "新网页"],
    ["board", null],
    ...(task.swarm.workers.length ? [["crew", null] as [Kind & "crew", null]] : []),
  ];
  return rows.map(([kind, shortcut]) => (
    <button
      key={kind}
      type="button"
      role={close ? "menuitem" : undefined}
      className="entry opener"
      onClick={() => {
        close?.();
        openTab(kind, true);
      }}
    >
      <KindIcon kind={kind} />
      <span>{t(NAMES[kind])}</span>
      {shortcut && <small aria-hidden="true">{keysOf(shortcut)}</small>}
    </button>
  ));
}
