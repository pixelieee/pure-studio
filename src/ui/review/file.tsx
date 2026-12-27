// One changed file: its head, and its lines below it, which fold.
import { memo, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import type { FileChange } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import { FileName } from "../pane/file-name.tsx";
import { useKept } from "../pane/kept.ts";
import { Icon, IconButton } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import type { Word } from "../words.ts";
import { Commented } from "./comments.tsx";
import { Count } from "./count.tsx";
import { rows } from "./diff.ts";
import type { Note } from "./notes.ts";

/** Why a change shows no lines. */
const emptyWord = (f: FileChange): Word => (f.binary ? "二进制文件" : f.from ? "仅重命名" : f.was && f.is ? "内容未变" : "空文件");

/** `notes`: the comments on its lines. `folded`: how it starts. `led`: the user was led here; each time is another object. */
export const File = memo(function File({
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
  const found = notes.some((n) => n.found);
  // What another agent found in a folded file would not be seen.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when it is found; the user may fold it again
  useEffect(() => {
    if (found) setOpen(true);
  }, [found]);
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
