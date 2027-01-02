// The keyboard: one table for the window's shortcuts, the tooltips and the settings page that lists them.
import { chordIn, isMac, textOf } from "./parts/press.ts";
import { openAt, stepTask } from "./side/step.ts";
import { resize } from "./state/settings.ts";
import { front, isPinned, now, restful, type State } from "./state/state.ts";
import { archive, newTask, pin, setUnread, startNaming } from "./state/tasks/tasks.ts";
import { halt } from "./state/tasks/workers.ts";
import { takeBack } from "./state/undo.ts";
import {
  closePane,
  closeTab,
  closeWithin,
  find,
  findWithin,
  go,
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
  toMessage,
} from "./state/view.ts";
import { pickInFront, reloadPage, writeAddress } from "./state/web.ts";
import type { Word } from "./words.ts";

export interface Shortcut {
  /** Its name in the settings file, for the keys that the user gives it. */
  id: string;
  name: Word;
  /** The chord it has at first (shared/keys.ts), and on a Mac where the system or the text has another use for that. */
  keys: string;
  mac?: string;
  /** It cannot have other keys. */
  fixed?: true;
  /** A shell keeps the keys it may have a use for; this one works in a terminal too. */
  everywhere?: true;
  /** So it does while a page of the web has the keyboard: what gets one out of it, and what is a browser's own. */
  overPage?: true;
  /** What it does anywhere in the window. Without it, the place where it works handles the key itself. */
  run?: (s: State, e: KeyboardEvent) => void;
  /** Whether there is something to do. If not, the key stays with what has the focus. */
  when?: (s: State) => boolean;
}

/** Any of the nine digits. */
const NTH = "1–9";

const answers = (keys: string, chord: string): boolean => keys === (keys.endsWith(NTH) ? chord.replace(/[1-9]$/, NTH) : chord);

/** Whether the keys belong to a field: one with words in it can undo them itself. */
const writing = (): boolean => {
  const at = document.activeElement;
  return at?.id === "message" ? !!(at as HTMLTextAreaElement).value : !!at?.matches("input, textarea");
};

/** The conversation in front, once the agent has given it an id. */
const session = (s: State): string | null => front(s)?.state?.session ?? null;

const GENERAL: Shortcut[] = [
  { id: "new-task", name: "新任务", keys: "Ctrl+N", run: () => newTask() },
  { id: "search", name: "搜索", keys: "Ctrl+K", run: () => find() },
  { id: "settings", name: "设置", keys: "Ctrl+,", run: (s) => (s.settings ? leaveSettings() : openSettings()) },
  { id: "undo", name: "撤销", keys: "Ctrl+Z", run: takeBack, when: (s) => !!s.gone && !writing() },
  { id: "larger", name: "放大", keys: "Ctrl++", run: () => resize(1) },
  { id: "smaller", name: "缩小", keys: "Ctrl+−", run: () => resize(-1) },
];

const AROUND: Shortcut[] = [
  { id: "back", name: "后退", keys: "Alt+←", mac: "Ctrl+[", run: () => go("back") },
  { id: "forward", name: "前进", keys: "Alt+→", mac: "Ctrl+]", run: () => go("forward") },
  { id: "task-before", name: "上一个任务", keys: "Alt+↑", mac: "Ctrl+Alt+↑", run: () => stepTask(-1) },
  { id: "task-after", name: "下一个任务", keys: "Alt+↓", mac: "Ctrl+Alt+↓", run: () => stepTask(1) },
  { id: "nth-task", name: "第 1–9 个任务", keys: `Ctrl+${NTH}`, fixed: true, run: (_, e) => openAt(Number(e.key) - 1) },
  { id: "sidebar", name: "收起或展开侧栏", keys: "Ctrl+B", run: () => toggleSide() },
];

/** What its menu offers too (side/side-actions.ts). */
const ON_TASK: Shortcut[] = [
  { id: "rename", name: "改名", keys: "F2", run: () => startNaming(), when: (s) => !!session(s) },
  {
    id: "pin",
    name: "置顶",
    keys: "Ctrl+Alt+P",
    when: (s) => !!session(s),
    run: (s) => pin(session(s)!, !isPinned(s, front(s)!)),
  },
  {
    id: "unread",
    name: "标为未读",
    keys: "Ctrl+Shift+U",
    when: (s) => !!session(s),
    run: (s) => setUnread(s.open!, !front(s)!.unread),
  },
  {
    id: "archive",
    name: "归档",
    keys: "Ctrl+Shift+A",
    when: (s) => !!session(s) && restful(front(s)!),
    run: (s) => archive(session(s)!, front(s)!.title),
  },
];

