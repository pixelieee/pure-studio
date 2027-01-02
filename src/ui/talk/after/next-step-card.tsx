// The card at the end of a task that is over: put it away, or go on in a new one.
import { type ReactNode, useEffect, useRef } from "react";
import { useWords } from "../../context.ts";
import { Icon, IconButton } from "../../parts/icons.tsx";
import { front, useStore } from "../../state/state.ts";
import { archive, newTask, noHints, suggest, waveHint } from "../../state/tasks/tasks.ts";
import { useStay } from "../scroll/keep-at-end.ts";

export function HintCard(): ReactNode {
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
  useStay(line, shown);
  if (!shown) return null;
  const tidy = hint.kind === "tidy";
  return (
    <div ref={line} className="hinted rise">
      <Icon name={tidy ? "archive" : "plus"} size={18} />
      {hint.asks ? (
        <>
          <p>
            <strong>{t(tidy ? "以后不再建议归档？" : "以后不再建议新开任务？")}</strong>
          </p>
          <button type="button" className="plain" onClick={() => noHints(hint.kind)}>
            {t("不再建议")}
          </button>
        </>
      ) : (
        <>
          <p>
            <strong className="cut">{tidy ? task.title : t("这段对话已经很长")}</strong>
            <span>{t(tidy ? "改动都已提交。归档后仍能在「已归档」里找到。" : "换任务时建议新开对话，速度更快，用量更少。")}</span>
          </p>
          <button
            type="button"
            className="plain"
            onClick={() => (tidy ? archive(task.state!.session!, task.title) : newTask(task.project))}
          >
            {t(tidy ? "归档" : "新任务")}
          </button>
        </>
      )}
      <IconButton name="x" size={13} label={t(hint.asks ? "继续建议" : "关闭")} onClick={() => waveHint(task)} />
    </div>
  );
}
