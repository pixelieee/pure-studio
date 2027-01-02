// The plus of the message box: what can be put into the next message, and what the agent can use for it. Every entry
// does something at once; keys and values stand quiet at the right.
import type { ReactNode, RefObject } from "react";
import type { Server } from "../../shared/config.ts";
import type { AgentState } from "../../shared/protocol.ts";
import { useWords } from "../context.ts";
import { keysOf } from "../keys.ts";
import { Entry, Menu, More } from "../parts/menu.tsx";
import { configure } from "../state/settings.ts";
import { agentAt, now, type Task } from "../state/state.ts";
import { addPictures } from "../state/tasks/messages.ts";
import { openSettings } from "../state/view.ts";
import { isPicture } from "../talk/pictures/pictures.ts";
import type { Word } from "../words.ts";
import { type Extensions, useExtensions } from "./extensions.ts";
import { write } from "./offers.tsx";
import { mention } from "./token.ts";

const STATES: Partial<Record<Server["state"], Word>> = {
  connecting: "正在连接",
  failed: "连接失败",
  disconnected: "已断开",
  pending: "待批准",
};

/** Put words where the caret is, apart from those around them. */
function say(box: HTMLTextAreaElement, words: string): void {
  const { value, selectionStart: from, selectionEnd: to } = box;
  write(box, from, to, `${/(^|\s)$/.test(value.slice(0, from)) ? "" : " "}${words} `);
}

/** Pictures go along with the message, and other files and folders are named in it: the agent has its own way to read them. */
export async function addFiles(box: HTMLTextAreaElement, project: string, files: Iterable<File>): Promise<void> {
  const all = [...files];
  // An agent that takes no pictures is told where they are, as of any other file.
  const sees = agentAt(now())?.guest?.pictures !== false;
  if (sees) void addPictures(all);
  const others = all.filter((f) => !(sees && isPicture(f)));
  const paths = await Promise.all(others.map((f) => window.studio.pathOf(project, f)));
  const named = paths.filter(Boolean); // a pasted one has no path
  if (named.length) say(box, named.map(mention).join(" "));
}

/** The file chooser of the plus, for its key too. */
const CHOOSER = "files";

export function Adds({
  box,
  project,
  task,
  agent,
  guest,
  look,
}: {
  box: RefObject<HTMLTextAreaElement | null>;
  project: string;
  task: Task | undefined;
  agent: AgentState | null;
  /** It is the agent of another maker: what is set up for pure is not there for it. */
  guest: boolean;
  /** The list over the box is to look at what stands at the caret now. */
  look: () => void;
}): ReactNode {
  const { t } = useWords();
  const extensions = useExtensions(project, task);
  const running = !!task?.thread.running;
  const homeless = !project && t("未选文件夹");
  /** As if "@" was typed: at the caret, as a word of its own. */
  const nameFile = () => {
    const { value, selectionStart: at, selectionEnd: end } = box.current!;
    write(box.current!, at, end, /[\w.+/-]$/.test(value.slice(0, at)) ? " @" : "@");
  };
  /** As if "/" was typed: a command begins the message, before what is there already. */
  const command = () => {
    const field = box.current!;
    if (!field.value.startsWith("/")) write(field, 0, 0, field.value ? "/ " : "/");
    field.focus();
    field.setSelectionRange(1, 1);
    look();
  };
  const beginWith = (name: string) => write(box.current!, 0, /^\/\S*\s?/.exec(box.current!.value)?.[0].length ?? 0, `/skill:${name} `);
  return (
    <>
      <Menu label={t("添加")} icon="plus" bare className="adds" onOpen={() => guest || extensions.look()}>
        {(close) => {
          const then = (act: () => void) => () => {
            close();
            act();
          };
          return (
            <>
              <Entry
                name={t(agent?.guest?.pictures === false ? "文件" : "图片或文件")}
                icon="clip"
                also={keysOf("图片或文件")}
                pick={then(() => document.getElementById(CHOOSER)?.click())}
              />
              <Entry
                name={t("文件夹")}
                icon="folder"
                off={homeless}
                pick={then(() => void window.studio.pickFolder(project).then((folder) => folder && say(box.current!, mention(folder))))}
              />
              <Entry name={t("提及文件")} icon="at" also="@" off={homeless} pick={then(nameFile)} />
              <Entry name={t("命令")} icon="slash" also="/" pick={then(command)} />
              {!guest && <hr />}
              {agent?.swarm !== undefined && (
                <Entry
                  name={t("Swarm")}
                  icon="crew"
                  tip={t(running ? "任务结束后可用" : "由多个 agent 分工完成")}
                  on={agent.swarm}
                  off={running}
                  pick={then(() => void configure({ swarm: !agent.swarm }))}
                />
              )}
              {!guest && (
                <Extended
                  all={extensions.now}
                  busy={running}
                  skill={(name) => then(() => beginWith(name))()}
                  settings={(page) => then(() => openSettings(page))()}
                />
              )}
            </>
          );
        }}
      </Menu>
      <input
        id={CHOOSER}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          void addFiles(box.current!, project, [...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
    </>
  );
}

/** What is set up, in a second menu; with nothing there, the way to set something up. */
function Extended({
  all,
  busy,
  skill,
  settings,
}: {
  all: Extensions | null;
  /** A skill is a task of its own: it waits until nothing runs. */
  busy: boolean;
  skill: (name: string) => void;
  settings: (page: "skills" | "servers") => void;
}): ReactNode {
  const { t } = useWords();
  const { skills = [], servers = [] } = all ?? {};
  if (all && !skills.length && !servers.length)
    return <Entry name={t("扩展")} icon="plug" also={t("设置")} pick={() => settings("skills")} />;
  return (
    <More name={t("扩展")} label={t("扩展")} icon="plug">
      <div className="list scroll">
        {skills.map((s) => (
          <Entry
            key={s.name}
            name={s.name}
            icon="bolt"
            tip={busy ? t("任务结束后可用") : s.description}
            off={busy}
            pick={() => skill(s.name)}
          />
        ))}
        {skills.length > 0 && servers.length > 0 && <hr />}
        {servers.map((s) => {
          const state = STATES[s.state];
          return <Entry key={s.name} name={s.name} icon="plug" also={state && t(state)} tip={s.error} pick={() => settings("servers")} />;
        })}
      </div>
      <hr />
      <Entry name={t("设置")} icon="gear" pick={() => settings(skills.length ? "skills" : "servers")} />
    </More>
  );
}