const IN_TASK: Shortcut[] = [
  { id: "send", name: "发送", keys: "Enter", fixed: true },
  { id: "line", name: "换行", keys: "Shift+Enter", fixed: true },
  { id: "mention", name: "引用文件", keys: "@", fixed: true },
  { id: "command", name: "使用命令", keys: "/", fixed: true },
  {
    id: "attach",
    name: "图片或文件",
    keys: "Ctrl+U",
    run: () => document.getElementById("files")?.click(),
  },
  {
    id: "dictate",
    name: "语音输入",
    keys: "Ctrl+M",
    mac: "Control+M", // ⌘M puts the window away
    run: () => document.getElementById("voice")?.click(),
    when: () => !!document.getElementById("voice"),
  },
  { id: "message", name: "回到输入框", keys: "Ctrl+L", run: toMessage },
  { id: "find", name: "在对话或文件中查找", keys: "Ctrl+F", when: (s) => !!front(s), run: () => findWithin() },
  { id: "allow", name: "允许一次", keys: "Ctrl+Enter", fixed: true },
  {
    id: "stop",
    name: "停止",
    keys: "Esc",
    fixed: true,
    // What lies over the conversation goes first.
    run: (s) => (s.settings ? leaveSettings() : s.aside ? toggleSide() : isWithin() ? closeWithin() : paneOver() ? closePane() : halt()),
  },
];

const IN_PANE: Shortcut[] = [
  { id: "pane", name: "打开或收起右侧栏", keys: "Ctrl+Shift+B", everywhere: true, run: () => togglePane() },
  { id: "wide", name: "占满宽度", keys: "Ctrl+Shift+M", everywhere: true, run: () => toggleWide() },
  {
    id: "overview",
    name: "概览",
    keys: "Ctrl+Shift+O",
    when: (s) => !!front(s),
    run: () => document.querySelector<HTMLElement>("header .glance")?.click(),
  },
  { id: "changes", name: "查看改动", keys: "Ctrl+Shift+D", run: () => toggleChanges() },
  { id: "files", name: "查找文件", keys: "Ctrl+P", run: () => openTab("files") },
  {
    id: "terminal",
    name: "打开或收起终端",
    keys: "Ctrl+`",
    mac: "Control+`", // ⌘` goes to the next window
    everywhere: true,
    run: (s) => {
      if (tabInFront(s)?.kind !== "terminal") return openTab("terminal");
      closePane();
      document.getElementById("message")?.focus();
    },
  },
  {
    id: "new-terminal",
    name: "新终端",
    keys: "Ctrl+Shift+`",
    mac: "Control+Shift+`",
    everywhere: true,
    run: () => openTab("terminal", true),
  },
  { id: "tab-after", name: "下一个标签", keys: "Ctrl+Tab", mac: "Control+Tab", everywhere: true, run: () => stepTab(1) },
  {
    id: "tab-before",
    name: "上一个标签",
    keys: "Ctrl+Shift+Tab",
    mac: "Control+Shift+Tab",
    everywhere: true,
    run: () => stepTab(-1),
  },
  { id: "close-tab", name: "关闭标签", keys: "Ctrl+W", overPage: true, run: () => closeTab() },
];

const IN_BROWSER: Shortcut[] = [
  { id: "new-page", name: "新网页", keys: "Ctrl+T", overPage: true, run: () => openTab("web", true) },
  {
    id: "address",
    name: "在网页中输入网址",
    keys: "Ctrl+L",
    overPage: true,
    when: (s) => tabInFront(s)?.kind === "web" && !!document.activeElement?.closest(".sheet"),
    run: () => writeAddress(),
  },
  {
    id: "reload",
    name: "重新加载网页",
    keys: "Ctrl+R",
    overPage: true,
    when: (s) => tabInFront(s)?.kind === "web",
    run: () => reloadPage(),
  },
  {
    id: "pick",
    name: "选取网页元素",
    keys: "Ctrl+Shift+S",
    overPage: true,
    when: (s) => tabInFront(s)?.kind === "web",
    run: () => pickInFront(),
  },
];

