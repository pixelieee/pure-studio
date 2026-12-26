// The keyboard: one table for the window's shortcuts, the tooltips and the settings page that lists them.
import type { Settings } from "../shared/bridge.ts";
import { resize } from "./state/settings.ts";
import { front, type State } from "./state/state.ts";
import { newTask } from "./state/tasks.ts";
import { takeBack } from "./state/undo.ts";
import {
  closePane,
  closeTab,
  find,
  go,
  halt,
  leaveSettings,
  openSettings,
  openTab,
  paneOver,
  review,
  stepTab,
  tabInFront,
  togglePane,
  toggleSide,
  toggleWide,
} from "./state/view.ts";
import type { Word } from "./words.ts";

export interface Shortcut {
  name: Word;
  /** As shown. "Ctrl" also answers to the command key of a Mac. */
  keys: string[];
  /** A shell keeps the keys it may have a use for; this one works in a terminal too. */
  everywhere?: true;
  /** What it does anywhere in the window. Without it, the place where it works handles the key itself. */
  run?: (s: State) => void;
  /** Whether there is something to do. If not, the key stays with what has the focus. */
  when?: (s: State) => boolean;
}

/** Whether the keys belong to a field: one with words in it can undo them itself. */
const writing = (): boolean => {
  const at = document.activeElement;
  return at?.id === "message" ? !!(at as HTMLTextAreaElement).value : !!at?.matches("input, textarea");
};

export const ANYWHERE: Shortcut[] = [
  { name: "新任务", keys: ["Ctrl", "N"], run: () => newTask() },
  { name: "搜索", keys: ["Ctrl", "K"], run: () => find() },
  { name: "后退", keys: ["Alt", "←"], run: () => go("back") },
  { name: "前进", keys: ["Alt", "→"], run: () => go("forward") },
  { name: "收起或展开侧栏", keys: ["Ctrl", "B"], run: (s) => !s.settings && toggleSide() },
  {
    name: "查看改动",
    keys: ["Ctrl", "Shift", "D"],
    run: (s) => (tabInFront(s)?.kind === "changes" ? closePane() : front(s) && !s.settings && void review()),
  },
  { name: "查找文件", keys: ["Ctrl", "P"], run: () => openTab("files") },
  {
    name: "打开或收起终端",
    keys: ["Ctrl", "`"],
    everywhere: true,
    run: (s) => {
      if (tabInFront(s)?.kind !== "terminal") return openTab("terminal");
      closePane();
      document.getElementById("message")?.focus();
    },
  },
  { name: "新终端", keys: ["Ctrl", "Shift", "`"], everywhere: true, run: () => openTab("terminal", true) },
  { name: "打开或收起右侧栏", keys: ["Ctrl", "Shift", "B"], everywhere: true, run: () => togglePane() },
  { name: "占满宽度", keys: ["Ctrl", "Shift", "M"], everywhere: true, run: () => toggleWide() },
  { name: "下一个标签", keys: ["Ctrl", "Tab"], everywhere: true, run: () => stepTab(1) },
  { name: "上一个标签", keys: ["Ctrl", "Shift", "Tab"], everywhere: true, run: () => stepTab(-1) },
  { name: "关闭标签", keys: ["Ctrl", "W"], run: () => closeTab() },
  { name: "撤销", keys: ["Ctrl", "Z"], run: takeBack, when: (s) => !!s.gone && !writing() },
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
    // What lies over the conversation goes first.
    run: (s) => (s.settings ? leaveSettings() : paneOver() ? closePane() : halt()),
  },
];

/** The same, with the keys that send and break the line as the user wants them. */
export const inTask = (enter: Settings["enter"]): Shortcut[] =>
  enter === "send"
    ? IN_TASK
    : IN_TASK.map((k) => (k.name === "发送" ? { ...k, keys: ["Ctrl", "Enter"] } : k.name === "换行" ? { ...k, keys: ["Enter"] } : k));

/** The keys of a shortcut, for beside its name. */
export const keysOf = (name: Word): string => ANYWHERE.find((k) => k.name === name)?.keys.join("+") ?? "";

/** A tooltip with the keys that do the same. */
export const hintOf = (label: string, name: Word, lang: "zh" | "en"): string =>
  lang === "zh" ? `${label}（${keysOf(name)}）` : `${label} (${keysOf(name)})`;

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

/** Whether a key works inside a terminal too, and is not for its shell. */
export const isTerminalKey = (e: KeyboardEvent): boolean => ANYWHERE.some((k) => k.everywhere && pressed(e, k.keys));

/**
 * Run the shortcut for a key press, if there is one. An open menu or picture, and typing in an input method, keep
 * their keys. The list over the message box takes only those it needs.
 */
export function press(e: KeyboardEvent, s: State): void {
  // A card that is only a hint holds no key but the one that closes it.
  const holds =
    e.key === "Escape" ? ":popover-open:not(.offers), dialog[open]" : ":popover-open:not([popover=hint], .offers), dialog[open]";
  if (e.defaultPrevented || e.isComposing || e.repeat || document.querySelector(holds)) return;
  const hit = [...ANYWHERE, ...IN_TASK].find((k) => k.run && pressed(e, k.keys) && (k.when?.(s) ?? true));
  if (!hit) return;
  e.preventDefault();
  hit.run!(s);
}
