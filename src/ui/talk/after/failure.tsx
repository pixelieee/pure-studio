// A task that went wrong: what happened in a plain sentence, the original words for who wants them, and what can be done.
import { type ReactNode, useState } from "react";
import { troubleIn } from "../../../shared/guests.ts";
import { Models } from "../../compose/model-menu.tsx";
import { useWords } from "../../context.ts";
import { Broken } from "../../parts/broken.tsx";
import { Menu } from "../../parts/menu.tsx";
import { SureOfPacking } from "../../parts/pack-sure.tsx";
import { loadModels, modelsAt } from "../../state/settings.ts";
import { front, type State, type Task, useStore } from "../../state/state.ts";
import { again, canGoOn, goOn } from "../../state/tasks/messages.ts";
import { newTask } from "../../state/tasks/tasks.ts";
import { openSettings } from "../../state/view.ts";
import type { Word } from "../../words.ts";
import { type Item, unsent } from "../thread.ts";
import { causeOf, type Remedy, remediesFor, toldPlainly } from "./failure-text.ts";

type Note = Extract<Item, { kind: "note" }>;

/** How a folder that is gone is told, before its path. */
const NO_FOLDER = "no such folder: ";

/** A failure of the agent's process, which is no matter of the model. */
const ofProcess = (note: Note): boolean => note.note === "ended" || note.note === "unstarted";

const headOf = ({ note, detail }: Note): Word => {
  if (note === "ended") return "pure 意外退出";
  if (note !== "unstarted") return "出错了";
  return detail.startsWith(NO_FOLDER) ? "找不到项目的文件夹" : "任务启动失败";
};

/** `note` is a failure of the model service or of the agent's process. */
export function Failure({ note }: { note: Note }): ReactNode {
  const { t, lang } = useWords();
  const guest = front(useStore())?.guest;
  if (troubleIn(note.detail))
    return (
      <Broken says={toldPlainly(note.detail, t)} detail="" covered={false}>
        <Remedies note={note} />
      </Broken>
    );
  if (guest && note.note === "ended")
    return (
      <Broken says={lang === "zh" ? `${guest.name} 意外退出` : `${guest.name} ended unexpectedly`} detail={note.detail} covered>
        <Remedies note={note} />
      </Broken>
    );
  // What pure tells of a service, another agent may mean otherwise: its words stand as they are.
  const cause = note.note === "failed" && !guest ? causeOf(note.detail) : null;
  const folder = note.detail.startsWith(NO_FOLDER) && note.detail.slice(NO_FOLDER.length);
  // What a process leaves behind is for who mends it; the words of a service say what to do.
  const covered = !folder && !!note.detail && (!!cause || ofProcess(note));
  return (
    <Broken says={t(cause?.says ?? headOf(note))} detail={folder || note.detail} covered={covered}>
      <Remedies note={note} />
    </Broken>
  );
}

/** A task that was stopped, or came to a limit: it can go on, as long as nothing came after it. */
export function GoOn({ note }: { note: Note }): ReactNode {
  const { t } = useWords();
  const task = front(useStore());
  const items = task?.thread.items ?? [];
  if (!task || !canGoOn(task) || items.findLast((i) => i.kind !== "end") !== note) return null;
  return (
    <button type="button" className="go-on" onClick={() => void goOn(task.id)}>
      {t("继续")}
    </button>
  );
}

/** Only for the last thing that happened, while nothing runs; but a message that never went out can still go. */
function Remedies({ note }: { note: Note }): ReactNode {
  const { t } = useWords();
  const state = useStore();
  const task = front(state);
  if (task && (ofProcess(note) || task.guest) && unsent(task.thread, note))
    return (
      <div className="remedies">
        <button type="button" disabled={!!task.packing} onClick={() => again(task, note)}>
          {t("重试")}
        </button>
        <Help detail={note.detail} />
      </div>
    );
  if (!task || task.thread.items.at(-1) !== note || !(canGoOn(task) || task.packing)) return null;
  const cause = note.note === "failed" ? causeOf(note.detail) : null;
  const all = ofProcess(note)
    ? (["go-on"] as const)
    : task.guest
      ? (["go-on", ...(task.state?.guest?.models ? ["model" as const] : [])] as const)
      : remediesFor(cause, { mended: !!task.mended, packs: state.packs });
  return (
    <div className="remedies">
      {all.map((r) => (
        <Offer key={r} remedy={r} task={task} state={state} />
      ))}
      <Help detail={note.detail} />
    </div>
  );
}

/** What an agent of another maker lacks is seen to in the settings: its sign-in, or the program itself. */
function Help({ detail }: { detail: string }): ReactNode {
  const { t } = useWords();
  const what = troubleIn(detail)?.what;
  if (what !== "signIn" && what !== "missing") return null;
  return (
    <button type="button" onClick={() => openSettings("agents", "其他 agent")}>
      {t(what === "signIn" ? "登录" : "设置")}
    </button>
  );
}

function Offer({ remedy, task, state }: { remedy: Remedy; task: Task; state: State }): ReactNode {
  const { t } = useWords();
  const [asked, setAsked] = useState(false);
  const button = (text: string, onClick: () => void) => (
    <button type="button" disabled={!!task.packing} onClick={onClick}>
      {text}
    </button>
  );
  switch (remedy) {
    case "go-on":
      return button(t("继续"), () => void goOn(task.id));
    case "key":
      return button(t(task.state?.provider ? "更换密钥" : "模型服务"), () => openSettings("models"));
    case "compact":
      return (
        <>
          {button(t(task.packing ? "正在压缩对话" : "压缩对话"), () => setAsked(true))}
          {asked && <SureOfPacking task={task.id} close={() => setAsked(false)} />}
        </>
      );
    case "new-task":
      return button(t("新任务"), () => newTask(task.project));
    case "model":
      return (
        task.state && (
          <Menu label={t("换用其他模型")} text={t("换用其他模型")} disabled={!!task.packing} onOpen={() => void loadModels()}>
            {(close) => <Models agent={task.state!} models={modelsAt(state)} close={close} />}
          </Menu>
        )
      );
  }
}
