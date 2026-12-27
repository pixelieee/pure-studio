// The question before changes are undone.
import type { ReactNode } from "react";
import { useWords } from "../context.ts";
import { Sure } from "../parts/sure.tsx";
import type { Pane } from "../state/state.ts";
import { undoFiles } from "./review-actions.ts";

/** Asks before files are put back, and says what that does to them. */
export function SureOfUndo({ asked, close }: { asked: Pane; close: () => void }): ReactNode {
  const { t, lang } = useWords();
  const { files, of } = asked;
  const count = new Set(files.map((f) => f.path)).size;
  const created = files.filter((f) => !f.was).length;
  const one = files[0]!.path;
  const zh = of === "task" ? "任务开始前" : "上次提交";
  const en = of === "task" ? "they were before the task" : "of the last commit";
  const back = {
    zh: count === 1 ? `${one} 会恢复到${zh}。` : `这些文件会恢复到${zh}${created ? `，其中 ${created} 个新文件会删除` : ""}。`,
    en: `${count === 1 ? one : "The files"} will be as ${count === 1 ? en.replace("they were", "it was") : en}${created && count > 1 ? `, and ${created} new ${created === 1 ? "file" : "files"} will be deleted` : ""}.`,
  };
  const deleted = { zh: `${one} 是新文件，会删除。`, en: `${one} is new and will be deleted.` };
  return (
    <Sure
      title={lang === "zh" ? `撤销 ${count} 个文件的改动？` : `Undo the changes to ${count} ${count === 1 ? "file" : "files"}?`}
      text={(count === 1 && created ? deleted : back)[lang]}
      yes={t("撤销")}
      act={() => void undoFiles(asked)}
      close={close}
    />
  );
}
