// Below the changes: what can be done with all of them, and how the last thing done went.
import { type MouseEvent, type ReactNode, useRef, useState } from "react";
import type { AboutCommit } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import { Icon, Spinner } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import { type After, keyless, type Look, type Pane, type Task, usePart } from "../state/state.ts";
import { reviewing, type Word } from "../words.ts";
import { CommitForm } from "./commit.tsx";
import { ignoreFound } from "./note-edits.ts";
import { askCommit, calm, commitFiles, keepMessage, messageFor, sendNotes, takeBack } from "./review-actions.ts";
import { lookOver, nameOf, stopLook } from "./second-look.ts";
import { stillTrue, type Tested, testedIn } from "./tested.ts";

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

/** How the reading of the changes by another agent goes. */
function Read({ look, task }: { look: Look; task: Task }): ReactNode {
  const { t, lang } = useWords();
  if (look.went === "reading")
    return (
      <span className="doing" role="status" title={t("让另一个 agent 检查这些改动，它只读文件")}>
        <Spinner />
        <span className="cut">{reviewing(look.files, look.reads, lang)}</span>
        <button type="button" onClick={() => stopLook(task)}>
          {t("停止")}
        </button>
      </span>
    );
  if (look.went === "clean")
    return (
      <span className="doing cut" role="status">
        {t("审查没有发现问题")}
      </span>
    );
  const { word, detail } = look.why!;
  const text = [t(word), detail].filter(Boolean).join(lang === "zh" ? "：" : ": ");
  return (
    <span className="trouble cut" role="alert" title={text}>
      {text}
    </span>
  );
}

const TESTED: Record<Tested, Word> = {
  running: "测试正在运行",
  passed: "测试通过",
  failed: "测试未通过",
  cut: "测试未完成",
  stale: "改动后未测试",
};

/** Whether these changes were tested, as far as the agent's commands tell. */
function Tests({ went, command }: { went: Tested; command: string }): ReactNode {
  const { t } = useWords();
  return (
    <span className={went === "failed" ? "trouble cut" : "doing cut"} role="status" title={command}>
      {went === "passed" && <Icon name="ok" size={15} />}
      {t(TESTED[went])}
    </span>
  );
}

/** How much the reading found; each click leads to the next of it. */
function Found({ count }: { count: number }): ReactNode {
  const { t, lang } = useWords();
  const at = useRef(-1);
  const next = (e: MouseEvent) => {
    const all = [...e.currentTarget.closest(".review")!.querySelectorAll<HTMLElement>(".comment.reviewed")];
    at.current = (at.current + 1) % all.length;
    const one = all[at.current];
    one?.scrollIntoView({ block: "center" });
    one?.querySelector<HTMLElement>(".words")?.focus({ preventScroll: true });
  };
  return (
    <button type="button" className="found-count" title={t("下一处")} onClick={next}>
      {lang === "zh" ? `发现 ${count} 处问题` : `${count} ${count === 1 ? "problem" : "problems"} found`}
      <Icon name="down" size={14} />
    </button>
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
  const found = task.notes?.filter((n) => n.found).length ?? 0;
  const went = after?.project === task.project && (after.trouble || after.undone || after.working || after.committed) ? after : null;
  const committing = went?.working === "正在提交";
  // What was read counts for as long as nothing has changed since.
  const look = task.look?.went === "reading" || (open && task.look?.of === nameOf(open.files)) ? task.look : undefined;
  const tested = open && stillTrue(testedIn(task.thread.items), task.stood);
  // It is pure that reads, whoever does the task.
  const reader = !usePart(keyless);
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
    <Motion on={ready > 0 || !!open || !!went || !!look} kind="grow">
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
        {look?.went === "reading" ? (
          <Read look={look} task={task} />
        ) : went ? (
          !(writing && went.trouble) && <Went after={went} />
        ) : found > 0 && !writing ? (
          <Found count={found} />
        ) : look && !writing ? (
          <Read look={look} task={task} />
        ) : (
          tested && <Tests {...tested} />
        )}
        {(writing || !(went?.trouble || look?.went === "failed")) && <span className="fill" />}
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
        {open && reader && !writing && !ready && look?.went !== "reading" && look?.went !== "clean" && (
          <button type="button" className="plain" title={t("让另一个 agent 检查这些改动，它只读文件")} onClick={() => void lookOver(open)}>
            {t("审查")}
          </button>
        )}
        {found > 0 && !writing && (
          <button type="button" className="plain" onClick={() => ignoreFound(task.id)}>
            {t("忽略")}
          </button>
        )}
        {open && !writing && !found && (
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
