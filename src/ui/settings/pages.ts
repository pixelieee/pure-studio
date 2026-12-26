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
  /** What it is also looked for by. */
  also?: Word[];
  /** Only a pure that tells its settings can fill it. */
  config?: true;
  /** It differs from one project to the next. */
  byProject?: true;
}

const PAGES: { group: Word; pages: PageEntry[] }[] = [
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
          "代码字体",
          "发送用",
          "任务进行中发的消息",
          "完成后收起过程",
          "改动提交后归档",
          "对话变长时新开任务",
          "桌面通知",
          "任务进行时阻止睡眠",
          "终端",
          "网页数据",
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
      { id: "agents", name: "Agents", icon: "crew", rows: ["同时工作的 agent 上限"], also: ["模型"], config: true, byProject: true },
      { id: "models", name: "模型服务", icon: "cube", rows: ["其他兼容接口", "语音模型"], also: ["语音输入"] },
      { id: "access", name: "权限", icon: "hand", rows: ["权限模式"] },
      {
        id: "context",
        name: "上下文",
        icon: "layers",
        rows: ["自动压缩上下文", "防止重复循环"],
        config: true,
      },
      { id: "usage", name: "用量", icon: "chart", rows: ["用得最多的任务"], config: true },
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
    pages.flatMap((page) => [
      ...([page.name, ...(page.also ?? [])].some(has) ? [{ page }] : []),
      ...page.rows.filter(has).map((row) => ({ page, row })),
    ]),
  );
}
