// What was put away a moment ago, with the way back: in the sidebar, or over the page while that is closed.
import type { ReactNode } from "react";
import { useWords } from "../context.ts";
import { hintOf } from "../keys.ts";
import { Motion } from "../parts/motion.tsx";
import { useOver } from "../parts/over.ts";
import type { Gone } from "../state/state.ts";
import { takeBack } from "../state/undo.ts";
import { useProjectName } from "./project-name.tsx";

export function GoneNote({ gone, kind }: { gone: Gone | null; kind: "grow" | "float" }): ReactNode {
  const { t, lang } = useWords();
  useOver(!!gone);
  const removed = useProjectName(gone?.kind === "project" ? gone.path : "");
  const said = (gone: Gone): string => {
    if (gone.kind === "memory") return `${t(gone.removed ? "已移除" : "已记住")} · ${gone.text}`;
    if (gone.kind === "project") return `${t("已移除")} · ${removed}`;
    const [first, ...more] = gone.tasks;
    return `${t("已归档")}${more.length ? ` ${more.length + 1}${lang === "zh" ? " 个" : ""}` : ` · ${first?.title}`}`;
  };
  return (
    <Motion on={!!gone} kind={kind}>
      <div className="gone" role="status">
        <span className="cut">{gone && said(gone)}</span>
        <button type="button" title={hintOf(t("撤销"), "撤销", lang)} onClick={takeBack}>
          {t("撤销")}
        </button>
      </div>
    </Motion>
  );
}