/** All of them, as the settings show them. */
export const GROUPS: { title: Word; list: Shortcut[] }[] = [
  { title: "通用", list: GENERAL },
  { title: "切换", list: AROUND },
  { title: "当前任务", list: ON_TASK },
  { title: "对话中", list: IN_TASK },
  { title: "右侧栏", list: IN_PANE },
  { title: "浏览器", list: IN_BROWSER },
];
const ALL = GROUPS.flatMap((g) => g.list);
/** Those that work while the settings lie over the window: what is behind them hears nothing. */
const OVER = [...GENERAL, ...AROUND, ...IN_TASK.filter((k) => k.id === "stop")];

/** The chord a shortcut has before the user gives it another one. Which key sends is a choice of its own. */
export function usualOf(k: Shortcut): string {
  if (now().boot?.settings.enter === "line" && (k.id === "send" || k.id === "line")) return k.id === "send" ? "Ctrl+Enter" : "Enter";
  return (isMac() && k.mac) || k.keys;
}
/** The chords it has now: several when the user gave it more, none when they took them away. */
export const chordsFor = (k: Shortcut): string[] =>
  ((k.fixed ? undefined : now().boot?.settings.keys[k.id]) ?? usualOf(k)).split(" ").filter(Boolean);
/** The one that is shown beside its name; "" when it has none. */
export const keysFor = (k: Shortcut): string => chordsFor(k)[0] ?? "";
const has = (k: Shortcut, chord: string): boolean => chordsFor(k).some((own) => answers(own, chord));

/** Another one that answers to a chord. Two that share theirs from the start never stand in each other's way. */
export const holderOf = (chord: string, k: Shortcut): Shortcut | undefined =>
  ALL.find((o) => o !== k && chordsFor(o).includes(chord) && !(usualOf(o) === chord && usualOf(k) === chord));

/** The keys that a page of the web does not get. */
export const inPage = (): string[] => ALL.filter((k) => k.everywhere || k.overPage).flatMap(chordsFor);
/** Do what one of these is for: it was pressed in a page. */
export const pressInPage = (chord: string, s: State): void =>
  ALL.find((k) => (k.everywhere || k.overPage) && has(k, chord))?.run?.(s, new KeyboardEvent("keydown"));

/** The chord of a shortcut by its name, "" when it has none. */
export const chordFor = (name: Word): string => {
  const k = ALL.find((one) => one.name === name);
  return k ? keysFor(k) : "";
};
/** The same as it is shown, for beside its name. */
export const keysOf = (name: Word): string => textOf(chordFor(name));

/** A tooltip with the keys that do the same. */
export function hintOf(label: string, name: Word, lang: "zh" | "en"): string {
  const keys = keysOf(name);
  return !keys ? label : lang === "zh" ? `${label}（${keys}）` : `${label} (${keys})`;
}

/** Whether a key press is for the shortcut with this name. */
export const isFor = (e: KeyboardEvent, name: Word): boolean => ALL.some((k) => k.name === name && has(k, chordIn(e)));

/** Whether a key works inside a terminal too, and is not for its shell. */
export const isTerminalKey = (e: KeyboardEvent): boolean => {
  const chord = chordIn(e);
  return ALL.some((k) => k.everywhere && has(k, chord));
};

/**
 * Run the shortcut for a key press, if there is one. An open menu or picture, and typing in an input method, keep
 * their keys. The list over the message box takes only those it needs.
 */
export function press(e: KeyboardEvent, s: State): void {
  // A card that is only a hint holds no key but the one that closes it, and that of a row not even this one.
  const holds =
    e.key === "Escape"
      ? ":popover-open:not(.offers, .peek), dialog[open]:not(.prefs)"
      : ":popover-open:not([popover=hint], .offers, .peek, .overview), dialog[open]:not(.prefs)";
  if (e.defaultPrevented || e.isComposing || e.repeat || document.querySelector(holds)) return;
  const chord = chordIn(e);
  if (!chord) return;
  const all = (s.settings ? OVER : ALL).filter((k) => k.run && has(k, chord) && (k.when?.(s) ?? true));
  // The one that is for a certain place goes before the one that is for everywhere.
  const hit = all.find((k) => k.when) ?? all[0];
  if (!hit) return;
  e.preventDefault();
  hit.run!(s, e);
}
