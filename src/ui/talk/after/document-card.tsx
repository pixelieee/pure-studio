// A document that a turn wrote, at its end: what it is about, and a click opens it to read.
import type { ReactNode } from "react";
import { useWords } from "../../context.ts";
import { fileActions, Kind } from "../../pane/file-name.tsx";
import { openMenu } from "../../parts/context-menu.tsx";
import { Icon } from "../../parts/icons.tsx";
import { baseName } from "../../parts/path.ts";
import { openFile } from "../../state/view.ts";
import type { NewDocument } from "./new-documents.ts";

/** Cards that are shown; all of them are among the files of the task. */
const SHOWN = 4;

export function DocumentCards({ documents, project }: { documents: readonly NewDocument[]; project: string }): ReactNode {
  const { t } = useWords();
  return (
    <section className="wrote-documents" aria-label={t("文档")}>
      {documents.slice(-SHOWN).map(({ path, title }) => (
        <button
          key={path}
          type="button"
          title={path}
          onClick={() => openFile(path)}
          onContextMenu={(e) => openMenu(e, fileActions(t, project, path))}
        >
          <Kind path={path} />
          <span>
            <span className="cut">{title || baseName(path)}</span>
            {title && <small className="cut">{path}</small>}
          </span>
          <Icon name="next" size={14} />
        </button>
      ))}
    </section>
  );
}
