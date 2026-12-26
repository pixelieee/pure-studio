// A task that went wrong: what happened in a plain sentence, the original words for who wants them, and what can be done.
import { type ReactNode, useState } from "react";
import { Models } from "../compose/pickers.tsx";
import { useWords } from "../context.ts";
import { Icon } from "../parts/icons.tsx";
import { Menu } from "../parts/menu.tsx";
import { Motion } from "../parts/motion.tsx";
import { again, canGoOn, goOn } from "../state/messages.ts";
import { compact, loadModels } from "../state/settings.ts";
import { front, type State, type Task, useStore } from "../state/state.ts";
import { newTask } from "../state/tasks.ts";
import { openSettings } from "../state/view.ts";
import type { Word } from "../words.ts";
import { causeOf, type Remedy, remediesFor } from "./failures.ts";
import { type Item, unsent } from "./thread.ts";

type Note = Extract<Item, { kind: "note" }>;

/** How a folder that is gone is told, before its path. */
const NO_FOLDER = "no such folder: ";

/** A failure of the agent's process, which is no matter of the model. */
const ofProcess = (note: Note): boolean => note.note === "ended" || note.note === "unstarted";

const headOf = ({ note, detail }: Note): Word => {
  if (note === "ended") return "pure 意外退出";
  if (note !== "unstarted") return "出错了";
  return detail.startsWith(NO_FOLDER) ? "找不到项目的文件夹" : "任务没能启动";
};

/** `note` is a failure of the model service or of the agent's process. */
export function Failure({ note }: { note: Note }): ReactNode {
  const { t } = useWords();
  const [open, setOpen] = useState(false);
  const cause = note.note === "failed" ? causeOf(note.detail) : null;
  const folder = note.detail.startsWith(NO_FOLDER) && note.detail.slice(NO_FOLDER.length);
  // What a process leaves behind is for who mends it; the words of a service say what to do.
  const covered = !folder && !!note.detail && (!!cause || ofProcess(note));
  return (
    <div className="failure">
      <div className="wrong">
        <p className="note bad" role="alert">
          <Icon name="alert" size={15} />
          {t(cause?.says ?? headOf(note))}
        </p>
        <Remedies note={note} />
        {covered && (
          <button type="button" className="words" aria-expanded={open} onClick={() => setOpen(!open)}>
            {t("详情")}
          </button>
        )}
      </div>
      {!covered && note.detail && <p className="original">{folder || note.detail}</p>}
      <Motion on={open} kind="grow">
        <p className="original mono">{note.detail}</p>
      </Motion>
    </div>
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
  if (task && ofProcess(note) && unsent(task.thread, note))
    return (
      <div className="remedies">
        <button type="button" disabled={!!task.packing} onClick={() => again(task, note)}>
          {t("重试")}
        </button>
      </div>
    );
  if (!task || task.thread.items.at(-1) !== note || !(canGoOn(task) || task.packing)) return null;
  const cause = note.note === "failed" ? causeOf(note.detail) : null;
  const all = ofProcess(note) ? (["go-on"] as const) : remediesFor(cause, { mended: !!task.mended, packs: state.packs });
  return (
    <div className="remedies">
      {all.map((r) => (
        <Offer key={r} remedy={r} task={task} state={state} />
      ))}
    </div>
  );
}

function Offer({ remedy, task, state }: { remedy: Remedy; task: Task; state: State }): ReactNode {
  const { t } = useWords();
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
      return button(t(task.packing ? "正在压缩对话" : "压缩对话"), () => void compact(task.id));
    case "new-task":
      return button(t("新任务"), () => newTask(task.project));
    case "model":
      return (
        task.state && (
          <Menu label={t("换用其他模型")} text={t("换用其他模型")} disabled={!!task.packing} onOpen={() => void loadModels()}>
            {(close) => <Models agent={task.state!} models={state.models} close={close} only />}
          </Menu>
        )
      );
  }
}
