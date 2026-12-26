// The keyboard: one table for the window's shortcuts, the tooltips and the settings page that lists them.
import type { Settings } from "../shared/bridge.ts";
import { interrupt } from "./state/messages.ts";
import { resize } from "./state/settings.ts";
import { front, type State } from "./state/state.ts";
import { newTask } from "./state/tasks.ts";
import { closePane, find, go, leaveSettings, openSettings, openTab, review, toggleSide } from "./state/view.ts";
import type { Word } from "./words.ts";

export interface Shortcut {
  name: Word;
  /** As shown. "Ctrl" also answers to the command key of a Mac. */
  keys: string[];
  /** What it does anywhere in the window. Without it, the place where it works handles the key itself. */
  run?: (s: State) => void;
}

export const ANYWHERE: Shortcut[] = [
  { name: "新任务", keys: ["Ctrl", "N"], run: () => newTask() },
  { name: "搜索", keys: ["Ctrl", "K"], run: () => find() },
  { name: "后退", keys: ["Alt", "←"], run: () => go("back") },
  { name: "前进", keys: ["Alt", "→"], run: () => go("forward") },
  { name: "收起或展开侧栏", keys: ["Ctrl", "B"], run: (s) => !s.settings && toggleSide() },
  {
    name: "查看改动",
    keys: ["Ctrl", "Shift", "D"],
    run: (s) => (s.tab === "changes" ? closePane() : front(s) && !s.settings && void review()),
  },
  {
    name: "打开或收起终端",
    keys: ["Ctrl", "`"],
    run: (s) => {
      if (s.tab !== "terminal") return openTab("terminal");
      closePane();
      document.getElementById("message")?.focus();
    },
  },
  { name: "放大", keys: ["Ctrl", "+"], run: () => resize(1) },
  { name: "缩小", keys: ["Ctrl", "−"], run: () => resize(-1) },
  { name: "设置", keys: ["Ctrl", ","], run: (s) => (s.settings ? leaveSettings() : openSettings()) },
];

export const IN_TASK: Shortcut[] = [
  { name: "发送", keys: ["Enter"] },
  { name: "换行", keys: ["Shift", "Enter"] },
  { name: "引用文件", keys: ["@"] },
  { name: "使用命令", keys: ["/"] },
  { name: "允许一次", keys: ["Ctrl", "Enter"] },
  {
    name: "停止",
    keys: ["Esc"],
    run: (s) => (s.settings ? leaveSettings() : front(s)?.thread.running && interrupt()),
  },
];

/** The same, with the keys that send and break the line as the user wants them. */
export const inTask = (enter: Settings["enter"]): Shortcut[] =>
  enter === "send"
    ? IN_TASK
    : IN_TASK.map((k) => (k.name === "发送" ? { ...k, keys: ["Ctrl", "Enter"] } : k.name === "换行" ? { ...k, keys: ["Enter"] } : k));

/** Keys whose name on the keyboard is another one in the event. */
const NAMES: Record<string, string> = { Esc: "escape", "←": "arrowleft", "→": "arrowright", "+": "=", "−": "-" };

const pressed = (e: KeyboardEvent, keys: string[]): boolean => {
  const key = keys.at(-1)!;
  return (
    // An input method gives this key another name; its place is the same.
    (key === "`" ? e.code === "Backquote" : (NAMES[key] ?? key.toLowerCase()) === e.key.toLowerCase()) &&
    (e.ctrlKey || e.metaKey) === keys.includes("Ctrl") &&
    e.shiftKey === keys.includes("Shift") &&
    e.altKey === keys.includes("Alt")
  );
};

/** The one shortcut that also works inside the terminal. */
export const isTerminalKey = (e: KeyboardEvent): boolean => pressed(e, ["Ctrl", "`"]);

/**
 * Run the shortcut for a key press, if there is one. An open menu or picture, and typing in an input method, keep
 * their keys. The list over the message box takes only those it needs.
 */
export function press(e: KeyboardEvent, s: State): void {
  // A card that is only a hint holds no key but the one that closes it.
  const holds =
    e.key === "Escape" ? ":popover-open:not(.offers), dialog[open]" : ":popover-open:not([popover=hint], .offers), dialog[open]";
  if (e.defaultPrevented || e.isComposing || e.repeat || document.querySelector(holds)) return;
  const hit = [...ANYWHERE, ...IN_TASK].find((k) => k.run && pressed(e, k.keys));
  if (!hit) return;
  e.preventDefault();
  hit.run!(s);
}
