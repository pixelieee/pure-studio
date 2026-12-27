// The changes, file by file: of the task in front, or everything since the last commit.
import { type ReactNode, useCallback, useMemo, useState } from "react";
import { useWords } from "../context.ts";
import { FileName } from "../pane/file-name.tsx";
import { Broken } from "../parts/broken.tsx";
import { Entry, Menu } from "../parts/menu.tsx";
import type { After, Pane, Task } from "../state/state.ts";
import { review } from "../state/view.ts";
import type { Word } from "../words.ts";
import { Loose } from "./comments.tsx";
import { Count, total } from "./count.tsx";
import { File } from "./file.tsx";
import { FilesMenu } from "./files-menu.tsx";
import { Foot } from "./foot.tsx";
import type { Note } from "./notes.ts";
import { Steady } from "./steady.tsx";
import { SureOfUndo } from "./undo.tsx";

/** Files past this many changed lines start folded. */
const LONG = 400;
/** Of more files than this all start folded: one looks for a file first. */
const CROWD = 20;
const NONE: Note[] = [];
const grouped = (notes: Note[]): Map<string, Note[]> => {
  const by = new Map<string, Note[]>();
  for (const n of notes) by.set(n.path, [...(by.get(n.path) ?? []), n]);
  return by;
};

const SCOPES: [Pane["of"], Word][] = [
  ["task", "这个任务的改动"],
  ["all", "全部未提交的改动"],
];

/** Git is asked for the first time: where the files will be. */
const Soon = (): ReactNode => (
  <div className="soon" aria-busy="true">
    <i />
    <i />
    <i />
  </div>
);

/** Git could not say what changed. It is asked again on a click, when the user has put it right. */
function Unread({ pane, why }: { pane: Pane; why: string }): ReactNode {
  const { t } = useWords();
  const [busy, setBusy] = useState(false);
  const again = async () => {
    setBusy(true);
    await review(pane.of);
    setBusy(false);
  };
  return (
    <Broken says={t("读不到改动")} detail={why} covered>
      <div className="remedies">
        <button type="button" disabled={busy} onClick={() => void again()}>
          {t("重试")}
        </button>
      </div>
    </Broken>
  );
}

/** Below the files: that there are none, or more than are shown. */
function Rest({ files, more, bare }: Pane): ReactNode {
  const { t, lang } = useWords();
  if (more)
    return (
      <p className="none">
        {lang === "zh" ? `还有 ${more} 个新文件没有显示` : `${more} more new ${more === 1 ? "file is" : "files are"} not shown`}
      </p>
    );
  return files.length ? null : <p className="none">{t(bare ? "这个文件夹没有使用 git，无法显示改动" : "没有改动")}</p>;
}

/**
 * `both`: the task's own changes are known, so there is something to choose. `pane` is null until git has answered.
 * `still`: no task works in the project, so its files may be changed.
 */
export function Review({
  pane,
  both,
  task,
  still,
  after,
}: {
  pane: Pane | null;
  both: boolean;
  task: Task;
  still: boolean;
  after: After | null;
}): ReactNode {
  const { t } = useWords();
  const [asked, setAsked] = useState<Pane | null>(null);
  const ask = useCallback((path: string) => pane && setAsked({ of: pane.of, files: pane.files.filter((f) => f.path === path) }), [pane]);
  const [led, setLed] = useState<{ path: string } | null>(null);
  const notes = useMemo(() => grouped(task.notes ?? NONE), [task.notes]);
  if (!pane) return <Soon />;
  // Comments on files that are not among the changes any more.
  const left = [...notes].filter(([path]) => !pane.files.some((f) => f.path === path));
  const free = still && !after?.working;
  const open = pane.files.filter((f) => !f.committed);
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
                    setLed(null);
                    void review(of);
                  }}
                />
              ))
            }
          </Menu>
        ) : (
          <span className="name">{title}</span>
        )}
        <FilesMenu files={pane.files} more={pane.more ?? 0} go={(path) => setLed({ path })} />
        {pane.files.length > 0 && <Count {...total(pane.files)} />}
      </div>
      <Steady shows={pane}>
        {left.map(([path, on]) => (
          <section key={path} className="file" data-path={path}>
            <div className="head">
              <FileName path={path} link />
            </div>
            <div className="lines">
              <Loose notes={on} task={task.id} />
            </div>
          </section>
        ))}
        {pane.files.map((f) => (
          <File
            key={`${f.path} ${f.is}`}
            file={f}
            notes={notes.get(f.path) ?? NONE}
            task={task.id}
            undo={free && !f.committed ? ask : null}
            folded={pane.files.length > CROWD || f.added + f.removed > LONG}
            led={led?.path === f.path ? led : null}
          />
        ))}
        {pane.trouble !== undefined ? <Unread pane={pane} why={pane.trouble} /> : !left.length && <Rest {...pane} />}
      </Steady>
      <Foot
        task={task}
        after={still || after?.trouble || after?.working ? after : null}
        open={free && open.length ? { of: pane.of, files: open, ...(pane.more && { more: pane.more }) } : null}
        undo={() => setAsked({ of: pane.of, files: open })}
      />
      {asked && <SureOfUndo asked={asked} close={() => setAsked(null)} />}
    </>
  );
}
