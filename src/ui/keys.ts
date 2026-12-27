// The keyboard: one table for the window's shortcuts, the tooltips and the settings page that lists them.
import type { Settings } from "../shared/bridge.ts";
import { pressed } from "./parts/press.ts";
import { openAt, stepTask } from "./side/step.ts";
import { resize } from "./state/settings.ts";
import { front, isPinned, restful, type State } from "./state/state.ts";
import { archive, newTask, pin, setUnread, startNaming } from "./state/tasks.ts";
import { takeBack } from "./state/undo.ts";
import {
  closePane,
  closeTab,
  closeWithin,
  find,
  findWithin,
  go,
  halt,
  isWithin,
  leaveSettings,
  openSettings,
  openTab,
  paneOver,
  stepTab,
  tabInFront,
  toggleChanges,
  togglePane,
  toggleSide,
  toggleWide,
} from "./state/view.ts";
import { reloadPage, writeAddress } from "./state/web.ts";
import type { Word } from "./words.ts";

export interface Shortcut {
  name: Word;
  /** As shown. "Ctrl" also answers to the command key of a Mac. */
  keys: string[];
  /** A shell keeps the keys it may have a use for; this one works in a terminal too. */
  everywhere?: true;
  /** So it does while a page of the web has the keyboard: what gets one out of it, and what is a browser's own. */
  overPage?: true;
  /** What it does anywhere in the window. Without it, the place where it works handles the key itself. */
  run?: (s: State, e: KeyboardEvent) => void;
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
  { name: "在对话中查找", keys: ["Ctrl", "F"], when: (s) => !s.settings && !!front(s), run: () => findWithin() },
  { name: "后退", keys: ["Alt", "←"], run: () => go("back") },
  { name: "前进", keys: ["Alt", "→"], run: () => go("forward") },
  { name: "上一个任务", keys: ["Alt", "↑"], run: () => stepTask(-1) },
  { name: "下一个任务", keys: ["Alt", "↓"], run: () => stepTask(1) },
  { name: "第 1–9 个任务", keys: ["Ctrl", "1–9"], run: (_, e) => openAt(Number(e.key) - 1) },
  // In a web page the same keys are for its address.
  {
    name: "在网页中输入网址",
    keys: ["Ctrl", "L"],
    overPage: true,
    when: (s) => tabInFront(s)?.kind === "web" && !!document.activeElement?.closest(".sheet"),
    run: () => writeAddress(),
  },
  { name: "回到输入框", keys: ["Ctrl", "L"], run: () => document.getElementById("message")?.focus() },
  {
    name: "语音输入",
    keys: ["Ctrl", "M"],
    run: () => document.getElementById("voice")?.click(),
    when: () => !!document.getElementById("voice"),
  },
  { name: "收起或展开侧栏", keys: ["Ctrl", "B"], run: (s) => !s.settings && toggleSide() },
  {
    name: "查看改动",
    keys: ["Ctrl", "Shift", "D"],
    run: () => toggleChanges(),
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
  { name: "新网页", keys: ["Ctrl", "T"], overPage: true, run: () => openTab("web", true) },
  { name: "重新加载网页", keys: ["Ctrl", "R"], when: (s) => tabInFront(s)?.kind === "web", run: () => reloadPage() },
  { name: "新终端", keys: ["Ctrl", "Shift", "`"], everywhere: true, run: () => openTab("terminal", true) },
  { name: "打开或收起右侧栏", keys: ["Ctrl", "Shift", "B"], everywhere: true, run: () => togglePane() },
  { name: "占满宽度", keys: ["Ctrl", "Shift", "M"], everywhere: true, run: () => toggleWide() },
  { name: "下一个标签", keys: ["Ctrl", "Tab"], everywhere: true, run: () => stepTab(1) },
  { name: "上一个标签", keys: ["Ctrl", "Shift", "Tab"], everywhere: true, run: () => stepTab(-1) },
  { name: "关闭标签", keys: ["Ctrl", "W"], overPage: true, run: () => closeTab() },
  { name: "撤销", keys: ["Ctrl", "Z"], run: takeBack, when: (s) => !!s.gone && !writing() },
  { name: "放大", keys: ["Ctrl", "+"], run: () => resize(1) },
  { name: "缩小", keys: ["Ctrl", "−"], run: () => resize(-1) },
  { name: "设置", keys: ["Ctrl", ","], run: (s) => (s.settings ? leaveSettings() : openSettings()) },
];

/** The conversation in front, once the agent has given it an id. */
const session = (s: State): string | null => (s.settings ? null : (front(s)?.state?.session ?? null));

/** What its menu offers too (side/side-actions.ts). */
export const ON_TASK: Shortcut[] = [
  { name: "改名", keys: ["F2"], run: () => startNaming(), when: (s) => !!session(s) },
  {
    name: "置顶",
    keys: ["Ctrl", "Alt", "P"],
    when: (s) => !!session(s),
    run: (s) => pin(session(s)!, !isPinned(s, front(s)!)),
  },
  { name: "标为未读", keys: ["Ctrl", "Shift", "U"], when: (s) => !!session(s), run: (s) => setUnread(s.open!, !front(s)!.unread) },
  {
    name: "归档",
    keys: ["Ctrl", "Shift", "A"],
    when: (s) => !!session(s) && restful(front(s)!),
    run: (s) => archive(session(s)!, front(s)!.title),
  },
];

const IN_TASK: Shortcut[] = [
  { name: "发送", keys: ["Enter"] },
  { name: "换行", keys: ["Shift", "Enter"] },
  { name: "图片或文件", keys: ["Ctrl", "U"], when: (s) => !s.settings, run: () => document.getElementById("files")?.click() },
  { name: "引用文件", keys: ["@"] },
  { name: "使用命令", keys: ["/"] },
  { name: "允许一次", keys: ["Ctrl", "Enter"] },
  {
    name: "停止",
    keys: ["Esc"],
    // What lies over the conversation goes first.
    run: (s) => (s.settings ? leaveSettings() : isWithin() ? closeWithin() : paneOver() ? closePane() : halt()),
  },
];

const OVER_PAGE = ANYWHERE.filter((k) => k.everywhere || k.overPage);
/** The keys that a page of the web does not get. */
export const IN_PAGE = OVER_PAGE.map((k) => k.keys.join("+"));
/** Do what one of these is for: it was pressed in a page. */
export const pressInPage = (key: string, s: State): void =>
  OVER_PAGE.find((k) => k.keys.join("+") === key)?.run?.(s, new KeyboardEvent("keydown"));

/** The same, with the keys that send and break the line as the user wants them. */
export const inTask = (enter: Settings["enter"]): Shortcut[] =>
  enter === "send"
    ? IN_TASK
    : IN_TASK.map((k) => (k.name === "发送" ? { ...k, keys: ["Ctrl", "Enter"] } : k.name === "换行" ? { ...k, keys: ["Enter"] } : k));

/** The keys of a shortcut, for beside its name. */
export const keysOf = (name: Word): string => [...ANYWHERE, ...ON_TASK, ...IN_TASK].find((k) => k.name === name)?.keys.join("+") ?? "";

/** A tooltip with the keys that do the same. */
export const hintOf = (label: string, name: Word, lang: "zh" | "en"): string =>
  lang === "zh" ? `${label}（${keysOf(name)}）` : `${label} (${keysOf(name)})`;

/** Whether a key works inside a terminal too, and is not for its shell. */
export const isTerminalKey = (e: KeyboardEvent): boolean => ANYWHERE.some((k) => k.everywhere && pressed(e, k.keys));

/**
 * Run the shortcut for a key press, if there is one. An open menu or picture, and typing in an input method, keep
 * their keys. The list over the message box takes only those it needs.
 */
export function press(e: KeyboardEvent, s: State): void {
  // A card that is only a hint holds no key but the one that closes it, and that of a row not even this one.
  const holds =
    e.key === "Escape"
      ? ":popover-open:not(.offers, .peek), dialog[open]"
      : ":popover-open:not([popover=hint], .offers, .peek), dialog[open]";
  if (e.defaultPrevented || e.isComposing || e.repeat || document.querySelector(holds)) return;
  const hit = [...ANYWHERE, ...ON_TASK, ...IN_TASK].find((k) => k.run && pressed(e, k.keys) && (k.when?.(s) ?? true));
  if (!hit) return;
  e.preventDefault();
  hit.run!(s, e);
}
