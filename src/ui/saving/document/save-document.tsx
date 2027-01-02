// The menu of what a document can be saved as, and what makes each.
import type { ReactNode } from "react";
import { useWords } from "../../context.ts";
import { headsOf } from "../../pane/paper/heads.ts";
import { Entry, Menu } from "../../parts/menu.tsx";
import { diagramOf } from "../../talk/prose/diagram.tsx";
import { blocks } from "../../talk/prose/markdown.ts";
import { giveFile, work } from "../give-file.ts";
import { pageOf } from "./page.ts";
import { picturesOf } from "./pictures.ts";

interface Source {
  /** Of the project that it was read from, or of a worker's copy of it. */
  project: string;
  path: string;
  text: () => string;
}

async function save({ project, path, text }: Source, kind: "pdf" | "docx" | "html", lang: "zh" | "en"): Promise<void> {
  const cut = path.lastIndexOf("/");
  const name = path.slice(cut + 1).replace(/\.[^.]+$/, "");
  const list = blocks(text());
  const pictures = await picturesOf(list, project, path.slice(0, Math.max(0, cut)), diagramOf);
  const title = headsOf(text())[0]?.words || name;
  if (kind === "docx") {
    const { wordOf } = await import("./word.ts");
    return giveFile(name, kind, await wordOf(list, pictures, title));
  }
  const page = pageOf(list, pictures, title, lang);
  giveFile(name, kind, kind === "html" ? page : (await window.studio.printDocument(page)).slice());
}

export function SaveDocument(source: Source): ReactNode {
  const { t, lang } = useWords();
  const kinds = [
    ["pdf", "PDF", t("文字可选中，带页码和目录（.pdf）")],
    ["docx", "Word", t("标题、列表、表格都可以编辑（.docx）")],
    ["html", "HTML", t("网页文件（.html）")],
  ] as const;
  return (
    <Menu label={t("保存为其他格式")} icon="save" bare>
      {(close) =>
        kinds.map(([kind, name, note]) => (
          <Entry
            key={kind}
            name={name}
            note={note}
            pick={() => {
              close();
              void work(lang, () => save(source, kind, lang));
            }}
          />
        ))
      }
    </Menu>
  );
}
