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
  图片: "Pictures",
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
  外观: "Appearance",
  界面大小: "Size",
  缩小: "Smaller",
  小: "Small",
  标准: "Standard",
  大: "Large",
  特大: "Extra large",
  桌面通知: "Notifications",
  任务做完时: "When a task is done",
  需要我决定时: "When it needs my decision",
  只在窗口不在前台时通知: "Only while another window is in front",
  权限: "Permissions",
  "读文件从不询问。每个任务还可以在输入框里单独改。": "Reading files never asks. Each task can be changed beside its message box.",
  "开启全自动？": "Turn on full auto?",
  "它会直接运行命令，不再问你。改受保护的文件时仍会问。": "It runs commands without asking. Changing protected files still asks.",
  "只对这个任务生效。": "Only for this task.",
  "以后的新任务都会这样。": "Every new task will start this way.",
  开启: "Turn on",
  扩展: "Extensions",
  指令文件: "Instruction files",
  技能: "Skills",
  "MCP 服务器": "MCP servers",
  钩子: "Hooks",
  对话: "Conversation",
  上下文: "Context",
  快满时自动压缩: "Compact when nearly full",
  把前面的对话总结成一段: "Sums up the earlier part of the conversation",
  防止原地打转: "Stop going in circles",
  "反复得到同样的结果时先提醒它，再不变就停下": "Warns it when results keep repeating, then stops it",
  "最多几个 agent 同时干活": "Agents at work at once",
  这个项目自己的设置文件说了算: "Decided by this project's own settings file",
  "由环境变量决定：": "Decided by the environment variable ",
  改这些文件时总会问你: "Always ask before changing these files",
  "git、编辑器和各家 agent 的配置本来就在里面。就算开了全自动，改它们也会先问。":
    "The settings of git, editors and agents are always among them. It asks even in full auto.",
  移除: "Remove",
  文件名: "File name",
  你自己的: "Your own",
  "旁边有 AGENTS.md，读那一份": "Not read: there is an AGENTS.md beside it",
  "前面的已经够长，没有读": "Not read: the files before it are long enough",
  "太大，没有读": "Not read: too large",
  "在项目外面，没有读": "Not read: outside the project",
  读不出来: "Could not be read",
  "太长，只读前面一部分": "Too long: only its first part is read",
  "还没有。项目里的 AGENTS.md，每次对话开始时它都会先读。":
    "None yet. An AGENTS.md in the project is read at the start of every conversation.",
  "还没有。放进 ~/.pure/skills 的技能，每个项目都能用。": "None yet. Skills in ~/.pure/skills work in every project.",
  "还没有。写进 ~/.pure/mcp.json 的服务器，每个项目都能用。": "None yet. Servers in ~/.pure/mcp.json work in every project.",
  "还没有。钩子是在固定时机自动运行的命令，写在 ~/.pure/config.json 里。":
    "None yet. A hook is a command that runs at a set moment, written in ~/.pure/config.json.",
  等你批准: "Needs your approval",
  查看: "Details",
  批准: "Approve",
  批准后才会启动: "Starts only once you approve it",
  已连接: "Connected",
  正在连接: "Connecting",
  连不上: "Could not connect",
  断开了: "Disconnected",
  没有启动: "Not started",
  重新连接: "Reconnect",
  时机: "When",
  参数: "Arguments",
  环境变量: "Environment",
  请求头: "Headers",
  不问你就能用: "Used without asking",
  全部工具: "All of its tools",
  "（不显示）": "(not shown)",
  会运行的文件: "Runs these files",
  对话开始时: "When a conversation starts",
  你发消息时: "When you send a message",
  用工具前: "Before a tool is used",
  用完工具后: "After a tool was used",
  工具出错后: "After a tool failed",
  任务结束时: "When a task ends",
  压缩对话前: "Before the conversation is compacted",
  压缩对话后: "After the conversation was compacted",
  "子 agent 结束时": "When a sub-agent ends",
  对话关闭时: "When a conversation is closed",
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
  正在打开: "Opening",
  发送用: "Send with",
  任务进行中发的消息: "A message sent while a task runs",
  马上回答: "Answer at once",
  "先回一句，任务不停，也会看到它": "A quick answer; the task goes on and sees it too",
  排队: "Queue",
  等这一轮做完再处理: "It waits until the task is done",
  做完后收起过程: "Fold the work when it is done",
  电脑: "Computer",
  任务进行时不睡眠: "Stay awake while a task runs",
  关于: "About",
  "agent 的设置文件": "Settings file of the agent",
  没有归档的任务: "No archived tasks",
  恢复: "Restore",
  搜索设置: "Search settings",
  设置: "Settings",
  旧任务: "Earlier",
  引用文件: "Name a file",
  使用命令: "Commands",
  顺便问: "Side question",
  顺便问一句: "Ask a side question",
  不进入对话: "Not part of the conversation",
  没有回答: "No answer",
  打开协作: "Turn swarm on",
  关闭协作: "Turn swarm off",
  "把活分给几个 agent": "Shares the work among agents",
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
