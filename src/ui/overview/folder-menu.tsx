// What can be done with the folder that a task works in.
import { type ReactNode, useEffect, useState } from "react";
import { useWords } from "../context.ts";
import { copyAndSay } from "../parts/copied.tsx";
import { Entry } from "../parts/menu.tsx";
import { openTab } from "../state/view.ts";

export function FolderMenu({ project, leave }: { project: string; leave: (then: () => void) => () => void }): ReactNode {
  const { t } = useWords();
  /** Its page at GitHub, if it has one. */
  const [page, setPage] = useState("");
  useEffect(() => {
    let current = true;
    window.studio.pageOf(project).then(
      (is) => current && setPage(is),
      () => {},
    );
    return () => {
      current = false;
    };
  }, [project]);
  return (
    <>
      <Entry icon="folder" name={t("打开文件夹")} pick={leave(() => void window.studio.reveal(project).catch(() => {}))} />
      <Entry icon="term" name={t("在终端中打开")} pick={leave(() => openTab("terminal", true))} />
      {page && <Entry icon="web" name={t("在 GitHub 上打开")} tip={page} pick={leave(() => void window.open(page))} />}
      <hr />
      <Entry icon="copy" name={t("复制路径")} pick={leave(() => void copyAndSay(project))} />
    </>
  );
}
