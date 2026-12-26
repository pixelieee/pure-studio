// Every text of the interface. The Chinese text is the key, so a missing English one is a type error.
// What people and models write is never translated.
import type { Boot } from "../shared/bridge.ts";

const EN = {
  新任务: "New task",
  "侧栏（Ctrl+B）": "Sidebar (Ctrl+B)",
  "后退（Alt+←）": "Back (Alt+←)",
  "前进（Alt+→）": "Forward (Alt+→)",
  "搜索（Ctrl+K）": "Search (Ctrl+K)",
  后退: "Back",
  前进: "Forward",
  添加项目: "Add project",
  "移除项目（文件不动）": "Remove project (files stay)",
  接下来做什么: "What's next?",
  消息: "Message",
  发送: "Send",
  停止: "Stop",
  "打开一个文件夹就能开始。": "Open a folder to start.",
  打开文件夹: "Open folder",
  待确认: "Needs you",
  运行中: "Running",
  在想: "Thinking",
  思考: "Thought",
  过程: "Work",
  你说过的话: "What you said",
  在写: "Writing",
  排队中: "Queued",
  "允许运行这条命令吗？": "Run this command?",
  "允许修改这个文件吗？": "Change this file?",
  "允许使用这个工具吗？": "Use this tool?",
  允许一次: "Allow once",
  不允许: "Don't allow",
  "不允许，告诉它怎么做": "Don't allow, and say what to do",
  本任务里都允许: "Always allow in this task:",
  本任务里都允许这条命令: "Always allow this command in this task",
  本任务里都允许修改文件: "Allow all edits in this task",
  回答: "Answer",
  "跳过，让它决定": "Skip, let it decide",
  可以多选: "Pick any",
  查看改动: "Review changes",
  改动: "Changes",
  关闭: "Close",
  文件: "Files",
  右侧栏: "Side pane",
  在文件夹中显示: "Show in folder",
  "文件太大，不在这里显示": "Too big to show here",
  文件已经不在了: "This file is gone",
  打不开这个文件: "This file can't be opened",
  搜索: "Search",
  搜索任务和命令: "Search tasks and commands",
  命令: "Commands",
  置顶: "Pin",
  取消置顶: "Unpin",
  已置顶: "Pinned",
  标为未读: "Mark as unread",
  更多: "More",
  动态: "Activity",
  复制对话: "Copy conversation",
  打开所在文件夹: "Open folder",
  复制路径: "Copy path",
  去掉图片: "Remove picture",
  添加图片: "Add pictures",
  终端: "Terminal",
  打开或收起终端: "Open or close the terminal",
  "已结束，按 Enter 重开": "It has ended. Press Enter to start again",
  协作: "Swarm",
  "协作：让它把活分给几个 agent": "Swarm: let it share the work among agents",
  "协作已打开：它会把活分给几个 agent": "Swarm is on: it shares the work among agents",
  任务结束后才能开关协作: "Swarm can be switched once the task ends",
  "主 agent": "Main agent",
  你: "You",
  让它停下: "Stop this one",
  给它发消息: "Send it a message",
  等你决定: "Waiting for you",
  完成: "Done",
  看全部: "Show all",
  往来的消息: "Messages between them",
  展开: "Show more",
  收起: "Show less",
  回放: "Replay",
  暂停: "Pause",
  做完或等我时通知: "Notify when done or waiting",
  等你确认: "Needs you",
  引用: "Quote",
  去掉引用: "Remove quote",
  改名: "Rename",
  归档: "Archive",
  已归档: "Archived",
  撤销: "Undo",
  任务的名字: "Name of the task",
  没有改动: "No changes",
  这个任务的改动: "Changes of this task",
  全部未提交的改动: "All uncommitted changes",
  二进制文件: "Binary file",
  没有输出: "No output",
  失败了: "Failed",
  没有允许: "Not allowed",
  "网络不稳，正在重试": "Connection trouble, retrying",
  已停止: "Stopped",
  "到了上限，先停在这里": "Reached a limit and stopped here",
  没有继续: "Did not go on",
  还没有接入模型服务: "No model service is set up",
  模型服务没有接受密钥: "The model service did not accept the key",
  模型服务拒绝了这次请求: "The model service refused this request",
  模型服务的额度或余额不够了: "The quota or balance at the model service is used up",
  "请求太多，模型服务要我们等一等": "Too many requests: the model service asks us to wait",
  模型服务现在太忙: "The model service is too busy now",
  模型服务出错了: "The model service had an error",
  连不上模型服务: "Can’t reach the model service",
  模型服务太久没有回应: "The model service took too long to answer",
  "回答到一半，连接断了": "The connection broke off in the middle of the answer",
  "对话太长，这个模型装不下了": "The conversation is too long for this model",
  用不了这个模型: "This model can’t be used",
  模型服务不接受这次请求: "The model service did not take this request",
  原文: "Original text",
  "改动都已提交。归档后仍然能搜到。": "The changes are committed. An archived task can still be found.",
  "这段对话已经很长。换个任务时新开一个，会更快也更省。": "This conversation is long. For another task, a new one is faster and cheaper.",
  不再提醒: "Don’t show these again",
  任务结束后建议归档或新开: "Suggest archiving or a new task when one is over",
  继续: "Continue",
  换其他模型: "Use another model",
  "pure 意外退出": "pure ended unexpectedly",
  图: "Diagram",
  放大: "Enlarge",
  看图: "Show the picture",
  网页: "Page",
  看代码: "Show the code",
  复制: "Copy",
  已复制: "Copied",
  返回: "Back",
  应用: "App",
  通用: "General",
  快捷键: "Shortcuts",
  模型和权限: "Models and access",
  任务: "Tasks",
  界面语言: "Interface language",
  主题: "Theme",
  收起或展开侧栏: "Show or hide the sidebar",
  换行: "New line",
  在对话里: "In a task",
  带我看懂这个项目: "Help me understand this project",
  审查还没提交的改动: "Review my uncommitted changes",
  "找一个不稳定的测试，查清原因": "Find a flaky test and explain why",
  跟随系统: "System",
  浅色: "Light",
  深色: "Dark",
  读取: "Read",
  修改: "Edit",
  写入: "Write",
  运行: "Run",
  查找: "Search",
  使用: "Use",
  它能自己做什么: "What it may do unasked",
  每次都问我: "Ask every time",
  改文件和运行命令前先问: "Asks before edits and commands",
  自动改文件: "Edit freely",
  "改文件不问，运行命令前先问": "Edits unasked, asks before commands",
  只做计划: "Plan only",
  "只读，不动任何东西": "Reads, changes nothing",
  全自动: "Full auto",
  "都不问，受保护的文件除外": "Edits and runs commands unasked, except protected files",
  模型: "Model",
  上下文: "Context",
  上下文已用: "Context used",
  输入: "Input",
  其中来自缓存: "From the cache",
  输出: "Output",
  压缩对话: "Compact the conversation",
  正在压缩对话: "Compacting",
  任务结束后才能换模型: "The model can change when the task has ended",
  正在读取模型列表: "Reading the model list",
  找模型: "Find a model",
  没有找到: "Nothing found",
  思考强度: "Effort",
  最少: "Minimal",
  低: "Low",
  中: "Medium",
  高: "High",
  很高: "Very high",
  最高: "Max",
  项目: "Projects",
  "欢迎使用 Pure Studio": "Welcome to Pure Studio",
  "填入一家模型服务的 API 密钥就能开始。": "Add the API key of a model service to start.",
  "只保存在这台电脑上，只发给你选的这一家。": "It stays on this computer and goes only to the service you choose.",
  "密钥只保存在这台电脑上，只发给对应的服务。": "Keys stay on this computer. Each goes only to its own service.",
  开始使用: "Start",
  已设置: "Set up",
  未设置: "Not set up",
  "API 密钥": "API key",
  模型服务: "Model services",
  其他兼容接口: "Other compatible API",
  名称: "Name",
  地址: "Address",
  接口格式: "API format",
  选一个模型: "Choose a model",
  模型名称: "Model name",
  保存: "Save",
  取消: "Cancel",
  添加: "Add",
  更换密钥: "Change key",
  步骤: "Steps",
  还没做: "To do",
  正在做: "Under way",
  做完了: "Done",
  先回一句: "Quick answer",
  "先回一句，任务没有停": "A quick answer. The task goes on.",
  "任务已停，这条没有做": "The task had stopped. This was not done.",
  启动不了: "Cannot start",
  设置: "Settings",
  旧任务: "Earlier",
} as const;

