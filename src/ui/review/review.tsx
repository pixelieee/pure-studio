// The changes, file by file: of the task in front, or everything since the last commit.
import { memo, type ReactNode, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { AboutCommit, FileChange } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import { FileName } from "../pane/file-name.tsx";
import { useKept } from "../pane/kept.ts";
import { Broken } from "../parts/broken.tsx";
import { Icon, IconButton, Spinner } from "../parts/icons.tsx";
import { Entry, Menu } from "../parts/menu.tsx";
import { Motion } from "../parts/motion.tsx";
import { Sure } from "../parts/sure.tsx";
import type { After, Pane, Task } from "../state/state.ts";
import { review } from "../state/view.ts";
import type { Word } from "../words.ts";
import { Commented, Loose } from "./comments.tsx";
import { CommitForm } from "./commit.tsx";
import { rows } from "./diff.ts";
import { FilesMenu } from "./files-menu.tsx";
import type { Note } from "./notes.ts";
import { askCommit, calm, commitFiles, keepMessage, messageFor, sendNotes, takeBack, undoFiles } from "./review-actions.ts";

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

/** Why a change shows no lines. */
const emptyWord = (f: FileChange): Word => (f.binary ? "二进制文件" : f.from ? "仅重命名" : f.was && f.is ? "内容未变" : "空文件");

/** `notes`: the comments on its lines. `folded`: how it starts. `led`: the user was led here; each time is another object. */
const File = memo(function File({
  file,
  notes,
  task,
  undo,
  folded,
  led,
}: {
  file: FileChange;
  notes: Note[];
  task: string;
  folded: boolean;
  led: object | null;
  undo: ((path: string) => void) | null;
}): ReactNode {
  const { t } = useWords();
  const all = useMemo(() => rows(file.diff), [file.diff]);
  const [open, setOpen] = useKept(`fold ${task} ${file.path} ${file.is}`, !folded);
  const box = useRef<HTMLElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the user is led here
  useLayoutEffect(() => {
    if (!led) return;
    setOpen(true);
    box.current!.scrollIntoView({ block: "start" });
  }, [led]);
  return (
    <section ref={box} className="file" data-path={file.path}>
      <div className="head">
        <button type="button" className="over" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={file.path}>
          <Icon name="next" size={14} />
        </button>
        <FileName path={file.path} link />
        {file.from && (
          <span className="dir cut" title={file.from}>
            ← {file.from}
          </span>
        )}
        {file.committed && <span className="dir">{t("已提交")}</span>}
        {undo && <IconButton name="undo" size={15} className="back" label={t("撤销")} onClick={() => undo(file.path)} />}
        {file.diff && <Count added={file.added} removed={file.removed} />}
      </div>
      <Motion on={open} kind="grow">
        <div className="lines scroll">
          {!file.diff && <p>{t(emptyWord(file))}</p>}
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

/** How the last thing done with the changes went. */
function Went({ after }: { after: After }): ReactNode {
  const { t, lang } = useWords();
  const { trouble, undone, working, committed } = after;
  if (working)
    return (
      <span className="doing" role="status">
        <Spinner />
        {t(working)}
      </span>
    );
  if (trouble) {
    const detail = trouble.detail ?? trouble.output?.split("\n", 1)[0];
    const text = [t(trouble.word), detail].filter(Boolean).join(lang === "zh" ? "：" : ": ");
    return (
      <span className="trouble cut" role="alert" title={text}>
        {text}
      </span>
    );
  }
  if (committed) {
    const text = lang === "zh" ? `已提交到 ${committed.branch}` : `Committed to ${committed.branch}`;
    return (
      <span className="gone" role="status">
        <span className="cut" title={text}>
          {text}
        </span>
      </span>
    );
  }
  if (!undone) return null;
  const { count } = undone;
  return (
    <span className="gone" role="status">
      <span className="cut">{lang === "zh" ? `已撤销 ${count} 个文件` : `Undid ${count} ${count === 1 ? "file" : "files"}`}</span>
      <button type="button" onClick={() => void takeBack()}>
        {t("恢复")}
      </button>
    </span>
  );
}

/**
 * What can be done with all of it, below; there only while there is something to do. `open`: the changes that are not
 * committed yet, or null while they are not to be touched.
 */
function Foot({ task, after, open, undo }: { task: Task; after: After | null; open: Pane | null; undo: () => void }): ReactNode {
  const { t, lang } = useWords();
  const [form, setForm] = useState<{ about: AboutCommit; task: string; of: Pane["of"] } | null>(null);
  const [words, setWords] = useState("");
  const ready = task.notes?.filter((n) => !n.open).length ?? 0;
  const went = after?.project === task.project && (after.trouble || after.undone || after.working || after.committed) ? after : null;
  const committing = went?.working === "正在提交";
  const writing = form?.task === task.id && (committing || form.of === open?.of) ? form : null;
  const begin = async () => {
    const about = open && (await askCommit(task, open));
    if (!about) return;
    calm();
    setWords(messageFor(task.project));
    setForm({ about, task: task.id, of: open.of });
  };
  const close = () => {
    calm();
    setForm(null);
  };
  const send = async () => {
    if (open && words.trim() && (await commitFiles(open, words))) setForm(null);
  };
  return (
    <Motion on={ready > 0 || !!open || !!went} kind="grow">
      <Motion on={!!writing} kind="grow">
        {writing && (
          <CommitForm
            about={writing.about}
            words={words}
            setWords={(text) => {
              setWords(text);
              keepMessage(task.project, text);
            }}
            trouble={went?.trouble}
            off={!open}
            send={() => void send()}
            close={close}
          />
        )}
      </Motion>
      <div className="deal">
        {went && !(writing && went.trouble) && <Went after={went} />}
        {(writing || !went?.trouble) && <span className="fill" />}
        {open && writing && (
          <>
            <button type="button" className="plain" onClick={close}>
              {t("取消")}
            </button>
            <button type="button" className="main" disabled={!words.trim()} onClick={() => void send()}>
              {t("提交")}
            </button>
          </>
        )}
        {open && !writing && (
          <button type="button" className="plain" onClick={undo}>
            {t("全部撤销")}
          </button>
        )}
        {open && !writing && !ready && (
          <button type="button" className="main" onClick={() => void begin()}>
            {t("提交…")}
          </button>
        )}
        {ready > 0 && !writing && (
          <button type="button" className="main" onClick={() => void sendNotes()}>
            {lang === "zh" ? `发送 ${ready} 条评论` : `Send ${ready} ${ready === 1 ? "comment" : "comments"}`}
          </button>
        )}
      </div>
    </Motion>
  );
}

/** Asks before files are put back, and says what that does to them. */
function SureOfUndo({ asked, close }: { asked: Pane; close: () => void }): ReactNode {
  const { t, lang } = useWords();
  const { files, of } = asked;
  const count = new Set(files.map((f) => f.path)).size;
  const created = files.filter((f) => !f.was).length;
  const one = files[0]!.path;
  const zh = of === "task" ? "任务开始前" : "上次提交";
  const en = of === "task" ? "they were before the task" : "of the last commit";
  const back = {
    zh: count === 1 ? `${one} 会恢复到${zh}。` : `这些文件会恢复到${zh}${created ? `，其中 ${created} 个新文件会删除` : ""}。`,
    en: `${count === 1 ? one : "The files"} will be as ${count === 1 ? en.replace("they were", "it was") : en}${created && count > 1 ? `, and ${created} new ${created === 1 ? "file" : "files"} will be deleted` : ""}.`,
  };
  const deleted = { zh: `${one} 是新文件，会删除。`, en: `${one} is new and will be deleted.` };
  return (
    <Sure
      title={lang === "zh" ? `撤销 ${count} 个文件的改动？` : `Undo the changes to ${count} ${count === 1 ? "file" : "files"}?`}
      text={(count === 1 && created ? deleted : back)[lang]}
      yes={t("撤销")}
      act={() => void undoFiles(asked)}
      close={close}
    />
  );
}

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
        <FilesMenu files={pane.files} go={(path) => setLed({ path })} />
        {pane.files.length > 0 && <Count {...total(pane.files)} />}
      </div>
      <div className="files scroll">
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
      </div>
      <Foot
        task={task}
        after={still || after?.trouble || after?.working ? after : null}
        open={free && open.length ? { of: pane.of, files: open } : null}
        undo={() => setAsked({ of: pane.of, files: open })}
      />
      {asked && <SureOfUndo asked={asked} close={() => setAsked(null)} />}
    </>
  );
}
