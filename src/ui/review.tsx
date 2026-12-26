// The changes, file by file: of the task in front, or everything since the last commit.
import { memo, type ReactNode, useState } from "react";
import type { FileChange } from "../shared/bridge.ts";
import { useRows } from "./code.tsx";
import { useWords } from "./context.ts";
import { type Row, rows } from "./diff.ts";
import { FileName } from "./file-name.tsx";
import { Icon } from "./icons.tsx";
import { Entry, Menu } from "./menu.tsx";
import { Motion } from "./motion.tsx";
import { type Pane, review } from "./store.ts";
import type { Word } from "./words.ts";

/** Files past this many changed lines start folded. */
const LONG = 400;
const SIGN = { add: "+", del: "−", same: "" } as const;

/** The rows of a change in a file. */
export function Lines({ rows, path }: { rows: readonly Row[]; path: string }): ReactNode {
  const { lang } = useWords();
  const { box, textOf } = useRows<HTMLTableElement>(rows, path);
  return (
    <table ref={box}>
      <tbody>
        {rows.map((r, i) =>
          r.kind === "gap" ? (
            <tr key={i} className="gap">
              <td colSpan={3}>{lang === "zh" ? `${r.hidden} 行未改动` : `${r.hidden} unchanged`}</td>
            </tr>
          ) : (
            <tr key={i} className={r.kind}>
              <td>{r.line || ""}</td>
              <td>{SIGN[r.kind]}</td>
              <td>{textOf(i, r.text)}</td>
            </tr>
          ),
        )}
      </tbody>
    </table>
  );
}

const File = memo(function File({ file }: { file: FileChange }): ReactNode {
  const { t } = useWords();
  const [open, setOpen] = useState(file.added + file.removed <= LONG);
  return (
    <section className="file">
      <div className="head">
        <button type="button" className="over" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={file.path}>
          <Icon name="next" size={14} />
        </button>
        <FileName path={file.path} link />
        {file.diff && <Count added={file.added} removed={file.removed} />}
      </div>
      <Motion on={open} kind="grow">
        <div className="lines scroll">
          {!file.diff && <p>{t("二进制文件")}</p>}
          <Lines rows={rows(file.diff)} path={file.path} />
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

/** `both`: the task's own changes are known, so there is something to choose. `pane` is null until git has answered. */
export function Review({ pane, both }: { pane: Pane | null; both: boolean }): ReactNode {
  const { t } = useWords();
  if (!pane) return null;
  const title = t(SCOPES.find(([of]) => of === pane.of)![1]);
  return (
    <>
      <div className="sub">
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
      </div>
      <div className="files scroll">
        {pane.files.length ? pane.files.map((f) => <File key={f.path} file={f} />) : <p className="none">{t("没有改动")}</p>}
      </div>
    </>
  );
}
