// The message of a commit, below the changes it is made of: where it goes, and what git said when it did not work.
import { type KeyboardEvent, type ReactNode, useEffect, useRef } from "react";
import type { AboutCommit } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import type { After } from "../state/state.ts";

/** `unlisted`: new files that nobody saw here, and that stay out of it. `off`: it is being committed, or there is nothing left to commit. */
export function CommitForm({
  about,
  unlisted,
  words,
  setWords,
  trouble,
  off,
  send,
  close,
}: {
  about: AboutCommit;
  unlisted: number;
  words: string;
  setWords: (words: string) => void;
  trouble: After["trouble"];
  off: boolean;
  send: () => void;
  close: () => void;
}): ReactNode {
  const { t, lang } = useWords();
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => field.current?.focus({ preventScroll: true }), []);
  const { branch, loose, mixed } = about;
  const key = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault();
      if (!off) close();
    } else if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };
  return (
    <div className="committing">
      <div className="to cut" title={branch}>
        {lang === "zh"
          ? loose
            ? `提交到 ${branch} 之后，不在分支上`
            : `提交到 ${branch}`
          : loose
            ? `Commit after ${branch}, on no branch`
            : `Commit to ${branch}`}
      </div>
      <textarea
        ref={field}
        rows={2}
        maxLength={10_000}
        aria-label={t("提交说明")}
        value={words}
        readOnly={off}
        onChange={(e) => setWords(e.target.value)}
        onKeyDown={key}
      />
      {mixed > 0 && (
        <p>
          {lang === "zh"
            ? `${mixed} 个文件在任务开始前就有改动，会一起提交`
            : `${mixed} ${mixed === 1 ? "file" : "files"} already had changes before the task, which are committed too`}
        </p>
      )}
      {unlisted > 0 && (
        <p>
          {lang === "zh"
            ? `还有 ${unlisted} 个新文件没有显示，不会提交`
            : `${unlisted} more new ${unlisted === 1 ? "file is" : "files are"} not shown and will not be committed`}
        </p>
      )}
      {trouble && (
        <div role="alert">
          <p className="trouble">{[t(trouble.word), trouble.detail].filter(Boolean).join(lang === "zh" ? "：" : ": ")}</p>
          {trouble.output && <pre className="scroll">{trouble.output}</pre>}
        </div>
      )}
    </div>
  );
}
