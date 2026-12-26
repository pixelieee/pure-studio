// Where the user types. It holds no hints: the page around it says what is going on. Which key sends is the user's choice; Shift+Enter always breaks the line.
import { type ReactNode, useEffect, useRef } from "react";
import { useWords } from "./context.ts";
import { Icon, IconButton } from "./icons.tsx";
import { ModelPicker, ModePicker, SwarmSwitch } from "./pickers.tsx";
import { Quotes } from "./quote.tsx";
import { addPictures, dropPicture, front, interrupt, type State, submit, type, unquote } from "./store.ts";
import { Thumbs } from "./thumbs.tsx";

export function Composer({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const box = useRef<HTMLTextAreaElement>(null);
  const task = front(state);
  const draft = task ? task.draft : state.draft;
  const agent = task ? task.state : state.fresh;
  const running = !!task?.thread.running;
  // biome-ignore lint/correctness/useExhaustiveDependencies: another task came to the front
  useEffect(() => box.current?.focus(), [state.open]);
  const quotes = task?.quotes ?? [];
  const pictures = task ? task.pictures : state.pictures;
  const empty = !draft.trim() && !quotes.length && !pictures.length;
  const files = useRef<HTMLInputElement>(null);
  const stop = running && empty;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a place to drop pictures on; the button does the same
    <div
      className="say"
      onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        void addPictures(e.dataTransfer.files);
      }}
    >
      <Quotes quotes={quotes} drop={unquote} />
      <Thumbs pictures={pictures} drop={dropPicture} />
      <textarea
        ref={box}
        id="message"
        rows={1}
        className={task ? "" : "tall"}
        aria-label={t("消息")}
        value={draft}
        onChange={(e) => type(e.target.value)}
        onPaste={(e) => {
          if (!e.clipboardData.files.length) return;
          e.preventDefault();
          void addPictures(e.clipboardData.files);
        }}
        onKeyDown={(e) => {
          const ctrl = e.ctrlKey || e.metaKey;
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
          if (ctrl !== (state.boot?.settings.enter === "line") || (ctrl && empty)) return;
          e.preventDefault();
          e.stopPropagation(); // what is written goes out; it does not answer a question too
          void submit();
        }}
      />
      <div className="bar">
        <IconButton name="plus" label={t("添加图片")} onClick={() => files.current?.click()} />
        <input
          ref={files}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            void addPictures(e.target.files ?? []);
            e.target.value = "";
          }}
        />
        {agent && <ModelPicker agent={agent} models={state.models} running={running} />}
        {state.trouble && (
          <span className="trouble cut" role="alert" title={state.trouble}>
            {state.trouble}
          </span>
        )}
        <span className="fill" />
        {agent && <SwarmSwitch agent={agent} running={running} />}
        {agent && <ModePicker agent={agent} />}
        <button
          type="button"
          className="send"
          aria-label={t(stop ? "停止" : "发送")}
          title={t(stop ? "停止" : "发送")}
          disabled={!stop && empty}
          onClick={() => (stop ? interrupt() : void submit())}
        >
          {stop ? <span className="square" /> : <Icon name="up" />}
        </button>
      </div>
    </div>
  );
}