export type Word = keyof typeof EN;
export type T = (word: Word) => string;

/** The language of the window: the chosen one, or the system's. */
export const langOf = (boot: Boot | null): "zh" | "en" => {
  const { lang } = boot?.settings ?? {};
  return lang === "zh" || lang === "en" ? lang : (boot?.locale ?? "zh").startsWith("zh") ? "zh" : "en";
};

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

/** The time of day, with the date when that is not today. */
export function clock(at: number, now: number, lang: "zh" | "en"): string {
  const [then, today] = [new Date(at), new Date(now)];
  const day = then.toDateString() === today.toDateString() ? {} : ({ month: "short", day: "numeric" } as const);
  return then.toLocaleString(lang === "zh" ? "zh-CN" : "en-GB", { ...day, hour: "2-digit", minute: "2-digit" });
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

/** What a fold says: which files were read and changed, and how many commands ran. What the user did not allow has not been done. */
export function tally(all: readonly { tool: string; what: string; refused?: boolean }[], lang: "zh" | "en"): string {
  const steps = all.filter((s) => !s.refused);
  const refused = all.length - steps.length;
  const of = (...tools: string[]) => steps.filter((s) => tools.includes(s.tool));
  const files = (...tools: string[]) => new Set(of(...tools).map((s) => s.what)).size;
  const known = ["read", "ls", "edit", "write", "shell", "grep", "glob"];
  const many = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
  const [read, looked, edited, ran] = [files("read"), of("ls", "grep", "glob").length, files("edit", "write"), of("shell").length];
  const other = steps.filter((s) => !known.includes(s.tool)).length;
  const parts: [number, string, string][] = [
    [read, `读取 ${read} 个文件`, `Read ${many(read, "file")}`],
    [looked, `查找 ${looked} 次`, `Searched ${many(looked, "time")}`],
    [edited, `编辑 ${edited} 个文件`, `Edited ${many(edited, "file")}`],
    [ran, `运行 ${ran} 条命令`, `Ran ${many(ran, "command")}`],
    [other, `调用 ${other} 次工具`, `Called ${many(other, "tool")}`],
    [refused, `没有允许 ${refused} 次`, `${refused} not allowed`],
  ];
  return parts
    .filter(([n]) => n)
    .map(([, zh, en]) => (lang === "zh" ? zh : en))
    .join(" · ");
}
