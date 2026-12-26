// The table of the settings: the pages with their groups, and what can be searched for on each.
import type { IconName } from "../parts/icons.tsx";
import type { Page } from "../state/state.ts";
import type { T, Word } from "../words.ts";

export interface PageEntry {
  id: Page;
  name: Word;
  icon: IconName;
  /** Its rows and titles, as they stand on the page. */
  rows: Word[];
  /** Only a pure that tells its settings can fill it. */
  config?: true;
  /** It differs from one project to the next. */
  byProject?: true;
}

export const PAGES: { group: Word; pages: PageEntry[] }[] = [
  {
    group: "应用",
    pages: [
      {
        id: "general",
        name: "通用",
        icon: "sliders",
        rows: [
          "界面语言",
          "主题",
          "界面大小",
          "发送用",
          "任务进行中发的消息",
          "做完后收起过程",
          "任务结束后建议归档或新开",
          "桌面通知",
          "任务进行时不睡眠",
          "终端",
          "关于",
        ],
      },
      { id: "keys", name: "快捷键", icon: "keys", rows: [] },
      { id: "archived", name: "已归档", icon: "archive", rows: [] },
    ],
  },
  {
    group: "模型和权限",
    pages: [
      { id: "models", name: "模型服务", icon: "cube", rows: ["其他兼容接口"] },
      { id: "access", name: "权限", icon: "hand", rows: ["它能自己做什么"] },
      {
        id: "conversation",
        name: "对话",
        icon: "reply",
        rows: ["快满时自动压缩", "防止原地打转", "最多几个 agent 同时干活"],
        config: true,
      },
    ],
  },
  {
    group: "扩展",
    pages: [
      { id: "instructions", name: "指令文件", icon: "book", rows: [], config: true, byProject: true },
      { id: "skills", name: "技能", icon: "bolt", rows: [], config: true, byProject: true },
      { id: "servers", name: "MCP 服务器", icon: "plug", rows: [], config: true, byProject: true },
      { id: "hooks", name: "钩子", icon: "hook", rows: [], config: true, byProject: true },
    ],
  },
];

export const pageOf = (id: Page): PageEntry => PAGES.flatMap((g) => g.pages).find((p) => p.id === id)!;

/** `config`: whether the agent tells its settings. */
export const pagesFor = (config: boolean): typeof PAGES =>
  PAGES.map((g) => ({ ...g, pages: g.pages.filter((p) => config || !p.config) })).filter((g) => g.pages.length);

/** A page, or a row of one. */
export interface Setting {
  page: PageEntry;
  row?: Word;
}

/** What contains the text, in the order of the pages. */
export function searched(text: string, config: boolean, t: T): Setting[] {
  const typed = text.trim().toLowerCase();
  const has = (w: Word) => t(w).toLowerCase().includes(typed);
  return pagesFor(config).flatMap(({ pages }) =>
    pages.flatMap((page) => [...(has(page.name) ? [{ page }] : []), ...page.rows.filter(has).map((row) => ({ page, row }))]),
  );
}
