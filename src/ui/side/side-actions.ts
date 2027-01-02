// What can be done to a task and to a project: one menu each, wherever it is opened. What can't be done now stays in
// its place, grey, and says why.
import type { SessionMeta } from "../../shared/protocol.ts";
import { chordFor } from "../keys.ts";
import type { Action } from "../parts/context-menu.tsx";
import { copyAndSay } from "../parts/copied.tsx";
import { now, restful, taskOf } from "../state/state.ts";
import { archive, idle, newTask, openSaved, pin, removeProject, setUnread, startNaming } from "../state/tasks/tasks.ts";
import { transcript } from "../talk/transcript.ts";
import type { T } from "../words.ts";

const copy = (text: string) => void copyAndSay(text);

/** For a task of this window, by its id, or for a saved one that is not open. As it is now: an open menu asks again. */
export function taskActions(t: T, project: string, of: string | SessionMeta): Action[] {
  const [task, meta] = typeof of === "string" ? [taskOf(of)] : [undefined, of];
  if (!task && !meta) return [];
  const session = task?.state?.session ?? meta?.id;
  const title = task?.title ?? meta?.title ?? "";
  const pinned = !!session && !!now().boot?.settings.pinned.includes(session);
  const unsaved = !session && t("未保存");
  const closed = !task && t("未打开");
  return [
    {
      name: t("改名"),
      icon: "pen",
      keys: chordFor("改名"),
      off: unsaved,
      pick: () => (task ? startNaming(task.id) : void openSaved(meta!, project).then(() => startNaming())),
    },
    { name: t(pinned ? "取消置顶" : "置顶"), icon: "pin", keys: chordFor("置顶"), off: unsaved, pick: () => pin(session!, !pinned) },
    {
      name: t(task?.unread ? "标为已读" : "标为未读"),
      icon: "unread",
      keys: chordFor("标为未读"),
      off: closed,
      pick: () => setUnread(task!.id, !task!.unread),
    },
    { name: t("复制对话"), icon: "copy", off: closed, pick: () => copy(transcript(task!.thread.items)) },
    null,
    {
      name: t("归档"),
      icon: "archive",
      keys: chordFor("归档"),
      off: unsaved || (!!task && !restful(task) && t("运行中")),
      pick: () => archive(session!, title),
    },
  ];
}

export const projectActions = (t: T, path: string): Action[] => [
  { name: t("新任务"), icon: "plus", pick: () => newTask(path) },
  { name: t("打开所在文件夹"), icon: "folder", pick: () => void window.studio.reveal(path) },
  { name: t("复制路径"), icon: "copy", pick: () => copy(path) },
  null,
  { name: t("移除项目（文件不动）"), icon: "x", off: !idle(now(), path) && t("运行中"), pick: () => removeProject(path) },
];
