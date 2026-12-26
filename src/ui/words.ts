// Every text of the interface. The Chinese text is the key, so a missing English one is a type error.
// What people and models write is never translated.

const EN = {
  新任务: "New task",
  "侧栏（Ctrl+B）": "Sidebar (Ctrl+B)",
  添加项目: "Add project",
  "移除项目（文件不动）": "Remove project (files stay)",
  接下来做什么: "What's next?",
  描述任务: "Describe a task",
  继续提要求: "Ask for more",
  "继续输入，会排在后面": "Keep typing, it will queue",
  或者告诉它换个做法: "Or tell it to do something else",
  发送: "Send",
  停止: "Stop",
  "打开一个文件夹就能开始。": "Open a folder to start.",
  打开文件夹: "Open folder",
  待确认: "Needs you",
  运行中: "Running",
  在想: "Thinking",
  在写: "Writing",
  排队中: "Queued",
  "允许运行这条命令吗？": "Run this command?",
  "允许修改这个文件吗？": "Change this file?",
  "允许使用这个工具吗？": "Use this tool?",
  允许一次: "Allow once",
  拒绝: "Deny",
  回答: "Answer",
  "跳过，让它决定": "Skip, let it decide",
  可以多选: "Pick any",
  查看改动: "Review changes",
  改动: "Changes",
  关闭: "Close",
  没有未提交的改动: "No uncommitted changes",
  二进制文件: "Binary file",
  没有输出: "No output",
  失败了: "Failed",
  "网络不稳，正在重试": "Connection trouble, retrying",
  已停止: "Stopped",
  "到了上限，先停在这里": "Reached a limit and stopped here",
  没有继续: "Did not go on",
  "pure 意外退出": "pure ended unexpectedly",
  复制: "Copy",
  已复制: "Copied",
  外观: "Appearance",
  语言: "Language",
  跟随系统: "System",
  浅色: "Light",
  深色: "Dark",
  读取: "Read",
  修改: "Edit",
  新建: "Write",
  运行: "Run",
  查找: "Search",
  使用: "Use",
  每次都问我: "Ask every time",
  自动改文件: "Edit freely",
  只做计划: "Plan only",
  全自动: "Full auto",
  启动不了: "Cannot start",
  设置: "Settings",
  旧任务: "Earlier",
} as const;

export type Word = keyof typeof EN;
export type T = (word: Word) => string;

export const translator =
  (lang: "zh" | "en"): T =>
  (word) =>
    lang === "zh" ? word : EN[word];

/** "2 分 14 秒" or "2m 14s"; under a second counts as one. */
export function duration(ms: number, lang: "zh" | "en"): string {
  const s = Math.max(1, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  if (lang === "zh") return m ? `${m} 分 ${s % 60} 秒` : `${s} 秒`;
  return m ? `${m}m ${s % 60}s` : `${s}s`;
}

/** How long ago, in the largest unit that fits. */
export function age(then: number, now: number, lang: "zh" | "en"): string {
  const min = Math.floor((now - then) / 60_000);
  const [n, zh, en] =
    min < 1
      ? [0, "刚刚", "now"]
      : min < 60
        ? [min, "分钟", "m"]
        : min < 1440
          ? [Math.floor(min / 60), "小时", "h"]
          : [Math.floor(min / 1440), "天", "d"];
  return n === 0 ? (lang === "zh" ? zh : en) : lang === "zh" ? `${n} ${zh}` : `${n}${en}`;
}

/** What a fold says: how many files were read, changed, and how many commands ran. */
export function tally(steps: readonly { tool: string }[], lang: "zh" | "en"): string {
  const n = (...tools: string[]) => steps.filter((s) => tools.includes(s.tool)).length;
  const known = ["read", "ls", "edit", "write", "shell", "grep", "glob"];
  const parts: [number, string, string][] = [
    [n("read", "ls"), "读了 # 次", "# read"],
    [n("grep", "glob"), "查找 # 次", "# searched"],
    [n("edit", "write"), "改了 # 处", "# edited"],
    [n("shell"), "跑了 # 条命令", "# run"],
    [steps.filter((s) => !known.includes(s.tool)).length, "用了 # 次工具", "# other"],
  ];
  return parts
    .filter(([k]) => k)
    .map(([k, zh, en]) => (lang === "zh" ? zh : en).replace("#", String(k)))
    .join(lang === "zh" ? "，" : ", ");
}
