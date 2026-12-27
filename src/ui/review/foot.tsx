// Below the changes: what can be done with all of them, and how the last thing done went.
import { type ReactNode, useState } from "react";
import type { AboutCommit } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import { Spinner } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import type { After, Pane, Task } from "../state/state.ts";
import { CommitForm } from "./commit.tsx";
import { askCommit, calm, commitFiles, keepMessage, messageFor, sendNotes, takeBack } from "./review-actions.ts";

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
export function Foot({ task, after, open, undo }: { task: Task; after: After | null; open: Pane | null; undo: () => void }): ReactNode {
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
            unlisted={open?.more ?? 0}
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
