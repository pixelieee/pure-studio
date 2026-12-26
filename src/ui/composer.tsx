// Where the user types. Enter sends, Shift+Enter breaks the line; while a task runs the message queues.
import { type ReactNode, useEffect, useRef } from "react";
import { useWords } from "./context.ts";
import { Icon } from "./icons.tsx";
import { front, interrupt, type State, submit, type } from "./store.ts";

export function Composer({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const box = useRef<HTMLTextAreaElement>(null);
  const task = front(state);
  const draft = task ? task.draft : state.draft;
  const running = !!task?.thread.running;
  const hint = !task ? "描述任务" : task.thread.asks.length ? "或者告诉它换个做法" : running ? "继续输入，会排在后面" : "继续提要求";
  // biome-ignore lint/correctness/useExhaustiveDependencies: another task came to the front
  useEffect(() => box.current?.focus(), [state.open]);
  const stop = running && !draft.trim();
  return (
    <div className="say">
      <textarea
        ref={box}
        rows={1}
        className={task ? "" : "tall"}
        aria-label={t(hint)}
        placeholder={t(hint)}
        value={draft}
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.shiftKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return;
          e.preventDefault();
          void submit();
        }}
      />
      <div className="bar">
        <span className="model">{task?.state?.model ?? state.model}</span>
        <button
          type="button"
          className="send"
          aria-label={t(stop ? "停止" : "发送")}
          title={t(stop ? "停止" : "发送")}
          disabled={!stop && !draft.trim()}
          onClick={() => (stop ? interrupt() : void submit())}
        >
          {stop ? <span className="square" /> : <Icon name="up" />}
        </button>
      </div>
    </div>
  );
}
