// The changes, file by file: of the task in front, or everything since the last commit.
import { memo, type ReactNode, useState } from "react";
import type { FileChange } from "../shared/bridge.ts";
import { useWords } from "./context.ts";
import { rows } from "./diff.ts";
import { Icon, IconButton } from "./icons.tsx";
import { Entry, Menu } from "./menu.tsx";
import { Motion } from "./motion.tsx";
import { closeReview, type Pane, review } from "./store.ts";
import type { Word } from "./words.ts";

/** Files past this many changed lines start folded. */
const LONG = 400;
const KINDS: Record<string, [string, string]> = {
  ts: ["TS", "blue"],
  tsx: ["TS", "blue"],
  js: ["JS", "gold"],
  jsx: ["JS", "gold"],
  mjs: ["JS", "gold"],
  cjs: ["JS", "gold"],
  css: ["CSS", "blue"],
  html: ["HTM", "gold"],
  json: ["{}", "gold"],
  py: ["PY", "blue"],
  go: ["GO", "blue"],
  rs: ["RS", "gold"],
  java: ["JV", "gold"],
  md: ["MD", ""],
};
const SIGN = { add: "+", del: "−", same: "" } as const;

/** A file by its name, with its kind before it and its folder after it. */
export function FileName({ path }: { path: string }): ReactNode {
  const cut = path.lastIndexOf("/") + 1;
  const [kind, tint] = KINDS[path.slice(path.lastIndexOf(".") + 1).toLowerCase()] ?? ["", ""];
  return (
    <>
      <span className={`kind ${tint}`} aria-hidden="true">
        {kind}
      </span>
      <span className="base">{path.slice(cut)}</span>
      <span className="dir cut">{path.slice(0, cut).replace(/\/$/, "")}</span>
    </>
  );
}

const File = memo(function File({ file }: { file: FileChange }): ReactNode {
  const { t, lang } = useWords();
  const [open, setOpen] = useState(file.added + file.removed <= LONG);
  return (
    <section className="file">
      <button type="button" className="head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Icon name="next" size={14} />
        <FileName path={file.path} />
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
    {added > 0 && <span className="ok">+{added}</span>}
    {removed > 0 && <span className="bad">−{removed}</span>}
  </span>
);

export const total = (files: FileChange[]): { added: number; removed: number } =>
  files.reduce((n, f) => ({ added: n.added + f.added, removed: n.removed + f.removed }), { added: 0, removed: 0 });

const SCOPES: [Pane["of"], Word][] = [
  ["task", "这个任务的改动"],
  ["all", "全部未提交的改动"],
];

/** `both`: the task's own changes are known, so there is something to choose. */
export function Review({ pane, both }: { pane: Pane; both: boolean }): ReactNode {
  const { t } = useWords();
  const title = t(SCOPES.find(([of]) => of === pane.of)![1]);
  return (
    <aside className="review" aria-label={t("改动")}>
      <div className="top">
        {both ? (
          <Menu label={t("改动")} text={title} className="name">
            {(close) =>
              SCOPES.map(([of, name]) => (
                <Entry
                  key={of}
                  name={t(name)}
                  on={of === pane.of}
                  pick={() => {
                    close();
                    void review(of);
                  }}
                />
              ))
            }
          </Menu>
        ) : (
          <span className="name">{title}</span>
        )}
        {pane.files.length > 0 && <Count {...total(pane.files)} />}
        <span className="fill" />
        <IconButton name="x" label={t("关闭")} onClick={closeReview} />
      </div>
      <div className="files scroll">
        {pane.files.length ? pane.files.map((f) => <File key={f.path} file={f} />) : <p className="none">{t("没有改动")}</p>}
      </div>
    </aside>
  );
}
