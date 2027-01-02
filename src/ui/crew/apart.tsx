// That a worker has a copy of the project to itself. What it changes there is not in the project until it is merged.
import type { ReactNode } from "react";
import { useWords } from "../context.ts";

/** Beside its name; a click shows the folder. */
export function Apart({ folder }: { folder: string | undefined }): ReactNode {
  const { t } = useWords();
  if (!folder) return null;
  return (
    <button
      type="button"
      className="apart"
      title={`${t("它的改动在单独的副本里，合并后才进入项目")}\n${folder}`}
      onClick={() => void window.studio.reveal(folder).catch(() => {})}
    >
      {t("单独副本")}
    </button>
  );
}
