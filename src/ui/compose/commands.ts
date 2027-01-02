// What "/" at the start of a message offers: things that the window or the agent can do for this task, or for the next
// one. A pure that can't do one of them does not offer it.
import { configure, placeOf } from "../state/settings.ts";
import { agentAt, front, restful, type State } from "../state/state.ts";
import { archive, newTask, startNaming } from "../state/tasks/tasks.ts";
import { review } from "../state/view.ts";
import type { T } from "../words.ts";

export interface Command {
  /** What stands after the "/". */
  id: string;
  name: string;
  /** Only where the name does not say it. */
  note?: string;
  /** Its name is its word, which is not said twice. */
  own?: true;
  /** Without it the command takes words: it goes into the box, and they are typed after it. */
  run?: () => void;
}
export interface CommandGroup {
  name: string;
  commands: Command[];
}

export function commandsFor(state: State, t: T): CommandGroup[] {
  const task = front(state);
  const agent = agentAt(state);
  const session = task?.state?.session;
  const all: (Command | false | "" | null | undefined)[] = [
    !!task?.thread.items.length && !task.guest && { id: "btw", name: t("顺便提问"), note: t("不计入对话") },
    agent &&
      (!agent.guest || (agent.guest.modes.includes("ask") && agent.guest.modes.includes("plan"))) &&
      (agent.mode === "plan"
        ? { id: "ask", name: t("手动批准"), note: t("改文件、运行命令前都会询问"), run: () => void configure({ mode: "ask" }) }
        : { id: "plan", name: t("计划模式"), note: t("只读文件、给出方案，不做改动"), run: () => void configure({ mode: "plan" }) }),
    agent?.swarm !== undefined &&
      !task?.thread.running && {
        id: "swarm",
        name: t(agent.swarm ? "关闭 Swarm" : "打开 Swarm"),
        ...(!agent.swarm && { note: t("由多个 agent 分工完成") }),
        run: () => void configure({ swarm: !agent.swarm }),
      },
    task && { id: "diff", name: t("查看改动"), run: () => void review() },
    session && { id: "rename", name: t("改名"), run: () => startNaming() },
    session && restful(task!) && { id: "archive", name: t("归档"), run: () => archive(session, task!.title) },
    task && { id: "new", name: t("新任务"), run: () => newTask() },
  ];
  // A skill is a task of its own: it waits until nothing runs.
  const skills = state.skills?.of === placeOf(state) && !task?.thread.running ? state.skills.list : [];
  return [
    { name: t("命令"), commands: all.filter((c) => !!c) },
    {
      name: t("技能"),
      commands: skills
        .filter((s) => s.userInvocable !== false)
        .map((s) => ({ id: `skill:${s.name}`, name: s.name, note: s.description, own: true as const })),
    },
  ];
}

/** Those that fit what is typed after the "/", by the word or by the name. */
export function fitting(groups: readonly CommandGroup[], text: string): CommandGroup[] {
  const typed = text.toLowerCase();
  const fits = (c: Command) => c.id.toLowerCase().startsWith(typed) || c.name.toLowerCase().includes(typed);
  return groups.map((g) => ({ ...g, commands: g.commands.filter(fits) })).filter((g) => g.commands.length);
}
