// What a right click offers on a task and on a project in the sidebar.

import type { SessionMeta } from "../../shared/protocol.ts";
import type { Action } from "../parts/context-menu.tsx";
import { copyText } from "../parts/copy.ts";
import { restful, type Task } from "../state/state.ts";
import { archive, newTask, openSaved, pin, removeProject, startNaming, unread } from "../state/tasks.ts";
import { transcript } from "../talk/transcript.ts";
import type { T } from "../words.ts";

const copy = (text: string) => void copyText(text);

/** For a task of this window. Before it is saved there is nothing to name, pin or put away. */
export function taskActions(t: T, task: Task, pinned: boolean): Action[] {
  const session = task.state?.session;
  return [
    ...(session
      ? ([
          { name: t("改名"), icon: "pen", pick: () => startNaming(task.id) },
          { name: t(pinned ? "取消置顶" : "置顶"), icon: "pin", pick: () => pin(session, !pinned) },
        ] satisfies Action[])
      : []),
    ...(task.unread ? [] : ([{ name: t("标为未读"), icon: "unread", pick: () => unread(task.id) }] satisfies Action[])),
    { name: t("复制对话"), icon: "copy", pick: () => copy(transcript(task.thread.items)) },
    ...(session && restful(task)
      ? ([null, { name: t("归档"), icon: "archive", pick: () => archive(session, task.title) }] satisfies Action[])
      : []),
  ];
}

/** For a saved task that is not open. */
export const savedActions = (t: T, meta: SessionMeta, project: string, pinned: boolean): Action[] => [
  { name: t("改名"), icon: "pen", pick: () => void openSaved(meta, project).then(() => startNaming()) },
  { name: t(pinned ? "取消置顶" : "置顶"), icon: "pin", pick: () => pin(meta.id, !pinned) },
  null,
  { name: t("归档"), icon: "archive", pick: () => archive(meta.id, meta.title) },
];

/** `free`: nothing runs in it, so it can be removed. */
export const projectActions = (t: T, path: string, free: boolean): Action[] => [
  { name: t("新任务"), icon: "plus", pick: () => newTask(path) },
  { name: t("打开所在文件夹"), icon: "folder", pick: () => void window.studio.reveal(path) },
  { name: t("复制路径"), icon: "copy", pick: () => copy(path) },
  ...(free ? [null, { name: t("移除项目（文件不动）"), icon: "x" as const, pick: () => removeProject(path) }] : []),
];
