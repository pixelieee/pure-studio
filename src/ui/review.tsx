// The changes of the project against its last commit, file by file.
import { memo, type ReactNode, useState } from "react";
import type { FileChange } from "../shared/bridge.ts";
import { useWords } from "./context.ts";
import { rows } from "./diff.ts";
import { Icon, IconButton } from "./icons.tsx";
import { Motion } from "./motion.tsx";
import { closeReview } from "./store.ts";

/** Files past this many changed lines start folded. */
const LONG = 400;
const SIGN = { add: "+", del: "−", same: "" } as const;

const File = memo(function File({ file }: { file: FileChange }): ReactNode {
  const { t, lang } = useWords();
  const [open, setOpen] = useState(file.added + file.removed <= LONG);
  const cut = file.path.lastIndexOf("/") + 1;
  return (
    <section className="file">
      <button type="button" className="head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Icon name="next" size={14} />
        <span className="base">{file.path.slice(cut)}</span>
        <span className="dir cut">{file.path.slice(0, cut)}</span>
        {file.diff && <Count added={file.added} removed={file.removed} />}
      </button>
      <Motion on={open} kind="grow">
        <div className="lines scroll">
          {!file.diff && <p>{t("二进制文件")}</p>}
          <table>
            <tbody>
              {rows(file.diff).map((r, i) =>
                r.kind === "gap" ? (
                  <tr key={i} className="gap">
                    <td colSpan={3}>{lang === "zh" ? `${r.hidden} 行未改动` : `${r.hidden} unchanged`}</td>
                  </tr>
                ) : (
                  <tr key={i} className={r.kind}>
                    <td>{r.line}</td>
                    <td>{SIGN[r.kind]}</td>
                    <td>{r.text}</td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      </Motion>
    </section>
  );
});

export const Count = ({ added, removed }: { added: number; removed: number }): ReactNode => (
  <span className="count">
    <span className="ok">+{added}</span> <span className="bad">−{removed}</span>
  </span>
);

export function Review({ files }: { files: FileChange[] }): ReactNode {
  const { t } = useWords();
  const sum = (k: "added" | "removed") => files.reduce((n, f) => n + f[k], 0);
  return (
    <aside className="review" aria-label={t("改动")}>
      <div className="top">
        <span className="name">{t("改动")}</span>
        {files.length > 0 && <Count added={sum("added")} removed={sum("removed")} />}
        <span className="fill" />
        <IconButton name="x" label={t("关闭")} onClick={closeReview} />
      </div>
      <div className="files scroll">
        {files.length ? files.map((f) => <File key={f.path} file={f} />) : <p className="none">{t("没有未提交的改动")}</p>}
      </div>
    </aside>
  );
}
