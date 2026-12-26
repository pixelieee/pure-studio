// The quiet line at the end of a task that is over: put it away, or go on in a new one.
import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { useWords } from "../context.ts";
import { IconButton } from "../parts/icons.tsx";
import { front, useStore } from "../state/state.ts";
import { archive, newTask, noHints, suggest, waveHint } from "../state/tasks.ts";

export function HintLine(): ReactNode {
  const { t } = useWords();
  const state = useStore();
  // It is about the task, not about a worker that is shown in its place.
  const task = state.worker ? undefined : front(state);
  const id = task?.id;
  const line = useRef<HTMLDivElement>(null);
  // Whoever comes back to the window may have committed elsewhere.
  useEffect(() => {
    const look = () => id && void suggest(id);
    addEventListener("focus", look);
    return () => removeEventListener("focus", look);
  }, [id]);
  const { hint } = task ?? {};
  const shown = !!task && !!hint && !task.thread.running && task.thread.items.at(-1)?.id === hint.end;
  // A reader at the end stays there; one who is elsewhere is left alone.
  useLayoutEffect(() => {
    const box = line.current?.closest(".talk");
    if (!shown || !box || !line.current) return;
    if (box.scrollHeight - box.scrollTop - box.clientHeight < line.current.offsetHeight + 60) box.scrollTop = box.scrollHeight;
  }, [shown]);
  if (!shown) return null;
  const tidy = hint.kind === "tidy";
  return (
    <div ref={line} className="hinted rise">
      {hint.asks ? (
        <>
          <span>{t(tidy ? "以后不再建议归档？" : "以后不再建议新开任务？")}</span>
          <button type="button" onClick={() => noHints(hint.kind)}>
            {t("不再建议")}
          </button>
        </>
      ) : (
        <>
          <span>{t(tidy ? "改动都已提交。归档后仍然能搜到。" : "这段对话已经很长。换个任务时新开一个，会更快也更省。")}</span>
          <button type="button" onClick={() => (tidy ? archive(task.state!.session!, task.title) : newTask(task.project))}>
            {t(tidy ? "归档" : "新任务")}
          </button>
        </>
      )}
      <IconButton name="x" size={13} label={t(hint.asks ? "继续建议" : "关闭")} onClick={() => waveHint(task)} />
    </div>
  );
}
