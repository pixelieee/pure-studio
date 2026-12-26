// Where the user types. It holds no hints: the page around it says what is going on. Enter sends, Shift+Enter breaks the line; while a task runs the message queues.
import { type ReactNode, useEffect, useRef } from "react";
import { useWords } from "./context.ts";
import { Icon } from "./icons.tsx";
import { ModelPicker, ModePicker } from "./pickers.tsx";
import { front, interrupt, type State, submit, type } from "./store.ts";

export function Composer({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const box = useRef<HTMLTextAreaElement>(null);
  const task = front(state);
  const draft = task ? task.draft : state.draft;
  const agent = task ? task.state : state.fresh;
  const running = !!task?.thread.running;
  // biome-ignore lint/correctness/useExhaustiveDependencies: another task came to the front
  useEffect(() => box.current?.focus(), [state.open]);
  const stop = running && !draft.trim();
  return (
    <div className="say">
      <textarea
        ref={box}
        rows={1}
        className={task ? "" : "tall"}
        aria-label={t("消息")}
        value={draft}
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.shiftKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return;
          e.preventDefault();
          void submit();
        }}
      />
      <div className="bar">
        {agent && (
          <div className="picks">
            <ModePicker agent={agent} />
            <ModelPicker agent={agent} models={state.models} running={running} />
          </div>
        )}
        {state.trouble && (
          <span className="trouble cut" role="alert" title={state.trouble}>
            {state.trouble}
          </span>
        )}
        <span className="fill" />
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
