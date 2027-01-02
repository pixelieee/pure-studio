// The table of the settings: the pages with their groups, and what can be searched for on each.
import type { Config } from "../../shared/config.ts";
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
  /** Only a pure that remembers something. */
  memory?: true;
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
          "代码字号",
          "代码配色",
          "发送用",
          "任务进行中发的消息",
          "及时回复",
          "完成后收起过程",
          "改动提交后归档",
          "对话变长时新开任务",
          "桌面通知",
          "关闭窗口后任务继续运行",
          "任务进行时阻止睡眠",
          "终端",
          "导入登录状态",
          "保存的登录信息",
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
      { id: "agents", name: "Agents", icon: "crew", rows: ["同时工作的 agent 上限", "其他 agent"], config: true, byProject: true },
      { id: "models", name: "模型服务", icon: "cube", rows: ["其他兼容接口", "语音模型"] },
      { id: "access", name: "权限", icon: "hand", rows: ["权限模式", "Agent 使用内置浏览器"] },
      {
        id: "context",
        name: "上下文",
        icon: "layers",
        rows: ["自动压缩上下文", "防止重复循环"],
        config: true,
      },
      { id: "usage", name: "用量", icon: "chart", rows: ["用量最高的任务"], config: true },
    ],
  },
  {
    group: "扩展",
    pages: [
      { id: "instructions", name: "指令文件", icon: "book", rows: [], config: true, byProject: true },
      { id: "skills", name: "技能", icon: "bolt", rows: [], config: true, byProject: true },
      { id: "memory", name: "记忆", icon: "bookmark", rows: [], config: true, memory: true, byProject: true },
      { id: "servers", name: "MCP 服务器", icon: "plug", rows: [], config: true, byProject: true },
      { id: "hooks", name: "钩子", icon: "hook", rows: [], config: true, byProject: true },
    ],
  },
];

/** What else a page or a row is looked for by, in both languages: the choices in it, and what other apps call it. */
const ALSO: Partial<Record<Word, string>> = {
  界面语言: "中文 english chinese language 语言",
  主题: "深色 浅色 暗色 暗黑 黑暗 夜间 日间 白天 跟随系统 外观 颜色 皮肤 dark light night appearance color colour",
  界面大小: "字号 字体 文字 缩放 放大 缩小 font text zoom scale",
  代码字体: "等宽 字体 mono font typeface",
  代码字号: "大小 font",
  代码配色: "代码高亮 语法高亮 syntax highlighting colors github solarized",
  发送用: "enter 回车 换行 快捷键 newline shortcut",
  任务进行中发的消息: "插话 排队 引导 steer queue interrupt",
  及时回复: "进展 说明 汇报 沉默 narrate progress updates",
  完成后收起过程: "思考 步骤 折叠 展开 thinking steps fold collapse",
  桌面通知: "提醒 声音 notification alert",
  关闭窗口后任务继续运行: "后台 托盘 退出 close tray background quit",
  任务进行时阻止睡眠: "休眠 sleep awake power",
  终端: "powershell bash cmd shell terminal",
  网页数据: "浏览器 登录 缓存 历史 数据 删除 清除 cookie browser cache history data clear delete",
  保存的登录信息: "浏览器 密码 账号 登录 agent 自动填写 password login autofill credentials",
  导入登录状态: "浏览器 cookie cookies firefox chrome edge 登录 import sign in",
  关于: "版本 更新 version update about",
  快捷键: "键盘 按键 hotkey keyboard shortcut",
  Agents: "模型 思考强度 子任务 subagent model effort thinking",
  "其他 agent": "opencode antigravity agy codex acp openai google gemini 登录 订阅 login sign in subscription",
  模型服务: "密钥 接口 地址 key api token provider openai anthropic claude gemini deepseek",
  语音模型: "语音输入 麦克风 听写 voice speech microphone dictation",
  权限模式: "批准 询问 全自动 自动 计划 只读 approval approve auto plan",
  "Agent 使用内置浏览器": "浏览器 网页 上网 打开网页 点击 web browser browse page website",
  权限: "批准 受保护 安全 approval protected safety",
  上下文: "记忆 token window memory",
  自动压缩上下文: "总结 compact summary summarize",
  用量: "花费 费用 统计 token cost tokens stats",
  指令文件: "提示词 规则 记忆 agents.md claude.md prompt rules memory",
  技能: "skill",
  记忆: "记住 偏好 memory remember preference",
  "MCP 服务器": "工具 连接器 插件 扩展 github mcp tools connector plugin extension",
  钩子: "自动运行 hook automation",
};

export const pageOf = (id: Page): PageEntry => PAGES.flatMap((g) => g.pages).find((p) => p.id === id)!;

/** What the agent tells of its settings, null when it can't, undefined while it has not answered. */
export type Told = Pick<Config, "memory"> | null | undefined;

/** Until the agent has answered every page is there, so that none moves when it does. */
const isThere = (p: PageEntry, config: Told): boolean =>
  config === undefined || ((!!config || !p.config) && (!!config?.memory || !p.memory));

export const pagesFor = (config: Told): typeof PAGES =>
  PAGES.map((g) => ({ ...g, pages: g.pages.filter((p) => isThere(p, config)) })).filter((g) => g.pages.length);

/** A page, or a row of one. */
export interface Setting {
  page: PageEntry;
  row?: Word;
}

/** Words that go with any setting, and so tell none: "dark mode", "字体大小". */
const COMMON = /模式|大小|设置|选项|调整|修改|更改|切换|改|换|mode|size|settings?|options?|change/g;

/**
 * Whether a page or a row is meant by what was typed (in lower case): its name has it, or it is made of its other names,
 * or the beginnings of them, and common words. Chinese has no spaces, so other names are also taken out of a word.
 */
export function fits(w: Word, typed: string, t: T): boolean {
  if (t(w).toLowerCase().includes(typed)) return true;
  const others = [w.toLowerCase(), ...(ALSO[w]?.split(" ") ?? [])];
  let named = false;
  const told = typed.split(/\s+/).every((part) => {
    const begins = others.some((other) => other.startsWith(part));
    const rest = begins ? "" : others.reduce((left, other) => left.replace(other, ""), part);
    named ||= rest !== part;
    return !rest.replace(COMMON, "");
  });
  return named && told;
}

/** What is meant by the text, in the order of the pages. */
export function searched(text: string, config: Told, t: T): Setting[] {
  const typed = text.trim().toLowerCase();
  const has = (w: Word) => fits(w, typed, t);
  return pagesFor(config).flatMap(({ pages }) =>
    pages.flatMap((page) => [...(has(page.name) ? [{ page }] : []), ...page.rows.filter(has).map((row) => ({ page, row }))]),
  );
}
