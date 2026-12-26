// The changes, file by file: of the task in front, or everything since the last commit.
import { memo, type ReactNode, useMemo, useState } from "react";
import type { FileChange } from "../shared/bridge.ts";
import { Commented, Loose } from "./comments.tsx";
import { useWords } from "./context.ts";
import { rows } from "./diff.ts";
import { FileName } from "./file-name.tsx";
import { Icon } from "./icons.tsx";
import { Entry, Menu } from "./menu.tsx";
import { Motion } from "./motion.tsx";
import type { Note } from "./notes.ts";
import { sendNotes } from "./review-actions.ts";
import { type Pane, review, type Task } from "./store.ts";
import type { Word } from "./words.ts";

/** Files past this many changed lines start folded. */
const LONG = 400;
const NONE: Note[] = [];
const grouped = (notes: Note[]): Map<string, Note[]> => {
  const by = new Map<string, Note[]>();
  for (const n of notes) by.set(n.path, [...(by.get(n.path) ?? []), n]);
  return by;
};

/** `notes`: the comments on its lines. */
const File = memo(function File({ file, notes, task }: { file: FileChange; notes: Note[]; task: string }): ReactNode {
  const { t } = useWords();
  const all = useMemo(() => rows(file.diff), [file.diff]);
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
          <Commented path={file.path} rows={all} notes={notes} task={task} />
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

/** What can be done with all of it, below; there only while there is something to do. */
function Foot({ task }: { task: Task }): ReactNode {
  const { lang } = useWords();
  const ready = task.notes?.filter((n) => !n.open).length ?? 0;
  return (
    <Motion on={ready > 0} kind="grow">
      <div className="deal">
        <span className="fill" />
        <button type="button" className="main" onClick={() => void sendNotes()}>
          {lang === "zh" ? `发送 ${ready} 条评论` : `Send ${ready} ${ready === 1 ? "comment" : "comments"}`}
        </button>
      </div>
    </Motion>
  );
}

/** `both`: the task's own changes are known, so there is something to choose. `pane` is null until git has answered. */
export function Review({ pane, both, task }: { pane: Pane | null; both: boolean; task: Task }): ReactNode {
  const { t } = useWords();
  const notes = useMemo(() => grouped(task.notes ?? NONE), [task.notes]);
  if (!pane) return null;
  // Comments on files that are not among the changes any more.
  const left = [...notes].filter(([path]) => !pane.files.some((f) => f.path === path));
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
        {left.map(([path, on]) => (
          <section key={path} className="file">
            <div className="head">
              <FileName path={path} link />
            </div>
            <div className="lines">
              <Loose notes={on} task={task.id} />
            </div>
          </section>
        ))}
        {pane.files.map((f) => (
          <File key={f.path} file={f} notes={notes.get(f.path) ?? NONE} task={task.id} />
        ))}
        {!pane.files.length && !left.length && <p className="none">{t("没有改动")}</p>}
      </div>
      <Foot task={task} />
    </>
  );
}
